// Avant chaque construction (npm run build / npm run dev) :
//  1. public/js/tarifs.js : le moteur de prix (lib/tarifs.ts) compilé pour le navigateur ;
//  2. public/css/site.min.css : la feuille de style minifiée (source : styles/site.css).
import fs from 'node:fs';
import { build } from 'esbuild';
import { minifyCss } from '../lib/site/engine.mjs';

await build({
  entryPoints: ['lib/tarifs-browser.ts'], outfile: 'public/js/tarifs.js', bundle: true, format: 'iife', target: 'es2017',
  banner: { js: '/* Moveocompare — moteur d\'estimation. Fichier généré depuis lib/tarifs.ts : ne pas modifier ici. */' },
  logLevel: 'warning',
});
fs.mkdirSync('public/css', { recursive: true });
fs.writeFileSync('public/css/site.min.css', minifyCss(fs.readFileSync('styles/site.css', 'utf8')));
console.log('prepare : public/js/tarifs.js et public/css/site.min.css à jour');
