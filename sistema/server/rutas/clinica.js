import { Router } from 'express';
import { q, uno } from '../db.js';
import { rol } from '../sesion.js';
import { texto, entero, fecha, hora, correo, falla, momento, hoy } from '../util.js';

const r = Router();
const recepcion = rol('secretaria', 'admin');

/* ---------- Pacientes ---------- */
r.get('/pacientes', rol('secretaria', 'admin', 'doctor'), async (req, res) => {
  const doctor = req.yo.rol === 'doctor' ? req.yo.id : null;
  res.json(await q(
    `SELECT p.id, p.nombre, p.apellido, p.documento, p.telefono, p.email,
            count(c.id) AS citas, max(c.fecha) FILTER (WHERE c.estado = 'atendida') AS ultima
       FROM usuarios p LEFT JOIN citas c ON c.paciente_id = p.id AND ($1::int IS NULL OR (c.doctor_id = $1 AND c.estado <> 'cancelada'))
      WHERE p.rol = 'paciente' AND p.activo
        AND (unaccent(p.nombre || ' ' || p.apellido) ILIKE '%' || unaccent($2) || '%' OR p.documento LIKE $2 || '%')
      GROUP BY p.id HAVING $1::int IS NULL OR count(c.id) > 0
      ORDER BY p.apellido, p.nombre LIMIT 300`, [doctor, texto(req.query.q, 'Búsqueda')]));
});

r.post('/pacientes', recepcion, async (req, res) => {
  const b = req.body;
  res.status(201).json(await uno(
    `INSERT INTO usuarios (nombre, apellido, documento, telefono, email) VALUES ($1,$2,$3,$4,$5) RETURNING id, nombre, apellido`,
    [texto(b.nombre, 'Nombre', { min: 1, max: 80 }), texto(b.apellido, 'Apellido', { min: 1, max: 80 }),
      texto(b.documento, 'Documento', { max: 20 }) || null, texto(b.telefono, 'Teléfono', { min: 6, max: 20 }), b.email ? correo(b.email) : null]));
});

/* ---------- Ficha clínica: solo doctores que atienden al paciente ---------- */
async function pacienteDe(req) {
  const p = await uno(
    `SELECT id, nombre, apellido, documento, telefono, email FROM usuarios
      WHERE id = $1 AND EXISTS (SELECT 1 FROM citas WHERE paciente_id = $1 AND doctor_id = $2 AND estado <> 'cancelada')`,
    [entero(req.params.id, 'Paciente'), req.yo.id]);
  return p ?? falla('El paciente no existe entre tus citas', 404);
}
r.get('/pacientes/:id/ficha', rol('doctor'), async (req, res) => {
  const paciente = await pacienteDe(req);
  const [historial, piezas] = await Promise.all([
    q(`SELECT c.id, c.fecha, c.inicio, c.estado, c.motivo, c.notas, c.indicaciones, s.nombre AS servicio,
              d.nombre || ' ' || d.apellido AS doctor
         FROM citas c JOIN servicios s ON s.id = c.servicio_id JOIN usuarios d ON d.id = c.doctor_id
        WHERE c.paciente_id = $1 AND c.estado <> 'cancelada' ORDER BY c.fecha DESC, c.inicio DESC`, [paciente.id]),
    q('SELECT pieza, estado, nota FROM odontograma WHERE paciente_id = $1', [paciente.id]),
  ]);
  res.json({ paciente, historial, piezas });
});
r.put('/pacientes/:id/piezas/:pieza', rol('doctor'), async (req, res) => {
  const { id } = await pacienteDe(req);
  const pieza = entero(req.params.pieza, 'Pieza', 11, 48);
  const estado = texto(req.body.estado, 'Estado', { min: 1 });
  if (estado === 'sano') await q('DELETE FROM odontograma WHERE paciente_id = $1 AND pieza = $2', [id, pieza]);
  else await q(`INSERT INTO odontograma VALUES ($1,$2,$3,$4)
                ON CONFLICT (paciente_id, pieza) DO UPDATE SET estado = $3, nota = $4`, [id, pieza, estado, texto(req.body.nota, 'Nota', { max: 300 })]);
  res.json({ ok: true });
});

