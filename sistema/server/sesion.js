import { scrypt, randomBytes, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { q, uno } from './db.js';
import { falla } from './util.js';

const derivar = promisify(scrypt);
const DIAS = 7;
const NOMBRE = 'muelitas_sesion';
const huella = (t) => createHash('sha256').update(t).digest('hex');

export async function cifrar(clave) {
  const sal = randomBytes(16);
  return `${sal.toString('hex')}:${(await derivar(clave, sal, 64)).toString('hex')}`;
}
const relleno = await cifrar(randomBytes(8).toString('hex'));
export async function coincide(clave, guardada) {
  // Se calcula siempre, exista o no la cuenta, para no revelar qué correos hay
  const [sal, hash] = (guardada || relleno).split(':');
  const igual = timingSafeEqual(await derivar(String(clave), Buffer.from(sal, 'hex'), 64), Buffer.from(hash, 'hex'));
  return igual && Boolean(guardada);
}

const opciones = () => ({ httpOnly: true, sameSite: 'lax', secure: process.env.COOKIE_SEGURA === '1', path: '/' });
const leerToken = (req) => (req.headers.cookie || '').split('; ').find((c) => c.startsWith(`${NOMBRE}=`))?.slice(NOMBRE.length + 1);

export async function abrirSesion(res, usuarioId) {
  const token = randomBytes(32).toString('hex');
  await q('DELETE FROM sesiones WHERE expira < now()');
  await q(`INSERT INTO sesiones VALUES ($1, $2, now() + interval '${DIAS} days')`, [huella(token), usuarioId]);
  res.cookie(NOMBRE, token, { ...opciones(), maxAge: DIAS * 864e5 });
}
export async function cerrarSesion(req, res) {
  const t = leerToken(req);
  if (t) await q('DELETE FROM sesiones WHERE token_hash = $1', [huella(t)]);
  res.clearCookie(NOMBRE, opciones());
}
export async function identificar(req, _res, next) {
  const t = leerToken(req);
  if (t) {
    req.yo = await uno(
      `SELECT u.id, u.nombre, u.apellido, u.documento, u.email, u.telefono, u.rol
         FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1 AND s.expira > now() AND u.activo`, [huella(t)]);
  }
  next();
}
export const rol = (...roles) => (req, _res, next) => {
  if (!req.yo) falla('Inicia sesión para continuar', 401);
  if (roles.length && !roles.includes(req.yo.rol)) falla('No tienes permiso para hacer esto', 403);
  next();
};
