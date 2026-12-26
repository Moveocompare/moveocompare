// Après publication : vérifie sur le site en ligne que chaque ancienne forme d'adresse mène, uniquement par des 301,
// à l'adresse finale https://moveocompare.fr/… (simples lectures, aucune donnée envoyée).
// Sauts attendus : 1 pour changer de domaine ou de protocole (www → domaine principal, http → https),
// 1 pour la forme de l'adresse (.html, « / » final) ; donc 1 saut pour une seule correction, 2 pour les deux.
//   node tools/redirections-prod.mjs
const SITE = 'https://moveocompare.fr';
const pages = ['/villes/demenagement-paris', '/villes/demenagement-marseille', '/outils/calcul-volume-demenagement', '/demenagement/marseille-bordeaux', '/blog/demenagement-paris-guide-complet'];
const hosts = ['https://moveocompare.fr', 'https://www.moveocompare.fr', 'http://moveocompare.fr', 'http://www.moveocompare.fr'];
let ko = 0;
for (const p of pages) for (const h of hosts) for (const suf of ['', '.html', '/', '.html/']) {
  const u = h + p + suf;
  if (u === SITE + p) continue; // adresse finale elle-même
  const chain = [];
  let cur = u, status = 0;
  for (let i = 0; i < 6; i++) {
    const r = await fetch(cur, { redirect: 'manual' });
    status = r.status;
    if (![301, 302, 303, 307, 308].includes(r.status)) break;
    chain.push(r.status);
    cur = new URL(r.headers.get('location'), cur).href;
  }
  const attendu = (h !== SITE ? 1 : 0) + (suf ? 1 : 0);
  const bon = cur === SITE + p && status === 200 && chain.every((c) => c === 301) && chain.length <= attendu;
  if (!bon) ko++;
  console.log(`${bon ? '✓' : '✗'} ${u} → ${chain.join(' → ') || status} → ${cur} (${status})`);
}
console.log(ko ? `\n${ko} adresse(s) avec un saut de trop, un code autre que 301 ou une erreur` : '\nToutes les adresses : 301 uniquement, sans saut inutile');
process.exit(ko ? 1 : 0);
