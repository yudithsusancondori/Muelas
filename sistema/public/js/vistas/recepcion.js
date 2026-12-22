import { html, pintar, $, get, api, acciones, avisar, dialogo, confirmar, estado, opciones, ESTADOS, hoy, masDias, fechaLarga, cercana, fechaTxt, aMin, aHora, iniciales } from '../ui.js';

const ACTIVAS = ['pendiente', 'confirmada', 'en_sala'];
const nombreDe = (d) => `${d.nombre} ${d.apellido}`;
const etiqueta = (p) => `${nombreDe(p)}${p.documento ? ` (${p.documento})` : p.telefono ? ` (${p.telefono})` : ''}`;

/** Mantiene el <select> de horas al día con el doctor, tratamiento y fecha elegidos. */
function horasVivas(d, { excluir = 0, preferida, horaActual } = {}) {
  const f = $('form', d), sel = f.elements.inicio;
  let turno = 0;
  const cargar = async () => {
    const mio = ++turno, antes = sel.value || preferida;
    sel.disabled = true;
    let libres = [];
    try {
      if (f.elements.fecha.value) {
        libres = await get('/disponibilidad', { servicio_id: f.elements.servicio_id.value, doctor_id: f.elements.doctor_id.value, fecha: f.elements.fecha.value, excluir });
      }
    } catch (e) { avisar(e.message, true); }
    if (mio !== turno) return;
    // Al editar, la hora original sigue siendo válida aunque ya haya pasado
    const actual = horaActual?.(f);
    if (actual && !libres.includes(actual)) libres.unshift(actual);
    pintar(sel, libres.length ? html`${opciones(libres.map((h) => [h, h]), antes)}` : html`<option value="">Sin horas libres</option>`);
    sel.disabled = false;
  };
  for (const n of ['doctor_id', 'servicio_id', 'fecha']) f.elements[n].addEventListener('change', cargar);
  cargar();
}

const camposCita = (ctx, c = {}) => html`<div class="rejilla">
  <label class="campo"><span>Tratamiento</span><select name="servicio_id">${opciones([...ctx.sitio.servicios.map((s) => [s.id, `${s.nombre} (${s.duracion} min)`]),
    ...(c.servicio_id && !ctx.sitio.servicios.some((s) => s.id === c.servicio_id) ? [[c.servicio_id, c.servicio]] : [])], c.servicio_id)}</select></label>
  <label class="campo"><span>Doctor</span><select name="doctor_id">${opciones(ctx.sitio.doctores.map((d) => [d.id, nombreDe(d)]), c.doctor_id)}</select></label>
  <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${c.fecha ?? hoy()}" min="${c.fecha < hoy() ? c.fecha : hoy()}" max="${masDias(hoy(), 180)}" required></label>
  <label class="campo"><span>Hora</span><select name="inicio" required></select></label>
  <label class="campo todo"><span>Motivo (opcional)</span><input name="motivo" maxlength="500" value="${c.motivo}"></label></div>`;

export async function nuevaCita(ctx, previa = {}) {
  const pacs = await get('/pacientes');
  dialogo({
    titulo: 'Nueva cita', boton: 'Agendar cita',
    cuerpo: html`<label class="campo"><span>Paciente</span><input name="buscar" list="pacs" autocomplete="off" placeholder="Escribe el nombre o documento" required value="${previa.paciente}">
        <datalist id="pacs">${pacs.map((p) => html`<option value="${etiqueta(p)}"></option>`)}</datalist>
        <small>¿Es nuevo? Regístralo primero en la sección Pacientes.</small></label>
      ${camposCita(ctx, previa)}
      <label class="campo"><span>Recordar al doctor</span><select name="recordar_min">${opciones([['', 'Sin recordatorio'], [15, '15 minutos antes'], [60, '1 hora antes'], [1440, '1 día antes']], 60)}</select></label>
      <label class="campo"><span>Mensaje del recordatorio (opcional)</span><input name="recordar_msj" maxlength="300" placeholder="Si lo dejas vacío, se avisa el nombre y la hora"></label>`,
    alAbrir: (d) => {
      horasVivas(d, { preferida: previa.inicio });
      const r = $('[name=recordar_min]', d), m = $('[name=recordar_msj]', d).closest('.campo');
      r.onchange = () => { m.hidden = !r.value; };
    },
    guardar: async (d) => {
      const t = d.buscar.trim();
      const p = pacs.find((x) => etiqueta(x) === t) ?? pacs.find((x) => x.documento && x.documento === t);
      if (!p) throw new Error('Elige un paciente de la lista. Si es nuevo, regístralo en Pacientes.');
      await api('POST', '/citas', { ...d, paciente_id: p.id });
      avisar('Cita agendada'); ctx.recargar();
    },
  });
}

