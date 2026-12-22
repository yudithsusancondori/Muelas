// Crea las tablas y los datos iniciales al publicar en Vercel
import './zona.js';

if (!process.env.PGHOST && !process.env.DB_HOST) {
  console.warn('Todavía no hay base de datos conectada: se omite la preparación.');
} else {
  if (!process.env.CLAVE_INICIAL) throw new Error('Falta la variable CLAVE_INICIAL en Vercel');
  const { pool, q } = await import('./server/db.js');
  const { preparar } = await import('./server/preparar.js');
  const [{ nombre }] = await q('SELECT current_database() AS nombre');
  await q(`ALTER DATABASE "${nombre}" SET timezone TO 'America/Lima'`);
  await preparar();
  await pool.end();
}
