// Texte commun entre pages (contenu dupliqué) : empreintes de 5 mots consécutifs (« shingles »).
// Pour chaque paire de pages : part commune = empreintes communes ÷ empreintes de la plus petite des deux pages
// (la mesure la plus sévère : « quelle part de cette page se retrouve dans l'autre »).
// Texte mesuré : le contenu propre de la page (<main>), sans les blocs identiques sur tout le site
// (bandeau des partenaires, formulaire, outils gratuits, sommaire, encart téléphone de la FAQ, bandeau final « Votre prix »).
//   node tools/doublons.mjs            → tableaux trajets et villes
//   node tools/doublons.mjs --json     → résultat brut (utilisé par les tests)
//   node tools/doublons.mjs --ecrire   → met à jour content/data/trajets-noindex.json : tout trajet dont au moins
//                                         une paire atteint 35 % passe en noindex (et sort du plan du site)
import fs from 'node:fs';
import { renderPage, indexablePages } from '../lib/site/engine.mjs';
import { TRAJETS, VILLES, cityRel } from '../lib/site/seo.mjs';

export const SEUIL = 0.35;
const ENT = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', rsquo: '’', laquo: '«', raquo: '»', eacute: 'é' };

/** Texte propre d'une page (minuscules, mots). */
export function texte(html) {
  let m = html.slice(html.indexOf('<main'), html.indexOf('</main>'));
  m = m.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<section class="trust"[\s\S]*?<\/section>/g, ' ')
    .replace(/<section class="ctaband"[\s\S]*?<\/section>/g, ' ')
    .replace(/<div class="toolcards">[\s\S]*?<\/a><\/div>/g, ' ')
    .replace(/<(nav|details) class="toc[\s\S]*?<\/\1>/g, ' ')
    .replace(/<div class="faqx__call">[\s\S]*?<\/div>/g, ' ')
    .replace(/<div class="lead-mount"[\s\S]*?<\/div>/g, ' ')
    .replace(/<div class="pricecard[\s\S]*?<\/div>\s*<\/div>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#\d+|[a-z]+);/g, (x, e) => (e[0] === '#' ? String.fromCharCode(+e.slice(1)) : ENT[e] ?? ' '));
  return m.toLowerCase().replace(/[\u00a0\u202f]/g, ' ').match(/[\p{L}\p{N}€%]+(?:['’][\p{L}]+)?/gu) || [];
}
export function empreintes(mots, n = 5) {
  const s = new Set();
  for (let i = 0; i + n <= mots.length; i++) s.add(mots.slice(i, i + n).join(' '));
  return s;
}
export function commun(a, b) {
  let c = 0;
  const [p, g] = a.size <= b.size ? [a, b] : [b, a];
  for (const x of p) if (g.has(x)) c++;
  return p.size ? c / p.size : 0;
}
/** Toutes les paires d'un groupe de pages : [{ a, b, part }], triées de la plus forte à la plus faible. */
export function paires(rels) {
  const E = new Map(rels.map((r) => [r, empreintes(texte(renderPage(r)))]));
  const out = [];
  for (let i = 0; i < rels.length; i++) for (let j = i + 1; j < rels.length; j++) out.push({ a: rels[i], b: rels[j], part: commun(E.get(rels[i]), E.get(rels[j])) });
  return out.sort((x, y) => y.part - x.part);
}
/** Pour chaque page : sa paire la plus proche. */
export function pires(rels, ps = paires(rels)) {
  return rels.map((r) => {
    const m = ps.filter((x) => x.a === r || x.b === r).sort((x, y) => y.part - x.part)[0];
    return { rel: r, part: m ? m.part : 0, avec: m ? (m.a === r ? m.b : m.a) : null };
  }).sort((x, y) => y.part - x.part);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const indexees = new Set(indexablePages());
  const trajets = TRAJETS.map((t) => t.rel), villes = VILLES.map(cityRel);
  const pt = paires(trajets), pv = paires(villes);
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ trajets: pt, villes: pv })); process.exit(0); }
  if (process.argv.includes('--ecrire')) {
    const slug = (r) => r.replace(/^demenagement\//, '').replace(/\.html$/, '');
    const liste = pires(trajets, pt).filter((w) => w.part >= SEUIL).map((w) => ({ trajet: slug(w.rel), texte_commun: Math.round(w.part * 100), avec: slug(w.avec) }))
      .sort((x, y) => x.trajet.localeCompare(y.trajet));
    fs.writeFileSync('content/data/trajets-noindex.json', JSON.stringify({
      _lisez_moi: 'Trajets en noindex (hors plan du site) : leur texte est commun à 35 % ou plus avec un autre trajet (empreintes de 5 mots). Fichier écrit par « node tools/doublons.mjs --ecrire » ; un trajet enrichi en sort à la prochaine écriture.',
      seuil: SEUIL, trajets: liste }, null, 2) + '\n');
    console.log(`content/data/trajets-noindex.json : ${liste.length} trajet(s) en noindex`);
  }
  const nom = (r) => r.replace(/^demenagement\//, '').replace(/^villes\/demenagement-/, '').replace(/\.html$/, '');
  const pc = (x) => `${Math.round(x * 100)} %`;
  const moy = (ps) => ps.reduce((s, x) => s + x.part, 0) / (ps.length || 1);
  for (const [titre, ps, rels] of [['Trajets', pt, trajets], ['Villes', pv, villes]]) {
    console.log(`\n${titre} : ${rels.length} pages, ${ps.length} paires · moyenne ${pc(moy(ps))} · max ${pc(ps[0].part)} · paires ≥ 35 % : ${ps.filter((x) => x.part >= SEUIL).length}`);
    console.log('Page | paire la plus proche | texte commun | indexée');
    for (const w of pires(rels, ps)) console.log(`${nom(w.rel)} | ${nom(w.avec)} | ${pc(w.part)} | ${indexees.has(w.rel) ? 'oui' : 'non (noindex)'}`);
  }
  if (process.argv.includes('--paires')) for (const x of pt) console.log(`${nom(x.a)} ↔ ${nom(x.b)} : ${pc(x.part)}`);
}