const cambiarEstado = async (ctx, id, e) => {
  await api('PATCH', `/citas/${id}/estado`, { estado: e });
  avisar(`Cita: ${ESTADOS[e].toLowerCase()}`); ctx.recargar();
};

const PASOS = {
  pendiente: ['confirmada', 'en_sala', 'cancelada'], confirmada: ['en_sala', 'no_asistio', 'cancelada'], en_sala: ['atendida', 'cancelada'],
  no_asistio: ['confirmada'], atendida: [], cancelada: [],
};
const VERBO = { confirmada: 'Confirmar', en_sala: 'Ya llegó', atendida: 'Marcar atendida', no_asistio: 'No asistió', cancelada: 'Cancelar cita' };

function verCita(ctx, c) {
  const editable = ACTIVAS.includes(c.estado);
  const pasos = PASOS[c.estado].filter((e) => !(['no_asistio', 'atendida', 'en_sala'].includes(e) && c.fecha > hoy()));
  dialogo({
    titulo: c.paciente, boton: 'Guardar cambios',
    cuerpo: html`<div class="fila">${estado(c.estado)}<span class="suave">${c.telefono}</span></div>
      ${pasos.length > 0 && html`<div class="fila">${pasos.map((e) => html`<button type="button" class="btn chico ${e === 'cancelada' ? 'peligro' : 'claro'}" data-hacer="estado" data-id="${e}">${VERBO[e]}</button>`)}</div>`}
      ${editable ? camposCita(ctx, c) : html`<p>${c.servicio} con ${c.doctor}<br>${fechaLarga(c.fecha)}, de ${c.inicio} a ${c.fin}</p>`}`,
    alAbrir: (d) => {
      if (editable) {
        horasVivas(d, {
          excluir: c.id, preferida: c.inicio,
          horaActual: ({ elements: x }) => x.fecha.value === c.fecha && Number(x.doctor_id.value) === c.doctor_id && Number(x.servicio_id.value) === c.servicio_id && c.inicio,
        });
      }
      acciones(d, { estado: async (e) => {
        if (e !== 'cancelada') { await cambiarEstado(ctx, c.id, e); return d.close(); }
        d.close();
        confirmar('¿Cancelar esta cita?', `${c.paciente}, ${fechaLarga(c.fecha)} a las ${c.inicio}.`, 'Cancelar cita', () => cambiarEstado(ctx, c.id, e));
      } });
    },
    guardar: editable && (async (d) => { await api('PUT', `/citas/${c.id}`, d); avisar('Cita actualizada'); ctx.recargar(); }),
  });
}

