// Aperçus des e-mails de demande de devis (client et interne), clair et sombre, 375 px et 600 px.
// Démarre le site en mode test (RESEND_TEST_MODE=1 : aucun envoi), poste une demande fictive,
// lit les e-mails écrits dans .resend-outbox/ et les photographie.
// Utilisation : npm run build && node tools/email-previews.mjs [dossier]   (Google Chrome requis)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = process.argv[2] || path.join(os.homedir(), 'Desktop/moveo-captures/emails');
const OUTBOX = path.join(ROOT, '.resend-outbox');
const PORT = 3101, BASE = `http://127.0.0.1:${PORT}/`;
fs.mkdirSync(DIR, { recursive: true });

const server = spawn('node_modules/.bin/next', ['start', '-p', String(PORT), '-H', '127.0.0.1'], { cwd: ROOT, env: { ...process.env, RESEND_TEST_MODE: '1', RESEND_API_KEY: '' }, stdio: 'ignore', detached: true });
const stop = () => { try { process.kill(-server.pid); } catch { /* déjà arrêté */ } };
try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* pas prêt */ } await new Promise((r) => setTimeout(r, 500)); }
  const before = new Set(fs.existsSync(OUTBOX) ? fs.readdirSync(OUTBOX) : []);
  const date = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  const lead = {
    website: '', prenom: 'Camille', tel: '06 12 34 56 78', email: 'camille@exemple.fr', consentement: true,
    dep: { label: '12 Rue de la République 69002 Lyon', cp: '69002', city: 'Lyon', citycode: '69382', lat: 45.7626, lon: 4.8357 },
    arr: { label: '8 Rue de Rivoli 75004 Paris', cp: '75004', city: 'Paris', citycode: '75104', lat: 48.8556, lon: 2.3567 },
    date, flex: 'semaine', type: 't3', etageDep: '3-4', ascDep: 'non', etageArr: '0', ascArr: '',
    quantite: 'normal', volumeManuel: null, volumeSource: '', services: ['emballage'], moment: 'soir',
    estimationAffichee: '', page: '/villes/demenagement-lyon',
    attribution: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'lyon-hiver', utm_term: 'demenagement lyon paris', utm_content: '', gclid: 'Cj0KCQ-exemple', landing: '/villes/demenagement-lyon', referrer: 'https://www.google.fr/' },
  };
  const r = await fetch(BASE + 'api/devis', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '10.99.0.1' }, body: JSON.stringify(lead) });
  if (!r.ok) throw new Error('envoi de test refusé : ' + r.status + ' ' + (await r.text()));
  const mails = fs.readdirSync(OUTBOX).filter((f) => !before.has(f)).map((f) => JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8')));
  const pick = { client: mails.find((m) => m.to[0] === lead.email), interne: mails.find((m) => m.to[0] !== lead.email) };

  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const page = await browser.newPage();
  for (const [name, m] of Object.entries(pick)) {
    // Images du site (pas encore en ligne) : lues depuis public/
    const html = m.html.replaceAll('https://moveocompare.fr/brand/', 'file://' + path.join(ROOT, 'public/brand') + '/');
    const file = path.join(DIR, `${name}.html`);
    fs.writeFileSync(file, html);
    for (const theme of ['clair', 'sombre']) {
      for (const [label, w] of [['375', 375], ['600', 664]]) { // 664 = carte de 600 px + marges du fond
        await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme === 'sombre' ? 'dark' : 'light' }]);
        await page.setViewport({ width: w, height: 900, deviceScaleFactor: 2 });
        await page.goto('file://' + file, { waitUntil: 'load' });
        await page.screenshot({ path: path.join(DIR, `${name}-${theme}-${label}.png`), fullPage: true });
      }
    }
    console.log(`${name} : « ${m.subject} »`);
  }
  await browser.close();
  console.log(`Aperçus dans ${DIR}`);
} finally { stop(); }
