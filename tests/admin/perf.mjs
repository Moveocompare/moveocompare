// Mesure du back-office : temps de réponse de chaque écran et nombre de requêtes SQL, avec un délai
// réseau simulé entre le serveur et la base / Supabase Auth (par défaut 85 ms aller-retour, comme
// une fonction Netlify aux États-Unis qui interroge Supabase à Paris).
// Utilisation : node tests/admin/perf.mjs [--rtt=85] [--n=6]   (le site doit être construit : npm run build)
import puppeteer from 'puppeteer-core';
import { start, BASE, PASSWORDS } from './env.mjs';
import { ADMIN_EMAIL } from '../db/pg.mjs';

const arg = (k, d) => Number((process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1]) || d;
const RTT = arg('rtt', 85), N = arg('n', 6);
const env = await start({ latency: Math.round(RTT / 2), logQueries: true });
const { db } = env;

// Données réalistes : 150 demandes sur 90 jours (liste paginée, tableau de bord rempli)
await db.query(`insert into public.leads (created_at, statut, prenom, telephone, email, dep_ville, dep_cp, dep_dept, arr_ville, arr_cp, arr_dept, logement, volume, source)
  select now() - (g * interval '14 hours'), (array['nouveau','a_rappeler','transmis','devis_envoyes','gagne','perdu'])[1 + g % 6],
    'Client' || g, '06' || lpad((10000000 + g)::text, 8, '0'), 'client' || g || '@example.com',
    'Paris', '75011', '75', 'Lyon', '69003', '69', 't2', 20, 'direct'
  from generate_series(1, 150) g`).catch(async (e) => { console.log('données :', e.message); });
const leadId = (await db.query('select id from public.leads order by created_at desc limit 1')).rows[0]?.id;

const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await b.newPage();
await page.goto(BASE + '/admin/connexion', { waitUntil: 'networkidle0' });
await page.type('#email', ADMIN_EMAIL); await page.type('#password', PASSWORDS[ADMIN_EMAIL]);
await Promise.all([page.waitForNavigation({ timeout: 30000 }).catch(() => {}), page.click('button[type=submit]')]);
const cookie = (await page.cookies(BASE + '/admin')).map((c) => `${c.name}=${c.value}`).join('; ');
await b.close();
if (!/mc_admin_at/.test(cookie)) { console.log('connexion impossible'); await env.stop(); process.exit(1); }

const screens = [['Tableau de bord', '/admin'], ['Liste des leads', '/admin/leads'], ['Fiche lead', `/admin/leads/${leadId}`],
  ['Partenaires', '/admin/partenaires'], ['Candidatures', '/admin/candidatures'], ['Avis', '/admin/avis'], ['E-mails', '/admin/emails'], ['Réglages', '/admin/reglages']];
const count = () => (env.log().match(/\[sql\]/g) || []).length;
const rows = [];
for (const [name, url] of screens) {
  const times = []; let sqlN = 0, status = 0;
  for (let i = 0; i < N; i++) {
    const c0 = count(), t0 = performance.now();
    const r = await fetch(BASE + url, { headers: { cookie }, redirect: 'manual' });
    await r.text(); status = r.status;
    times.push(performance.now() - t0);
    await new Promise((res) => setTimeout(res, 150));
    if (i === N - 1) { sqlN = count() - c0; if (process.env.PERF_TRACE) console.log(name, Math.round(t0) , '\n' + env.log().split('\n').filter((l) => l.startsWith('[sql]')).slice(-sqlN).join('\n')); }
  }
  const warm = times.slice(1).sort((x, y) => x - y);
  rows.push({ écran: name, statut: status, 'médiane (ms)': Math.round(warm[Math.floor(warm.length / 2)]), 'requêtes SQL': sqlN });
}
console.log(`\nAller-retour simulé : ${RTT} ms (serveur ↔ base et serveur ↔ Supabase Auth)`);
console.table(rows);
await env.stop();
process.exit(0);
