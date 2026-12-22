import { Router } from 'express';
import { q, uno, tx } from '../db.js';
import { rol } from '../sesion.js';
import { exigirLibre } from '../agenda.js';
import { texto, entero, fecha, hora, falla, aMin, aHora, momento, hoy, masDias } from '../util.js';

const r = Router();
const ACTIVAS = ['pendiente', 'confirmada', 'en_sala'];
const ESTADOS = [...ACTIVAS, 'atendida', 'cancelada', 'no_asistio'];
// A qué estados puede pasar una cita desde cada uno. Atendida y cancelada son definitivas.
const PASOS = {
  pendiente: ['confirmada', 'en_sala', 'atendida', 'no_asistio', 'cancelada'],
  confirmada: ['en_sala', 'atendida', 'no_asistio', 'cancelada'],
  en_sala: ['atendida', 'no_asistio', 'cancelada'],
  no_asistio: ['confirmada'], atendida: [], cancelada: [],
};

/** Impide que un paciente tenga dos citas a la vez. Requiere su fila bloqueada (FOR UPDATE). */
async function exigirPacienteLibre(run, paciente, h, excluir, aviso) {
  const [cruce] = await run(
    `SELECT 1 FROM citas WHERE paciente_id = $1 AND fecha = $2 AND estado = ANY($3) AND inicio < $5 AND fin > $4 AND id <> $6`,
    [paciente, h.fecha, ACTIVAS, h.inicio, h.fin, excluir]);
  if (cruce) falla(aviso, 409);
}

r.get('/citas', rol(), async (req, res) => {
  const { yo, query: f } = req;
  const cond = [], p = [];
  const con = (sql, v) => { p.push(v); cond.push(sql.replaceAll('?', `$${p.length}`)); };
  if (yo.rol === 'paciente') con('c.paciente_id = ?', yo.id);
  if (yo.rol === 'doctor') con('c.doctor_id = ?', yo.id);
  if (f.desde) con('c.fecha >= ?', fecha(f.desde));
  if (f.hasta) con('c.fecha <= ?', fecha(f.hasta));
  if (f.doctor_id) con('c.doctor_id = ?', entero(f.doctor_id, 'Doctor'));
  if (f.estado) con('c.estado = ?', texto(f.estado, 'Estado'));
  if (f.q) con(`(unaccent(p.nombre || ' ' || p.apellido) ILIKE '%' || unaccent(?) || '%' OR p.documento = ?)`, texto(f.q, 'Búsqueda'));
  // Las notas clínicas son solo para el doctor
  const notas = yo.rol === 'doctor' ? 'c.notas,' : '';
  res.json(await q(
    `SELECT c.id, c.fecha, c.inicio, c.fin, c.estado, c.motivo, c.precio, c.indicaciones, ${notas}
            c.paciente_id, p.nombre || ' ' || p.apellido AS paciente, p.telefono,
            c.doctor_id, d.nombre || ' ' || d.apellido AS doctor, x.color,
            c.servicio_id, s.nombre AS servicio, s.duracion
       FROM citas c JOIN usuarios p ON p.id = c.paciente_id JOIN usuarios d ON d.id = c.doctor_id
       JOIN doctores x ON x.usuario_id = c.doctor_id JOIN servicios s ON s.id = c.servicio_id
      ${cond.length ? `WHERE ${cond.join(' AND ')}` : ''}
      ORDER BY c.fecha, c.inicio, c.id LIMIT 1000`, p));
});

async function leerHueco(b, run, { exigirActivo = true } = {}) {
  const [s] = await run('SELECT id, duracion, precio, activo FROM servicios WHERE id = $1', [entero(b.servicio_id, 'Tratamiento')]);
  if (!s || (exigirActivo && !s.activo)) falla('El tratamiento no está disponible');
  const inicio = hora(b.inicio);
  const f = fecha(b.fecha);
  if (f > masDias(hoy(), 180)) falla('Solo se puede agendar hasta 6 meses adelante');
  return { servicio: s, doctor_id: entero(b.doctor_id, 'Doctor'), fecha: f, inicio, duracion: s.duracion, fin: aHora(aMin(inicio) + s.duracion) };
}

