// npm test : construit le site si besoin, démarre Next.js en mode test (aucun e-mail réel),
// prépare une copie des pages servies, puis lance tous les tests.
//   node tests/run-all.mjs [--build] [--only=tarifs,api,urls,seo,site,demandes,visual]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { redirectRules, allPages, clean } from '../lib/site/routes.mjs';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const PORT = 3100, BASE = `http://127.0.0.1:${PORT}/`;
const args = process.argv.slice(2);
const only = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const want = (k) => !only.length || only.includes(k);
process.chdir(ROOT);
/* Un serveur déjà présent sur le port fausserait les tests (ancienne construction) */
try { await fetch(`http://127.0.0.1:${PORT}/`); console.error(`Le port ${PORT} est déjà occupé : arrêtez l'autre serveur puis relancez.`); process.exit(2); } catch (e) { /* port libre */ }

if (args.includes('--build') || !fs.existsSync('.next/BUILD_ID')) execSync('npm run build', { stdio: 'inherit' });

fs.rmSync('.resend-outbox', { recursive: true, force: true });
const env = { ...process.env, RESEND_TEST_MODE: '1', RESEND_API_KEY: '' };
// Groupe de processus à part : « next start » lance un processus enfant (next-server), arrêté avec lui
const server = spawn('node_modules/.bin/next', ['start', '-p', String(PORT), '-H', '127.0.0.1'], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let log = ''; server.stdout.on('data', (d) => { log += d; }); server.stderr.on('data', (d) => { log += d; });
const stop = () => { try { process.kill(-server.pid, 'SIGTERM'); } catch (e) { /* déjà arrêté */ } };
process.on('exit', stop);
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch (e) { /* pas encore prêt */ } await new Promise((r) => setTimeout(r, 500)); }

/* Copie des pages servies, aux chemins de l'ancien site (les tests lisent ces fichiers) */
const OUT = path.join(ROOT, 'tests/out/site');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const rel of allPages()) {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), await (await fetch(BASE + rel)).text());
}
fs.writeFileSync(path.join(OUT, '404.html'), await (await fetch(BASE + 'cette-page-n-existe-pas')).text());
for (const f of ['sitemap.xml', 'robots.txt']) fs.writeFileSync(path.join(OUT, f), await (await fetch(BASE + f)).text());
for (const f of fs.readdirSync('public')) fs.symlinkSync(path.join(ROOT, 'public', f), path.join(OUT, f));
fs.symlinkSync(path.join(ROOT, 'content/data'), path.join(OUT, 'data'));
/* Règles d'adresses servies par Next (next.config.ts), au format de l'ancien fichier _redirects */
fs.writeFileSync(path.join(OUT, '_redirects'), [
  // (les redirections « .html → sans .html » sont omises ici : ces fichiers .html sont la copie locale de chaque page)
  ...redirectRules().filter((r) => !r.source.includes(':path') && (!/\.html$/.test(r.source) || !allPages().includes(r.source.slice(1)))).map((r) => `${r.source} ${r.destination} ${r.statusCode}`),
  // règles génériques de Next (« / » final, .html/) dépliées page par page pour cette copie locale
  ...allPages().filter((rel) => rel !== 'index.html').flatMap((rel) => [`${clean(rel)}/ ${clean(rel)} 301`, `/${rel}/ ${clean(rel)} 301`]),
  ...allPages().filter((rel) => rel !== 'index.html').map((rel) => `${clean(rel)} /${rel} 200`),
].join('\n') + '\n');

const run = (file) => new Promise((res) => {
  const c = spawn('node', [file], { stdio: 'inherit', env: { ...process.env, BASE, SITE_ROOT: OUT + '/', OUTBOX: path.join(ROOT, '.resend-outbox') } });
  c.on('exit', (code) => res(code));
});
const results = {};
if (want('tarifs')) results.tarifs = await run('tests/tarifs.test.mjs');
if (want('api')) results.api = await run('tests/api.test.mjs');
if (want('urls')) results.urls = await run('tests/urls.test.mjs');
if (want('seo')) results.seo = await run('tests/seo.test.mjs');
if (want('site')) results.site = await run('tests/test.mjs');
if (want('demandes')) results.demandes = await run('tests/demandes.test.mjs');
if (want('visual')) results.visual = await run('tests/visual.test.mjs');
stop();
if (/Error|error/.test(log)) console.log('\nJournal du serveur (extraits) :\n' + log.split('\n').filter((l) => /rror/.test(l)).slice(0, 10).join('\n'));
console.log('\nRésumé :', Object.entries(results).map(([k, v]) => `${k} ${v === 0 ? 'OK' : 'ÉCHEC'}`).join(' · '));
process.exit(Object.values(results).some((v) => v !== 0) ? 1 : 0);
