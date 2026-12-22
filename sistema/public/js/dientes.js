import { html } from './ui.js';

// Ancho relativo de cada pieza, del incisivo central (1) a la muela del juicio (8)
const ANCHOS = [34, 28, 32, 32, 32, 45, 44, 38];
const FONDOS = [24, 24, 32, 38, 40, 46, 46, 40];

/** Coloca 16 dientes sobre media elipse, repartidos según su ancho real. */
export function arcada({ cx, cy, rx, ry, superior = true, separa = 3 }) {
  const lados = superior ? [1, 2] : [4, 3];
  const orden = [8, 7, 6, 5, 4, 3, 2, 1].map((n) => [lados[0] * 10 + n, n]).concat([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [lados[1] * 10 + n, n]));
  const pto = (t) => [cx - rx * Math.cos(t), cy + (superior ? -1 : 1) * ry * Math.sin(t)];
  const N = 600, largo = [0];
  for (let i = 1; i <= N; i++) {
    const [a, b] = [pto((Math.PI * (i - 1)) / N), pto((Math.PI * i) / N)];
    largo.push(largo[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = ANCHOS.reduce((a, b) => a + b) * 2;
  const esc = largo[N] / total;
  let s = 0;
  return orden.map(([pieza, n]) => {
    const w = ANCHOS[n - 1] * esc, meta = s + w / 2;
    s += w;
    const i = Math.max(1, largo.findIndex((l) => l >= meta));
    const [a, b] = [pto((Math.PI * (i - 1)) / N), pto((Math.PI * i) / N)];
    return { pieza, n, x: b[0], y: b[1], ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, w: w - separa, d: FONDOS[n - 1] * Math.min(esc, 1.25) };
  });
}

const surco = (p) => (p.n >= 6 ? `M${-p.w * .24} 0H${p.w * .24}M0 ${-p.d * .22}V${p.d * .22}` : p.n >= 4 ? `M${-p.w * .2} 0H${p.w * .2}` : '');
export const forma = (p, relleno = '#fff', linea = '#c7d5d3', extra = '') => html`<rect class="cuerpo" x="${-p.w / 2}" y="${-p.d / 2}" width="${p.w}" height="${p.d}"
  rx="${Math.min(p.w, p.d) * (p.n >= 4 ? .34 : .42)}" fill="${relleno}" stroke="${linea}" stroke-width="1.5" ${extra}/><path d="${surco(p)}" stroke="${linea}" stroke-width="2" stroke-linecap="round" fill="none"/>`;

export const PIEZAS = {
  sano: ['Sano', '#ffffff'], caries: ['Caries', '#d9694f'], restaurado: ['Restaurado', '#7fa3dc'],
  corona: ['Corona', '#e3b94e'], endodoncia: ['Endodoncia', '#a98bc9'], ausente: ['Ausente', '#e6eaea'],
};
const TIPO = ['', 'incisivo central', 'incisivo lateral', 'canino', 'primer premolar', 'segundo premolar', 'primer molar', 'segundo molar', 'tercer molar'];
export const nombrePieza = (n) => `Pieza ${n}, ${TIPO[n % 10]}`;

export function odontograma(piezas) {
  const de = Object.fromEntries(piezas.map((p) => [p.pieza, p]));
  const dibujar = (g, superior) => arcada({ ...g, superior }).map((p) => {
    const e = de[p.pieza]?.estado ?? 'sano';
    const k = 1 - 44 / Math.hypot(p.x - g.cx, p.y - g.cy);
    return html`<g class="pieza" role="button" tabindex="0" data-hacer="pieza" data-id="${p.pieza}" aria-label="${nombrePieza(p.pieza)}: ${PIEZAS[e][0]}">
      <g transform="translate(${p.x} ${p.y}) rotate(${p.ang})">${forma(p, PIEZAS[e][1], '#8aa09f', e === 'ausente' ? html`stroke-dasharray="5 4"` : '')}</g>
      <text x="${g.cx + (p.x - g.cx) * k}" y="${g.cy + (p.y - g.cy) * k}">${p.pieza}</text></g>`;
  });
  return html`<svg class="odonto" viewBox="0 0 560 720" role="group" aria-label="Odontograma">
    ${dibujar({ cx: 280, cy: 335, rx: 215, ry: 295 }, true)}${dibujar({ cx: 280, cy: 385, rx: 215, ry: 295 }, false)}</svg>
    <div class="leyenda">${Object.values(PIEZAS).map(([t, c]) => html`<span><i style="background:${c}"></i>${t}</span>`)}</div>`;
}
