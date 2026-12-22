// Prueba el sistema completo contra una base temporal (muelitas_test), nunca contra la real.
process.env.DB_NAME = 'muelitas_test';
process.env.CLAVE_INICIAL = 'clave-de-prueba';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

const pg = (await import('pg')).default;
const { conexion, pool, q } = await import('../server/db.js');
const { preparar } = await import('../server/preparar.js');
const { crearApp } = await import('../server/app.js');
const { hoy, masDias } = await import('../server/util.js');

let srv, base;
const borrar = async () => {
  const c = new pg.Client({ ...conexion, database: 'postgres' });
  await c.connect(); await c.query('DROP DATABASE IF EXISTS muelitas_test'); await c.end();
};
const cliente = () => {
  let cookie = '';
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(`${base}/api${ruta}`, { method: metodo, headers: { 'Content-Type': 'application/json', cookie }, body: cuerpo && JSON.stringify(cuerpo) });
    const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0];
    return { s: r.status, d: await r.json() };
  };
};
const entrar = async (quien) => {
  const c = cliente();
  assert.equal((await c('POST', '/entrar', { email: `${quien}@muelitas.test`, clave: 'clave-de-prueba' })).s, 200);
  return c;
};
let pac, doc, doc2, sec, adm, D, S, dia, horas;

