// Back-office : parcours complet dans Chrome, base locale et e-mails en mode test (aucun envoi réel).
//   node tests/admin.test.mjs [--shots=DOSSIER]   (le site doit être construit : npm run build)
// Couvre : accès et redirections, RLS, enregistrement d'une demande (et base indisponible), attribution,
// envois avec aperçu, test et protection contre le double envoi, statuts, commissions, notes, CSV,
// relances (planifiées, réponses, désinscription), candidatures (formulaire public, documents, conversion),
// avis et synchronisation du site, e-mails, réglages, double authentification, suppression RGPD.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = async (...a) => (await promisify(execFile)(...a)).stdout; // asynchrone : la base de test tourne dans ce processus
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { start, mails, BASE, PASSWORDS, TOTP_OK, hooks } from './admin/env.mjs';
import { ROOT, ADMIN_EMAIL } from './db/pg.mjs';

const SHOTS = (process.argv.find((a) => a.startsWith('--shots=')) || '').slice(8);
let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + String(info).slice(0, 400) : '')); } };
const section = (t) => console.log('\n' + t);
const q1 = async (sql, p = []) => (await env.db.query(sql, p)).rows[0];
const qa = async (sql, p = []) => (await env.db.query(sql, p)).rows;
const iso = (d) => d.toISOString().slice(0, 10);
const inDays = (n) => iso(new Date(Date.now() + n * 864e5));

