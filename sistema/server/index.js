import { crearApp } from './app.js';
import { preparar } from './preparar.js';

const puerto = Number(process.env.PORT || 3100);
const host = process.env.HOST || '127.0.0.1';
try {
  await preparar();
} catch (e) {
  console.error('No se pudo preparar la base de datos. Revisa los datos de .env y que PostgreSQL esté encendido.\n', e.message);
  process.exit(1);
}
crearApp().listen(puerto, host, (e) => {
  if (e) { console.error(`No se pudo abrir el puerto ${puerto}:`, e.message); process.exit(1); }
  console.log(`Muelitas funcionando en http://localhost:${puerto}`);
});
