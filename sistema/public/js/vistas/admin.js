import { html, normal, pintar, $, get, api, acciones, avisar, dialogo, confirmar, opciones, estado, dinero, usarMoneda, hoy, alEnviar, DIAS } from '../ui.js';

const ROLES = [['paciente', 'Paciente'], ['doctor', 'Doctor'], ['secretaria', 'Secretaria'], ['admin', 'Administrador']];
const refrescar = async (ctx) => { ctx.sitio = await get('/sitio'); usarMoneda(ctx.sitio.config.moneda); ctx.recargar(); };

export async function resumen(el) {
  const [r, citas] = await Promise.all([get('/admin/resumen'), get('/citas', { desde: hoy(), hasta: hoy() })]);
  const vivas = citas.filter((c) => c.estado !== 'cancelada');
  pintar(el, html`<div class="titular"><h1>Resumen</h1><a class="btn claro" href="/">Ver página web</a></div>
    <div class="cifras num"><div><b>${r.hoy}</b>Citas de hoy</div><div><b>${r.por_confirmar}</b><a href="#citas?estado=pendiente">Por confirmar</a></div><div><b>${r.pacientes}</b>Pacientes</div>
      <div><b>${dinero(r.ingresos_mes)}</b>Atendido este mes</div><div><b>${r.inasistencias_mes}</b>Inasistencias este mes</div></div>
    <section class="caja"><h2>Citas de hoy</h2>${vivas.length ? vivas.map((c) => html`<article class="cita"><div class="cuando"><b class="num">${c.inicio}</b></div><div><h3>${c.paciente}</h3><p class="suave">${c.servicio} con ${c.doctor}</p></div><div class="lado-der">${estado(c.estado)}</div></article>`)
      : html`<div class="vacio"><p>No hay citas para hoy.</p><a class="btn claro" href="#agenda">Abrir la agenda</a></div>`}</section>`);
}

export async function usuarios(el, _p, ctx) {
  const lista = await get('/admin/usuarios');
  let q = '', rol = '';
  const dibujar = () => {
    const l = lista.filter((u) => (!rol || u.rol === rol) && normal(u.nombre, u.apellido, u.email, u.documento).includes(q));
    pintar($('#lista', el), l.length ? html`<div class="tabla"><table><thead><tr><th>Nombre</th><th>Contacto</th><th>Tipo</th><th>Acceso</th><th></th></tr></thead><tbody>${l.map((u) => html`<tr>
      <td><b>${u.nombre} ${u.apellido}</b>${u.rol === 'doctor' && html`<span class="suave">${u.especialidad}</span>`}</td>
      <td>${u.email}<span class="suave">${u.telefono}</span></td><td>${Object.fromEntries(ROLES)[u.rol]}</td>
      <td>${u.activo ? html`<span class="estado confirmada">Activo</span>` : html`<span class="estado cancelada">Desactivado</span>`}</td>
      <td class="der"><div class="fila">${u.rol === 'doctor' && html`<button class="btn claro chico" data-hacer="horario" data-id="${u.id}">Horario</button>`}<button class="btn claro chico" data-hacer="editar" data-id="${u.id}">Editar</button></div></td></tr>`)}</tbody></table></div>`
      : html`<div class="caja vacio"><p>Ningún usuario coincide con la búsqueda.</p></div>`);
  };
  pintar(el, html`<div class="titular"><h1>Usuarios</h1><div class="fila"><input type="search" placeholder="Buscar" aria-label="Buscar usuario">
    <select aria-label="Tipo"><option value="">Todos</option>${opciones(ROLES)}</select><button class="btn" data-hacer="nuevo">Agregar usuario</button></div></div><div id="lista"></div>`);
  $('input', el).oninput = (e) => { q = normal(e.target.value); dibujar(); };
  $('select', el).onchange = (e) => { rol = e.target.value; dibujar(); };

  const editar = (u = { rol: 'paciente', activo: true }) => dialogo({
    titulo: u.id ? `Editar a ${u.nombre}` : 'Agregar usuario',
    cuerpo: html`<label class="campo"><span>Tipo de usuario</span><select name="rol">${opciones(ROLES, u.rol)}</select></label><div class="rejilla">
      <label class="campo"><span>Nombre</span><input name="nombre" value="${u.nombre}" required></label><label class="campo"><span>Apellido</span><input name="apellido" value="${u.apellido}" required></label>
      <label class="campo"><span>Correo</span><input name="email" type="email" value="${u.email}"></label><label class="campo"><span>Teléfono</span><input name="telefono" type="tel" value="${u.telefono}"></label>
      <label class="campo"><span>Documento</span><input name="documento" value="${u.documento}"></label>
      <label class="campo"><span>${u.id ? 'Contraseña nueva' : 'Contraseña'}</span><input name="clave" type="password" autocomplete="new-password" minlength="8"><small>${u.id ? 'Déjala vacía para no cambiarla' : 'Mínimo 8 caracteres'}</small></label></div>
      <div id="doc" class="rejilla"><label class="campo"><span>Especialidad</span><input name="especialidad" value="${u.especialidad}"></label><label class="campo"><span>Colegiatura</span><input name="colegiatura" value="${u.colegiatura}"></label>
      <label class="campo todo"><span>Presentación para la página web</span><textarea name="biografia" maxlength="500">${u.biografia}</textarea></label><label class="campo"><span>Color en la agenda</span><input type="color" name="color" value="${u.color ?? '#1f7a6c'}"></label></div>
      ${u.id !== ctx.yo.id && html`<label class="casilla"><input type="checkbox" name="activo" ${u.activo ? 'checked' : ''}> Puede entrar al sistema</label>`}`,
    alAbrir: (d) => { const s = $('[name=rol]', d), ver = () => { $('#doc', d).hidden = s.value !== 'doctor'; }; s.onchange = ver; ver(); },
    guardar: async (d) => { await api(u.id ? 'PUT' : 'POST', `/admin/usuarios${u.id ? `/${u.id}` : ''}`, d); avisar('Usuario guardado'); await refrescar(ctx); },
  });

  const horario = async (id) => {
    const u = lista.find((x) => x.id === Number(id));
    const doc = (await get('/sitio')).doctores.find((d) => d.id === u.id);
    if (!doc) throw new Error('Activa primero al doctor para editar su horario');
    const caja = (d, k, t) => html`<input type="time" step="1800" name="${d}-${k}-inicio" value="${t?.inicio}" aria-label="${DIAS[d]}, turno ${k + 1}, entrada"><span>a</span>
      <input type="time" step="1800" name="${d}-${k}-fin" value="${t?.fin}" aria-label="${DIAS[d]}, turno ${k + 1}, salida">`;
    dialogo({
      titulo: `Horario de ${u.nombre} ${u.apellido}`, boton: 'Guardar horario',
      cuerpo: html`<p class="suave">Hasta dos turnos por día. Deja vacío lo que no atienda.</p>${[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const t = doc.horarios.filter((h) => h.dia === d);
        return html`<div><b>${DIAS[d]}</b><div class="fila">${caja(d, 0, t[0])}</div><div class="fila" style="margin-top:.4rem">${caja(d, 1, t[1])}</div></div>`;
      })}`,
      guardar: async (x) => {
        const turnos = [];
        for (let d = 0; d < 7; d++) {
          for (const k of [0, 1]) {
            const [inicio, fin] = [x[`${d}-${k}-inicio`], x[`${d}-${k}-fin`]];
            if (inicio && fin) turnos.push({ dia: d, inicio, fin });
            else if (inicio || fin) throw new Error(`${DIAS[d]}: falta la hora de ${inicio ? 'salida' : 'entrada'}`);
          }
        }
        await api('PUT', `/admin/horarios/${u.id}`, { turnos }); avisar('Horario guardado'); await refrescar(ctx);
      },
    });
  };
  acciones(el, { nuevo: () => editar(), editar: (id) => editar(lista.find((u) => u.id === Number(id))), horario });
  dibujar();
}

