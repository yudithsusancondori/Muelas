import { Router } from 'express';
import { q, uno, tx } from '../db.js';
import { rol, cifrar } from '../sesion.js';
import { crearHorarioBase } from '../preparar.js';
import { texto, entero, hora, correo, clave, falla, hoy } from '../util.js';

const r = Router();
r.use('/admin', rol('admin'));
const ROLES = ['paciente', 'doctor', 'secretaria', 'admin'];

r.get('/admin/resumen', async (_req, res) => {
  res.json(await uno(
    `SELECT (SELECT count(*) FROM citas WHERE fecha = $1 AND estado <> 'cancelada') AS hoy,
            (SELECT count(*) FROM citas WHERE fecha >= $1 AND estado = 'pendiente') AS por_confirmar,
            (SELECT count(*) FROM usuarios WHERE rol = 'paciente' AND activo) AS pacientes,
            (SELECT coalesce(sum(precio), 0) FROM citas WHERE estado = 'atendida' AND date_trunc('month', fecha) = date_trunc('month', $1::date)) AS ingresos_mes,
            (SELECT count(*) FROM citas WHERE estado = 'no_asistio' AND date_trunc('month', fecha) = date_trunc('month', $1::date)) AS inasistencias_mes`, [hoy()]));
});

/* ---------- Usuarios ---------- */
r.get('/admin/usuarios', async (_req, res) => res.json(await q(
  `SELECT u.id, u.nombre, u.apellido, u.documento, u.email, u.telefono, u.rol, u.activo, u.creado_en,
          d.especialidad, d.biografia, d.colegiatura, d.color
     FROM usuarios u LEFT JOIN doctores d ON d.usuario_id = u.id
    ORDER BY array_position(ARRAY['admin','secretaria','doctor','paciente'], u.rol), u.apellido, u.nombre`)));

async function guardarUsuario(req, id) {
  const b = req.body;
  if (!ROLES.includes(b.rol)) falla('El tipo de usuario no es válido');
  const activo = b.activo !== false;
  if (id === req.yo.id && (b.rol !== 'admin' || !activo)) falla('No puedes quitarte el acceso de administrador a ti mismo');
  const hash = b.clave ? await cifrar(clave(b.clave)) : null;
  const personal = b.rol !== 'paciente';
  if (!id && personal && !hash) falla('Falta completar: contraseña');
  const datos = [texto(b.nombre, 'Nombre', { min: 1, max: 80 }), texto(b.apellido, 'Apellido', { min: 1, max: 80 }),
    texto(b.documento, 'Documento', { max: 20 }) || null, personal || b.email ? correo(b.email) : null,
    texto(b.telefono, 'Teléfono', { max: 20 }) || null, b.rol, activo, hash];
  return tx(async (run) => {
    if (id && (b.rol !== 'doctor' || !activo)) {
      const [{ n }] = await run(`SELECT count(*) n FROM citas WHERE doctor_id = $1 AND fecha >= $2 AND estado IN ('pendiente','confirmada','en_sala')`, [id, hoy()]);
      if (n) falla(`Este doctor tiene ${n} cita(s) por atender. Pásalas a otro doctor o cancélalas primero.`, 409);
    }
    const [u] = id
      ? await run(`UPDATE usuarios SET nombre=$1, apellido=$2, documento=$3, email=$4, telefono=$5, rol=$6, activo=$7,
                     clave_hash=coalesce($8, clave_hash) WHERE id=$9 RETURNING id`, [...datos, id])
      : await run(`INSERT INTO usuarios (nombre, apellido, documento, email, telefono, rol, activo, clave_hash)
                   VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`, datos);
    if (!u) falla('El usuario no existe', 404);
    if (b.rol === 'doctor') {
      const color = /^#[0-9a-f]{6}$/i.test(b.color ?? '') ? b.color : '#1f7a6c';
      const nuevo = !(await run('SELECT 1 FROM doctores WHERE usuario_id = $1', [u.id])).length;
      await run(
        `INSERT INTO doctores (usuario_id, especialidad, biografia, colegiatura, color) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (usuario_id) DO UPDATE SET especialidad=$2, biografia=$3, colegiatura=$4, color=$5`,
        [u.id, texto(b.especialidad, 'Especialidad', { max: 100 }) || 'Odontología general', texto(b.biografia, 'Presentación', { max: 500 }),
          texto(b.colegiatura, 'Colegiatura', { max: 30 }), color]);
      if (nuevo) await crearHorarioBase(u.id, run);
    }
    if (id && id !== req.yo.id && (hash || !activo)) await run('DELETE FROM sesiones WHERE usuario_id = $1', [id]);
    return u.id;
  });
}
r.post('/admin/usuarios', async (req, res) => res.status(201).json({ id: await guardarUsuario(req, null) }));
r.put('/admin/usuarios/:id', async (req, res) => res.json({ id: await guardarUsuario(req, entero(req.params.id, 'Usuario')) }));

