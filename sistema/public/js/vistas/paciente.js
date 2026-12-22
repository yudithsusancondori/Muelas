import { html, pintar, $, get, api, acciones, avisar, confirmar, estado, dinero, hoy, masDias, fechaTxt, fechaLarga, cercana, iniciales, alEnviar } from '../ui.js';

export async function misCitas(el, _p, ctx) {
  const citas = await get('/citas');
  const ahora = new Date().toTimeString().slice(0, 5);
  const activa = (c) => ['pendiente', 'confirmada', 'en_sala'].includes(c.estado) && (c.fecha > hoy() || (c.fecha === hoy() && c.fin > ahora));
  const proximas = citas.filter(activa), pasadas = citas.filter((c) => !activa(c)).reverse();
  const fila = (c, viva) => html`<article class="cita"><div class="cuando"><b class="num">${c.inicio}</b>${viva ? cercana(c.fecha) : fechaTxt(c.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
    <div><h3>${c.servicio}</h3><p>${c.doctor}</p>${c.motivo && html`<p class="suave">${c.motivo}</p>`}${c.indicaciones && html`<p class="indica"><b>Indicaciones:</b> ${c.indicaciones}</p>`}</div>
    <div class="lado-der">${estado(c.estado)}${viva && c.estado !== 'en_sala' && html`<button class="btn peligro chico" data-hacer="cancelar" data-id="${c.id}">Cancelar</button>`}</div></article>`;
  pintar(el, html`<div class="titular"><h1>Hola, ${ctx.yo.nombre}</h1><a class="btn" href="#reservar">Reservar cita</a></div>
    <section class="caja"><h2>Próximas citas</h2>${proximas.length ? proximas.map((c) => fila(c, true)) : html`<div class="vacio"><p>No tienes citas por venir.</p><a class="btn" href="#reservar">Reservar una cita</a></div>`}</section>
    ${pasadas.length > 0 && html`<section class="caja"><h2>Historial</h2>${pasadas.map((c) => fila(c, false))}</section>`}`);
  acciones(el, { cancelar: (id) => {
    const c = citas.find((x) => x.id === Number(id));
    confirmar('¿Cancelar esta cita?', `${c.servicio} con ${c.doctor}, ${fechaLarga(c.fecha)} a las ${c.inicio}. El horario quedará libre para otra persona.`, 'Cancelar cita',
      async () => { await api('PATCH', `/citas/${id}/estado`, { estado: 'cancelada' }); avisar('Cita cancelada'); ctx.recargar(); });
  } });
}

