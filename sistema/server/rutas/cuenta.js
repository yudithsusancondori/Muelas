import { Router } from 'express';
import { q, uno } from '../db.js';
import { abrirSesion, cerrarSesion, cifrar, coincide, rol } from '../sesion.js';
import { texto, correo, clave, falla } from '../util.js';

const r = Router();

// Freno a quien prueba contraseñas o crea cuentas en masa. Se cuenta ANTES de verificar,
// para que tampoco sirva mandar muchos intentos a la vez.
const usos = new Map();
const VENTANA = 15 * 60e3;
setInterval(() => { for (const [k, v] of usos) if (v.hasta < Date.now()) usos.delete(k); }, VENTANA).unref();
function frenar(llave, maximo) {
  const u = usos.get(llave);
  const vigente = u && u.hasta > Date.now() ? u : { n: 0, hasta: Date.now() + VENTANA };
  usos.set(llave, vigente);
  if (++vigente.n > maximo) falla('Demasiados intentos. Espera 15 minutos y vuelve a probar.', 429);
}

r.post('/registro', async (req, res) => {
  frenar(`registro|${req.ip}`, 30);
  const b = req.body;
  const u = await uno(
    `INSERT INTO usuarios (nombre, apellido, documento, telefono, email, clave_hash) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT DO NOTHING RETURNING id`,
    [texto(b.nombre, 'Nombre', { min: 1, max: 80 }), texto(b.apellido, 'Apellido', { min: 1, max: 80 }),
      texto(b.documento, 'Documento', { max: 20 }) || null, texto(b.telefono, 'Teléfono', { min: 6, max: 20 }),
      correo(b.email), await cifrar(clave(b.clave))]);
  if (!u) falla('Ya hay una cuenta con ese correo o documento. Inicia sesión o pide ayuda en recepción.', 409);
  await abrirSesion(res, u.id);
  res.status(201).json({ ok: true });
});

r.post('/entrar', async (req, res) => {
  const email = texto(req.body.email, 'Correo', { min: 1, max: 160 }).toLowerCase();
  const llave = `entrar|${req.ip}|${email}`;
  frenar(`entrar|${req.ip}`, 100);
  frenar(llave, 8);
  const u = await uno('SELECT id, clave_hash, activo FROM usuarios WHERE email = $1', [email]);
  if (!(await coincide(req.body.clave ?? '', u?.clave_hash))) {
    falla('El correo o la contraseña no coinciden', 401);
  }
  if (!u.activo) falla('Tu cuenta está desactivada. Comunícate con el consultorio.', 403);
  usos.delete(llave);
  await abrirSesion(res, u.id);
  res.json({ ok: true });
});

r.post('/salir', async (req, res) => { await cerrarSesion(req, res); res.json({ ok: true }); });
r.get('/yo', (req, res) => res.json(req.yo ?? null));

r.put('/yo', rol(), async (req, res) => {
  const b = req.body;
  await q('UPDATE usuarios SET nombre=$1, apellido=$2, documento=$3, telefono=$4 WHERE id=$5',
    [texto(b.nombre, 'Nombre', { min: 1, max: 80 }), texto(b.apellido, 'Apellido', { min: 1, max: 80 }),
      texto(b.documento, 'Documento', { max: 20 }) || null, texto(b.telefono, 'Teléfono', { max: 20 }) || null, req.yo.id]);
  res.json({ ok: true });
});

r.put('/yo/clave', rol(), async (req, res) => {
  const u = await uno('SELECT clave_hash FROM usuarios WHERE id = $1', [req.yo.id]);
  if (!(await coincide(req.body.actual ?? '', u.clave_hash))) falla('La contraseña actual no es correcta');
  await q('UPDATE usuarios SET clave_hash = $1 WHERE id = $2', [await cifrar(clave(req.body.nueva)), req.yo.id]);
  await q('DELETE FROM sesiones WHERE usuario_id = $1', [req.yo.id]);
  await abrirSesion(res, req.yo.id);
  res.json({ ok: true });
});
export default r;
