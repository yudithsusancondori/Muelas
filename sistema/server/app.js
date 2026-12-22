import express from 'express';
import { fileURLToPath } from 'node:url';
import { identificar } from './sesion.js';
import { Fallo } from './util.js';
import publico from './rutas/publico.js';
import cuenta from './rutas/cuenta.js';
import citas from './rutas/citas.js';
import clinica from './rutas/clinica.js';
import admin from './rutas/admin.js';

const raiz = fileURLToPath(new URL('../public', import.meta.url));

const PG = {
  '23P01': [409, 'Ese doctor ya tiene una cita en ese horario.'],
  '23505': [409, 'Ya existe un registro con ese correo, documento o fecha.'],
  '23503': [400, 'El registro indicado no existe o está en uso.'],
  '23514': [400, 'Alguno de los datos no es válido.'],
  '22003': [400, 'Un número está fuera de rango.'],
  '22007': [400, 'La fecha no es válida.'],
  '22008': [400, 'La fecha no es válida.'],
  '22021': [400, 'El texto tiene caracteres no permitidos.'],
};

export function crearApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
    });
    next();
  });
  app.use(express.static(raiz, { extensions: ['html'] }));

  const api = express.Router();
  api.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  api.use(express.json({ limit: '50kb' }));
  api.use((req, _res, next) => { req.body ??= {}; next(); });
  api.use(identificar);
  api.use(publico, cuenta, citas, clinica, admin);
  api.use((_req, res) => res.status(404).json({ error: 'No encontrado' }));
  app.use('/api', api);

  app.use((_req, res) => res.redirect('/'));
  app.use((err, _req, res, _next) => {
    if (err instanceof Fallo) return res.status(err.status).json({ error: err.message });
    if (PG[err.code]) return res.status(PG[err.code][0]).json({ error: PG[err.code][1] });
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'La solicitud no es válida' });
    console.error(err);
    res.status(500).json({ error: 'Ocurrió un error en el servidor. Inténtalo de nuevo.' });
  });
  return app;
}
