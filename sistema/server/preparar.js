import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { conexion, nombreBD, q, uno, tx } from './db.js';
import { cifrar } from './sesion.js';
import { libres } from './agenda.js';
import { hoy, masDias, aMin, aHora } from './util.js';

/** Crea la base y las tablas si faltan; carga datos de ejemplo solo si está vacía. */
export async function preparar() {
  if (!process.env.VERCEL) { // en la nube la base ya existe
    const c = new pg.Client({ ...conexion, database: 'postgres' });
    await c.connect();
    try {
      const { rowCount } = await c.query('SELECT 1 FROM pg_database WHERE datname = $1', [nombreBD]);
      if (!rowCount) await c.query(`CREATE DATABASE ${pg.escapeIdentifier(nombreBD)} ENCODING 'UTF8' TEMPLATE template0`);
    } finally {
      await c.end();
    }
  }
  await q(await readFile(new URL('./esquema.sql', import.meta.url), 'utf8'));
  if (!(await uno('SELECT 1 FROM usuarios LIMIT 1'))) await sembrar();
}

const HORARIO = [1, 2, 3, 4, 5].flatMap((d) => [[d, '09:00', '13:00'], [d, '15:00', '19:00']]).concat([[6, '09:00', '13:00']]);

export async function crearHorarioBase(id, run) {
  for (const h of HORARIO) await run('INSERT INTO horarios (doctor_id, dia, inicio, fin) VALUES ($1,$2,$3,$4)', [id, ...h]);
}