r.post('/citas', rol('paciente', 'secretaria', 'admin'), async (req, res) => {
  const { yo, body: b } = req;
  const propio = yo.rol === 'paciente';
  const id = await tx(async (run) => {
    const paciente = propio ? yo.id : entero(b.paciente_id, 'Paciente');
    const [pac] = await run(`SELECT nombre, apellido FROM usuarios WHERE id = $1 AND rol = 'paciente' AND activo FOR UPDATE`, [paciente]);
    if (!pac) falla('El paciente no existe o está desactivado');
    if (propio) {
      const [{ n }] = await run(`SELECT count(*) n FROM citas WHERE paciente_id = $1 AND fecha >= $2 AND estado = ANY($3)`, [yo.id, hoy(), ACTIVAS]);
      if (n >= 5) falla('Ya tienes 5 citas por venir. Cancela alguna o llama a recepción.', 409);
    }
    const h = await leerHueco(b, run);
    await exigirLibre(h, run);
    await exigirPacienteLibre(run, paciente, h, 0, propio ? 'Ya tienes otra cita a esa hora.' : 'El paciente ya tiene otra cita a esa hora.');
    const [c] = await run(
      `INSERT INTO citas (paciente_id, doctor_id, servicio_id, fecha, inicio, fin, estado, motivo, precio, creado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [paciente, h.doctor_id, h.servicio.id, h.fecha, h.inicio, h.fin, propio ? 'pendiente' : 'confirmada',
        texto(b.motivo, 'Motivo', { max: 500 }), h.servicio.precio, yo.id]);
    if (!propio && b.recordar_min) {
      const min = entero(b.recordar_min, 'Recordatorio', 5, 10080);
      await run(
        `INSERT INTO recordatorios (doctor_id, cita_id, mensaje, recordar_en, creado_por)
         VALUES ($1, $2, $3, $4::timestamp - make_interval(mins => $5), $6)`,
        [h.doctor_id, c.id, texto(b.recordar_msj, 'Mensaje', { max: 300 }) || `Cita con ${pac.nombre} ${pac.apellido} a las ${h.inicio}`,
          `${h.fecha} ${h.inicio}`, min, yo.id]);
    }
    return c.id;
  });
  res.status(201).json({ id });
});

/** Reprogramar o editar (recepción). Los recordatorios de la cita se mueven con ella. */
r.put('/citas/:id', rol('secretaria', 'admin'), async (req, res) => {
  const id = entero(req.params.id, 'Cita');
  await tx(async (run) => {
    // Primero el paciente y luego la cita: mismo orden que al reservar, para no bloquearse entre sí
    await run('SELECT 1 FROM usuarios WHERE id = (SELECT paciente_id FROM citas WHERE id = $1) FOR UPDATE', [id]);
    const [c] = await run('SELECT * FROM citas WHERE id = $1 FOR UPDATE', [id]);
    if (!c) falla('La cita no existe', 404);
    if (!ACTIVAS.includes(c.estado)) falla('Solo se pueden mover citas pendientes o confirmadas');
    const h = await leerHueco({ ...c, ...req.body }, run, { exigirActivo: false });
    const movida = h.doctor_id !== c.doctor_id || h.fecha !== c.fecha || h.inicio !== c.inicio || h.servicio.id !== c.servicio_id;
    if (movida) {
      await exigirLibre({ ...h, excluir: id }, run);
      await exigirPacienteLibre(run, c.paciente_id, h, id, 'El paciente ya tiene otra cita a esa hora.');
    }
    await run(`UPDATE citas SET doctor_id=$1, servicio_id=$2, fecha=$3, inicio=$4, fin=$5, motivo=$6, precio=$7 WHERE id=$8`,
      [h.doctor_id, h.servicio.id, h.fecha, h.inicio, movida ? h.fin : c.fin, texto(req.body.motivo ?? c.motivo, 'Motivo', { max: 500 }),
        h.servicio.id === c.servicio_id ? c.precio : h.servicio.precio, id]);
    if (movida) await run(
      `UPDATE recordatorios SET doctor_id = $1, recordar_en = recordar_en + ($2::timestamp - $3::timestamp),
              mensaje = replace(mensaje, 'a las ' || $4::text, 'a las ' || $5::text), visto = FALSE
        WHERE cita_id = $6`,
      [h.doctor_id, `${h.fecha} ${h.inicio}`, `${c.fecha} ${c.inicio}`, c.inicio, h.inicio, id]);
  });
  res.json({ ok: true });
});

r.patch('/citas/:id/estado', rol(), async (req, res) => {
  const { yo } = req;
  const estado = texto(req.body.estado, 'Estado');
  if (!ESTADOS.includes(estado)) falla('El estado no es válido');
  await tx(async (run) => {
    const [c] = await run('SELECT * FROM citas WHERE id = $1 FOR UPDATE', [entero(req.params.id, 'Cita')]);
    if (!c || (yo.rol === 'paciente' && c.paciente_id !== yo.id) || (yo.rol === 'doctor' && c.doctor_id !== yo.id)) falla('La cita no existe', 404);
    if (yo.rol === 'paciente') {
      if (estado !== 'cancelada') falla('No tienes permiso para hacer esto', 403);
      if (!['pendiente', 'confirmada'].includes(c.estado) || `${c.fecha} ${c.inicio}` <= momento()) falla('Esta cita ya no se puede cancelar. Llama a recepción.');
    }
    if (yo.rol === 'doctor' && !['atendida', 'no_asistio'].includes(estado)) falla('No tienes permiso para hacer ese cambio', 403);
    if (!PASOS[c.estado].includes(estado)) falla('La cita ya cambió de estado. Actualiza la página.');
    if (['en_sala', 'atendida', 'no_asistio'].includes(estado) && c.fecha > hoy()) falla('La cita todavía no ocurre');
    await run('UPDATE citas SET estado = $1 WHERE id = $2', [estado, c.id]);
    if (estado === 'cancelada') await run('DELETE FROM recordatorios WHERE cita_id = $1', [c.id]);
    if (['atendida', 'no_asistio'].includes(estado)) await run('UPDATE recordatorios SET visto = TRUE WHERE cita_id = $1', [c.id]);
  });
  res.json({ ok: true });
});

r.put('/citas/:id/notas', rol('doctor'), async (req, res) => {
  const c = await uno('UPDATE citas SET notas = $1, indicaciones = $2 WHERE id = $3 AND doctor_id = $4 RETURNING id',
    [texto(req.body.notas, 'Notas', { max: 4000 }), texto(req.body.indicaciones, 'Indicaciones', { max: 2000 }), entero(req.params.id, 'Cita'), req.yo.id]);
  if (!c) falla('La cita no existe', 404);
  res.json({ ok: true });
});
export default r;