r.put('/admin/horarios/:id', async (req, res) => {
  const id = entero(req.params.id, 'Doctor');
  if (!Array.isArray(req.body.turnos) || req.body.turnos.length > 28) falla('Los turnos no son válidos');
  const turnos = req.body.turnos.map((t) => [entero(t?.dia, 'Día', 0, 6), hora(t.inicio), hora(t.fin)])
    .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  turnos.forEach((t, i) => {
    if (t[2] <= t[1]) falla('La hora de salida debe ser después de la de entrada');
    if (i && turnos[i - 1][0] === t[0] && t[1] < turnos[i - 1][2]) falla('Hay turnos que se cruzan en un mismo día');
  });
  await tx(async (run) => {
    await run('DELETE FROM horarios WHERE doctor_id = $1', [id]);
    for (const t of turnos) await run('INSERT INTO horarios (doctor_id, dia, inicio, fin) VALUES ($1,$2,$3,$4)', [id, ...t]);
  });
  res.json({ ok: true });
});

/* ---------- Servicios ---------- */
const servicio = (b) => {
  const precio = Number(b.precio);
  if (b.precio == null || b.precio === '' || !Number.isFinite(precio) || precio < 0 || precio > 99999999) falla('El precio no es válido');
  return [texto(b.nombre, 'Nombre', { min: 1, max: 80 }), texto(b.descripcion, 'Descripción', { max: 400 }),
    entero(b.duracion, 'Duración', 15, 240), precio, b.activo !== false, entero(b.orden ?? 0, 'Orden', 0, 9999)];
};
r.get('/admin/servicios', async (_req, res) => res.json(await q('SELECT * FROM servicios ORDER BY orden, id')));
r.post('/admin/servicios', async (req, res) => {
  await q('INSERT INTO servicios (nombre, descripcion, duracion, precio, activo, orden) VALUES ($1,$2,$3,$4,$5,$6)', servicio(req.body));
  res.status(201).json({ ok: true });
});
r.put('/admin/servicios/:id', async (req, res) => {
  const s = await uno('UPDATE servicios SET nombre=$1, descripcion=$2, duracion=$3, precio=$4, activo=$5, orden=$6 WHERE id=$7 RETURNING id',
    [...servicio(req.body), entero(req.params.id, 'Servicio')]);
  if (!s) falla('El servicio no existe', 404);
  res.json({ ok: true });
});

/* ---------- Contenido de la página ---------- */
const CLAVES = ['nombre', 'lema', 'titulo', 'intro', 'nosotros', 'telefono', 'whatsapp', 'correo', 'direccion', 'horario', 'moneda', 'facebook', 'instagram', 'aviso'];
r.put('/admin/config', async (req, res) => {
  const b = req.body;
  const datos = CLAVES.filter((k) => k in b).map((k) => [k, texto(b[k], k, { max: 1000 })]);
  for (const [k, v] of datos) {
    if (['nombre', 'titulo', 'moneda'].includes(k) && !v) falla(`Falta completar: ${k}`);
    if (['facebook', 'instagram'].includes(k) && v && !/^https:\/\//.test(v)) falla('Los enlaces de redes deben empezar con https://');
  }
  await tx(async (run) => {
    for (const d of datos) await run('INSERT INTO configuracion VALUES ($1,$2) ON CONFLICT (clave) DO UPDATE SET valor = $2', d);
  });
  res.json({ ok: true });
});

for (const [tabla, a, b] of [['preguntas', 'pregunta', 'respuesta'], ['testimonios', 'autor', 'texto']]) {
  const leer = (x) => [texto(x[a], a, { min: 1, max: 200 }), texto(x[b], b, { min: 1, max: 1000 })];
  r.post(`/admin/${tabla}`, async (req, res) => {
    await q(`INSERT INTO ${tabla} (${a}, ${b}) VALUES ($1, $2)`, leer(req.body));
    res.status(201).json({ ok: true });
  });
  r.put(`/admin/${tabla}/:id`, async (req, res) => {
    const f = await uno(`UPDATE ${tabla} SET ${a} = $1, ${b} = $2 WHERE id = $3 RETURNING id`, [...leer(req.body), entero(req.params.id, 'Registro')]);
    if (!f) falla('El registro no existe', 404);
    res.json({ ok: true });
  });
  r.delete(`/admin/${tabla}/:id`, async (req, res) => {
    await q(`DELETE FROM ${tabla} WHERE id = $1`, [entero(req.params.id, 'Registro')]);
    res.json({ ok: true });
  });
}
export default r;