async function sembrar() {
  const hash = await cifrar(process.env.CLAVE_INICIAL || 'cambiame');
  await tx(async (run) => {
    const usuario = async (nombre, apellido, email, rol, documento = null, telefono = null) =>
      (await run(`INSERT INTO usuarios (nombre, apellido, email, rol, documento, telefono, clave_hash)
                  VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [nombre, apellido, email, rol, documento, telefono, hash]))[0].id;

    await usuario('Administración', 'Muelitas', 'admin@muelitas.test', 'admin');
    const sec = await usuario('Rosa', 'Quispe', 'secretaria@muelitas.test', 'secretaria');
    const docs = [];
    for (const [n, a, mail, esp, bio, color] of [
      ['Lucía', 'Paredes', 'doctor@muelitas.test', 'Odontología general y estética', 'Restauraciones, limpieza y diseño de sonrisa. Explica cada paso antes de empezar.', '#1f7a6c'],
      ['Andrés', 'Salas', 'doctor2@muelitas.test', 'Ortodoncia', 'Brackets y alineadores para adolescentes y adultos, con controles mensuales.', '#3a5fa8'],
      ['Mariela', 'Torres', 'doctor3@muelitas.test', 'Odontopediatría', 'Primera visita, sellantes y tratamiento para niños desde el primer diente.', '#b4552f'],
    ]) {
      const id = await usuario(n, a, mail, 'doctor');
      await run('INSERT INTO doctores (usuario_id, especialidad, biografia, color) VALUES ($1,$2,$3,$4)', [id, esp, bio, color]);
      await crearHorarioBase(id, run);
      docs.push(id);
    }
    const pac = [
      await usuario('Camila', 'Rojas', 'paciente@muelitas.test', 'paciente', '70000001', '900 000 001'),
      await usuario('Jorge', 'Mendoza', 'jorge@muelitas.test', 'paciente', '70000002', '900 000 002'),
      await usuario('Elena', 'Vargas', 'elena@muelitas.test', 'paciente', '70000003', '900 000 003'),
    ];

    const serv = [];
    for (const s of [
      ['Consulta y diagnóstico', 'Revisión completa, plan de tratamiento y presupuesto por escrito.', 30, 50],
      ['Limpieza dental', 'Retiro de sarro y placa con ultrasonido, pulido y flúor.', 30, 90],
      ['Curación con resina', 'Tratamos la caries y devolvemos la forma y el color del diente.', 60, 120],
      ['Ortodoncia', 'Evaluación, instalación y control de brackets o alineadores.', 60, 180],
      ['Blanqueamiento', 'Aclarado en consultorio con protección de encías.', 60, 350],
      ['Endodoncia', 'Tratamiento de conducto para salvar un diente dañado.', 90, 380],
      ['Extracción', 'Extracción simple con anestesia local e indicaciones de cuidado.', 60, 130],
      ['Odontopediatría', 'Atención para niños: revisión, sellantes y prevención.', 30, 70],
    ]) serv.push((await run('INSERT INTO servicios (nombre, descripcion, duracion, precio, orden) VALUES ($1,$2,$3,$4,$5) RETURNING *', [...s, serv.length]))[0]);

    for (const [k, v] of Object.entries({
      nombre: 'Muelitas', lema: 'Consultorio dental',
      titulo: 'Tu próxima cita dental, sin llamadas ni esperas',
      intro: 'Elige el tratamiento, el doctor y la hora. Recepción confirma tu cita y tú llegas directo a tu turno.',
      nosotros: 'Somos un consultorio de barrio con atención general, ortodoncia y odontopediatría. Antes de cada tratamiento recibes un diagnóstico claro y un presupuesto por escrito.',
      telefono: '900 000 000', whatsapp: '', correo: 'contacto@muelitas.test',
      direccion: 'Av. Principal 123, segundo piso', horario: 'Lunes a viernes de 9:00 a 13:00 y de 15:00 a 19:00. Sábados de 9:00 a 13:00.',
      moneda: 'S/', facebook: '', instagram: '', aviso: '',
    })) await run('INSERT INTO configuracion VALUES ($1,$2)', [k, v]);

    for (const p of [
      ['¿Cómo sé que mi cita quedó confirmada?', 'Al reservar, tu cita aparece como pendiente. Cuando recepción la revisa pasa a confirmada y lo ves en tu cuenta.'],
      ['¿Puedo cancelar una cita?', 'Sí. Entra a «Mis citas» y cancélala antes de la hora programada; el horario queda libre para otra persona.'],
      ['¿Qué llevo a mi primera visita?', 'Tu documento de identidad, la lista de medicinas que tomas y radiografías recientes si las tienes.'],
      ['¿Atienden a niños?', 'Sí. Recomendamos la primera visita cuando aparece el primer diente o al cumplir un año.'],
    ]) await run('INSERT INTO preguntas (pregunta, respuesta) VALUES ($1,$2)', p);

    const cita = (p, d, s, fecha, inicio, estado, extra = {}) => run(
      `INSERT INTO citas (paciente_id, doctor_id, servicio_id, fecha, inicio, fin, estado, precio, creado_por, motivo, notas, indicaciones)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [p, d, s.id, fecha, inicio, aHora(aMin(inicio) + s.duracion), estado, s.precio, sec, extra.motivo || '', extra.notas || '', extra.indicaciones || '']);

    await cita(pac[0], docs[0], serv[0], masDias(hoy(), -21), '10:00', 'atendida',
      { motivo: 'Molestia al tomar frío', notas: 'Caries oclusal en 36. Se programa resina.', indicaciones: 'Evitar bebidas muy frías hasta la curación.' });
    await cita(pac[1], docs[1], serv[3], masDias(hoy(), -14), '16:00', 'atendida', { indicaciones: 'Control en un mes.' });
    await run(`INSERT INTO odontograma VALUES ($1, 36, 'caries', 'Oclusal'), ($1, 16, 'restaurado', 'Resina antigua')`, [pac[0]]);

    // Citas próximas en horarios que de verdad están libres
    const plan = [[0, 0, 2, 'confirmada'], [1, 0, 1, 'pendiente'], [2, 0, 0, 'pendiente'], [1, 1, 3, 'confirmada'], [2, 2, 7, 'pendiente'], [0, 0, 1, 'pendiente']];
    let primera;
    for (let i = 0; i < plan.length; i++) {
      const [p, d, s, estado] = plan[i];
      for (let n = i === plan.length - 1 ? 7 : 0; n < 20; n++) {
        const f = masDias(hoy(), n);
        const horas = await libres({ doctor_id: docs[d], duracion: serv[s].duracion, fecha: f }, run);
        if (!horas.length) continue;
        const h = horas[Math.min(1, horas.length - 1)];
        const [{ id }] = await cita(pac[p], docs[d], serv[s], f, h, estado);
        primera ??= { id, f, h };
        break;
      }
    }
    if (primera) await run(
      `INSERT INTO recordatorios (doctor_id, cita_id, mensaje, recordar_en, creado_por) VALUES ($1,$2,$3,$4::timestamp - interval '1 hour',$5)`,
      [docs[0], primera.id, 'Revisar la radiografía de la pieza 36 antes de atender a Camila Rojas.', `${primera.f} ${primera.h}`, sec]);
  });
}
