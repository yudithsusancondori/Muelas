// Fallas encontradas en la auditoría: cada prueba evita que vuelvan. Usa su propia base temporal.
process.env.DB_NAME = 'muelitas_test_auditoria';
process.env.CLAVE_INICIAL = 'clave-de-prueba';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

const pg = (await import('pg')).default;
const { conexion, pool, q } = await import('../server/db.js');
const { preparar } = await import('../server/preparar.js');
const { crearApp } = await import('../server/app.js');
const { hoy, masDias } = await import('../server/util.js');

let srv, base;
const maestro = async (sql) => {
  const c = new pg.Client({ ...conexion, database: 'postgres' });
  await c.connect(); try { return await c.query(sql); } finally { await c.end(); }
};
const cliente = () => {
  let cookie = '';
  return async (metodo, ruta, cuerpo) => {
    const r = await fetch(`${base}/api${ruta}`, { method: metodo, headers: { 'Content-Type': 'application/json', cookie }, body: cuerpo && JSON.stringify(cuerpo) });
    const s = r.headers.get('set-cookie'); if (s) cookie = s.split(';')[0];
    return { s: r.status, d: await r.json() };
  };
};
const entrar = async (quien) => { const c = cliente(); assert.equal((await c('POST', '/entrar', { email: `${quien}@muelitas.test`, clave: 'clave-de-prueba' })).s, 200); return c; };
let pac, doc, doc3, sec, adm, D, S, dia, horas, elena;
const libres = async (d, f = dia) => (await sec('GET', `/disponibilidad?doctor_id=${d}&servicio_id=${S[0].id}&fecha=${f}`)).d;
const agendar = async (d, h, p = elena, f = dia) => {
  const r = await sec('POST', '/citas', { doctor_id: d, servicio_id: S[0].id, fecha: f, inicio: h, paciente_id: p, recordar_min: 60 });
  assert.equal(r.s, 201, JSON.stringify(r.d)); return r.d.id;
};
const estado = (c, id, e) => c('PATCH', `/citas/${id}/estado`, { estado: e }).then((r) => r.s);

before(async () => {
  await maestro('DROP DATABASE IF EXISTS muelitas_test_auditoria'); await preparar();
  srv = crearApp().listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  base = `http://127.0.0.1:${srv.address().port}`;
  [pac, doc, doc3, sec, adm] = await Promise.all(['paciente', 'doctor', 'doctor3', 'secretaria', 'admin'].map(entrar));
  const sitio = (await sec('GET', '/sitio')).d;
  D = sitio.doctores.map((d) => d.id); S = sitio.servicios;
  for (let n = 40; ; n++) { dia = masDias(hoy(), n); horas = await libres(D[0]); if (horas.length > 10) break; }
  elena = (await sec('GET', '/pacientes?q=Elena')).d[0].id;
});
after(async () => { srv?.close(); srv?.closeAllConnections(); await pool.end(); await maestro('DROP DATABASE IF EXISTS muelitas_test_auditoria'); });

test('mover una cita no deja al paciente con dos citas a la misma hora', async () => {
  await agendar(D[0], horas[0]);
  const b = await agendar(D[1], horas[2]);
  assert.equal((await sec('PUT', `/citas/${b}`, { inicio: horas[0] })).s, 409);
  assert.equal((await sec('PUT', `/citas/${b}`, { inicio: horas[3] })).s, 200);
});

test('una cita cerrada no vuelve a abrirse', async () => {
  const id = await agendar(D[0], horas[4]);
  assert.equal(await estado(sec, id, 'cancelada'), 200);
  assert.equal(await estado(sec, id, 'confirmada'), 400);
  assert.equal(await estado(sec, id, 'pendiente'), 400);
});

test('al atender, el recordatorio de esa cita deja de avisar', async () => {
  const id = await agendar(D[0], horas[5]);
  await q('UPDATE citas SET fecha = $1 WHERE id = $2', [masDias(hoy(), -1), id]);
  await q(`UPDATE recordatorios SET recordar_en = '2020-01-01' WHERE cita_id = $1`, [id]);
  assert.equal(await estado(doc, id, 'atendida'), 200);
  assert.ok(!(await doc('GET', '/recordatorios/avisos')).d.some((r) => r.cita_id === id));
});

test('no se puede desactivar ni cambiar de tipo a un doctor con citas por atender', async () => {
  await agendar(D[1], horas[8]);
  const u = (await adm('GET', '/admin/usuarios')).d.find((x) => x.id === D[1]);
  assert.equal((await adm('PUT', `/admin/usuarios/${u.id}`, { ...u, activo: false })).s, 409);
  assert.equal((await adm('PUT', `/admin/usuarios/${u.id}`, { ...u, rol: 'secretaria' })).s, 409);
  assert.equal((await adm('PUT', `/admin/usuarios/${u.id}`, u)).s, 200);
});

test('una reserva cancelada no da acceso a la ficha clínica', async () => {
  const { id } = await sec('POST', '/pacientes', { nombre: 'Nora', apellido: 'Díaz', telefono: '999111222' }).then((r) => r.d);
  const c = await agendar(D[2], horas[6], id);
  assert.equal((await doc3('GET', `/pacientes/${id}/ficha`)).s, 200);
  await estado(sec, c, 'cancelada');
  assert.equal((await doc3('GET', `/pacientes/${id}/ficha`)).s, 404);
  assert.ok(!(await doc3('GET', '/pacientes')).d.some((p) => p.id === id));
});

test('buscar sin tildes encuentra nombres con tilde', async () => {
  assert.ok((await sec('GET', '/pacientes?q=diaz')).d.some((p) => p.apellido === 'Díaz'));
  assert.equal((await sec('GET', '/citas?q=diaz')).d.length, 1);
});

test('datos raros reciben un error claro, nunca un 500', async () => {
  for (const [m, r, b] of [['GET', '/citas?desde=0000-01-01'], ['GET', '/disponibilidad?doctor_id=1&servicio_id=1&fecha=0000-01-01'], ['GET', '/citas?desde=2026-01-01&desde=2026-01-02'],
    ['GET', '/citas?q[]=a'], ['POST', '/recordatorios', { doctor_id: D[0], fecha: '9999-12-31', hora: '10:00', mensaje: 'x\u0000y' }], ['PUT', '/citas/99999999999', {}], ['POST', '/citas', [1]]]) {
    const { s } = await sec(m, r, b); assert.ok(s < 500, `${m} ${r} dio ${s}`);
  }
  assert.equal((await adm('PUT', '/admin/preguntas/999999', { pregunta: 'a', respuesta: 'b' })).s, 404);
});

test('muchos intentos a la vez también se frenan', async () => {
  const rs = await Promise.all(Array.from({ length: 14 }, () => cliente()('POST', '/entrar', { email: 'jorge@muelitas.test', clave: 'mala' })));
  assert.ok(rs.filter((r) => r.s === 429).length >= 6, rs.map((r) => r.s).join());
});

test('si PostgreSQL corta las conexiones, el sistema sigue vivo', async () => {
  await maestro(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = 'muelitas_test_auditoria'`);
  await new Promise((r) => setTimeout(r, 200));
  assert.equal((await cliente()('GET', '/sitio')).s, 200);
});
