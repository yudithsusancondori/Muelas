import pg from 'pg';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const env = fileURLToPath(new URL('../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env); // no pisa variables ya definidas

// Fechas y horas como texto: así no se corren por la zona horaria
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1114, (v) => v.slice(0, 16));
pg.types.setTypeParser(1083, (v) => v.slice(0, 5));
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(20, Number);

export const conexion = {
  host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
    ssl: process.env.VERCEL ? true : undefined,
};
export const nombreBD = process.env.DB_NAME || process.env.PGDATABASE || 'muelitas';
export const pool = new pg.Pool({ ...conexion, database: nombreBD });

// Sin esto, un reinicio de PostgreSQL apagaría también la página
const alCortarse = (e) => console.error('Se perdió una conexión con PostgreSQL:', e.message);
pool.on('error', alCortarse);

export const q = async (sql, p) => (await pool.query(sql, p)).rows;
export const uno = async (sql, p) => (await q(sql, p))[0];

export async function tx(fn) {
  const c = await pool.connect();
  c.on('error', alCortarse);
  let roto;
  try {
    await c.query('BEGIN');
    const r = await fn(async (sql, p) => (await c.query(sql, p)).rows);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch((x) => { roto = x; });
    throw e;
  } finally {
    c.off('error', alCortarse);
    c.release(roto);
  }
}
