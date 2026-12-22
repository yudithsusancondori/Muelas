export class Fallo extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
export const falla = (msg, status = 400) => { throw new Fallo(status, msg); };

export function texto(v, nombre, { min = 0, max = 200 } = {}) {
  const s = typeof v === 'string' ? v.trim() : '';
  if (s.length < min) falla(min === 1 ? `Falta completar: ${nombre}` : `${nombre}: mínimo ${min} caracteres`);
  if (s.length > max) falla(`${nombre}: máximo ${max} caracteres`);
  return s;
}
export function entero(v, nombre, min = 1, max = 2147483647) {
  const n = Number(v);
  if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) falla(`${nombre} no es válido`);
  return n;
}
export function fecha(v) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') ? new Date(`${v}T00:00:00Z`) : null;
  if (!d || isNaN(d) || v < '1900' || d.toISOString().slice(0, 10) !== v) falla('La fecha no es válida');
  return v;
}
export function hora(v) {
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v ?? '')) falla('La hora no es válida');
  return v;
}
export function correo(v) {
  const s = texto(v, 'Correo', { min: 1, max: 160 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) falla('El correo no es válido');
  return s;
}
export const clave = (v) => {
  if (typeof v !== 'string' || v.length < 8 || v.length > 200) falla('La contraseña debe tener al menos 8 caracteres');
  return v;
};

const dos = (n) => String(n).padStart(2, '0');
export const fechaDe = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const momento = (d = new Date()) => `${fechaDe(d)} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
export const hoy = () => fechaDe(new Date());
export const masDias = (f, n) => { const d = new Date(`${f}T12:00`); d.setDate(d.getDate() + n); return fechaDe(d); };
export const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const aHora = (m) => `${dos(Math.floor(m / 60))}:${dos(m % 60)}`;