export async function servicios(el, _p, ctx) {
  const lista = await get('/admin/servicios');
  pintar(el, html`<div class="titular"><h1>Tratamientos</h1><button class="btn" data-hacer="nuevo">Agregar tratamiento</button></div>
    <div class="tabla"><table><thead><tr><th>Tratamiento</th><th>Duración</th><th>Precio</th><th>En la web</th><th></th></tr></thead><tbody>
    ${lista.map((s) => html`<tr><td><b>${s.nombre}</b><span class="suave">${s.descripcion}</span></td><td class="num">${s.duracion} min</td><td class="num">${dinero(s.precio)}</td>
      <td>${s.activo ? html`<span class="estado confirmada">Visible</span>` : html`<span class="estado">Oculto</span>`}</td><td class="der"><button class="btn claro chico" data-hacer="editar" data-id="${s.id}">Editar</button></td></tr>`)}</tbody></table></div>`);
  const duraciones = (s) => [...new Set([15, 30, 45, 60, 90, 120, 180, 240, s.duracion])].sort((a, b) => a - b).map((n) => [n, `${n} minutos`]);
  const editar = (s = { duracion: 30, activo: true, orden: lista.length }) => dialogo({
    titulo: s.id ? `Editar ${s.nombre}` : 'Agregar tratamiento',
    cuerpo: html`<label class="campo"><span>Nombre</span><input name="nombre" value="${s.nombre}" required maxlength="80"></label>
      <label class="campo"><span>Descripción</span><textarea name="descripcion" maxlength="400">${s.descripcion}</textarea></label>
      <div class="rejilla"><label class="campo"><span>Duración</span><select name="duracion">${opciones(duraciones(s), s.duracion)}</select></label>
      <label class="campo"><span>Precio</span><input name="precio" type="number" min="0" step="0.01" value="${s.precio}" required></label>
      <label class="campo"><span>Posición en la lista</span><input name="orden" type="number" min="0" value="${s.orden}"></label></div>
      <label class="casilla"><input type="checkbox" name="activo" ${s.activo ? 'checked' : ''}> Mostrar en la web y permitir reservas</label>`,
    guardar: async (d) => { await api(s.id ? 'PUT' : 'POST', `/admin/servicios${s.id ? `/${s.id}` : ''}`, d); avisar('Tratamiento guardado'); await refrescar(ctx); },
  });
  acciones(el, { nuevo: () => editar(), editar: (id) => editar(lista.find((s) => s.id === Number(id))) });
}

