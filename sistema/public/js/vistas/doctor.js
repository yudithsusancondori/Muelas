import { html, normal, pintar, $, get, api, acciones, avisar, dialogo, estado, opciones, hoy, masDias, fechaLarga, fechaTxt, cercana } from '../ui.js';
import { odontograma, PIEZAS, nombrePieza } from '../dientes.js';

export async function dia(el, p, ctx) {
  const f = p.get('fecha') || hoy();
  const [delDia, siguientes] = await Promise.all([get('/citas', { desde: f, hasta: f }), get('/citas', { desde: masDias(hoy(), 1), hasta: masDias(hoy(), 30) })]);
  const vivas = delDia.filter((c) => c.estado !== 'cancelada');
  const prox = siguientes.filter((c) => ['pendiente', 'confirmada'].includes(c.estado) && c.fecha !== f);
  const fila = (c, botones) => html`<article class="cita"><div class="cuando"><b class="num">${c.inicio}</b>${botones ? `hasta ${c.fin}` : cercana(c.fecha)}</div>
    <div><h3><a href="#ficha?id=${c.paciente_id}">${c.paciente}</a></h3><p>${c.servicio}</p>${c.motivo && html`<p class="suave">Motivo: ${c.motivo}</p>`}${c.notas && html`<p class="indica">${c.notas}</p>`}</div>
    <div class="lado-der">${estado(c.estado)}${botones && c.fecha <= hoy() && html`<div class="fila">
      ${c.estado !== 'atendida' && c.estado !== 'no_asistio' && html`<button class="btn chico" data-hacer="atender" data-id="${c.id}">Atender</button><button class="btn claro chico" data-hacer="falto" data-id="${c.id}">No asistió</button>`}
      ${c.estado === 'atendida' && html`<button class="btn claro chico" data-hacer="atender" data-id="${c.id}">Editar notas</button>`}</div>`}</div></article>`;
  pintar(el, html`<div class="titular"><h1>${f === hoy() ? 'Citas de hoy' : `Citas del ${fechaLarga(f)}`}</h1>
    <div class="fila"><button class="btn claro" data-hacer="mover" data-id="-1" aria-label="Día anterior">‹</button><input type="date" value="${f}" aria-label="Fecha"><button class="btn claro" data-hacer="mover" data-id="1" aria-label="Día siguiente">›</button></div></div>
    <section class="caja">${vivas.length ? vivas.map((c) => fila(c, true)) : html`<div class="vacio"><p>No tienes citas este día.</p></div>`}</section>
    <section class="caja"><h2>Próximas citas</h2>${prox.length ? prox.map((c) => fila(c, false)) : html`<div class="vacio"><p>No hay más citas en los próximos 30 días.</p></div>`}</section>`);
  const ir = (x) => { location.hash = `#dia?fecha=${x}`; };
  $('input[type=date]', el).onchange = (e) => e.target.value && ir(e.target.value);
  acciones(el, {
    mover: (n) => ir(masDias(f, Number(n))),
    falto: async (id) => { await api('PATCH', `/citas/${id}/estado`, { estado: 'no_asistio' }); avisar('Marcada como no asistió'); ctx.recargar(); },
    atender: (id) => {
      const c = vivas.find((x) => x.id === Number(id));
      dialogo({
        titulo: `${c.paciente}, ${c.servicio.toLowerCase()}`, boton: c.estado === 'atendida' ? 'Guardar notas' : 'Guardar y marcar atendida',
        cuerpo: html`<label class="campo"><span>Notas clínicas</span><textarea name="notas" rows="5" maxlength="4000">${c.notas}</textarea><small>Solo las ven los doctores que atienden al paciente.</small></label>
          <label class="campo"><span>Indicaciones para el paciente</span><textarea name="indicaciones" maxlength="2000">${c.indicaciones}</textarea><small>El paciente las verá en su cuenta.</small></label>`,
        guardar: async (d) => {
          await api('PUT', `/citas/${id}/notas`, d);
          if (c.estado !== 'atendida') await api('PATCH', `/citas/${id}/estado`, { estado: 'atendida' });
          avisar('Atención guardada'); ctx.recargar();
        },
      });
    },
  });
}

