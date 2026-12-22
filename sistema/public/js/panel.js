import { html, pintar, $, get, api, usarMoneda, avisar, LOGO } from './ui.js';
import * as paciente from './vistas/paciente.js';
import * as recepcion from './vistas/recepcion.js';
import * as doctor from './vistas/doctor.js';
import * as admin from './vistas/admin.js';
import { perfil, recordatorios } from './vistas/comunes.js';

const AGENDA = { agenda: ['Agenda', recepcion.agenda], citas: ['Citas', recepcion.citas], pacientes: ['Pacientes', recepcion.pacientes], recordatorios: ['Recordatorios', recordatorios] };
const MENU = {
  paciente: { citas: ['Mis citas', paciente.misCitas], reservar: ['Reservar cita', paciente.reservar] },
  doctor: { dia: ['Mis citas', doctor.dia], pacientes: ['Mis pacientes', doctor.pacientes], recordatorios: ['Recordatorios', recordatorios] },
  secretaria: AGENDA,
  admin: { resumen: ['Resumen', admin.resumen], ...AGENDA, usuarios: ['Usuarios', admin.usuarios], servicios: ['Tratamientos', admin.servicios], pagina: ['Página web', admin.pagina] },
};
const ROL = { paciente: 'Paciente', doctor: 'Doctor', secretaria: 'Recepción', admin: 'Administración' };

const sinServicio = (e) => { pintar($('#panel'), html`<main class="contenido"><p class="error">${e.message}</p><p style="margin-top:1rem"><a class="btn" href="/panel">Reintentar</a></p></main>`); throw e; };
const yo = await get('/yo').catch(sinServicio);
if (!yo) location.replace(`/acceso?volver=${encodeURIComponent(location.hash)}`);
else {
  const ctx = { yo, sitio: await get('/sitio').catch(sinServicio), refrescarAvisos: () => {} };
  usarMoneda(ctx.sitio.config.moneda);
  const rutas = { ...MENU[yo.rol], perfil: ['Mi cuenta', perfil], ...(yo.rol === 'doctor' && { ficha: [null, doctor.ficha] }) };
  const inicio = Object.keys(rutas)[0];

  pintar($('#panel'), html`<aside class="lado"><a class="marca" href="/">${LOGO}${ctx.sitio.config.nombre}</a>
    <nav aria-label="Panel">${Object.entries(rutas).filter(([, r]) => r[0]).map(([k, [t]]) => html`<a href="#${k}" data-ruta="${k}">${t}</a>`)}</nav>
    <div class="quien"><span>${yo.nombre} ${yo.apellido}</span><small>${ROL[yo.rol]}</small><button class="enlace" id="salir">Cerrar sesión</button></div></aside>
    <main class="contenido"><div id="avisos"></div><div id="vista"></div></main>`);
  $('#salir').onclick = async () => { try { await api('POST', '/salir'); location.href = '/'; } catch (e) { avisar(e.message, true); } };

  let turno = 0;
  const ir = async () => {
    const [clave, consulta] = location.hash.slice(1).split('?');
    const nombre = Object.hasOwn(rutas, clave) ? clave : inicio;
    document.querySelectorAll('[data-ruta]').forEach((a) => {
      if (a.dataset.ruta === (nombre === 'ficha' ? 'pacientes' : nombre)) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${rutas[nombre][0] ?? 'Ficha del paciente'} | ${ctx.sitio.config.nombre}`;
    const el = document.createElement('div'); // contenedor nuevo por vista: no se acumulan eventos
    const mio = ++turno;
    try { await rutas[nombre][1](el, new URLSearchParams(consulta), ctx); } catch (e) { pintar(el, html`<p class="error">${e.message}</p>`); }
    if (mio === turno) { $('#vista').replaceChildren(el); scrollTo(0, 0); }
  };
  addEventListener('hashchange', ir);
  ctx.recargar = ir;

  // El doctor recibe los recordatorios que ya vencieron, esté en la pantalla que esté
  if (yo.rol === 'doctor') {
    let vistos = null;
    ctx.refrescarAvisos = async () => {
      const lista = await get('/recordatorios/avisos');
      const enlace = $('[data-ruta=recordatorios]');
      $('.globo', enlace)?.remove();
      if (lista.length) enlace.insertAdjacentHTML('beforeend', `<span class="globo">${lista.length}</span>`);
      pintar($('#avisos'), html`${lista.slice(0, 3).map((r) => html`<div class="recordatorio" role="alert"><div><b>${r.mensaje}</b><br><span class="suave">Recordatorio de ${r.autor ?? 'recepción'}</span></div>
        <button class="btn claro chico" data-visto="${r.id}">Entendido</button></div>`)}`);
      if (vistos) lista.filter((r) => !vistos.has(r.id)).forEach((r) => avisar(`Recordatorio: ${r.mensaje}`));
      vistos = new Set(lista.map((r) => r.id));
    };
    $('#avisos').addEventListener('click', async (e) => {
      const id = e.target.dataset.visto;
      if (!id) return;
      try {
        await api('PATCH', `/recordatorios/${id}/visto`);
        await ctx.refrescarAvisos();
        if (location.hash.startsWith('#recordatorios')) ir();
      } catch (x) { avisar(x.message, true); }
    });
    ctx.refrescarAvisos().catch(() => {});
    setInterval(() => ctx.refrescarAvisos().catch(() => {}), 30000);
  }
  await ir();
}