/* ---------- Agenda del día por doctor ---------- */
const ALTO = 1.5; // px por minuto, igual que --min en el CSS
export async function agenda(el, p, ctx) {
  const f = p.get('fecha') || hoy();
  const [todas, bloqueos] = await Promise.all([get('/citas', { desde: f, hasta: f }), get('/bloqueos')]);
  const lista = todas.filter((c) => c.estado !== 'cancelada');
  const dia = new Date(`${f}T12:00`).getDay();
  const docs = ctx.sitio.doctores.map((d) => ({ ...d, bloqueo: bloqueos.find((b) => b.doctor_id === d.id && b.fecha === f), turnos: d.horarios.filter((h) => h.dia === dia) }));
  const limites = [...docs.flatMap((d) => d.turnos), ...lista];
  const ini = Math.floor(Math.min(540, ...limites.map((x) => aMin(x.inicio))) / 60) * 60;
  const fin = Math.ceil(Math.max(1080, ...limites.map((x) => aMin(x.fin))) / 60) * 60;
  const y = (h) => (aMin(h) - ini) * ALTO;
  const ahora = new Date().getHours() * 60 + new Date().getMinutes();
  const nota = (d) => (d.bloqueo ? `No atiende${d.bloqueo.motivo ? `: ${d.bloqueo.motivo}` : ''}` : d.turnos.length ? d.especialidad : 'No atiende este día');
  const ficha = (c, d) => html`<button class="ficha ${c.estado}" draggable="${ACTIVAS.includes(c.estado)}" data-cita="${c.id}"
    style="--c:${d.color};top:${y(c.inicio) + 1}px;height:${y(c.fin) - y(c.inicio) - 3}px" aria-label="${c.inicio} ${c.paciente}, ${c.servicio}, ${ESTADOS[c.estado]}">
    <b>${c.inicio} ${c.paciente}</b>${aMin(c.fin) - aMin(c.inicio) > 30 ? html`${c.servicio}<br>${ESTADOS[c.estado]}` : c.servicio}</button>`;

  pintar(el, html`<div class="titular"><h1>${f === hoy() ? 'Agenda de hoy' : `Agenda del ${fechaLarga(f)}`}</h1><div class="fila">
      <button class="btn claro" data-hacer="mover" data-id="-1" aria-label="Día anterior">‹</button><input type="date" value="${f}" aria-label="Fecha"><button class="btn claro" data-hacer="mover" data-id="1" aria-label="Día siguiente">›</button>
      <button class="btn claro" data-hacer="bloqueos">Días sin atención</button><button class="btn" data-hacer="nueva">Nueva cita</button></div></div>
    ${docs.length ? html`<div class="tablero" style="--n:${docs.length}"><div class="cab"><div></div>
        ${docs.map((d) => html`<div><span class="avatar" style="--c:${d.color}" aria-hidden="true">${iniciales(nombreDe(d))}</span><span>${nombreDe(d)}<small>${nota(d)}</small></span></div>`)}</div>
      <div class="cuerpo" style="height:${(fin - ini) * ALTO}px"><div class="marcas num">${Array.from({ length: (fin - ini) / 60 }, (_, i) => html`<span style="top:${i * 60 * ALTO}px">${aHora(ini + i * 60)}</span>`)}</div>
        ${docs.map((d) => html`<div class="columna" data-doctor="${d.id}">
          ${!d.bloqueo && d.turnos.map((t) => html`<div class="turno" style="top:${y(t.inicio)}px;height:${y(t.fin) - y(t.inicio)}px"></div>`)}
          ${f === hoy() && ahora > ini && ahora < fin && html`<div class="linea-ahora" style="top:${(ahora - ini) * ALTO}px"></div>`}
          ${lista.filter((c) => c.doctor_id === d.id).map((c) => ficha(c, d))}</div>`)}</div></div>
      <p class="suave" style="margin-top:.8rem">Arrastra una cita para cambiarla de hora o de doctor. Toca un espacio libre para agendar. El borde punteado indica que falta confirmar.</p>`
    : html`<div class="caja vacio"><p>Aún no hay doctores activos. El administrador puede agregarlos en Usuarios.</p></div>`}`);

  const ir = (x) => { location.hash = `#agenda?fecha=${x}`; };
  $('input[type=date]', el).onchange = (e) => e.target.value && ir(e.target.value);
  acciones(el, { mover: (n) => ir(masDias(f, Number(n))), nueva: () => nuevaCita(ctx, { fecha: f < hoy() ? hoy() : f }), bloqueos: () => diasSinAtencion(ctx) });

  // Minuto de la columna bajo el puntero, llevado a bloques de 30
  const minutoEn = (col, clientY) => ini + (clientY - col.getBoundingClientRect().top) / ALTO;
  const enRango = (m) => aHora(Math.min(fin - 30, Math.max(ini, m)));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cita]'), col = e.target.closest('.columna');
    if (b) verCita(ctx, lista.find((c) => c.id === Number(b.dataset.cita)));
    else if (col && f >= hoy()) {
      nuevaCita(ctx, { fecha: f, doctor_id: Number(col.dataset.doctor), inicio: enRango(Math.floor(minutoEn(col, e.clientY) / 30) * 30) }).catch((x) => avisar(x.message, true));
    }
  });
  let arrastre = null;
  el.addEventListener('dragstart', (e) => {
    const b = e.target.closest?.('[data-cita]');
    if (!b) return;
    arrastre = { id: Number(b.dataset.cita), agarre: (e.clientY - b.getBoundingClientRect().top) / ALTO };
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.cita);
  });
  el.addEventListener('dragover', (e) => {
    const col = e.target.closest('.columna');
    el.querySelectorAll('.sobre').forEach((x) => x !== col && x.classList.remove('sobre'));
    if (col && arrastre) { e.preventDefault(); col.classList.add('sobre'); }
  });
  el.addEventListener('dragend', () => { arrastre = null; el.querySelectorAll('.sobre').forEach((x) => x.classList.remove('sobre')); });
  el.addEventListener('drop', async (e) => {
    const col = e.target.closest('.columna');
    if (!col || !arrastre) return;
    e.preventDefault();
    const c = lista.find((x) => x.id === arrastre.id), doctor_id = Number(col.dataset.doctor);
    const inicio = enRango(Math.round((minutoEn(col, e.clientY) - arrastre.agarre) / 30) * 30);
    if (inicio === c.inicio && doctor_id === c.doctor_id) return;
    try { await api('PUT', `/citas/${c.id}`, { inicio, doctor_id }); avisar(`${c.paciente} pasó a las ${inicio}`); } catch (x) { avisar(x.message, true); }
    ctx.recargar();
  });
}

