import { Router } from 'express';
import { q, uno } from '../db.js';
import { libres, proximos } from '../agenda.js';
import { entero, fecha, falla } from '../util.js';

const r = Router();

r.get('/sitio', async (_req, res) => {
  const [config, servicios, doctores, horarios, preguntas, testimonios] = await Promise.all([
    q('SELECT * FROM configuracion'),
    q('SELECT id, nombre, descripcion, duracion, precio FROM servicios WHERE activo ORDER BY orden, id'),
    q(`SELECT u.id, u.nombre, u.apellido, d.especialidad, d.biografia, d.colegiatura, d.color
         FROM doctores d JOIN usuarios u ON u.id = d.usuario_id WHERE u.activo AND u.rol = 'doctor' ORDER BY u.id`),
    q('SELECT doctor_id, dia, inicio, fin FROM horarios ORDER BY dia, inicio'),
    q('SELECT * FROM preguntas ORDER BY id'),
    q('SELECT * FROM testimonios ORDER BY id'),
  ]);
  for (const d of doctores) d.horarios = horarios.filter((h) => h.doctor_id === d.id);
  res.json({ config: Object.fromEntries(config.map((c) => [c.clave, c.valor])), servicios, doctores, preguntas, testimonios });
});

r.get('/proximos', async (_req, res) => res.json(await proximos()));

r.get('/disponibilidad', async (req, res) => {
  const s = await uno('SELECT duracion FROM servicios WHERE id = $1', [entero(req.query.servicio_id, 'Tratamiento')]);
  if (!s) falla('El tratamiento no existe', 404);
  res.json(await libres({
    doctor_id: entero(req.query.doctor_id, 'Doctor'), duracion: s.duracion,
    fecha: fecha(req.query.fecha), excluir: entero(req.query.excluir ?? 0, 'Cita', 0),
  }));
});
export default r;