export async function pacientes(el) {
  const lista = await get('/pacientes');
  const dibujar = (t) => {
    const l = lista.filter((x) => normal(x.nombre, x.apellido, x.documento).includes(t));
    pintar($('#lista', el), l.length ? html`<div class="tabla"><table><thead><tr><th>Paciente</th><th>Teléfono</th><th>Última atención</th><th></th></tr></thead><tbody>${l.map((x) => html`<tr>
      <td><b>${x.nombre} ${x.apellido}</b><span class="suave">${x.documento}</span></td><td>${x.telefono}</td><td>${x.ultima ? fechaTxt(x.ultima, { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin atenciones'}</td>
      <td class="der"><a class="btn claro chico" href="#ficha?id=${x.id}">Abrir ficha</a></td></tr>`)}</tbody></table></div>` : html`<div class="caja vacio"><p>${t ? 'Ningún paciente coincide con la búsqueda.' : 'Aquí aparecerán los pacientes que tengan cita contigo.'}</p></div>`);
  };
  pintar(el, html`<div class="titular"><h1>Mis pacientes</h1><input type="search" placeholder="Buscar por nombre o documento" aria-label="Buscar paciente" style="max-width:320px"></div><div id="lista"></div>`);
  $('input', el).oninput = (e) => dibujar(normal(e.target.value));
  dibujar('');
}

export async function ficha(el, p, ctx) {
  const id = Number(p.get('id'));
  const { paciente: x, historial, piezas } = await get(`/pacientes/${id}/ficha`);
  pintar(el, html`<div class="titular"><div><h1>${x.nombre} ${x.apellido}</h1><p class="suave">${[x.documento && `Documento ${x.documento}`, x.telefono, x.email].filter(Boolean).join(', ')}</p></div><a class="btn claro" href="#pacientes">Volver a pacientes</a></div>
    <div class="partido"><section class="caja"><h2>Odontograma</h2><p class="suave" style="margin-bottom:1rem">Toca un diente para registrar su estado.</p>${odontograma(piezas)}
      ${piezas.some((z) => z.nota) && html`<ul>${piezas.filter((z) => z.nota).map((z) => html`<li><b>${z.pieza}</b> ${PIEZAS[z.estado][0]}: ${z.nota}</li>`)}</ul>`}</section>
    <section class="caja"><h2>Historial</h2>${historial.map((c) => html`<article class="cita"><div class="cuando">${fechaTxt(c.fecha, { day: 'numeric', month: 'short', year: 'numeric' })}</div>
      <div><h3>${c.servicio}</h3><p class="suave">${c.doctor}</p>${c.motivo && html`<p>Motivo: ${c.motivo}</p>`}${c.notas && html`<p class="indica">${c.notas}</p>`}${c.indicaciones && html`<p class="suave">Indicaciones: ${c.indicaciones}</p>`}</div><div class="lado-der">${estado(c.estado)}</div></article>`)}</section></div>`);
  acciones(el, { pieza: (n) => {
    const z = piezas.find((k) => k.pieza === Number(n));
    dialogo({
      titulo: nombrePieza(Number(n)),
      cuerpo: html`<label class="campo"><span>Estado</span><select name="estado">${opciones(Object.entries(PIEZAS).map(([k, [t]]) => [k, t]), z?.estado)}</select></label>
        <label class="campo"><span>Nota (opcional)</span><input name="nota" maxlength="300" value="${z?.nota}"></label>`,
      guardar: async (d) => { await api('PUT', `/pacientes/${id}/piezas/${n}`, d); avisar('Odontograma actualizado'); ctx.recargar(); },
    });
  } });
  el.addEventListener('keydown', (e) => {
    const g = e.target.closest('.pieza');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); g.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
  });
}
