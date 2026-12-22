import { html, pintar, $, get, dinero, usarMoneda, cercana, iniciales, LOGO } from './ui.js';

const reservar = (p) => `/panel#reservar?${new URLSearchParams(p)}`;
// La foto de cada tratamiento se elige por su nombre; si es nuevo y no coincide, va la general
const FOTOS = [[/niñ|pediatr/i, 'ninos'], [/consulta|diagn|revisi/i, 'consulta'], [/limpieza|profilaxis/i, 'limpieza'], [/curaci|resina|caries/i, 'curacion'],
  [/ortodon|bracket|alinead/i, 'ortodoncia'], [/blanque|est[eé]tic|carilla/i, 'blanqueamiento'], [/endodon|conducto|radiogr/i, 'endodoncia'], [/extrac|cirug|implante/i, 'extraccion']];
const foto = (nombre) => `/img/t-${FOTOS.find(([r]) => r.test(nombre))?.[1] ?? 'general'}.webp`;
const soloDigitos = (t) => t.replace(/\D/g, '');

async function iniciar() {
  const [{ config: c, servicios, doctores, preguntas, testimonios }, yo] = await Promise.all([get('/sitio'), get('/yo')]);
  usarMoneda(c.moneda);
  document.title = `${c.nombre} | ${c.lema}`;
  pintar($('#sitio'), html`
  ${c.aviso && html`<div class="aviso">${c.aviso}</div>`}
  <header class="cabecera"><div class="ancho">
    <a class="marca" href="/">${LOGO}${c.nombre}</a>
    <nav aria-label="Secciones"><a href="#tratamientos">Tratamientos</a><a href="#equipo">Doctores</a><a href="#preguntas">Preguntas</a><a href="#contacto">Contacto</a></nav>
    <a class="btn" href="${yo ? '/panel' : '/acceso'}">${yo ? `Hola, ${yo.nombre}` : 'Iniciar sesión'}</a>
  </div></header>
  <main>
  <section class="portada"><img class="fondo" src="/img/portada.webp" alt=""><div class="ancho">
    <h1>${c.titulo}</h1><p class="intro">${c.intro}</p>
    <div class="acciones"><a class="btn coral" href="/panel#reservar">Reservar una cita</a><a class="btn vidrio" href="#tratamientos">Ver tratamientos</a></div>
  </div></section>
  <div class="ancho"><section class="huecos" id="huecos" aria-label="Próximos horarios libres"></section></div>

  <section class="seccion" id="tratamientos"><div class="ancho">
    <div class="encabezado"><h2>Tratamientos y precios</h2><p>Son precios de referencia. El doctor te da el presupuesto final por escrito después de revisarte.</p></div>
    <div class="tratamientos">${servicios.map((s) => html`<a class="tratamiento" href="${reservar({ servicio: s.id })}"><img src="${foto(s.nombre)}" alt="" loading="lazy">
      <div><h3>${s.nombre}</h3><p>${s.descripcion}</p><p class="dato num"><b>${dinero(s.precio)}</b><span>${s.duracion} min</span></p></div></a>`)}</div>
  </div></section>

  <section class="seccion proceso"><div class="ancho"><h2>Así funciona tu reserva</h2>
    <ol class="pasos"><li><h3>Crea tu cuenta</h3><p>Con tu correo y teléfono. La usas para ver y cancelar tus citas.</p></li>
      <li><h3>Elige doctor y hora</h3><p>Solo ves horarios que están realmente libres.</p></li>
      <li><h3>Recibe la confirmación</h3><p>Recepción revisa la cita y el estado cambia en tu cuenta.</p></li></ol>
  </div></section>

  ${doctores.length > 0 && html`<section class="equipo" id="equipo"><div class="equipo-foto"><img src="/img/equipo.webp" alt="" loading="lazy"></div>
    <div class="equipo-texto"><h2>Quién te atiende</h2><p>${c.nosotros}</p>
    ${doctores.map((d) => html`<article class="doctor"><span class="avatar" style="--c:${d.color}" aria-hidden="true">${iniciales(`${d.nombre} ${d.apellido}`)}</span>
      <div><h3>${d.nombre} ${d.apellido}</h3><p class="esp">${d.especialidad}</p><p>${d.biografia}</p>${d.colegiatura && html`<p>Colegiatura ${d.colegiatura}</p>`}
      <a href="${reservar({ doctor: d.id })}">Ver horarios de ${d.nombre}</a></div></article>`)}</div></section>`}

  ${testimonios.length > 0 && html`<section class="seccion tinte"><div class="ancho"><h2>Lo que dicen los pacientes</h2>
    <div class="voces">${testimonios.map((t) => html`<blockquote><p>${t.texto}</p><cite>${t.autor}</cite></blockquote>`)}</div></div></section>`}

  <section class="seccion ${testimonios.length ? '' : 'tinte'}" id="preguntas"><div class="ancho dos"><div><h2>Preguntas frecuentes</h2></div>
    <div class="faq">${preguntas.map((p) => html`<details><summary>${p.pregunta}</summary><p>${p.respuesta}</p></details>`)}</div></div></section>

  <section class="cierre"><img class="fondo" src="/img/cierre.webp" alt="" loading="lazy"><div class="ancho"><h2>¿Hace cuánto no te revisas los dientes?</h2>
    <p>Una revisión a tiempo evita tratamientos más largos. Elige tu hora ahora mismo.</p><a class="btn coral" href="/panel#reservar">Reservar una cita</a></div></section>
  </main>
  <footer class="pie-sitio" id="contacto"><div class="ancho"><div class="cols">
    <div><a class="marca" href="/">${LOGO}${c.nombre}</a><p style="margin-top:1rem">${c.lema}</p></div>
    <div><h2>Dónde y cuándo</h2><p>${c.direccion}</p><p>${c.horario}</p></div>
    <div><h2>Contacto</h2>${c.telefono && html`<p><a href="tel:${soloDigitos(c.telefono)}">${c.telefono}</a></p>`}
      ${c.whatsapp && html`<p><a href="https://wa.me/${soloDigitos(c.whatsapp)}">WhatsApp</a></p>`}${c.correo && html`<p><a href="mailto:${c.correo}">${c.correo}</a></p>`}
      ${c.facebook && html`<p><a href="${c.facebook}">Facebook</a></p>`}${c.instagram && html`<p><a href="${c.instagram}">Instagram</a></p>`}</div>
  </div><p class="fin">© ${new Date().getFullYear()} ${c.nombre}</p></div></footer>`);
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();

  // La cabecera es transparente sobre la foto y se vuelve sólida al bajar
  const cab = $('.cabecera'), alBajar = () => cab.classList.toggle('solida', scrollY > 40);
  addEventListener('scroll', alBajar, { passive: true }); alBajar();

  const { servicio, huecos } = await get('/proximos');
  pintar($('#huecos'), huecos.length ? html`<h2>Próximos horarios libres</h2>${huecos.slice(0, 3).map((h) => html`
    <a class="hueco" href="${reservar({ servicio: servicio.id, doctor: h.doctor_id, fecha: h.fecha, hora: h.inicio })}"><b class="num">${h.inicio}</b><span>${cercana(h.fecha)}<br>${h.doctor}</span></a>`)}`
    : html`<h2>Llámanos para agendar</h2>`);
}
iniciar().catch((e) => pintar($('#sitio'), html`<p class="vacio">${e.message}</p>`));
