// Revisa que todo el código esté bien escrito. Uso: npm run revisar:backend | revisar:frontend
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const carpetas = { backend: 'server', frontend: 'public/js' };
const parte = process.argv[2];
let malos = 0, total = 0;
for (const f of readdirSync(carpetas[parte], { recursive: true }).filter((x) => x.endsWith('.js'))) {
  total++;
  const r = spawnSync(process.execPath, ['--check', `${carpetas[parte]}/${f}`], { encoding: 'utf8' });
  if (r.status) { malos++; console.error(`ERROR en ${f}\n${r.stderr}`); }
}
console.log(malos ? `${parte}: ${malos} archivo(s) con errores` : `${parte}: ${total} archivos revisados, todo correcto`);
process.exit(malos ? 1 : 0);
