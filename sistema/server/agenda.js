import { q as consulta } from './db.js';
import { aMin, aHora, hoy, momento, masDias, falla } from './util.js';

const PASO = 30;

/** Horas de inicio libres de un doctor en una fecha, para un tratamiento de `duracion` minutos. */
export async function libres({ doctor_id, duracion, fecha, excluir = 0 }, q = consulta) {
  if (fecha < hoy()) return [];
  const dia = new Date(`${fecha}T12:00`).getDay();
  const turnos = await q(
    `SELECT h.inicio, h.fin FROM horarios h JOIN usuarios u ON u.id = h.doctor_id
      WHERE h.doctor_id = $1 AND h.dia = $2 AND u.activo AND u.rol = 'doctor'
        AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE b.doctor_id = $1 AND b.fecha = $3)
      ORDER BY h.inicio`, [doctor_id, dia, fecha]);
  if (!turnos.length) return [];
  const ocupadas = await q(
    `SELECT inicio, fin FROM citas WHERE doctor_id = $1 AND fecha = $2 AND estado <> 'cancelada' AND id <> $3`,
    [doctor_id, fecha, excluir]);
  const ahora = momento();
  const res = [];
  for (const t of turnos) {
    for (let m = aMin(t.inicio); m + duracion <= aMin(t.fin); m += PASO) {
      const cruza = ocupadas.some((o) => m < aMin(o.fin) && m + duracion > aMin(o.inicio));
      if (!cruza && `${fecha} ${aHora(m)}` > ahora) res.push(aHora(m));
    }
  }
  return [...new Set(res)];
}

export async function exigirLibre(datos, q) {
  if (!(await libres(datos, q)).includes(datos.inicio)) {
    falla('Ese horario no está disponible. Elige otra hora.', 409);
  }
}

/** Los siguientes huecos libres del consultorio (para la portada). */
export async function proximos(cantidad = 4) {
  const [servicio] = await consulta('SELECT id, nombre, duracion FROM servicios WHERE activo ORDER BY orden, id LIMIT 1');
  if (!servicio) return { servicio: null, huecos: [] };
  const doctores = await consulta(
    `SELECT id, nombre, apellido FROM usuarios WHERE rol = 'doctor' AND activo ORDER BY id`);
  const huecos = [];
  for (let i = 0; i < 14 && huecos.length < cantidad; i++) {
    const fecha = masDias(hoy(), i);
    const delDia = [];
    for (const d of doctores) {
      const horas = await libres({ doctor_id: d.id, duracion: servicio.duracion, fecha });
      horas.slice(0, 2).forEach((h) => delDia.push({ doctor_id: d.id, doctor: `${d.nombre} ${d.apellido}`, fecha, inicio: h }));
    }
    huecos.push(...delDia.sort((a, b) => a.inicio.localeCompare(b.inicio)));
  }
  return { servicio, huecos: huecos.slice(0, cantidad) };
}
