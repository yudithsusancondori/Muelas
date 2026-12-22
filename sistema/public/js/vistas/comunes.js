import { html, pintar, $, get, api, alEnviar, avisar, acciones, dialogo, opciones, hoy, cercana, masDias } from '../ui.js';

export async function perfil(el, _p, { yo }) {
  pintar(el, html`<div class="titular"><h1>Mi cuenta</h1></div><div class="partido">
    <form class="caja pila" id="datos"><h2>Mis datos</h2><div class="rejilla">
      <label class="campo"><span>Nombre</span><input name="nombre" value="${yo.nombre}" required></label>
      <label class="campo"><span>Apellido</span><input name="apellido" value="${yo.apellido}" required></label>
      <label class="campo"><span>Documento</span><input name="documento" value="${yo.documento}"></label>
      <label class="campo"><span>Teléfono</span><input name="telefono" type="tel" value="${yo.telefono}"></label></div>
      <p class="suave">Correo de acceso: ${yo.email}</p><button class="btn" type="submit">Guardar datos</button></form>
    <form class="caja pila" id="clave"><h2>Cambiar contraseña</h2>
      <label class="campo"><span>Contraseña actual</span><input name="actual" type="password" autocomplete="current-password" required></label>
      <label class="campo"><span>Contraseña nueva</span><input name="nueva" type="password" autocomplete="new-password" minlength="8" required><small>Mínimo 8 caracteres</small></label>
      <button class="btn" type="submit">Cambiar contraseña</button></form></div>`);
  alEnviar($('#datos', el), async (d) => { await api('PUT', '/yo', d); Object.assign(yo, d); $('.quien span').textContent = `${d.nombre} ${d.apellido}`; avisar('Datos guardados'); });
  alEnviar($('#clave', el), async (d, f) => { await api('PUT', '/yo/clave', d); f.reset(); avisar('Contraseña cambiada'); });
}

export async function recordatorios(el, _p, ctx) {
  const esDoctor = ctx.yo.rol === 'doctor';
  const lista = await get('/recordatorios');
  const fila = (r) => html`<tr><td><b>${cercana(r.recordar_en.slice(0, 10))}</b> <span class="num">${r.recordar_en.slice(11)}</span></td>
    <td>${r.mensaje}${!esDoctor && html`<span class="suave">Para ${r.doctor}</span>`}</td>
    <td>${r.visto ? html`<span class="estado">Visto</span>` : r.vencido ? html`<span class="estado pendiente">Sin ver</span>` : html`<span class="estado en_sala">Programado</span>`}</td>
    <td class="der"><div class="fila">${esDoctor && !r.visto && r.vencido && html`<button class="btn claro chico" data-hacer="visto" data-id="${r.id}">Entendido</button>`}
      <button class="btn peligro chico" data-hacer="borrar" data-id="${r.id}">Borrar</button></div></td></tr>`;
  pintar(el, html`<div class="titular"><h1>Recordatorios</h1><button class="btn" data-hacer="nuevo">Nuevo recordatorio</button></div>
    ${lista.length ? html`<div class="tabla"><table><thead><tr><th>Cuándo</th><th>Mensaje</th><th>Estado</th><th></th></tr></thead><tbody>${lista.map(fila)}</tbody></table></div>`
      : html`<div class="caja vacio"><p>${esDoctor ? 'No tienes recordatorios. Recepción puede dejarte avisos y aparecerán aquí a la hora indicada.' : 'Aún no hay recordatorios. Crea uno y el doctor lo verá en su panel a la hora que elijas.'}</p></div>`}`);
  acciones(el, {
    nuevo: () => dialogo({
      titulo: 'Nuevo recordatorio', boton: 'Programar',
      cuerpo: html`${!esDoctor && html`<label class="campo"><span>Doctor</span><select name="doctor_id">${opciones(ctx.sitio.doctores.map((d) => [d.id, `${d.nombre} ${d.apellido}`]))}</select></label>`}
        <label class="campo"><span>Mensaje</span><textarea name="mensaje" maxlength="300" required placeholder="Ej.: llamar al laboratorio por la corona de…"></textarea></label>
        <div class="rejilla"><label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${hoy()}" min="${hoy()}" max="${masDias(hoy(), 365)}" required></label>
        <label class="campo"><span>Hora</span><input type="time" name="hora" required></label></div>`,
      guardar: async (d) => { await api('POST', '/recordatorios', d); avisar('Recordatorio programado'); ctx.recargar(); },
    }),
    visto: async (id) => { await api('PATCH', `/recordatorios/${id}/visto`); ctx.refrescarAvisos(); ctx.recargar(); },
    borrar: (id) => dialogo({
      titulo: '¿Borrar este recordatorio?', cuerpo: html`<p>${lista.find((r) => r.id === Number(id)).mensaje}</p>`, boton: 'Borrar recordatorio', peligro: true,
      guardar: async () => { await api('DELETE', `/recordatorios/${id}`); avisar('Recordatorio borrado'); ctx.refrescarAvisos(); ctx.recargar(); },
    }),
  });
}
