// Met à jour content/data/lastmod.json : pour chaque page du plan du site, l'empreinte de son contenu et la date
// de son dernier changement réel (voir lib/site/lastmod.mjs). Une page dont le contenu a changé reçoit la date du jour.
//   node scripts/lastmod.mjs          met à jour le fichier (à lancer après une modification de contenu, avant le commit)
//   node scripts/lastmod.mjs --check  vérifie seulement (code de sortie 1 si une date est à mettre à jour)
// Articles : la date est le champ « modif » du fichier .mdx ; si leur texte a changé, le script le signale (à mettre à jour à la main).
import fs from 'node:fs';
import { renderPage, indexablePages, articleSources } from '../lib/site/engine.mjs';
import { LASTMOD_FILE, mainText, articleText, hash, today, readLastmod } from '../lib/site/lastmod.mjs';

const check = process.argv.includes('--check');
const old = readLastmod(), art = articleSources(), now = today();
const pages = {}, changed = [], stale = [];
for (const rel of indexablePages()) {
  const a = art[rel];
  const h = a ? hash(articleText(a.src)) : hash(mainText(renderPage(rel)));
  const prev = old[rel];
  if (a) {
    if (prev && prev.hash !== h && prev.date === a.modif) stale.push(`${rel} : texte modifié, mettez « modif: ${now} » dans ${a.file}`);
    pages[rel] = { date: a.modif, hash: h };
  } else {
    pages[rel] = prev && prev.hash === h ? prev : { date: now, hash: h };
  }
  if (!prev || prev.hash !== h || prev.date !== pages[rel].date) changed.push(rel);
}
const removed = Object.keys(old).filter((r) => !pages[r]);
if (check) {
  const bad = [...changed.map((r) => `${r} : date à mettre à jour (npm run lastmod)`), ...stale, ...removed.map((r) => `${r} : n'est plus dans le plan du site`)];
  console.log(bad.length ? bad.join('\n') : 'lastmod : toutes les dates sont à jour');
  process.exit(bad.length ? 1 : 0);
}
fs.writeFileSync(LASTMOD_FILE, JSON.stringify({ _aide: 'Date du dernier changement réel du contenu de chaque page (plan du site, <lastmod>). Généré par « npm run lastmod » : ne pas modifier à la main.', pages }, null, 1) + '\n');
console.log(`lastmod : ${changed.length} page(s) mise(s) à jour${changed.length ? ' : ' + changed.join(', ') : ''}`);
if (stale.length) { console.log(stale.join('\n')); process.exit(1); }
