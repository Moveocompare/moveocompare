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

// 3. Avis et bandeau des logos lus dans la base du back-office (si DATABASE_URL est définie, c.-à-d. sur Netlify) :
//    avis avec accord de publication, partenaires actifs avec accord de logo. Base injoignable : les fichiers
//    actuels de content/data sont gardés tels quels (le site se construit quand même).
if (process.env.DATABASE_URL && process.env.PREPARE_NO_DB !== '1') {
  const { default: postgres } = await import('postgres');
  const db = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, connect_timeout: 8, ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : 'require', onnotice: () => {} });
  try {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('délai dépassé')), 15000));
    const [reviews, partners] = await Promise.race([Promise.all([
      db`select texte, prenom, trajet, logement, note, date_avis, source from public.reviews where accord_publication order by ordre, created_at`,
      db`select raison_sociale, nom_commercial, logo_path, logo_echelle from public.partners where actif and logo_accord and logo_path is not null order by ordre, raison_sociale`,
    ]), timeout]);
    const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
    const avisFile = 'content/data/avis.json', partFile = 'content/data/partenaires.json';
    const avis = JSON.parse(fs.readFileSync(avisFile, 'utf8'));
    avis.avis = reviews.map((r) => ({ prenom: r.prenom, trajet: r.trajet, logement: r.logement || '', note: r.note, date: iso(r.date_avis), texte: r.texte, source: r.source || '' }));
    fs.writeFileSync(avisFile, JSON.stringify(avis, null, 2) + '\n');
    const part = JSON.parse(fs.readFileSync(partFile, 'utf8'));
    const old = new Map((part.partenaires || []).map((x) => [x.logo, x]));
    part.partenaires = partners.map((p) => {
      const logo = String(p.logo_path).replace(/^\//, '');
      const prev = old.get(logo) || {};
      return { ...prev, nom: p.nom_commercial || p.raison_sociale, logo, afficher: true, echelle: Number(p.logo_echelle) || 1 };
    });
    fs.writeFileSync(partFile, JSON.stringify(part, null, 2) + '\n');
    console.log(`prepare : ${avis.avis.length} avis et ${part.partenaires.length} logos lus dans la base`);
  } catch (e) {
    console.warn('prepare : base injoignable, avis et logos gardés tels quels :', e.message);
  } finally { await db.end({ timeout: 2 }).catch(() => {}); }
}
