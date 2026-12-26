// Le moteur de prix porté en TypeScript (lib/tarifs.ts) et sa version navigateur (public/js/tarifs.js)
// donnent exactement les mêmes résultats que l'ancien js/tarifs.js (tests/fixtures/tarifs-ancien.js).
// Utilisation : node tests/tarifs.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import { MC_PRICING as TS } from '../lib/tarifs.ts';

const load = (file) => { const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(file, 'utf8'), ctx); return ctx.window.MC_PRICING; };
const OLD = load(new URL('./fixtures/tarifs-ancien.js', import.meta.url));
const WEB = load(new URL('../public/js/tarifs.js', import.meta.url));

let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const lieu = () => {
  const r = rnd();
  if (r < 0.05) return null;
  if (r < 0.1) return { lat: 41.9 + rnd(), lon: 8.7 + rnd() * 0.6, cp: pick(['20000', '20200', '']) }; // Corse
  if (r < 0.13) return { lat: 16 + rnd(), lon: -61 + rnd(), cp: '97100' }; // outre-mer
  return { lat: 42.5 + rnd() * 8.5, lon: -4.5 + rnd() * 12.5, cp: String(Math.floor(rnd() * 95000) + 1000).padStart(5, '0'), citycode: pick(['69123', '75056', '13055', undefined]) };
};
const cas = [];
for (let i = 0; i < 5000; i++) {
  const type = pick(['studio', 't2', 't3', 't4', 'maison', undefined]);
  const p = { dep: lieu(), arr: lieu(), volume: pick([0, null, 3, 10, 12.5, 20, 33, 45, 60, 99, 140]), type, mois: pick([null, 1, 3, 6, 7, 9, 10, 12]), services: [...new Set([pick(['emballage', 'montage', 'gardeMeuble', 'inconnu']), pick(['emballage', 'montage'])])].slice(0, Math.floor(rnd() * 3)) };
  if (rnd() < 0.5) p.acces = [{ cote: 'Départ', etage: pick(['0', '1-2', '3-4', '5+']), ascenseur: pick(['oui', 'non']) }, { cote: 'Arrivée', etage: pick(['0', '1-2', '3-4', '5+']), ascenseur: pick(['oui', 'non']) }];
  else { p.etage = pick([0, 1, 2, 4, '3', undefined]); p.ascenseur = pick(['oui', 'non', undefined]); }
  cas.push(p);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let ko = 0;
for (const p of cas) {
  const o = OLD.estimate(JSON.parse(JSON.stringify(p)));
  if (!same(o, TS.estimate(JSON.parse(JSON.stringify(p)))) || !same(o, WEB.estimate(JSON.parse(JSON.stringify(p))))) { ko++; if (ko < 3) console.log('différence', JSON.stringify(p)); }
}
for (const v of [0, 0.3, 5.75, 6, 14.74, 14.75, 15, 24.9, 25, 39.9, 40, 54.75, 55, 200]) {
  for (const M of [TS, WEB]) if (OLD.typeFromVolume(v) !== M.typeFromVolume(v) || OLD.vol(v) !== M.vol(v) || OLD.half(v) !== M.half(v) || OLD.num(v * 1000) !== M.num(v * 1000) || OLD.euros(v * 100) !== M.euros(v * 100)) ko++;
}
for (const t of ['studio', 't2', 't3', 't4', 'maison', 'x', null]) for (const q of ['peu', 'normal', 'beaucoup', null]) for (const M of [TS, WEB]) if (OLD.autoVolume(t, q) !== M.autoVolume(t, q)) ko++;
for (const M of [TS, WEB]) if (!same(OLD.TARIFS, M.TARIFS) || !same(OLD.VOLUMES, M.VOLUMES)) ko++;
const surMesure = cas.filter((p) => OLD.estimate(JSON.parse(JSON.stringify(p))).surMesure).length;
console.log(`${ko ? '  ✗' : '  ✓'} moteur de prix : ${cas.length} cas (${cas.length - surMesure} chiffrés, ${surMesure} sur mesure) et fonctions annexes identiques à l'ancien tarifs.js (TypeScript et version navigateur)${ko ? ` → ${ko} différences` : ''}`);

// V15.6 : les 5 prix du carrousel du haut de l'accueil viennent du moteur (formule standard = milieu de la fourchette),
// arrondis à la dizaine ; un prix qui s'écarte de plus de 5 % du moteur (prix tapé à la main, trajet modifié…) fait échouer le test.
{
  const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../public/js/exemples.js', import.meta.url), 'utf8'), ctx);
  const EX = ctx.window.MC_EXAMPLES;
  const data = JSON.parse(fs.readFileSync(new URL('../content/data/exemples-devis.json', import.meta.url), 'utf8'));
  const types = Object.fromEntries(data.logements.map((l) => [l.label, l.type]));
  const html = EX.deck(data, WEB);
  const cards = [...html.matchAll(/dcard__price">([^<]+)<\/p><\/div><p class="dcard__trip">(.+?) → (.+?) · (.+?), environ (\d+) m³<\/p><p class="dcard__ttc">([^<]+)</g)].map((m) => {
    const type = types[m[4]], volume = WEB.autoVolume(type, 'normal');
    const est = TS.estimate({ dep: EX.place(data, m[2]), arr: EX.place(data, m[3]), type, volume, etage: 0, mois: 3, services: [] });
    const shown = Number(m[1].replace(/\D/g, '')), engine = (est.bas + est.haut) / 2;
    return { trip: `${m[2]} → ${m[3]}`, type, km: est.km, shown, engine, m3: Number(m[5]) === volume, ttc: m[6] === 'prix total TTC · formule standard', ecart: Math.abs(shown - engine) / engine };
  });
  const bad = cards.filter((c) => !(c.ecart <= 0.05) || c.shown % 10 || !c.m3 || !c.ttc);
  const handTyped = data.hero.offres.filter((o) => Object.keys(o).some((k) => /prix|price|montant/i.test(k)));
  const okCards = cards.length === data.hero.offres.length && cards.length === 5 && !bad.length && !handTyped.length;
  console.log(`${okCards ? '  ✓' : '  ✗'} carrousel de l'accueil : 5 prix calculés par le moteur (formule standard, arrondis à la dizaine, écart ≤ 5 %) : ${cards.map((c) => `${c.trip} ${c.type} ${c.shown} €`).join(' ; ')}${okCards ? '' : ' → ' + JSON.stringify({ bad, handTyped, n: cards.length })}`);
  if (!okCards) ko++;
  // Logique des prix : à trajet égal studio < T2 < T3 < maison, et un studio nettement moins cher (≥ 25 %) qu'un T2 ;
  // dans le carrousel, un studio reste moins cher qu'un T2 de distance comparable (± 20 %), et une maison plus chère qu'un T3.
  const mid = (dep, arr, type) => { const e = TS.estimate({ dep: EX.place(data, dep), arr: EX.place(data, arr), type, volume: WEB.autoVolume(type, 'normal'), etage: 0, mois: 3, services: [] }); return (e.bas + e.haut) / 2; };
  const logic = [];
  for (const o of data.hero.offres) {
    const [s, t2, t3, m] = ['studio', 't2', 't3', 'maison'].map((t) => mid(o.dep, o.arr, t));
    if (!(s < t2 * 0.75 && t2 < t3 && t3 < m)) logic.push(`${o.dep} → ${o.arr} : studio ${s}, T2 ${t2}, T3 ${t3}, maison ${m}`);
  }
  for (const a of cards) for (const b of cards) {
    if (a.type === 'studio' && b.type === 't2' && Math.abs(a.km - b.km) <= 0.2 * b.km && !(a.shown < b.shown * 0.8)) logic.push(`studio ${a.trip} ${a.shown} € ≥ T2 ${b.trip} ${b.shown} €`);
    if (a.type === 'maison' && b.type === 't3' && !(a.shown > b.shown)) logic.push(`maison ${a.trip} ${a.shown} € ≤ T3 ${b.trip} ${b.shown} €`);
  }
  const studios = cards.filter((c) => c.type === 'studio'), t2s = cards.filter((c) => c.type === 't2');
  if (studios.some((a) => !t2s.some((b) => Math.abs(a.km - b.km) <= 0.2 * b.km))) logic.push('studio du carrousel sans T2 de distance comparable');
  console.log(`${logic.length ? '  ✗' : '  ✓'} logique des prix : à trajet égal studio nettement moins cher qu'un T2 (≥ 25 %), T2 < T3 < maison ; dans le carrousel, studio < T2 à distance comparable et maison > T3${logic.length ? ' → ' + logic.join(' | ') : ''}`);
  if (logic.length) ko++;
}
// Article « Déménager à Paris » : les 10 fourchettes « Dans Paris » et « Paris → province » viennent du moteur (aucun prix tapé à la main) ;
// chaque borne affichée à 5 % près du moteur, prix croissants du studio à la maison, province plus chère que dans Paris
{
  const { renderPage } = await import('../lib/site/engine.mjs');
  const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../public/js/exemples.js', import.meta.url), 'utf8'), ctx);
  const EX = ctx.window.MC_EXAMPLES, data = JSON.parse(fs.readFileSync(new URL('../content/data/exemples-devis.json', import.meta.url), 'utf8'));
  const src = fs.readFileSync(new URL('../content/blog/demenagement-paris-guide-complet.mdx', import.meta.url), 'utf8');
  const tbody = (src.match(/<tbody>([\s\S]*?)<\/tbody>/) || [, ''])[1];
  const handTyped = /\d\s*(€|&nbsp;€)/.test(tbody);
  const h = renderPage('blog/demenagement-paris-guide-complet.html').replace(/&nbsp;/g, ' ');
  const types = { Studio: 'studio', T2: 't2', T3: 't3', 'T4 et +': 't4', Maison: 'maison' };
  const n = (x) => Number(x.replace(/\D/g, ''));
  const rows = [...(h.match(/<tbody>([\s\S]*?)<\/tbody>/) || [, ''])[1].matchAll(/<tr><td>([^<]+)<\/td><td[^>]*>([\d ]+) à ([\d ]+) €<\/td><td[^>]*>([\d ]+) à ([\d ]+) €<\/td><\/tr>/g)]
    .map((m) => ({ type: types[m[1]], paris: [n(m[2]), n(m[3])], prov: [n(m[4]), n(m[5])] }));
  const eng = (d, a, t) => { const e = TS.estimate({ dep: EX.place(data, d), arr: EX.place(data, a), type: t, volume: WEB.autoVolume(t, 'normal'), etage: 0, mois: 3, services: [] }); return [e.bas, e.haut, e.km]; };
  const near = (x, y) => Math.abs(x - y) / y <= 0.05;
  const bad = rows.filter((r) => { const P_ = eng('Paris 18e', 'Paris 14e', r.type), V = eng('Paris', 'Lyon', r.type); return !(near(r.paris[0], P_[0]) && near(r.paris[1], P_[1]) && near(r.prov[0], V[0]) && near(r.prov[1], V[1])); });
  const order = rows.every((r, i) => r.paris[0] < r.prov[0] && r.paris[1] < r.prov[1] && (i === 0 || (r.paris[0] > rows[i - 1].paris[0] && r.prov[0] > rows[i - 1].prov[0])));
  const km = eng('Paris', 'Lyon', 'studio')[2], kmShown = Number(((h.match(/Paris\s→\sLyon,\senviron\s([\d\s]+?)\skm\sde\sroute/) || [])[1] || '').replace(/\D/g, ''));
  const okP = rows.length === 5 && !bad.length && order && !handTyped && Math.abs(kmShown - km) <= 10;
  console.log(`${okP ? '  ✓' : '  ✗'} article « Déménager à Paris » : 10 fourchettes calculées par le moteur (écart ≤ 5 %, aucun prix tapé dans le fichier), du studio à la maison, province (réf. Paris → Lyon, ${kmShown} km affichés) plus chère que dans Paris${okP ? '' : ' → ' + JSON.stringify({ n: rows.length, bad, order, handTyped, km, kmShown })}`);
  if (!okP) ko++;
}
process.exit(ko ? 1 : 0);
