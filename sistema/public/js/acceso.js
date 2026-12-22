import { html, pintar, $, get, api, alEnviar, LOGO } from './ui.js';

// Solo se vuelve a una ruta del propio panel
const volver = new URLSearchParams(location.search).get('volver') ?? '';
const destino = /^#[a-z-]+(\?[\w=&:%-]*)?$/.test(volver) ? `/panel${volver}` : '/panel';
const campo = (n, t, a = {}) => html`<label class="campo"><span>${t}</span><input name="${n}" type="${a.tipo ?? 'text'}" autocomplete="${a.auto ?? 'on'}" ${a.min ? html`minlength="${a.min}"` : ''} ${a.opcional ? '' : 'required'}>${a.ayuda && html`<small>${a.ayuda}</small>`}</label>`;

function mostrar(registro) {
  document.title = registro ? 'Crear cuenta | Muelitas' : 'Iniciar sesión | Muelitas';
  const f = document.createElement('form');
  pintar(f, registro ? html`<h1>Crea tu cuenta</h1>
    <div class="rejilla">${campo('nombre', 'Nombre', { auto: 'given-name' })}${campo('apellido', 'Apellido', { auto: 'family-name' })}
      ${campo('documento', 'Documento (opcional)', { opcional: true, auto: 'off' })}${campo('telefono', 'Teléfono', { tipo: 'tel', auto: 'tel' })}</div>
    ${campo('email', 'Correo', { tipo: 'email', auto: 'email' })}${campo('clave', 'Contraseña', { tipo: 'password', auto: 'new-password', min: 8, ayuda: 'Mínimo 8 caracteres' })}
    <button class="btn" type="submit">Crear cuenta</button><p>¿Ya tienes cuenta? <button type="button" class="enlace">Inicia sesión</button></p>`
    : html`<h1>Inicia sesión</h1>${campo('email', 'Correo', { tipo: 'email', auto: 'username' })}${campo('clave', 'Contraseña', { tipo: 'password', auto: 'current-password' })}
    <button class="btn" type="submit">Entrar</button><p>¿Primera vez aquí? <button type="button" class="enlace">Crea tu cuenta</button></p>`);
  $('.enlace', f).onclick = () => mostrar(!registro);
  alEnviar(f, async (d) => { await api('POST', registro ? '/registro' : '/entrar', d); location.href = destino; });
  $('main').replaceChildren(f);
  $('input', f).focus();
}
pintar($('aside'), html`<a class="marca" href="/">${LOGO}<span>Muelitas</span></a><p>Tus citas dentales, en un solo lugar</p>`);
if (await get('/yo').catch(() => null)) location.replace(destino); else mostrar(location.hash === '#registro');
get('/sitio').then(({ config }) => { $('aside .marca span').textContent = config.nombre; }).catch(() => {});