async function diasSinAtencion(ctx) {
  const lista = await get('/bloqueos');
  dialogo({
    titulo: 'Días sin atención', boton: 'Bloquear día',
    cuerpo: html`${lista.length > 0 && html`<div>${lista.map((b) => html`<div class="fila" style="justify-content:space-between;padding:.4rem 0"><span><b>${fechaTxt(b.fecha)}</b> ${b.doctor}${b.motivo && `, ${b.motivo}`}</span>
        <button type="button" class="btn claro chico" data-hacer="quitar" data-id="${b.id}">Quitar</button></div>`)}</div>`}
      <div class="rejilla"><label class="campo"><span>Doctor</span><select name="doctor_id">${opciones(ctx.sitio.doctores.map((d) => [d.id, nombreDe(d)]))}</select></label>
      <label class="campo"><span>Fecha</span><input type="date" name="fecha" min="${hoy()}" required></label>
      <label class="campo todo"><span>Motivo (opcional)</span><input name="motivo" maxlength="200" placeholder="Vacaciones, feriado, congreso"></label></div>`,
    alAbrir: (d) => acciones(d, { quitar: async (id) => { await api('DELETE', `/bloqueos/${id}`); d.close(); avisar('El doctor vuelve a atender ese día'); ctx.recargar(); } }),
    guardar: async (x) => {
      const { citas: n } = await api('POST', '/bloqueos', x);
      avisar(n ? `Día bloqueado, pero ya había ${n} cita(s) ese día. Reprográmalas.` : 'Día bloqueado', n > 0);
      ctx.recargar();
    },
  });
}