const env = await start();
const LEAD = (o = {}) => ({
  website: '', prenom: 'Camille', tel: '06 12 34 56 78', email: 'camille@exemple.fr', consentement: true,
  dep: { label: '12 Rue de la République 69002 Lyon', cp: '69002', city: 'Lyon', citycode: '69382', lat: 45.7626, lon: 4.8357 },
  arr: { label: '8 Rue de Rivoli 75004 Paris', cp: '75004', city: 'Paris', citycode: '75104', lat: 48.8556, lon: 2.3567 },
  date: inDays(40), flex: 'semaine', type: 't3', etageDep: '3-4', ascDep: 'non', etageArr: '0', ascArr: '',
  quantite: 'normal', volumeManuel: null, volumeSource: '', services: ['emballage'], moment: 'soir',
  estimationAffichee: '1 900 – 2 690 €', page: '/villes/demenagement-lyon',
  attribution: { utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'lyon', utm_term: '', utm_content: '', gclid: 'abc123', landing: '/villes/demenagement-lyon?gclid=abc123', referrer: 'https://www.google.fr/' },
  ...o,
});
let ipN = 1;
const postLead = (body) => fetch(BASE + '/api/devis', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.9.0.${ipN++}` }, body: JSON.stringify(body) });

/** Exécute une tâche planifiée (lib/admin/jobs.ts) comme le ferait Netlify, contre la base de test. */
const JOBS_OUT = path.join(ROOT, '.next/cache/test-jobs.mjs');
let jobsBuilt = null;
async function jobs(fn) {
  jobsBuilt ||= build({ entryPoints: [path.join(ROOT, 'lib/admin/jobs.ts')], outfile: JOBS_OUT, bundle: true, platform: 'node', format: 'esm', packages: 'external', logLevel: 'error' });
  await jobsBuilt;
  return JSON.parse((await run('node', ['-e', `import(${JSON.stringify(JOBS_OUT)}).then(async (m) => { const r = await m.${fn}(); console.log(JSON.stringify(r ?? null)); process.exit(0); })`], { cwd: ROOT, env: env.env, encoding: 'utf8' })).trim().split('\n').pop());
}

const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
await page.setViewport({ width: 1440, height: 1000 });
page.on('dialog', (d) => d.accept());
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const go = (p) => page.goto(BASE + p, { waitUntil: 'networkidle0' });
const text = () => page.evaluate(() => document.body.innerText);
/** Clique un bouton d'action et attend le message de retour (les actions redirigent avec ?ok= ou ?err=). */
async function act(selector, { within } = {}) {
  const seen = await page.evaluate(() => [...document.querySelectorAll('.adm-flash[data-n]')].map((e) => e.dataset.n));
  const el = within ? await (await page.$(within)).$(selector) : await page.$(selector);
  if (!el) throw new Error('introuvable : ' + selector);
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await el.click();
  await page.waitForFunction((seen) => [...document.querySelectorAll('.adm-flash[data-n]')].some((e) => !seen.includes(e.dataset.n)), { timeout: 15000 }, seen);
  await new Promise((r) => setTimeout(r, 150));
  return page.evaluate(() => document.querySelector('.adm-flash[data-n]').textContent);
}
/** Bouton par son texte (premier trouvé). */
const btn = async (label, root = 'body') => {
  const h = await page.evaluateHandle((l, r) => [...document.querySelectorAll(`${r} button, ${r} a.btn`)].find((b) => b.textContent.trim().startsWith(l)) || null, label, root);
  return h.asElement();
};
async function clickText(label, root) {
  const seen = await page.evaluate(() => [...document.querySelectorAll('.adm-flash[data-n]')].map((e) => e.dataset.n));
  const b = await btn(label, root); if (!b) throw new Error('bouton introuvable : ' + label);
  await b.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await b.click();
  await page.waitForFunction((seen) => [...document.querySelectorAll('.adm-flash[data-n]')].some((e) => !seen.includes(e.dataset.n)), { timeout: 15000 }, seen);
  await new Promise((r) => setTimeout(r, 150));
  return page.evaluate(() => document.querySelector('.adm-flash[data-n]').textContent);
}
async function login(email, password) {
  await go('/admin/connexion');
  await page.type('#email', email); await page.type('#password', password);
  await Promise.all([page.waitForNetworkIdle({ idleTime: 400 }).catch(() => {}), page.click('button[type=submit]')]);
  await page.waitForFunction(() => location.pathname !== '/admin/connexion' || location.search.includes('code') || document.querySelector('.adm-flash--err'), { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 300));
}


/** Documents obligatoires avant activation, alerte à J-15, pause automatique à l'expiration (partenaire issu d'une candidature). */
async function docsFlow(pid, leadId) {
  section('Documents obligatoires avant activation');
  const P = `/admin/partenaires/${pid}`;
  const addMonths = (n, base = new Date()) => { const x = new Date(base); x.setMonth(x.getMonth() + n); return x; };
  const state = () => page.evaluate(() => {
    const b = [...document.querySelectorAll('[data-statut] button')].find((x) => /Activer|Mettre en pause/.test(x.textContent));
    return { label: b && b.textContent.trim(), disabled: !!(b && b.disabled), manquants: [...document.querySelectorAll('[data-manquants] li')].map((li) => li.textContent), alertes: [...document.querySelectorAll('[data-alerte-doc]')].map((e) => e.dataset.alerteDoc), statut: document.querySelector('[data-statut] p')?.textContent || '' };
  });
  await go(P);
  let st = await state();
  ok(st.label === 'Activer' && st.disabled && st.manquants.length === 5 && st.manquants.some((x) => /Kbis/.test(x)) && st.manquants.some((x) => /registre/.test(x)),
    'bouton « Activer » désactivé, avec la liste des 5 documents manquants (Kbis reçu mais pas vérifié : compté manquant)', JSON.stringify(st));
  // Le bouton forcé (attribut disabled retiré) : la base refuse quand même
  await page.$eval('[data-statut] button', (b) => { b.disabled = false; });
  let msg = await act('[data-statut] button');
  ok(/^Activation impossible/.test(msg) && (await q1('select actif from public.partners where id = $1', [pid])).actif === false, 'activation forcée sans les documents : refusée par la base, partenaire toujours inactif', msg);
  // Saisie des documents depuis la fiche : une erreur n'enregistre rien
  await go(P);
  const setDate = (name, v) => page.$eval(`[data-docs] input[name=${name}]`, (e, v) => { e.value = v; }, v);
  const check = (name) => page.$eval(`[data-docs] input[name=${name}]`, (e) => { if (!e.checked) e.click(); });
  for (const t of ['registre', 'kbis', 'rc_pro', 'marchandises', 'urssaf']) await check(`${t}_verifie`);
  await setDate('registre_valide', iso(addMonths(60))); await setDate('rc_pro_valide', iso(addMonths(12))); await setDate('marchandises_valide', iso(addMonths(12)));
  msg = await act('[data-docs] button[type=submit]');
  ok(/date du document/.test(msg) && /Rien n'a été enregistré/.test(msg) && (await q1(`select count(*)::int c from public.documents where partner_id = $1 and verifie`, [pid])).c === 0,
    'URSSAF « vérifiée » sans date : refus lisible, aucun document enregistré', msg);
  await go(P);
  for (const t of ['registre', 'kbis', 'rc_pro', 'marchandises', 'urssaf']) await check(`${t}_verifie`);
  await setDate('registre_valide', iso(addMonths(60))); await setDate('rc_pro_valide', iso(addMonths(12))); await setDate('marchandises_valide', iso(addMonths(12)));
  await setDate('urssaf_date', iso(addMonths(-1)));
  msg = await act('[data-docs] button[type=submit]');
  const docs = await qa(`select type, verifie, valide_jusqu::text v from public.documents where partner_id = $1 order by type`, [pid]);
  ok(/Documents enregistrés/.test(msg) && docs.filter((x) => x.verifie).length === 5, '5 documents marqués « vérifié » depuis la fiche', JSON.stringify(docs));
  await go(P);
  st = await state();
  ok(st.label === 'Activer' && !st.disabled && st.manquants.length === 0, 'dossier complet : bouton « Activer » disponible', JSON.stringify(st));
  // J-15 : alerte (Kbis valable encore 10 jours ; RC pro à 15 jours puis 16 jours)
  ok(st.alertes.includes('kbis'), 'fiche : alerte sur le Kbis qui expire dans 10 jours');
  await env.db.query(`update public.documents set valide_jusqu = public.jour_paris() + 16 where partner_id = $1 and type = 'rc_pro'`, [pid]);
  await go(P); st = await state();
  await go('/admin');
  const dash16 = await page.$$eval('[data-docs-alertes] li', (els) => els.map((e) => e.textContent).join(' | '));
  await env.db.query(`update public.documents set valide_jusqu = public.jour_paris() + 15 where partner_id = $1 and type = 'rc_pro'`, [pid]);
  await go('/admin');
  const dash15 = await page.$$eval('[data-docs-alertes] li', (els) => els.map((e) => e.textContent).join(' | '));
  ok(!st.alertes.includes('rc_pro') && !/RC professionnelle/.test(dash16) && /RC professionnelle/.test(dash15), 'alerte à J-15 : RC pro à 16 jours → pas d\'alerte ; à 15 jours → alerte au tableau de bord', `16 j : ${dash16} // 15 j : ${dash15}`);
  // Rappel tous les 6 mois : règles de stationnement et de ZFE de la page Paris (dates de content/data/paris.json)
  {
    const paris = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/data/paris.json'), 'utf8'));
    const der = ['stationnement', 'zfe', 'monte_meuble'].map((k) => paris.sections[k].verifie_le).sort()[0];
    const [y, m, d] = der.split('-').map(Number), proch = new Date(Date.UTC(y, m - 1 + paris.revoir_tous_les_mois, d)).toISOString().slice(0, 10);
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const due = await page.$$eval('[data-verifs] li', (els) => els.map((e) => e.textContent).join(' | '));
    const next = await page.$$eval('[data-verif-prochaine]', (els) => els.map((e) => e.textContent).join(' | '));
    const attendu = today >= proch ? /stationnement et de ZFE de la page Paris/.test(due) : /stationnement et de ZFE de la page Paris : prochaine vérification le/.test(next) && !due;
    ok(attendu, `rappel « Vérifier les règles de stationnement et de ZFE de la page Paris » : ${paris.revoir_tous_les_mois} mois après la vérification du ${der} (échéance ${proch})`, `dû : ${due} // prochaine : ${next}`);
  }
  await go(P); st = await state();
  ok(st.alertes.includes('rc_pro') && (await text()).includes('sera mis en pause automatiquement'), 'fiche : alerte J-15 sur la RC pro, avec la conséquence (pause automatique)');
  await env.db.query(`update public.documents set valide_jusqu = public.jour_paris() + 200 where partner_id = $1 and type = 'rc_pro'`, [pid]);
  msg = await act('[data-statut] button');
  ok(/Partenaire activé/.test(msg) && (await q1('select actif from public.partners where id = $1', [pid])).actif === true, 'activation acceptée avec les 5 documents vérifiés', msg);
  // Expiration : plus proposé tout de suite, puis mis en pause par la tâche planifiée
  await env.db.query(`update public.partners set dep_depart = '{*}', dep_arrivee = '{*}', formules = '{}', volume_max = null where id = $1`, [pid]);
  const proposed = async () => { await go(`/admin/leads/${leadId}`); return page.$$eval('input[name=partner][type=checkbox]', (els) => els.map((e) => e.parentElement.textContent).join(' | ')); };
  const before = await proposed();
  await env.db.query(`update public.documents set date_document = (public.jour_paris() - interval '3 months' - interval '1 day')::date where partner_id = $1 and type = 'kbis'`, [pid]);
  const after = await proposed();
  ok(before.includes('Transports Test') && !after.includes('Transports Test'), 'Kbis expiré : le partenaire n\'est plus proposé pour les demandes, même avant la tâche planifiée', `avant : ${before} // après : ${after}`);
  const actifs0 = (await q1('select count(*)::int c from public.partners where actif')).c;
  const n = await jobs('verifierDocuments');
  const p = await q1('select actif, pause_motif from public.partners where id = $1', [pid]);
  ok(n === 1 && p.actif === false && /^Document expiré : extrait Kbis/.test(p.pause_motif) && (await q1('select count(*)::int c from public.partners where actif')).c === actifs0 - 1,
    'tâche planifiée : pause automatique à l\'expiration (et seulement ce partenaire)', JSON.stringify({ n, p }));
  await go(P); st = await state();
  ok(/En pause/.test(st.statut) && /Kbis/.test(st.statut) && st.label === 'Activer' && st.disabled && st.manquants.some((x) => /Kbis/.test(x)), 'fiche : « En pause » avec le motif ; « Activer » désactivé, Kbis manquant', JSON.stringify(st));
  await go('/admin');
  const t = await text();
  ok(t.includes('Transports Test mis en pause automatiquement') && await page.$(`a[href="/admin/partenaires/${pid}"]`), 'tableau de bord : alerte « mis en pause automatiquement », avec lien vers la fiche');
  const regul = await page.$$eval('[data-regul] li', (els) => els.map((e) => e.textContent));
  const actifsSans = await qa(`select raison_sociale from public.partners where actif and cardinality(public.documents_manquants(id)) > 0`);
  ok(regul.length === actifsSans.length && regul.length > 0 && regul.every((x) => /manque : Inscription au registre/.test(x)), `tableau de bord : ${regul.length} partenaires actifs « à régulariser » (déjà actifs, non désactivés)`, regul.join(' | '));
  await go('/admin/partenaires');
  ok((await text()).includes('À régulariser') && (await text()).includes('En pause'), 'liste des partenaires : badges « À régulariser » et « En pause »');
}

