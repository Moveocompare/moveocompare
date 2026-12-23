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
process.exit(ko ? 1 : 0);