/* ---------- Lista de citas, ordenable ---------- */
let filtros = { desde: hoy(), hasta: masDias(hoy(), 30), estado: '', doctor_id: '', q: '' };
let orden = { por: 'fecha', sube: true };
export async function citas(el, p, ctx) {
  if (p.get('estado')) filtros = { ...filtros, estado: p.get('estado') };
  pintar(el, html`<div class="titular"><h1>Citas</h1><button class="btn" data-hacer="nueva">Nueva cita</button></div>
    <form class="fila" style="margin-bottom:1rem"><input type="search" name="q" placeholder="Buscar paciente" aria-label="Buscar paciente" value="${filtros.q}">
      <input type="date" name="desde" aria-label="Desde" value="${filtros.desde}"><input type="date" name="hasta" aria-label="Hasta" value="${filtros.hasta}">
      <select name="doctor_id" aria-label="Doctor"><option value="">Todos los doctores</option>${opciones(ctx.sitio.doctores.map((d) => [d.id, nombreDe(d)]), filtros.doctor_id)}</select>
      <select name="estado" aria-label="Estado"><option value="">Todos los estados</option>${opciones(Object.entries(ESTADOS), filtros.estado)}</select></form><div id="lista"></div>`);
  let lista = [];
  const cols = { fecha: 'Fecha', paciente: 'Paciente', servicio: 'Tratamiento', doctor: 'Doctor', estado: 'Estado' };
  const llave = (c) => (orden.por === 'fecha' ? '' : orden.por === 'estado' ? String(Object.keys(ESTADOS).indexOf(c.estado)) : c[orden.por]);
  const cuando = (c) => `${c.fecha}${c.inicio}`;
  const dibujar = () => {
    const l = [...lista].sort((a, b) => (llave(a).localeCompare(llave(b), 'es') || cuando(a).localeCompare(cuando(b))) * (orden.sube ? 1 : -1));
    pintar($('#lista', el), l.length ? html`<div class="tabla"><table><thead><tr>${Object.entries(cols).map(([k, t]) => html`<th aria-sort="${orden.por === k ? (orden.sube ? 'ascending' : 'descending') : 'none'}"><button data-hacer="ordenar" data-id="${k}">${t}</button></th>`)}<th></th></tr></thead>
      <tbody>${l.map((c) => html`<tr><td><b>${cercana(c.fecha)}</b> <span class="num">${c.inicio}</span></td><td>${c.paciente}<span class="suave">${c.telefono}</span></td><td>${c.servicio}</td><td>${c.doctor}</td><td>${estado(c.estado)}</td>
        <td class="der"><div class="fila">${c.estado === 'pendiente' && html`<button class="btn chico" data-hacer="confirmar" data-id="${c.id}">Confirmar</button>`}<button class="btn claro chico" data-hacer="abrir" data-id="${c.id}">Abrir</button></div></td></tr>`)}</tbody></table></div>`
      : html`<div class="caja vacio"><p>No hay citas con estos filtros. Prueba con otras fechas o estados.</p></div>`);
  };
  let turno = 0;
  const cargar = async () => { const mio = ++turno; const r = await get('/citas', filtros); if (mio === turno) { lista = r; dibujar(); } };
  const f = $('form', el);
  f.addEventListener('submit', (e) => e.preventDefault());
  f.addEventListener('input', () => { filtros = Object.fromEntries(new FormData(f)); cargar().catch((x) => avisar(x.message, true)); });
  const local = { ...ctx, recargar: cargar }; // conserva filtros y posición al guardar
  acciones(el, {
    nueva: () => nuevaCita(local),
    ordenar: (k) => { orden = { por: k, sube: orden.por === k ? !orden.sube : true }; dibujar(); },
    confirmar: async (id) => { await api('PATCH', `/citas/${id}/estado`, { estado: 'confirmada' }); avisar('Cita confirmada'); await cargar(); },
    abrir: (id) => verCita(local, lista.find((c) => c.id === Number(id))),
  });
  await cargar();
}

export async function pacientes(el, _p, ctx) {
  pintar(el, html`<div class="titular"><h1>Pacientes</h1><div class="fila"><input type="search" placeholder="Nombre o documento" aria-label="Buscar paciente"><button class="btn" data-hacer="nuevo">Registrar paciente</button></div></div><div id="lista"></div>`);
  let lista = [], turno = 0;
  const cargar = async (q = '') => {
    const mio = ++turno, r = await get('/pacientes', { q });
    if (mio !== turno) return;
    lista = r;
    pintar($('#lista', el), lista.length ? html`<div class="tabla"><table><thead><tr><th>Paciente</th><th>Contacto</th><th>Citas</th><th>Última atención</th><th></th></tr></thead><tbody>${lista.map((x) => html`<tr>
      <td><b>${nombreDe(x)}</b><span class="suave">${x.documento}</span></td><td>${x.telefono}<span class="suave">${x.email}</span></td><td class="num">${x.citas}</td>
      <td>${x.ultima ? fechaTxt(x.ultima, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin atenciones'}</td>
      <td class="der"><button class="btn claro chico" data-hacer="agendar" data-id="${x.id}">Agendar</button></td></tr>`)}</tbody></table></div>` : html`<div class="caja vacio"><p>No se encontraron pacientes.</p></div>`);
  };
  $('input', el).oninput = (e) => cargar(e.target.value).catch((x) => avisar(x.message, true));
  acciones(el, {
    agendar: (id) => nuevaCita(ctx, { paciente: etiqueta(lista.find((x) => x.id === Number(id))) }),
    nuevo: () => dialogo({
      titulo: 'Registrar paciente', boton: 'Registrar',
      cuerpo: html`<div class="rejilla"><label class="campo"><span>Nombre</span><input name="nombre" required></label><label class="campo"><span>Apellido</span><input name="apellido" required></label>
        <label class="campo"><span>Teléfono</span><input name="telefono" type="tel" required></label><label class="campo"><span>Documento (opcional)</span><input name="documento"></label>
        <label class="campo todo"><span>Correo (opcional)</span><input name="email" type="email"></label></div><p class="suave">Sirve para quienes llaman o llegan sin cuenta. No crea una contraseña.</p>`,
      guardar: async (d) => { await api('POST', '/pacientes', d); avisar('Paciente registrado'); await cargar(); },
    }),
  });
  await cargar();
}
