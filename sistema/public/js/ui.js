// Plantillas con escape automático: todo lo que entra con ${} se limpia, salvo otra plantilla html``
class Marcado { constructor(s) { this.s = s; } }
const limpio = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const valor = (v) => (v == null || v === false ? '' : v instanceof Marcado ? v.s : Array.isArray(v) ? v.map(valor).join('') : limpio(v));
export const html = (t, ...v) => new Marcado(t.reduce((a, s, i) => a + s + (i < v.length ? valor(v[i]) : ''), ''));
export const pintar = (el, m) => { el.innerHTML = m.s; return el; };
export const $ = (s, r = document) => r.querySelector(s);

export async function api(metodo, ruta, cuerpo) {
  let r;
  try {
    r = await fetch(`/api${ruta}`, { method: metodo, headers: cuerpo ? { 'Content-Type': 'application/json' } : {}, body: cuerpo && JSON.stringify(cuerpo) });
  } catch { throw new Error('No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && location.pathname.startsWith('/panel')) location.href = '/acceso';
  if (!r.ok) throw new Error(d.error || 'Ocurrió un error');
  return d;
}
export const get = (ruta, filtros) => {
  const f = filtros && new URLSearchParams(Object.entries(filtros).filter(([, v]) => v !== '' && v != null));
  return api('GET', ruta + (f ? `?${f}` : ''));
};

/** Para buscar sin importar mayúsculas ni tildes. */
export const normal = (...t) => t.filter(Boolean).join(' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/* Fechas (siempre en hora local, como texto AAAA-MM-DD) */
const dos = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const hoy = () => iso(new Date());
export const masDias = (f, n) => { const d = new Date(`${f}T12:00`); d.setDate(d.getDate() + n); return iso(d); };
export const fechaTxt = (f, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${f}T12:00`).toLocaleDateString('es', o);
export const fechaLarga = (f) => fechaTxt(f, { weekday: 'long', day: 'numeric', month: 'long' });
export const cercana = (f) => (f === hoy() ? 'Hoy' : f === masDias(hoy(), 1) ? 'Mañana' : fechaTxt(f));
export const aMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
export const aHora = (m) => `${dos(Math.floor(m / 60))}:${dos(m % 60)}`;
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

let moneda = 'S/';
export const usarMoneda = (m) => { moneda = m || 'S/'; };
export const dinero = (n) => `${moneda} ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
export const iniciales = (n) => n.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export const ESTADOS = { pendiente: 'Pendiente', confirmada: 'Confirmada', en_sala: 'En sala', atendida: 'Atendida', cancelada: 'Cancelada', no_asistio: 'No asistió' };
export const estado = (e) => html`<span class="estado ${e}">${ESTADOS[e]}</span>`;
export const opciones = (lista, elegido) => lista.map(([v, t]) => html`<option value="${v}" ${String(v) === String(elegido ?? '') ? 'selected' : ''}>${t}</option>`);

export function avisar(texto, malo = false) {
  let caja = $('.mensajes');
  if (!caja) { caja = document.createElement('div'); caja.className = 'mensajes'; caja.setAttribute('role', 'status'); caja.popover = 'manual'; document.body.append(caja); }
  const m = document.createElement('div');
  m.className = `mensaje${malo ? ' malo' : ''}`; m.textContent = texto;
  caja.append(m);
  if (caja.matches(':popover-open')) caja.hidePopover(); // vuelve a quedar encima de cualquier diálogo
  caja.showPopover();
  setTimeout(() => m.remove(), malo ? 7000 : 4000);
}

/** Datos de un formulario; las casillas salen como true/false. */
export function datosDe(form) {
  const d = Object.fromEntries(new FormData(form));
  form.querySelectorAll('input[type=checkbox][name]').forEach((c) => { d[c.name] = c.checked; });
  return d;
}

/** Une un formulario con su envío: bloquea el botón y muestra el error dentro. */
export function alEnviar(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter ?? $('[type=submit]', form);
    let err = $('.error', form);
    if (err) err.hidden = true;
    btn.disabled = true;
    try { await fn(datosDe(form), form); } catch (x) {
      if (!err) { err = document.createElement('p'); err.className = 'error'; err.setAttribute('role', 'alert'); (btn.closest('.pie') ?? btn).before(err); }
      err.textContent = x.message; err.hidden = false;
      err.scrollIntoView({ block: 'nearest' });
    } finally { btn.disabled = false; }
  });
}

/** Abre un diálogo con formulario. `guardar` recibe los datos; si no falla, el diálogo se cierra. */
export function dialogo({ titulo, cuerpo, boton = 'Guardar', peligro = false, extra = '', guardar, alAbrir }) {
  const d = document.createElement('dialog');
  pintar(d, html`<form><h2 id="dlg-t">${titulo}</h2>${cuerpo}<div class="pie">${extra}
    <button type="button" class="btn claro" data-cerrar>${guardar ? 'Volver' : 'Cerrar'}</button>
    ${guardar && html`<button type="submit" class="btn ${peligro ? 'peligro' : ''}">${boton}</button>`}</div></form>`);
  d.setAttribute('aria-labelledby', 'dlg-t');
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target.closest('[data-cerrar]')) d.close(); });
  if (guardar) alEnviar($('form', d), async (datos, f) => { await guardar(datos, f); d.close(); });
  else $('form', d).addEventListener('submit', (e) => e.preventDefault());
  d.showModal();
  alAbrir?.(d);
  return d;
}
export const confirmar = (titulo, texto, boton, guardar) => dialogo({ titulo, cuerpo: html`<p>${texto}</p>`, boton, peligro: true, guardar });

/** Delegación de clics: <button data-hacer="borrar" data-id="3"> llama a mapa.borrar(id, boton). */
export function acciones(el, mapa) {
  el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-hacer]');
    if (!b || !mapa[b.dataset.hacer]) return;
    try { await mapa[b.dataset.hacer](b.dataset.id, b); } catch (x) { avisar(x.message, true); }
  });
}

export const LOGO = html`<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="#fff" d="M16 6.2C13.700 4.200 10.900 3 8.500 3.600 4.800 4.500 3.400 8.300 4 12.300c.4 2.700 1.500 4.700 2 7.400.6 3.300.8 9.300 3.700 9.300 3.200 0 2.700-8.300 6.300-8.300s3.100 8.300 6.300 8.300c2.900 0 3.100-6 3.700-9.300.5-2.700 1.600-4.700 2-7.400.6-4-.8-7.800-4.500-8.700C21.100 3 18.300 4.200 16 6.200Z"/><path fill="none" stroke="#eeb1a1" stroke-width="2.200" stroke-linecap="round" d="M11 13.500c2.800 2.600 7.200 2.600 10 0"/></svg>`;
