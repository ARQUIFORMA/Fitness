// Sella la versión publicada: `node _tools/release.mjs` antes de subir cambios.
// La marca sale del contenido de los ficheros de la app; si cambia algo, los móviles verán «Actualizar».
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const CACHE = /const CACHE = '[^']*';/;

export function stamp() {
  const sw = read('sw.js');
  const shell = [.../const SHELL = \[([\s\S]*?)\];/.exec(sw)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const hash = createHash('sha256').update(sw.replace(CACHE, ''));
  for (const path of shell) if (path !== './' && path !== 'js/version.js') hash.update(path).update(readFileSync(new URL(path, root)));
  return hash.digest('hex').slice(0, 10);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = stamp();
  writeFileSync(new URL('js/version.js', root), `// Lo escribe _tools/release.mjs.\nexport const VERSION = '${version}';\n`);
  writeFileSync(new URL('version.json', root), `${JSON.stringify({ version })}\n`);
  writeFileSync(new URL('sw.js', root), read('sw.js').replace(CACHE, `const CACHE = 'fitness-${version}';`));
  console.log(version);
}