try {
  /* ── 1. Accès ─────────────────────────────────────────────────── */
  section('Accès au back-office');
  {
    const r = await fetch(BASE + '/admin/leads', { redirect: 'manual' });
    ok(r.status >= 300 && r.status < 400 && /\/admin\/connexion$/.test(r.headers.get('location') || ''), 'sans session, /admin/leads redirige vers /admin/connexion', r.status + ' ' + r.headers.get('location'));
    ok(/noindex/.test(r.headers.get('x-robots-tag') || ''), 'en-tête X-Robots-Tag noindex sur /admin');
    const c = await fetch(BASE + '/admin/connexion');
    const h = await c.text();
    ok(c.ok && /noindex/.test(c.headers.get('x-robots-tag') || '') && /<meta name="robots" content="noindex, nofollow/.test(h), 'page de connexion : noindex (en-tête et balise)');
    const robots = await (await fetch(BASE + '/robots.txt')).text();
    ok(/Disallow: \/admin/.test(robots), 'robots.txt bloque /admin', robots);
    const forged = await fetch(BASE + '/admin', { redirect: 'manual', headers: { Cookie: 'mc_admin_at=eyJhbGciOiJub25lIn0.eyJzdWIiOiJ4IiwiZXhwIjo5OTk5OTk5OTk5fQ.x' } });
    ok(forged.status >= 300 && forged.status < 400, 'jeton inventé : redirection vers la connexion');
    for (const p of ['/admin', '/admin/partenaires', '/admin/candidatures', '/admin/avis', '/admin/emails', '/admin/reglages', '/admin/leads/export']) {
      const x = await fetch(BASE + p, { redirect: 'manual' });
      if (!(x.status >= 300 && x.status < 400)) ok(false, `${p} protégée`, x.status);
    }
    ok(true, 'les 7 sections (et l\'export CSV) exigent une session');
  }
  await login('autre@example.com', PASSWORDS['autre@example.com']);
  ok((await text()).includes('n\'a pas accès'), 'compte Supabase non admin : « Ce compte n\'a pas accès au back-office »');
  await login(ADMIN_EMAIL, 'mauvais');
  ok((await text()).includes('incorrect'), 'mauvais mot de passe : message d\'erreur');
  await login(ADMIN_EMAIL, PASSWORDS[ADMIN_EMAIL]);
  ok(new URL(page.url()).pathname === '/admin' && (await text()).includes('Leads reçus'), 'admin : connexion puis tableau de bord');
  const cookies = await page.cookies();
  const at = cookies.find((c) => c.name === 'mc_admin_at');
  ok(at && at.httpOnly && at.path === '/admin' && at.sameSite === 'Lax', 'cookie de session httpOnly, SameSite=Lax, limité à /admin');
  const cookieHeader = cookies.map((c) => `${c.name}=${c.value}`).join('; ');

  /* ── 2. Enregistrement des demandes ───────────────────────────── */
  section('Enregistrement des demandes (formulaire du site)');
  {
    const r = await postLead(LEAD());
    const l = await q1(`select * from public.leads order by created_at desc limit 1`);
    ok(r.status === 200 && l && l.prenom === 'Camille', '/api/devis : 200 et lead enregistré', env.log().split('\n').filter((x) => /devis|rror/i.test(x)).slice(-5).join('\n'));
    ok(l.dep_dept === '69' && l.arr_dept === '75' && l.dep_ville === 'Lyon' && l.etage_dep === '3-4' && l.asc_dep === 'non' && l.logement === 't3' && Number(l.volume) > 0
      && l.options.join() === 'emballage' && iso(new Date(l.date_demenagement)) === inDays(40) && l.flexibilite === 'semaine' && l.moment_appel === 'soir' && l.estimation === '1 900 – 2 690 €',
      'toutes les données : départ/arrivée, étages, ascenseurs, logement, volume, options, date + flexibilité, créneau, estimation', JSON.stringify(l).slice(0, 400));
    ok(l.source === 'google_ads' && l.gclid === 'abc123' && l.utm_source === 'google' && l.utm_campaign === 'lyon' && l.landing.includes('/villes/') && l.referrer === 'https://www.google.fr/' && l.page === '/villes/demenagement-lyon',
      'origine : landing, référent, gclid, utm, source google_ads', `${l.source} ${l.gclid}`);
    ok(l.hors_zone === false && Number(l.est_bas) > 0 && Number(l.distance_km) > 300, 'zone par défaut : pas HORS ZONE ; fourchette et distance enregistrées');
    ok((await q1(`select count(*)::int c from public.events where lead_id = $1 and type = 'creation'`, [l.id])).c === 1, 'historique : « Demande reçue depuis le site »');
    await env.db.query(`update public.settings set value = '{"departements":["69","75"]}' where key = 'zone'`);
    await postLead(LEAD({ prenom: 'Hugo', email: 'hugo@exemple.fr', arr: { label: '3 Rue Paradis 13001 Marseille', cp: '13001', city: 'Marseille', citycode: '13201', lat: 43.296, lon: 5.37 } }));
    const hz = await q1(`select hors_zone, arr_dept from public.leads where prenom = 'Hugo'`);
    ok(hz && hz.hors_zone === true && hz.arr_dept === '13', 'zone réglée sur 69 et 75 : Lyon → Marseille reçoit HORS ZONE');
    // Base indisponible : la demande part quand même par e-mail
    await env.pgServer.stop();
    const n0 = mails().length, t0 = Date.now();
    const down = await postLead(LEAD({ prenom: 'Sans', email: 'sans-base@exemple.fr' }));
    const dt = Date.now() - t0;
    await env.pgServer.start();
    ok(down.status === 200 && mails().slice(n0).some((m) => m.to[0] === 'contact@moveocompare.fr' && m.subject.startsWith('Nouvelle demande')) && dt < 7000,
      `base indisponible : la demande part quand même par e-mail (200 en ${(dt / 1000).toFixed(1)} s)`, down.status);
  }

  /* ── 3. Partenaires et attribution ────────────────────────────── */
  section('Partenaires et attribution');
  const lead = await q1(`select * from public.leads where prenom = 'Camille'`);
  const ps = await qa(`select id, raison_sociale from public.partners order by ordre, raison_sociale`);
  {
    // Fiche partenaire remplie depuis l'interface
    await go(`/admin/partenaires/${ps[0].id}`);
    const set = async (sel, v) => { await page.$eval(sel, (e) => { e.value = ''; }); await page.type(sel, v); };
    await set('#siren', '123456789'); await set('#registre_numero', '2021/69/0001111'); await set('#email', 'p1@exemple.fr');
    await set('#telephone', '0102030405'); await set('#dep_depart', '69, 01'); await set('#dep_arrivee', 'toute la France'); await set('#contact_nom', 'M. Martin');
    const msg = await act('form .btn--primary');
    const p1 = await q1('select * from public.partners where id = $1', [ps[0].id]);
    ok(/enregistrée/.test(msg) && p1.dep_depart.join() === '69,01' && p1.dep_arrivee.join() === '*' && p1.siren === '123456789' && p1.email === 'p1@exemple.fr', 'fiche partenaire : couverture, SIREN, registre, e-mail enregistrés', JSON.stringify(p1).slice(0, 200));
    // 6 partenaires : 1 couvre via l'interface, 4 autres couvrent, 1 couvre mais est inactif, 1 ne couvre pas
    for (const [i, p] of ps.slice(1).entries()) {
      await env.db.query(`update public.partners set email = $2, dep_depart = $3, dep_arrivee = $4, registre_numero = $5, actif = $6 where id = $1`,
        [p.id, `p${i + 2}@exemple.fr`, i === 4 ? ['13'] : ['69'], ['75'], `2020/75/000${i + 2}`, i !== 3]);
    }
    await go(`/admin/leads/${lead.id}`);
    const t = await text();
    const inactive = ps[4], uncovering = ps[5];
    ok(t.includes('Partenaires actifs qui couvrent ce trajet') && !t.includes(inactive.raison_sociale.split(' ')[0] + ' (') , 'fiche lead : liste des partenaires actifs qui couvrent le trajet');
    const names = await page.$$eval('input[name=partner][type=checkbox]', (els) => els.map((e) => e.parentElement.textContent));
    ok(names.length === 4 && !names.some((n) => n.includes(inactive.raison_sociale)) && !names.some((n) => n.includes(uncovering.raison_sociale)), 'inactif jamais proposé ; partenaire hors couverture absent', names.join(' | '));
    const hugo = await q1(`select id from public.leads where prenom = 'Hugo'`);
    await env.db.query(`update public.partners set dep_arrivee = '{75}' where id = $1`, [ps[0].id]);
    await go(`/admin/leads/${hugo.id}`);
    ok((await text()).includes('Aucun partenaire ne couvre ce trajet') && (await text()).includes('HORS ZONE'), 'trajet non couvert : « Aucun partenaire ne couvre ce trajet » ; badge HORS ZONE');
    await go(`/admin/leads/${lead.id}`);
    const msg2 = await clickText('Attribuer');
    const lp = await qa('select * from public.lead_partners where lead_id = $1', [lead.id]);
    ok(/4 partenaires attribués/.test(msg2) && lp.length === 4, 'attribution : 4 partenaires attribués (5 au maximum)', msg2);
  }

  /* ── 4. Envois ────────────────────────────────────────────────── */
  section('Mise en relation et information du client');
  {
    await go(`/admin/leads/${lead.id}?apercu=relation`);
    const frame = await page.$('iframe.adm-preview');
    const srcdoc = await page.$eval('iframe.adm-preview', (f) => f.getAttribute('srcdoc'));
    ok(frame && srcdoc.includes('Conditions de la mise en relation') && srcdoc.includes('Lyon'), 'aperçu de la mise en relation (demande + rappel des conditions de commission)');
    let n = mails().length;
    const mt = await clickText('M\'envoyer un test');
    const test = mails().slice(n);
    ok(/Test envoyé/.test(mt) && test.length === 1 && test[0].to[0] === ADMIN_EMAIL && test[0].subject.startsWith('[TEST]'), 'envoi test : à contact@moveocompare.fr, objet [TEST], aucun partenaire touché');
    ok((await q1(`select statut from public.leads where id = $1`, [lead.id])).statut === 'nouveau', 'après un test, le statut ne change pas');
    n = mails().length;
    // double clic rapide : un seul envoi par partenaire
    const send = await btn('Envoyer à 4 partenaires');
    const seen = await page.evaluate(() => [...document.querySelectorAll('.adm-flash[data-n]')].map((e) => e.dataset.n));
    await Promise.all([send.click(), send.click().catch(() => {})]);
    await page.waitForFunction((seen) => [...document.querySelectorAll('.adm-flash[data-n]')].some((e) => !seen.includes(e.dataset.n)), { timeout: 20000 }, seen);
    await new Promise((r) => setTimeout(r, 1500));
    const sent = mails().slice(n);
    ok(sent.length === 4 && new Set(sent.map((m) => m.to[0])).size === 4 && sent.every((m) => m.html.includes('Conditions de la mise en relation')), 'mise en relation : 4 e-mails, un par partenaire (double clic sans double envoi)', sent.map((m) => m.to[0]).join());
    const l2 = await q1('select statut from public.leads where id = $1', [lead.id]);
    const ev = await q1(`select message from public.events where lead_id = $1 and type = 'envoi' order by at desc limit 1`, [lead.id]);
    const fu = await qa('select type from public.followups where lead_id = $1 order by type', [lead.id]);
    ok(l2.statut === 'transmis' && ev && ev.message.startsWith('Mise en relation envoyée à'), 'statut Transmis et note automatique dans l\'historique');
    ok(fu.map((f) => f.type).join() === 'apres_demenagement,avis,contact_j2', '3 relances programmées (J+2, lendemain du déménagement, avis +7 j)');
    await go(`/admin/leads/${lead.id}?apercu=relation`);
    ok((await text()).includes('Déjà envoyé') && !(await btn('Envoyer à')), 'revenir sur l\'aperçu : envoi bloqué (« Déjà envoyé »)');
    ok((await q1(`select count(*)::int c from public.emails where type = 'mise_en_relation' and lead_id = $1`, [lead.id])).c === 4, 'journal : 4 mises en relation, clé unique par partenaire');
    await go(`/admin/leads/${lead.id}?apercu=client`);
    n = mails().length;
    await clickText('Envoyer au client');
    const cm = mails().slice(n);
    ok(cm.length === 1 && cm[0].to[0] === 'camille@exemple.fr' && /2020\/75\/000/.test(cm[0].html) && cm[0].html.includes('registre'), 'informer le client : noms et numéros au registre des déménageurs', cm[0] && cm[0].subject);
    await go(`/admin/leads/${lead.id}?apercu=client`);
    ok(!(await btn('Envoyer au client')) && (await text()).includes('Déjà envoyé'), 'informer le client : second envoi bloqué');
  }

  /* ── 5. Fiche lead : statuts, notes, commissions, WhatsApp, CSV ─ */
  section('Statuts, notes, commissions, export');
  {
    await go(`/admin/leads/${lead.id}`);
    const t = await text();
    ok(await page.$('a[href^="tel:+33612345678"]') && await page.$('a[href="mailto:camille@exemple.fr"]'), 'téléphone et e-mail cliquables');
    ok(t.includes('Copier pour WhatsApp') && await page.$('a[href^="https://wa.me/33102030405?text="]'), 'Copier pour WhatsApp, et lien WhatsApp avec la demande par partenaire');
    await page.type('#note', 'Rappeler après 18 h, préfère WhatsApp.');
    await clickText('Ajouter la note');
    ok((await text()).includes('Rappeler après 18 h') && (await q1(`select auteur from public.events where type = 'note' and lead_id = $1`, [lead.id])).auteur === ADMIN_EMAIL, 'note interne horodatée, auteur = admin');
    await page.select('#statut', 'a_rappeler');
    await page.$eval('#rappel_le', (e, v) => { e.value = v; }, inDays(-1));
    await clickText('Enregistrer', 'aside');
    const l3 = await q1('select statut, rappel_le from public.leads where id = $1', [lead.id]);
    ok(l3.statut === 'a_rappeler' && l3.rappel_le, 'changement de statut : À rappeler avec date');
    await go('/admin');
    ok((await text()).includes('À rappeler') && (await text()).includes('#' + lead.numero), 'tableau de bord : le lead apparaît dans « À rappeler »');
    await go(`/admin/leads/${lead.id}`);
    const lpId = (await q1('select id from public.lead_partners where lead_id = $1 and partner_id = $2', [lead.id, ps[1].id])).id;
    await page.$eval(`#ht-${lpId}`, (e) => { e.closest('details').open = true; });
    await page.type(`#ht-${lpId}`, '1500');
    await page.select(`#cs-${lpId}`, 'facturee');
    await act(`form:has(#ht-${lpId}) button[type=submit]`);
    ok((await text()).replace(/[\u00a0\u202f]/g, ' ').includes('1 500 € HT · 150 € dus'), 'commission : résumé sur la ligne repliée');
    const c = await q1('select montant_ht, commission, commission_statut from public.lead_partners where id = $1', [lpId]);
    ok(Number(c.montant_ht) === 1500 && Number(c.commission) === 150 && c.commission_statut === 'facturee', 'commission : 1 500 € HT → 150 € dus (taux 10 %), Facturée', JSON.stringify(c));
    await page.select('#statut', 'gagne');
    await page.select('#partenaire_choisi', ps[1].id);
    await clickText('Enregistrer', 'aside');
    ok((await q1('select statut, partenaire_choisi from public.leads where id = $1', [lead.id])).partenaire_choisi === ps[1].id, 'statut Gagné avec le déménageur retenu');
    const csvRes = await fetch(BASE + '/admin/leads/export', { headers: { Cookie: cookieHeader } });
    const csvBuf = Buffer.from(await csvRes.arrayBuffer()), csv = csvBuf.toString('utf8');
    ok(csvBuf[0] === 0xef && csvBuf[1] === 0xbb && csvBuf[2] === 0xbf && csv.includes('Numéro;Reçu le;Statut') && csv.includes('Camille') && csv.includes('abc123') && /attachment/.test(csvRes.headers.get('content-disposition') || ''),
      'export CSV (Excel) : BOM, en-têtes, leads, origine', csvRes.status + ' ' + csv.slice(0, 300));
    const csvF = await (await fetch(BASE + '/admin/leads/export?hz=1', { headers: { Cookie: cookieHeader } })).text();
    ok(csvF.includes('Hugo') && !csvF.includes('Camille'), 'export CSV filtré (hors zone)');
    await go('/admin/leads?q=06 12 34 56 78');
    ok((await text()).includes('Camille') && (await text()).includes('Hugo'), 'recherche par téléphone (même numéro sur 2 leads)');
    await go('/admin/leads?q=hugo@exemple');
    ok((await text()).includes('Hugo') && !(await text()).includes('Camille'), 'recherche par e-mail');
    await go('/admin/leads?q=Marseille');
    ok((await text()).includes('Hugo') && !(await text()).includes('Camille'), 'recherche par ville');
    { // valeurs écrites en littéraux SQL (un seul aller-retour) : guillemets, antislash et tentative d'injection restent du texte
      const avant = (await q1('select count(*)::int as c from public.leads')).c;
      for (const q of ["Marseille' or '1'='1", "x'); drop table public.leads; --", 'a\\\\\' or true --', "l'Isle"]) {
        const r = await fetch(BASE + '/admin/leads?q=' + encodeURIComponent(q), { headers: { Cookie: cookieHeader } }); const h = await r.text();
        ok(r.status === 200 && !h.includes('Camille') && !h.includes('Hugo'), `recherche « ${q} » : traitée comme du texte, aucune fuite`);
      }
      ok((await q1('select count(*)::int as c from public.leads')).c === avant, 'aucune injection SQL possible par la recherche (table intacte)');
    }
    await go('/admin/leads?dept=13');
    ok((await text()).includes('Hugo') && !(await text()).includes('#' + lead.numero + ' Camille'), 'filtre par département');
    await go('/admin/leads?statut=gagne&source=google_ads');
    ok((await text()).includes('Camille') && !(await text()).includes('Hugo'), 'filtres statut + source');
  }

  /* ── 6. Relances ──────────────────────────────────────────────── */
  section('Relances automatiques (sans envoi réel)');
  {
    // Lead de relance : transmis, déménagement passé
    await env.db.query(`update public.leads set statut = 'transmis', partenaire_choisi = null where id = $1`, [lead.id]);
    await env.db.query(`update public.followups set prevu_le = now() - interval '1 hour' where lead_id = $1 and type = 'contact_j2'`, [lead.id]);
    let n = mails().length;
    let r = await jobs('runRelances');
    ok(r.sent === 0 && mails().length === n, 'relances désactivées (réglage par défaut) : rien n\'est envoyé');
    await go('/admin/reglages');
    await page.click('input[name=contact_j2]'); await page.click('input[name=apres_demenagement]'); await page.click('input[name=avis]');
    await page.$eval('#avis_google_url', (e) => { e.value = 'https://g.page/r/test/review'; });
    await clickText('Enregistrer les réglages');
    const st = await q1(`select value from public.settings where key = 'relances'`);
    ok(st.value.contact_j2 && st.value.apres_demenagement && st.value.avis, 'réglages : les 3 relances activées');
    r = await jobs('runRelances');
    const j2 = mails().slice(n);
    ok(r.sent === 1 && j2.length === 1 && j2[0].to[0] === 'camille@exemple.fr' && j2[0].subject === 'Les déménageurs vous ont-ils contacté ?' && j2[0].headers['List-Unsubscribe'] && j2[0].html.includes('/desinscription?t='),
      'J+2 : « Les déménageurs vous ont-ils contacté ? », lien et en-tête de désinscription', JSON.stringify(r));
    n = mails().length;
    r = await jobs('runRelances');
    ok(r.sent === 0 && mails().length === n, 'deuxième exécution : jamais envoyée deux fois');
    // Réponse « Pas encore » : page de confirmation, puis alerte
    const link = j2[0].html.match(/href="([^"]*relance\?[^"]*r=pas_encore)"/)[1].replace(/&amp;/g, '&');
    const visitor = await browser.createBrowserContext();
    const vp = await visitor.newPage();
    await vp.goto(link, { waitUntil: 'networkidle0' });
    ok((await vp.evaluate(() => document.body.innerText)).includes('Pas encore') && !(await q1(`select reponse from public.followups where lead_id = $1 and type = 'contact_j2'`, [lead.id])).reponse,
      'lien de l\'e-mail : page de confirmation (rien n\'est enregistré à la simple ouverture)');
    await Promise.all([vp.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), vp.click('button[type=submit]')]);
    await vp.waitForFunction(() => document.body.innerText.includes('relançons'), { timeout: 10000 }).catch(() => {});
    ok((await q1(`select count(*)::int c from public.alerts where lead_id = $1 and not traitee`, [lead.id])).c === 1, '« Pas encore » : alerte créée');
    await go('/admin');
    ok((await text()).includes('pas encore contacté'), 'tableau de bord : l\'alerte apparaît dans « À faire aujourd\'hui »');
    if (SHOTS) await shotsPublic(vp, 'relance');
    // Lendemain du déménagement : avec qui ?
    await env.db.query(`update public.followups set prevu_le = now() - interval '1 hour' where lead_id = $1 and type = 'apres_demenagement'`, [lead.id]);
    n = mails().length; await jobs('runRelances');
    const ap = mails().slice(n);
    ok(ap.length === 1 && ap[0].subject === 'Avec qui avez-vous déménagé ?' && ap[0].html.includes(ps[1].raison_sociale.split(' ')[0]) && ap[0].html.includes('Un autre déménageur') && ap[0].html.includes('Pas encore déménagé'),
      'lendemain du déménagement : partenaires attribués + Autre + Pas encore');
    const pick = ap[0].html.match(new RegExp(`href="([^"]*q=apres_demenagement&amp;r=${ps[2].id})"`))[1].replace(/&amp;/g, '&');
    await vp.goto(pick, { waitUntil: 'networkidle0' });
    await Promise.all([vp.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), vp.click('button[type=submit]')]);
    await new Promise((r2) => setTimeout(r2, 500));
    const won = await q1('select statut, partenaire_choisi from public.leads where id = $1', [lead.id]);
    ok(won.statut === 'gagne' && won.partenaire_choisi === ps[2].id, 'réponse « avec tel partenaire » : lead Gagné + partenaire');
    // Avis 7 jours après, puis désinscription
    await env.db.query(`update public.followups set prevu_le = now() - interval '1 hour' where lead_id = $1 and type = 'avis'`, [lead.id]);
    const unsub = ap[0].html.match(/href="([^"]*desinscription\?t=[^"]*)"/)[1];
    await vp.goto(unsub, { waitUntil: 'networkidle0' });
    await Promise.all([vp.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), vp.click('button[type=submit]')]);
    await new Promise((r2) => setTimeout(r2, 500));
    ok((await q1('select relances_off from public.leads where id = $1', [lead.id])).relances_off === true, 'désinscription enregistrée');
    n = mails().length; await jobs('runRelances');
    ok(mails().length === n, 'désinscrit : la demande d\'avis n\'est pas envoyée');
    await env.db.query('update public.leads set relances_off = false where id = $1', [lead.id]);
    n = mails().length; await jobs('runRelances');
    const av = mails().slice(n);
    ok(av.length === 1 && av[0].html.includes('https://g.page/r/test/review'), 'demande d\'avis Google avec le lien des réglages');
    await visitor.close();
  }

  /* ── 7. Candidatures ──────────────────────────────────────────── */
  section('Candidatures partenaires');
  let appId;
  {
    const page0 = await (await fetch(BASE + '/devenir-partenaire')).text();
    ok(page0.includes('data-partner-form') && page0.includes('consentement') && page0.includes('name="site_web"') && page0.includes('site-header') !== false, 'page publique /devenir-partenaire (design du site, consentement, anti-spam)');
    const APP = { raison_sociale: 'Transports Test', siren: '987 654 321', registre_numero: '2024/69/0009999', contact_nom: 'Mme Durand', telephone: '06 11 22 33 44', email: 'candidat@exemple.fr',
      dep_depart: '69, 42', dep_arrivee: 'toute la France', formules: ['standard'], options: ['montage'], volume_max: '60', message: 'Bonjour', consentement: 'oui', site_web: '', t: String(Date.now() - 20000) };
    const post = (b, ip) => fetch(BASE + '/api/partenaire', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify(b) });
    const before = (await q1('select count(*)::int c from public.applications')).c;
    ok((await post({ ...APP, site_web: 'http://spam' }, '10.8.0.1')).status === 200 && (await q1('select count(*)::int c from public.applications')).c === before, 'champ piège rempli : rien n\'est enregistré');
    ok((await post({ ...APP, t: String(Date.now() - 500) }, '10.8.0.2')).status === 200 && (await q1('select count(*)::int c from public.applications')).c === before, 'envoi en moins de 3 s : ignoré (robot)');
    const noC = await post({ ...APP, consentement: '' }, '10.8.0.3');
    ok(noC.status === 400 && (await noC.json()).error.includes('consentement'), 'sans consentement : refus 400');
    const n = mails().length;
    const good = await post(APP, '10.8.0.4');
    const a = await q1(`select * from public.applications order by created_at desc limit 1`);
    appId = a && a.id;
    const am = mails().slice(n);
    ok(good.status === 200 && a && a.statut === 'a_verifier' && a.siren === '987654321' && a.dep_arrivee.join() === '*' && a.consentement_at, 'candidature enregistrée : statut À vérifier, consentement horodaté');
    ok(am.length === 2 && am.some((m) => m.to[0] === ADMIN_EMAIL && m.subject.includes('Transports Test')) && am.some((m) => m.to[0] === 'candidat@exemple.fr'), 'e-mails : notification à vous + confirmation au candidat');
    const form = await fetch(BASE + '/api/partenaire', { method: 'POST', redirect: 'manual', headers: { 'X-Forwarded-For': '10.8.0.5' }, body: new URLSearchParams({ ...APP, raison_sociale: 'Sans JS', formules: 'standard', t: '' }) });
    ok(form.status === 303 && /\/devenir-partenaire#merci$/.test(form.headers.get('location')), 'sans JavaScript : envoi classique puis retour sur #merci');
    // Parcours dans le navigateur (JavaScript)
    const vp = await browser.newPage();
    await vp.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await vp.goto(BASE + '/devenir-partenaire', { waitUntil: 'networkidle0' });
    await vp.click('button[type=submit]');
    ok((await vp.$eval('[data-partner-error]', (e) => e.textContent)).length > 5, 'formulaire vide : message d\'erreur, rien n\'est envoyé');
    if (SHOTS) await vp.screenshot({ path: path.join(SHOTS, 'iphone', '15-devenir-partenaire.png'), fullPage: true });
    await vp.close();

    await go(`/admin/candidatures/${appId}`);
    ok(await page.$('a[href*="ecologie.gouv.fr"]') && await page.$('a[href$="/registres/marchandises/69.pdf"]') && await page.$('a[href*="annuaire-entreprises.data.gouv.fr/entreprise/987654321"]'), 'fiche : liens vers le registre officiel (liste du département) et l\'annuaire des entreprises');
    await go(`/admin/candidatures/${appId}?apercu=documents`);
    let k = mails().length;
    await clickText('Envoyer');
    const dm = mails().slice(k);
    const a2 = await q1('select statut, documents_demandes_at from public.applications where id = $1', [appId]);
    ok(dm.length === 1 && dm[0].html.includes('Votre dossier') && dm[0].html.includes('Extrait Kbis') && a2.statut === 'documents_demandes' && a2.documents_demandes_at, 'demander les documents : e-mail avec le tableau du dossier, statut Documents demandés');
    await go(`/admin/candidatures/${appId}`);
    ok(await btn('Relancer'), 'ensuite : bouton « Relancer »');
    await page.$eval('input[name=kbis_recu]', (e) => e.click());
    // Kbis daté de 3 mois moins 10 jours : valable encore 10 jours (validité calculée par la base)
    const kbisDate = new Date(); kbisDate.setMonth(kbisDate.getMonth() - 3); kbisDate.setDate(kbisDate.getDate() + 10);
    await page.$eval('input[name=kbis_date]', (e, v) => { e.value = v; }, iso(kbisDate));
    await clickText('Enregistrer les documents');
    const d = await q1(`select * from public.documents where application_id = $1 and type = 'kbis'`, [appId]);
    ok(d && d.recu && d.recu_le && d.date_document && d.valide_jusqu && !d.verifie, 'checklist : Kbis reçu, date du document, validité calculée, pas encore vérifié');
    await go(`/admin/candidatures/${appId}?apercu=documents`);
    k = mails().length;
    await clickText('Envoyer');
    ok(mails().slice(k).length === 1 && mails().slice(k)[0].subject.startsWith('Rappel'), 'relance des documents envoyée');
    await clickText('Convertir en partenaire');
    const conv = await q1('select a.statut, a.partner_id, p.actif, p.raison_sociale, p.dep_depart from public.applications a join public.partners p on p.id = a.partner_id where a.id = $1', [appId]);
    ok(conv && conv.statut === 'convertie' && conv.actif === false && conv.raison_sociale === 'Transports Test' && new URL(page.url()).pathname === `/admin/partenaires/${conv.partner_id}`, 'convertir : partenaire créé INACTIF, fiche ouverte');
    ok((await q1(`select count(*)::int c from public.documents where partner_id = $1 and type = 'kbis' and recu`, [conv.partner_id])).c === 1, 'documents repris sur la fiche partenaire');
    await go('/admin');
    ok((await text()).includes('Documents partenaires qui expirent') && (await text()).includes('Transports Test'), 'tableau de bord : document qui expire dans moins de 15 jours');
    await go(`/admin/partenaires/${conv.partner_id}`);
    ok((await text()).includes('expire le'), 'fiche partenaire : alerte sur le document (moins de 15 jours)');
    await docsFlow(conv.partner_id, lead.id);
    // Refus avec e-mail
    await post({ ...APP, raison_sociale: 'Refusée SARL', email: 'refus@exemple.fr' }, '10.8.0.6');
    const ref = await q1(`select id from public.applications where raison_sociale = 'Refusée SARL'`);
    await go(`/admin/candidatures/${ref.id}`);
    k = mails().length;
    await clickText('Refuser');
    ok((await q1('select statut from public.applications where id = $1', [ref.id])).statut === 'refusee' && mails().slice(k).some((m) => m.to[0] === 'refus@exemple.fr'), 'refuser : statut Refusée + e-mail courtois');
  }

  /* ── 8. Avis et site public ───────────────────────────────────── */
  section('Avis et site public');
  {
    await go('/admin/avis/nouveau');
    await page.type('#texte', 'Avis de test sans accord'); await page.type('#prenom', 'Léa B.'); await page.type('#trajet', 'Nice → Lyon');
    await act('form .btn--primary');
    ok((await q1(`select accord_publication from public.reviews where prenom = 'Léa B.'`)).accord_publication === false, 'avis ajouté sans accord de publication');
    ok((await qa('select * from public.reviews')).length === 4, '4 avis en base (les 3 du site importés + 1)');
    // Synchronisation du site (scripts/prepare.mjs) dans une copie temporaire
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-prepare-'));
    fs.mkdirSync(path.join(tmp, 'content'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'content/data'), path.join(tmp, 'content/data'), { recursive: true });
    for (const x of ['lib', 'styles', 'node_modules']) fs.symlinkSync(path.join(ROOT, x), path.join(tmp, x));
    // public : js et css copiés (prepare.mjs les réécrit), le reste en lien
    fs.mkdirSync(path.join(tmp, 'public'));
    for (const x of fs.readdirSync(path.join(ROOT, 'public'))) {
      if (x === 'js' || x === 'css') fs.cpSync(path.join(ROOT, 'public', x), path.join(tmp, 'public', x), { recursive: true });
      else fs.symlinkSync(path.join(ROOT, 'public', x), path.join(tmp, 'public', x));
    }
    for (const x of fs.readdirSync(path.join(ROOT, 'content'))) if (x !== 'data') fs.symlinkSync(path.join(ROOT, 'content', x), path.join(tmp, 'content', x));
    await env.db.query(`update public.partners set logo_accord = false where raison_sociale like 'Brevi%'`);
    await run('node', [path.join(ROOT, 'scripts/prepare.mjs')], { cwd: tmp, env: env.env, encoding: 'utf8' });
    const avis = JSON.parse(fs.readFileSync(path.join(tmp, 'content/data/avis.json'), 'utf8'));
    const part = JSON.parse(fs.readFileSync(path.join(tmp, 'content/data/partenaires.json'), 'utf8'));
    const origAvis = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/data/avis.json'), 'utf8'));
    ok(avis.avis.length === 3 && !avis.avis.some((x) => x.prenom === 'Léa B.') && avis.avis.map((x) => x.texte).join() === origAvis.avis.map((x) => x.texte).join(), 'site : seuls les avis avec accord ; textes identiques aux avis actuels');
    const actifs = await qa(`select raison_sociale from public.partners where actif and logo_accord and logo_path is not null`);
    ok(part.partenaires.length === actifs.length && !part.partenaires.some((x) => /Brevi/.test(x.nom)) && part.partenaires.every((x) => x.afficher && x.logo), `bandeau : uniquement les actifs avec accord (${part.partenaires.length})`, part.partenaires.map((x) => x.nom).join());
    fs.rmSync(tmp, { recursive: true, force: true });
    await env.db.query(`update public.partners set logo_accord = true where raison_sociale like 'Brevi%'`);
    await go('/admin/avis');
    await clickText('Mettre à jour le site');
    ok(hooks.length === 1, '« Mettre à jour le site » déclenche le build hook Netlify');
  }

  /* ── 9. E-mails ───────────────────────────────────────────────── */
  section('E-mails');
  {
    await go('/admin/emails?modele=relance_contact');
    const sd = await page.$eval('iframe.adm-preview', (f) => f.getAttribute('srcdoc'));
    ok(sd.includes('logo') && sd.includes('Se désinscrire') && /SIRET|SAS|moveocompare\.fr/.test(sd), 'aperçu d\'un modèle : base commune (logo, pied légal), désinscription');
    const n = mails().length;
    await act('main li form button[type=submit]');
    ok(mails().slice(n).length === 1 && mails().slice(n)[0].to[0] === ADMIN_EMAIL && mails().slice(n)[0].subject.startsWith('[TEST]'), 'envoi test d\'un modèle à vous');
    ok((await text()).includes('Journal') && (await page.$$('.adm-table tbody tr')).length >= 10, 'journal de tous les e-mails (type, destinataire, date, statut)');
    await go(`/admin/leads/${lead.id}`);
    await page.click('details summary.btn');
    await page.type('#fm-subject', ' : précision');
    const k = mails().length;
    await clickText('Envoyer', 'details');
    const fm = mails().slice(k);
    ok(fm.length === 1 && fm[0].to[0] === 'camille@exemple.fr' && fm[0].html.includes('Bonjour Camille'), '« Écrire un e-mail » depuis la fiche, mis en forme Moveocompare');
    ok((await text()).includes('E-mail libre'), 'journal des e-mails visible sur la fiche');
  }

  /* ── 10. RGPD ─────────────────────────────────────────────────── */
  section('RGPD');
  {
    const hugo = await q1(`select id from public.leads where prenom = 'Hugo'`);
    await env.db.query(`insert into public.emails (type, destinataire, sujet, lead_id, statut) values ('test', 'hugo@exemple.fr', 'x', $1, 'test')`, [hugo.id]);
    await go(`/admin/leads/${hugo.id}`);
    await page.click('details.adm-card summary');
    const refused = await clickText('Supprimer définitivement');
    ok(/SUPPRIMER/.test(refused) && (await q1('select count(*)::int c from public.leads where id = $1', [hugo.id])).c === 1, 'sans taper SUPPRIMER : rien n\'est supprimé');
    await page.click('details.adm-card summary');
    await page.type('#confirm', 'SUPPRIMER');
    await clickText('Supprimer définitivement');
    ok((await q1('select count(*)::int c from public.leads where id = $1', [hugo.id])).c === 0 && (await q1(`select count(*)::int c from public.emails where destinataire = 'hugo@exemple.fr'`)).c === 0, 'suppression : lead effacé, e-mails anonymisés');
    const old = await q1(`insert into public.leads (prenom, telephone, email, created_at) values ('Ancien', '0600000000', 'ancien@exemple.fr', now() - interval '3 years 1 day') returning id`);
    await env.db.query(`insert into public.emails (type, destinataire, sujet, lead_id, statut) values ('test', 'ancien@exemple.fr', 'x', $1, 'test')`, [old.id]);
    const recent = (await q1('select count(*)::int c from public.leads')).c - 1;
    const out = path.join(ROOT, '.next/cache/test-jobs.mjs');
    const purged = (await run('node', ['-e', `import(${JSON.stringify(out)}).then(async (m) => { console.log(await m.purge()); process.exit(0); })`], { cwd: ROOT, env: env.env, encoding: 'utf8' })).trim();
    ok(purged === '1' && (await q1('select count(*)::int c from public.leads')).c === recent && (await q1(`select count(*)::int c from public.emails where destinataire = 'ancien@exemple.fr'`)).c === 0,
      'suppression automatique après 3 ans : le lead ancien est purgé, les récents restent, e-mails anonymisés', purged);
  }

  /* ── 11. Double authentification ──────────────────────────────── */
  section('Double authentification');
  {
    await go('/admin/reglages');
    await (await btn('Activer la double authentification')).click();
    await page.waitForSelector('img.adm-qr', { timeout: 10000 });
    ok(true, 'activation : QR code affiché');
    if (SHOTS) await shotPair('14-reglages-2fa', '/admin/reglages', { keep: true });
    await page.type('#mfa-code', '000000');
    await (await btn('Activer')).click();
    await page.waitForFunction(() => document.body.innerText.includes('Code incorrect'), { timeout: 10000 });
    ok(true, 'mauvais code refusé');
    await page.$eval('#mfa-code', (e) => { e.value = ''; });
    await page.type('#mfa-code', TOTP_OK);
    await (await btn('Activer')).click();
    await page.waitForFunction(() => document.body.innerText.includes('Double authentification activée'), { timeout: 10000 });
    ok(true, 'bon code : double authentification activée');
    await go('/admin');
    ok(new URL(page.url()).pathname === '/admin', 'session en cours conservée (niveau aal2)');
    const lo = await btn('Déconnexion');
    await page.evaluate(() => document.querySelector('details.adm-nav')?.setAttribute('open', ''));
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), lo.click()]);
    await page.waitForFunction(() => location.pathname === '/admin/connexion', { timeout: 10000 });
    ok(true, 'déconnexion');
    await login(ADMIN_EMAIL, PASSWORDS[ADMIN_EMAIL]);
    ok(page.url().includes('etape=code'), 'connexion : le code est demandé');
    await go('/admin/leads');
    ok(new URL(page.url()).pathname === '/admin/connexion', 'mot de passe seul (aal1) : aucune page du back-office accessible');
    const aal1 = (await page.cookies()).find((c) => c.name === 'mc_admin_at').value;
    await go('/admin/connexion?etape=code');
    await page.type('#code', '999999'); await page.click('button[type=submit]');
    await page.waitForFunction(() => document.body.innerText.includes('Code incorrect'), { timeout: 10000 });
    await page.$eval('#code', (e) => { e.value = ''; });
    await page.type('#code', TOTP_OK);
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), page.click('button[type=submit]')]);
    await page.waitForFunction(() => location.pathname === '/admin', { timeout: 10000 });
    ok(aal1 && new URL(page.url()).pathname === '/admin', 'mauvais code refusé, bon code : accès au tableau de bord');
  }

  /* ── Captures (ordinateur et iPhone) ──────────────────────────── */
  if (SHOTS) {
    section('Captures');
    const camille = lead.id, cand = appId;
    const partner = (await q1(`select id from public.partners where raison_sociale = 'Transports Test'`)).id;
    const review = (await q1(`select id from public.reviews order by ordre, created_at limit 1`)).id;
    const list = [
      ['02-tableau-de-bord', '/admin'], ['03-leads', '/admin/leads'], ['04-fiche-lead', `/admin/leads/${camille}`], ['05-fiche-lead-apercu-envoi', `/admin/leads/${camille}?apercu=client#apercu`],
      ['06-partenaires', '/admin/partenaires'], ['07-fiche-partenaire', `/admin/partenaires/${ps[1].id}`], ['08-partenaire-converti', `/admin/partenaires/${partner}`],
      ['09-candidatures', '/admin/candidatures'], ['10-fiche-candidature', `/admin/candidatures/${cand}`], ['11-avis', '/admin/avis'], ['12-avis-edition', `/admin/avis/${review}`],
      ['13-emails', '/admin/emails?modele=mise_en_relation'], ['14-reglages', '/admin/reglages'],
    ];
    for (const [name, url] of list) await shotPair(name, url);
    const anon = await browser.createBrowserContext();
    const ap = await anon.newPage();
    for (const [w, dir, mob] of [[1440, 'ordinateur', false], [390, 'iphone', true]]) {
      await ap.setViewport({ width: w, height: mob ? 844 : 900, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob });
      await ap.goto(BASE + '/admin/connexion', { waitUntil: 'networkidle0' });
      await ap.screenshot({ path: path.join(SHOTS, dir, '01-connexion.png') });
      if (!mob) { await ap.goto(BASE + '/devenir-partenaire', { waitUntil: 'networkidle0' }); await ap.screenshot({ path: path.join(SHOTS, dir, '15-devenir-partenaire.png'), fullPage: true }); }
    }
    await anon.close();
    ok(true, `captures écrites dans ${SHOTS}`);
  }

  ok(!errors.length, 'aucune erreur JavaScript dans les pages', errors.join(' | '));
} catch (e) {
  ok(false, 'le parcours s\'est interrompu', e.stack);
  try { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'erreur.png'), fullPage: true }); } catch { /* */ }
} finally {
  await browser.close();
  const log = env.log();
  if (/rror|\[devis\]|\[partenaire\]/.test(log)) console.log('\nJournal du serveur (erreurs et avertissements) :\n' + log.split('\n').filter((l) => /rror|\[devis\]|\[partenaire\]/.test(l)).slice(0, 12).join('\n'));
  await env.stop();
  console.log(`\n${pass} ✓  ${fail} ✗`);
  process.exit(fail ? 1 : 0);
}

async function shotPair(name, url, { keep = false } = {}) {
  for (const [w, dir, mob] of [[1440, 'ordinateur', false], [390, 'iphone', true]]) {
    fs.mkdirSync(path.join(SHOTS, dir), { recursive: true });
    if (keep) { if (!mob) await page.screenshot({ path: path.join(SHOTS, dir, name + '.png'), fullPage: true }); continue; }
    await page.setViewport({ width: w, height: mob ? 844 : 1000, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob });
    await go(url);
    await page.screenshot({ path: path.join(SHOTS, dir, name + '.png'), fullPage: true });
  }
  await page.setViewport({ width: 1440, height: 1000 });
}
async function shotsPublic(p, name) {
  for (const [w, dir, mob] of [[1440, 'ordinateur', false], [390, 'iphone', true]]) {
    fs.mkdirSync(path.join(SHOTS, dir), { recursive: true });
    await p.setViewport({ width: w, height: mob ? 844 : 900, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob });
    await p.screenshot({ path: path.join(SHOTS, dir, `16-${name}.png`) });
  }
}