before(async () => {
  await borrar(); await preparar();
  srv = crearApp().listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}`;
  [pac, doc, doc2, sec, adm] = await Promise.all(['paciente', 'doctor', 'doctor2', 'secretaria', 'admin'].map(entrar));
  const sitio = (await cliente()('GET', '/sitio')).d;
  D = sitio.doctores.map((d) => d.id); S = sitio.servicios;
  for (let n = 30; ; n++) { // un día laborable sin citas de ejemplo
    dia = masDias(hoy(), n);
    horas = (await cliente()('GET', `/disponibilidad?doctor_id=${D[0]}&servicio_id=${S[0].id}&fecha=${dia}`)).d;
    if (horas.length > 10) break;
  }
});
after(async () => { srv?.close(); srv?.closeAllConnections(); await pool.end(); await borrar(); });

test('registro, inicio y cierre de sesión', async () => {
  const c = cliente();
  const datos = { nombre: 'Ana', apellido: 'Ruiz', telefono: '999888777', email: 'ana@x.test', clave: 'segura-123', rol: 'admin' };
  assert.equal((await c('POST', '/registro', datos)).s, 201);
  assert.equal((await c('GET', '/yo')).d.rol, 'paciente'); // no se puede registrar como admin
  assert.equal((await cliente()('POST', '/registro', datos)).s, 409);
  assert.equal((await cliente()('POST', '/registro', { ...datos, email: 'b@x.test', clave: 'corta' })).s, 400);
  await c('POST', '/salir'); assert.equal((await c('GET', '/yo')).d, null);
  assert.equal((await c('POST', '/entrar', { email: 'ana@x.test', clave: 'mala' })).s, 401);
});

test('permisos por tipo de usuario', async () => {
  assert.equal((await cliente()('GET', '/citas')).s, 401);
  for (const [c, m, ruta] of [[pac, 'GET', '/admin/usuarios'], [sec, 'GET', '/admin/usuarios'], [doc, 'GET', '/admin/resumen'],
    [pac, 'GET', '/pacientes'], [pac, 'GET', '/recordatorios'], [sec, 'GET', '/pacientes/1/ficha'], [adm, 'GET', '/pacientes/1/ficha'],
    [doc, 'POST', '/citas'], [pac, 'PUT', '/citas/1'], [doc, 'PUT', '/citas/1']]) {
    assert.equal((await c(m, ruta, m === 'GET' ? undefined : {})).s, 403, `${m} ${ruta}`);
  }
});

test('reserva: sin cruces, ni siquiera a la vez', async () => {
  const cita = { doctor_id: D[0], servicio_id: S[0].id, fecha: dia, inicio: horas[0] };
  const jorge = (await sec('GET', '/pacientes?q=Jorge')).d[0].id;
  const rs = await Promise.all([pac('POST', '/citas', cita), sec('POST', '/citas', { ...cita, paciente_id: jorge })]);
  assert.deepEqual(rs.map((r) => r.s).sort(), [201, 409]);
  assert.ok(!(await pac('GET', `/disponibilidad?doctor_id=${D[0]}&servicio_id=${S[0].id}&fecha=${dia}`)).d.includes(horas[0]));
  for (const malo of [{ inicio: '03:00' }, { inicio: '25:00' }, { fecha: '2020-01-01' }, { fecha: '2027-02-31' }, { servicio_id: 'x' }]) {
    assert.ok([400, 409].includes((await pac('POST', '/citas', { ...cita, ...malo })).s), JSON.stringify(malo));
  }
});

test('un paciente no puede tener dos citas a la misma hora', async () => {
  const elena = (await sec('GET', '/pacientes?q=Elena')).d[0].id;
  const cita = { servicio_id: S[0].id, fecha: dia, inicio: horas[8], paciente_id: elena };
  assert.equal((await sec('POST', '/citas', { ...cita, doctor_id: D[0] })).s, 201);
  assert.equal((await sec('POST', '/citas', { ...cita, doctor_id: D[1] })).s, 409);
});

test('recordatorio al doctor: se crea, se mueve con la cita y se borra al cancelar', async () => {
  const jorge = (await sec('GET', '/pacientes?q=Jorge')).d[0].id;
  const r = await sec('POST', '/citas', { doctor_id: D[0], servicio_id: S[0].id, fecha: dia, inicio: horas[4], paciente_id: jorge, recordar_min: 60 });
  assert.equal(r.s, 201);
  const ver = async (c) => (await c('GET', '/recordatorios')).d.find((x) => x.cita_id === r.d.id);
  assert.ok((await ver(doc)).mensaje.includes(horas[4]));
  assert.equal((await sec('PUT', `/citas/${r.d.id}`, { doctor_id: D[1], inicio: horas[5] })).s, 200);
  assert.equal(await ver(doc), undefined);
  assert.ok((await ver(doc2)).mensaje.includes(horas[5]));
  assert.equal((await doc('PATCH', `/citas/${r.d.id}/estado`, { estado: 'atendida' })).s, 404); // ya no es suya
  assert.equal((await pac('PATCH', `/citas/${r.d.id}/estado`, { estado: 'cancelada' })).s, 404); // cita ajena
  assert.equal((await sec('PATCH', `/citas/${r.d.id}/estado`, { estado: 'cancelada' })).s, 200);
  assert.equal(await ver(doc2), undefined);
});

test('aviso vencido llega al doctor y se puede marcar visto', async () => {
  await q(`INSERT INTO recordatorios (doctor_id, mensaje, recordar_en) VALUES ($1, 'Llamar', '2020-01-01')`, [D[1]]);
  const [a] = (await doc2('GET', '/recordatorios/avisos')).d;
  assert.equal(a.mensaje, 'Llamar');
  assert.equal((await doc('PATCH', `/recordatorios/${a.id}/visto`)).s, 404);
  await doc2('PATCH', `/recordatorios/${a.id}/visto`);
  assert.equal((await doc2('GET', '/recordatorios/avisos')).d.length, 0);
});

test('ficha clínica y notas privadas', async () => {
  const camila = (await doc('GET', '/pacientes?q=Camila')).d[0].id;
  assert.equal((await doc('PUT', `/pacientes/${camila}/piezas/21`, { estado: 'corona' })).s, 200);
  assert.equal((await doc('PUT', `/pacientes/${camila}/piezas/19`, { estado: 'corona' })).s, 400);
  assert.equal((await doc('GET', `/pacientes/${camila}/ficha`)).d.piezas.length, 3);
  assert.equal((await doc2('GET', `/pacientes/${camila}/ficha`)).s, 404);
  for (const c of [pac, sec, adm]) assert.ok((await c('GET', '/citas')).d.every((x) => !('notas' in x)));
});

test('días bloqueados', async () => {
  const f = masDias(dia, 7);
  assert.equal((await sec('POST', '/bloqueos', { doctor_id: D[0], fecha: f })).s, 201);
  assert.deepEqual((await pac('GET', `/disponibilidad?doctor_id=${D[0]}&servicio_id=${S[0].id}&fecha=${f}`)).d, []);
});

test('administrador: usuarios, servicios y contenido', async () => {
  const nuevo = { nombre: 'Leo', apellido: 'Paz', email: 'leo@x.test', rol: 'doctor', clave: 'segura-123', especialidad: 'Endodoncia' };
  const { d: { id } } = await adm('POST', '/admin/usuarios', nuevo);
  assert.ok((await pac('GET', `/disponibilidad?doctor_id=${id}&servicio_id=${S[0].id}&fecha=${dia}`)).d.length);
  const leo = cliente(); await leo('POST', '/entrar', { email: 'leo@x.test', clave: 'segura-123' });
  assert.equal((await adm('PUT', `/admin/usuarios/${id}`, { ...nuevo, clave: '', activo: false })).s, 200);
  assert.equal((await leo('GET', '/yo')).d, null); // pierde el acceso al instante
  assert.ok(!(await pac('GET', '/sitio')).d.doctores.some((d) => d.id === id));
  const yo = (await adm('GET', '/yo')).d;
  assert.equal((await adm('PUT', `/admin/usuarios/${yo.id}`, { ...yo, rol: 'paciente' })).s, 400);
  assert.equal((await adm('PUT', '/admin/config', { titulo: 'Nuevo título' })).s, 200);
  assert.equal((await adm('PUT', '/admin/config', { facebook: 'javascript:alert(1)' })).s, 400);
  assert.equal((await pac('GET', '/sitio')).d.config.titulo, 'Nuevo título');
  assert.equal((await adm('POST', '/admin/servicios', { nombre: 'Férula', duracion: 30, precio: 200 })).s, 201);
  assert.equal((await adm('PUT', `/admin/horarios/${D[2]}`, { turnos: [{ dia: 1, inicio: '09:00', fin: '12:00' }, { dia: 1, inicio: '11:00', fin: '13:00' }] })).s, 400);
  assert.equal((await adm('GET', '/admin/resumen')).s, 200);
});