export async function pagina(el, _p, ctx) {
  ctx.sitio = await get('/sitio');
  const c = ctx.sitio.config;
  const campo = (k, t, { largo, tipo = 'text', ayuda } = {}) => html`<label class="campo ${largo ? 'todo' : ''}"><span>${t}</span>
    ${largo ? html`<textarea name="${k}" maxlength="1000">${c[k]}</textarea>` : html`<input name="${k}" type="${tipo}" maxlength="1000" value="${c[k]}">`}${ayuda && html`<small>${ayuda}</small>`}</label>`;
  const grupo = (tabla, titulo, agregar, a, b, vacio) => html`<section class="caja"><div class="titular" style="margin-bottom:.5rem"><h2 style="font-size:1.25rem">${titulo}</h2><button class="btn claro chico" data-hacer="editar" data-tabla="${tabla}">${agregar}</button></div>
    ${ctx.sitio[tabla].length ? ctx.sitio[tabla].map((x) => html`<article class="cita" style="grid-template-columns:1fr auto"><div><h3>${x[a]}</h3><p class="suave">${x[b]}</p></div><div class="fila">
      <button class="btn claro chico" data-hacer="editar" data-tabla="${tabla}" data-id="${x.id}">Editar</button><button class="btn peligro chico" data-hacer="borrar" data-tabla="${tabla}" data-id="${x.id}">Borrar</button></div></article>`) : html`<p class="suave">${vacio}</p>`}</section>`;
  pintar(el, html`<div class="titular"><h1>Página web</h1><a class="btn claro" href="/">Ver página web</a></div>
    <form class="caja pila"><h2>Textos y contacto</h2><div class="rejilla">${campo('nombre', 'Nombre del consultorio')}${campo('lema', 'Descripción corta')}
      ${campo('aviso', 'Aviso superior', { largo: true, ayuda: 'Aparece arriba de toda la página. Déjalo vacío para ocultarlo.' })}
      ${campo('titulo', 'Título de la portada', { largo: true })}${campo('intro', 'Texto de la portada', { largo: true })}${campo('nosotros', 'Sobre el equipo', { largo: true })}
      ${campo('telefono', 'Teléfono')}${campo('whatsapp', 'WhatsApp', { ayuda: 'Con código de país. Ej.: 51 900 000 000' })}${campo('correo', 'Correo', { tipo: 'email' })}${campo('direccion', 'Dirección')}
      ${campo('horario', 'Horario de atención', { largo: true })}${campo('facebook', 'Facebook', { tipo: 'url' })}${campo('instagram', 'Instagram', { tipo: 'url' })}${campo('moneda', 'Símbolo de moneda')}</div>
      <button class="btn" type="submit">Guardar cambios</button></form>
    ${grupo('preguntas', 'Preguntas frecuentes', 'Agregar pregunta', 'pregunta', 'respuesta', 'Aún no hay preguntas.')}
    ${grupo('testimonios', 'Testimonios', 'Agregar testimonio', 'autor', 'texto', 'Agrega opiniones reales de tus pacientes, con su permiso. Mientras no haya ninguna, la sección no aparece en la web.')}`);
  alEnviar($('form', el), async (d) => { await api('PUT', '/admin/config', d); avisar('Página actualizada'); await refrescar(ctx); });
  const fila = (id, t) => ctx.sitio[t].find((x) => x.id === Number(id));
  acciones(el, {
    editar: (id, { dataset: { tabla: t } }) => {
      const x = id ? fila(id, t) : {};
      const [a, b, ta, tb] = t === 'preguntas' ? ['pregunta', 'respuesta', 'Pregunta', 'Respuesta'] : ['autor', 'texto', 'Nombre del paciente', 'Opinión'];
      dialogo({
        titulo: `${id ? 'Editar' : 'Agregar'} ${t === 'preguntas' ? 'pregunta' : 'testimonio'}`,
        cuerpo: html`<label class="campo"><span>${ta}</span><input name="${a}" maxlength="200" value="${x[a]}" required></label><label class="campo"><span>${tb}</span><textarea name="${b}" maxlength="1000" required>${x[b]}</textarea></label>`,
        guardar: async (d) => { await api(id ? 'PUT' : 'POST', `/admin/${t}${id ? `/${id}` : ''}`, d); avisar('Guardado'); ctx.recargar(); },
      });
    },
    borrar: (id, { dataset: { tabla: t } }) => {
      const x = fila(id, t);
      confirmar('¿Borrar de la página?', x.pregunta ?? `Testimonio de ${x.autor}`, 'Borrar', async () => { await api('DELETE', `/admin/${t}/${id}`); avisar('Borrado'); ctx.recargar(); });
    },
  });
}