/* ---------- Recordatorios ---------- */
const campos = `r.id, r.doctor_id, r.cita_id, r.mensaje, r.recordar_en, r.visto, d.nombre || ' ' || d.apellido AS doctor,
  u.nombre || ' ' || u.apellido AS autor, r.recordar_en <= $1::timestamp AS vencido`;
const tablas = 'recordatorios r JOIN usuarios d ON d.id = r.doctor_id LEFT JOIN usuarios u ON u.id = r.creado_por';

r.get('/recordatorios', rol('doctor', 'secretaria', 'admin'), async (req, res) => {
  const p = [momento()];
  if (req.yo.rol === 'doctor') p.push(req.yo.id);
  res.json(await q(
    `SELECT ${campos} FROM ${tablas} ${p[1] ? 'WHERE r.doctor_id = $2' : ''}
      ORDER BY r.visto, CASE WHEN r.visto THEN NULL ELSE r.recordar_en END, r.recordar_en DESC LIMIT 200`, p));
});
r.get('/recordatorios/avisos', rol('doctor'), async (req, res) => {
  res.json(await q(
    `SELECT ${campos} FROM ${tablas} WHERE r.doctor_id = $2 AND NOT r.visto AND r.recordar_en <= $1::timestamp
      ORDER BY r.recordar_en`, [momento(), req.yo.id]));
});
r.post('/recordatorios', rol('secretaria', 'admin', 'doctor'), async (req, res) => {
  const b = req.body;
  const cuando = `${fecha(b.fecha)} ${hora(b.hora)}`;
  if (cuando < momento()) falla('El recordatorio debe ser para más adelante');
  const doctor = req.yo.rol === 'doctor' ? req.yo.id : entero(b.doctor_id, 'Doctor');
  await q('INSERT INTO recordatorios (doctor_id, mensaje, recordar_en, creado_por) VALUES ($1,$2,$3,$4)',
    [doctor, texto(b.mensaje, 'Mensaje', { min: 1, max: 300 }), cuando, req.yo.id]);
  res.status(201).json({ ok: true });
});
r.patch('/recordatorios/:id/visto', rol('doctor'), async (req, res) => {
  const f = await uno('UPDATE recordatorios SET visto = TRUE WHERE id = $1 AND doctor_id = $2 RETURNING id', [entero(req.params.id, 'Recordatorio'), req.yo.id]);
  if (!f) falla('El recordatorio no existe', 404);
  res.json({ ok: true });
});
r.delete('/recordatorios/:id', rol('secretaria', 'admin', 'doctor'), async (req, res) => {
  const f = await uno(`DELETE FROM recordatorios WHERE id = $1 AND ($2::text <> 'doctor' OR doctor_id = $3) RETURNING id`,
    [entero(req.params.id, 'Recordatorio'), req.yo.rol, req.yo.id]);
  if (!f) falla('El recordatorio no existe', 404);
  res.json({ ok: true });
});

/* ---------- Días sin atención ---------- */
r.get('/bloqueos', recepcion, async (_req, res) => res.json(await q(
  `SELECT b.*, u.nombre || ' ' || u.apellido AS doctor FROM bloqueos b JOIN usuarios u ON u.id = b.doctor_id
    WHERE b.fecha >= $1 ORDER BY b.fecha`, [hoy()])));
r.post('/bloqueos', recepcion, async (req, res) => {
  const b = req.body;
  const datos = [entero(b.doctor_id, 'Doctor'), fecha(b.fecha)];
  await q('INSERT INTO bloqueos (doctor_id, fecha, motivo) VALUES ($1,$2,$3)', [...datos, texto(b.motivo, 'Motivo')]);
  const { n } = await uno(`SELECT count(*) n FROM citas WHERE doctor_id=$1 AND fecha=$2 AND estado IN ('pendiente','confirmada')`, datos);
  res.status(201).json({ citas: n });
});
r.delete('/bloqueos/:id', recepcion, async (req, res) => {
  await q('DELETE FROM bloqueos WHERE id = $1', [entero(req.params.id, 'Bloqueo')]);
  res.json({ ok: true });
});
export default r;