export async function reservar(el, p, ctx) {
  const { servicios, doctores } = ctx.sitio;
  const valido = (lista, id) => lista.find((x) => x.id === Number(id))?.id;
  const e = { servicio: valido(servicios, p.get('servicio')), doctor: valido(doctores, p.get('doctor')) ?? (doctores.length === 1 ? doctores[0].id : undefined), fecha: null, hora: null };
  const pedida = { fecha: p.get('fecha'), hora: p.get('hora') };
  const radio = (n, v, marcado, cont) => html`<label class="opcion"><input type="radio" name="${n}" value="${v}" ${marcado ? 'checked' : ''} required>${cont}</label>`;
  pintar(el, html`<div class="titular"><h1>Reservar cita</h1></div><form class="reserva"><div>
    <section class="caja"><h2>Tratamiento</h2><fieldset class="opciones" aria-label="Tratamiento">${servicios.map((s) => radio('servicio', s.id, s.id === e.servicio, html`<span><b>${s.nombre}</b><small>${s.duracion} min, desde ${dinero(s.precio)}</small></span>`))}</fieldset></section>
    <section class="caja"><h2>Doctor</h2><fieldset class="opciones" aria-label="Doctor">${doctores.map((d) => radio('doctor', d.id, d.id === e.doctor, html`<span class="avatar" style="--c:${d.color}" aria-hidden="true">${iniciales(`${d.nombre} ${d.apellido}`)}</span><span><b>${d.nombre} ${d.apellido}</b><small>${d.especialidad}</small></span>`))}</fieldset></section>
    <section class="caja"><h2>Fecha y hora</h2><div id="cuando"></div></section></div>
    <aside class="caja resumen"><h2 style="margin:0">Tu cita</h2><dl id="res"></dl>
      <label class="campo"><span>Motivo (opcional)</span><textarea name="motivo" maxlength="500" placeholder="¿Tienes dolor o alguna molestia?"></textarea></label>
      <button class="btn" type="submit" disabled>Reservar cita</button><small class="suave">Recepción la revisará y la verás como confirmada en tu cuenta.</small></aside></form>`);
  const f = $('form', el);

  const resumen = () => {
    const s = servicios.find((x) => x.id === e.servicio), d = doctores.find((x) => x.id === e.doctor);
    pintar($('#res', el), html`<div><dt>Tratamiento</dt><dd>${s ? `${s.nombre}, ${dinero(s.precio)}` : 'Por elegir'}</dd></div><div><dt>Doctor</dt><dd>${d ? `${d.nombre} ${d.apellido}` : 'Por elegir'}</dd></div>
      <div><dt>Fecha y hora</dt><dd>${e.hora ? `${fechaLarga(e.fecha)}, ${e.hora}` : 'Por elegir'}</dd></div>`);
    $('[type=submit]', f).disabled = !(s && d && e.hora);
  };
  let turno = 0;
  const cargarHoras = async () => {
    e.hora = null; resumen();
    const mio = ++turno, zona = $('#horas', el);
    let libres;
    try { libres = await get('/disponibilidad', { servicio_id: e.servicio, doctor_id: e.doctor, fecha: e.fecha }); } catch (x) { return pintar(zona, html`<p class="error">${x.message}</p>`); }
    if (mio !== turno) return;
    if (pedida.fecha === e.fecha && libres.includes(pedida.hora)) e.hora = pedida.hora;
    const grupo = (t, hs) => hs.length > 0 && html`<h3 style="margin:1rem 0 .6rem">${t}</h3><div class="horas">${hs.map((h) => radio('hora', h, h === e.hora, h))}</div>`;
    pintar(zona, libres.length ? html`${grupo('Mañana', libres.filter((h) => h < '12:00'))}${grupo('Tarde', libres.filter((h) => h >= '12:00'))}`
      : html`<p class="suave" style="margin-top:1rem">No quedan horas libres este día. Prueba con otra fecha.</p>`);
    resumen();
  };
  const cargarDias = () => {
    const zona = $('#cuando', el);
    e.fecha = e.hora = null;
    if (!e.servicio || !e.doctor) { pintar(zona, html`<p class="suave">Elige primero el tratamiento y el doctor para ver sus horarios.</p>`); return resumen(); }
    const atiende = new Set(doctores.find((d) => d.id === e.doctor).horarios.map((h) => h.dia));
    const dias = Array.from({ length: 45 }, (_, i) => masDias(hoy(), i)).filter((d) => atiende.has(new Date(`${d}T12:00`).getDay()));
    if (!dias.length) { pintar(zona, html`<p class="suave">Este doctor no tiene horarios publicados. Elige otro o llama a recepción.</p>`); return resumen(); }
    e.fecha = dias.includes(pedida.fecha) ? pedida.fecha : dias[0];
    pintar(zona, html`<div class="dias" role="radiogroup" aria-label="Fecha">${dias.map((d) => radio('fecha', d, d === e.fecha, html`<small>${fechaTxt(d, { weekday: 'short' })}</small><b>${Number(d.slice(8))}</b><small>${fechaTxt(d, { month: 'short' })}</small>`))}</div><div id="horas" aria-live="polite"></div>`);
    return cargarHoras();
  };
  f.addEventListener('change', ({ target: t }) => {
    if (t.name === 'servicio' || t.name === 'doctor') { if (e.fecha) pedida.fecha = e.fecha; if (e.hora) pedida.hora = e.hora; e[t.name] = Number(t.value); cargarDias(); }
    if (t.name === 'fecha') { e.fecha = t.value; cargarHoras(); }
    if (t.name === 'hora') { e.hora = t.value; resumen(); }
  });
  alEnviar(f, async (d) => {
    try { await api('POST', '/citas', { servicio_id: e.servicio, doctor_id: e.doctor, fecha: e.fecha, inicio: e.hora, motivo: d.motivo }); } catch (x) { cargarHoras(); throw x; }
    avisar('Cita reservada. Recepción la confirmará pronto.');
    location.hash = '#citas';
  });
  await cargarDias();
}
