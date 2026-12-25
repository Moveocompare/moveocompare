// Route d'envoi POST /api/devis : validation serveur, piège à robots, limite 5 demandes / heure / IP,
// source calculée, e-mails (mode test : rien n'est envoyé, chaque e-mail est écrit dans .resend-outbox/).
// Lancé par tests/run-all.mjs (serveur démarré avec RESEND_TEST_MODE=1).
import fs from 'node:fs';
import path from 'node:path';
import { computeSource } from '../lib/lead/source.ts';

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
const OUTBOX = process.env.OUTBOX || new URL('../.resend-outbox/', import.meta.url).pathname;
let pass = 0, fail = 0, ip = 0;
const ok = (c, label, extra = '') => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (extra ? '  → ' + extra : '')); } };
// Les e-mails utilisent des espaces insécables (typographie française) : les contrôles de contenu lisent une
// version où elles redeviennent des espaces ordinaires ; m.raw garde l'e-mail tel qu'envoyé.
const NBSP = /\u00a0/g;
const mails = () => { try { return fs.readdirSync(OUTBOX).sort().map((f) => { const m = JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8')); return { ...m, raw: m, subject: m.subject.replace(NBSP, ' '), text: m.text.replace(NBSP, ' '), html: m.html.replace(NBSP, ' ') }; }); } catch (e) { return []; } };
const fields = (m) => Object.fromEntries((m?.text || '').split('\n').map((l) => l.match(/^([^:]+?) : (.*)$/)).filter(Boolean).map((x) => [x[1], x[2]]));
const iso = (d) => d.toISOString().slice(0, 10);
const inDays = (n) => iso(new Date(Date.now() + n * 864e5));

const LEAD = () => ({
  website: '', prenom: 'Camille', tel: '06 12 34 56 78', email: 'camille@exemple.fr', consentement: true,
  dep: { label: '12 Rue de la République 69002 Lyon', cp: '69002', city: 'Lyon', citycode: '69382', lat: 45.7626, lon: 4.8357 },
  arr: { label: '8 Rue de Rivoli 75004 Paris', cp: '75004', city: 'Paris', citycode: '75104', lat: 48.8556, lon: 2.3567 },
  date: inDays(40), flex: 'semaine', type: 't3', etageDep: '3-4', ascDep: 'non', etageArr: '0', ascArr: '',
  quantite: 'normal', volumeManuel: null, volumeSource: '', services: ['emballage'], moment: 'soir',
  estimationAffichee: '1 900 – 2 690 €', page: '/villes/demenagement-lyon',
  attribution: { utm_source: '', utm_medium: '', utm_campaign: '', utm_term: '', utm_content: '', gclid: '', landing: '/villes/demenagement-lyon', referrer: 'https://www.google.fr/' },
});
const post = async (body, { raw = false, ipAddr, type = 'application/json' } = {}) => {
  const res = await fetch(BASE + 'api/devis', { method: 'POST', headers: { 'Content-Type': type, 'X-Forwarded-For': ipAddr || `10.20.${Math.floor(ip / 250)}.${(ip++ % 250) + 1}` }, body: raw ? body : JSON.stringify(body) });
  let data = {}; try { data = await res.json(); } catch (e) { /* pas de JSON */ }
  return { status: res.status, data };
};

console.log('\nRoute /api/devis');
{
  const n = mails().length;
  const r = await post(LEAD());
  const m = mails().slice(n), mi = m.find((x) => x.to[0] === 'contact@moveocompare.fr'), mc = m.find((x) => x.to[0] === 'camille@exemple.fr');
  const f = fields(mi);
  ok(r.status === 200 && r.data.ok === true && m.length === 2, 'demande valide : 200, 2 e-mails préparés (aucun envoi réel en mode test)', JSON.stringify(r));
  ok(mi && mi.from === 'Moveocompare <bonjour@mail.moveocompare.fr>' && mi.reply_to === 'camille@exemple.fr' && /^Nouvelle demande · Lyon → Paris · T3 · \d\d\/\d\d\/\d{4} · SEO$/.test(mi.subject) && mi.html.includes('<html') && mi.text.length > 200,
    'e-mail interne : à contact@, expéditeur Moveocompare <bonjour@mail.moveocompare.fr>, version HTML et version texte', mi && mi.subject);
  ok(f['Page d\'arrivée sur le site'] === '/villes/demenagement-lyon' && f['Site référent'] === 'https://www.google.fr/' && f['GCLID'] === '—' && f['Source (utm_source)'] === '—' && /^seo /.test(f['Source calculée']),
    'e-mail interne : origine complète (page d\'arrivée, référent, gclid, utm) et source calculée « seo »', JSON.stringify(f).slice(0, 300));
  ok(f['Étage au départ'] === '3e ou 4e étage' && f['Ascenseur au départ'] === 'Non' && f['Ascenseur à l\'arrivée'] === 'Sans objet' && f['Services souhaités'] === 'Emballage des cartons' && f['Téléphone'] === '06 12 34 56 78' && /€/.test(f['Estimation (calcul serveur)']),
    'e-mail interne : champs de la demande et estimation recalculée par le serveur', JSON.stringify(f).slice(0, 300));
  ok(mc && mc.reply_to === 'contact@moveocompare.fr' && /Merci Camille, c'est bien reçu\./.test(mc.text) && /Lyon → Paris/.test(mc.text) && /Votre estimation : [\d\s\u00a0]+€ à [\d\s\u00a0]+€/.test(mc.text) && /01 89 62 92 42/.test(mc.text),
    'e-mail client : récapitulatif, estimation, téléphone ; réponse à contact@', mc && mc.text.slice(0, 160));
  ok(mc && /prefers-color-scheme: dark/.test(mc.html) && /color-scheme" content="light dark"/.test(mc.html), 'e-mails lisibles en mode sombre (couleurs adaptées)');
  // Refonte des modèles : objet, aperçu, logo, contenu, honnêteté
  ok(mc && /^Lyon → Paris : votre estimation, [\d\s ]+€ à [\d\s ]+€$/.test(mc.subject), 'e-mail client : objet « Départ → Arrivée : votre estimation, min à max »', mc && mc.subject);
  ok(mc && mc.html.includes('Les déménageurs de votre trajet vous appellent en général sous 24 h. Voici comment ça se passe.') && /display:none[^>]*>Les déménageurs de votre trajet/.test(mc.html), 'e-mail client : texte d\'aperçu caché en tête');
  const logoOk = (h) => /<td class="em-pill" bgcolor="#ffffff" style="background-color:#ffffff;background-image:linear-gradient\(#ffffff,#ffffff\);border-radius:12px;padding:12px 16px"><a [^>]+><img src="https:\/\/moveocompare\.fr\/brand\/logo-email@2x\.png" width="160" height="28" alt="Moveocompare"/.test(h) && !/<svg/i.test(h) && !/logo-email-sombre/.test(h);
  ok(mi && mc && logoOk(mi.html) && logoOk(mc.html), 'en-tête : logo PNG 2x (160 px, alt « Moveocompare ») dans une pastille blanche arrondie (rayon 12 px, marges 12 × 16 px), aucun SVG');
  ok(mc && /jusqu'à 5/.test(mc.text) && !/\b(5|cinq) déménageurs\b/.test(mc.text) && /En général sous 24 h : Ils vous appellent[^\n]*Créneau préféré : le soir\./.test(mc.text) && /sans obligation/.test(mc.text),
    'e-mail client : 3 étapes, « jusqu\'à 5 » (aucun nombre garanti), créneau repris', mc && mc.text.slice(0, 400));
  ok(mc && /Pensez à répondre aux numéros inconnus/.test(mc.text) && /Estimation indicative : le devis définitif dépend du déménageur\./.test(mc.text) && /checklist-demenagement["?#]/.test(mc.html) && /calcul-volume-demenagement["?#]/.test(mc.html) && !/moveocompare\.fr\/[^"]*\.html/.test(mc.html),
    'e-mail client : encadré numéros inconnus, mention indicative, liens checklist et calculateur');
  const foot = 'Vous recevez cet e-mail suite à votre demande de devis sur moveocompare.fr.';
  ok(mc && mc.html.includes(foot) && mc.text.includes(foot) && /href="tel:\+33189629242"/.test(mc.html) && mc.html.includes('mailto:contact@moveocompare.fr'), 'pied de page : téléphone cliquable, e-mail, site, raison de l\'envoi');
  ok(mc && mi && [mc, mi].every((m) => /^MOVEOCOMPARE SASU au capital de 6\s?500\s?€/m.test(m.text) && /RCS Paris 924\s?869\s?936/.test(m.text) && !/Telilani|Abdel/.test(m.text + m.html) && /SIRET 924/.test(m.text) && /67 rue Saint-Jacques/.test(m.text) && /Médiateur(?:\s|\u00a0|\u202f)*: CM2C, cm2c\.net/.test(m.text) && /Médiateur(?:\s|&nbsp;|&#8239;|&#160;|\u00a0|\u202f)*: CM2C, cm2c\.net/.test(m.html)), 'pied des e-mails : mention légale de la société (MOVEOCOMPARE SASU, capital, siège, RCS, SIRET), aucun nom de personne, « Médiateur : CM2C, cm2c.net »');
  ok(mi && new RegExp('href="tel:\\+33612345678"').test(mi.html) && mi.html.includes('mailto:camille@exemple.fr') && /Moment d'appel : Soir/.test(mi.text), 'e-mail interne : téléphone et e-mail cliquables, créneau en haut');
  const copie = (mi?.text || '').split(/À COPIER POUR LE DÉMÉNAGEUR\n-+\n/)[1]?.split('\n--\n')[0] || '';
  ok(/Départ : 12 Rue de la République/.test(copie) && /Logement : T3/.test(copie) && /06 12 34 56 78/.test(copie) && !/GCLID|utm|Source|référent|Estimation|€/i.test(copie), 'e-mail interne : bloc « À copier pour le déménageur » complet, sans l\'origine ni l\'estimation', copie.slice(0, 300));
  // Espaces insécables (e-mail tel qu'envoyé) : nombre et unité, milliers, « à » entre deux prix, avant : ; ! ?
  const visible = (h) => h.replace(/<head>[\s\S]*?<\/head>/, '').replace(/<div style="display:none[\s\S]*?<\/div>/, '').split(/<[^>]+>/).join('\n');
  const typoBad = (t) => [/\d (m³|km|h|€)(?![\p{L}\d])/u, /\d \d{3}(?!\d)/, /€ à \d/, /\d € ?à/, / [:;!?]/].filter((r) => r.test(t)).map((r) => (t.match(r) || [''])[0]);
  const typo = [mc, mi].flatMap((m) => [m.raw.subject, m.raw.text, visible(m.raw.html)]).flatMap(typoBad);
  const nb = ' ';
  ok(mc && typo.length === 0 && mc.raw.text.includes(`30${nb}m³`) && new RegExp(`\\d${nb}km`).test(mc.raw.text) && mc.raw.html.includes(`24${nb}h`) && new RegExp(`\\d${nb}\\d{3}${nb}€${nb}à${nb}\\d${nb}\\d{3}${nb}€`).test(mc.raw.html) && mc.raw.subject.includes(`€${nb}à${nb}`),
    'espaces insécables dans les 2 modèles (objet, HTML, texte) : 30 m³, 489 km, 24 h, 3 220 €, « à » entre deux prix, avant : ; ! ?', typo.slice(0, 6).map((x) => JSON.stringify(x)).join(' '));
  ok(mc && !/<span[^>]*font-size:20px[^>]*>à<\/span>/.test(mc.raw.html) && /€ à \d/.test(visible(mc.raw.html)), 'bloc prix : le « à » entre les prix a la taille du reste de la ligne');
  const SPAM = /gratuit|urgent|offre|promo|garanti|100 ?%|gagn|cadeau|félicitations|cliquez|argent|crédit|!!|\$\$|€€/i;
  ok(mc && mi && !SPAM.test(mc.subject) && !SPAM.test(mi.subject) && !SPAM.test('Les déménageurs de votre trajet vous appellent en général sous 24 h. Voici comment ça se passe.') && mc.subject === mc.subject.normalize() && !/[A-Z]{6,}/.test(mc.subject),
    'objets et texte d\'aperçu : aucun mot déclencheur d\'anti-spam, pas de majuscules criardes', [mc?.subject, mi?.subject].join(' | '));
}
{
  const n = mails().length;
  const corse = { ...LEAD(), arr: { label: 'Cours Napoléon 20000 Ajaccio', cp: '20000', city: 'Ajaccio', citycode: '2A004', lat: 41.9192, lon: 8.7386 } };
  const r = await post(corse);
  const m = mails().slice(n), mi = m.find((x) => x.to[0] === 'contact@moveocompare.fr'), mc = m.find((x) => x.to[0] === 'camille@exemple.fr');
  ok(r.status === 200 && mi && /^HORS ZONE · Nouvelle demande · Lyon → Ajaccio · T3 · /.test(mi.subject) && mc && /^Lyon → Ajaccio : votre demande de devis est bien reçue$/.test(mc.subject) && /Devis sur mesure/.test(mc.html),
    'hors zone (Corse) : « HORS ZONE » en tête de l\'objet interne ; client : devis sur mesure, sans prix inventé', [mi?.subject, mc?.subject].join(' | '));
}
{
  const n = mails().length;
  const r = await post({ ...LEAD(), website: 'https://spam.example' });
  ok(r.status === 200 && r.data.ok && mails().length === n, 'piège à robots rempli : réponse « reçu », aucun e-mail', JSON.stringify(r));
}
{
  const cases = [
    ['prénom vide', { prenom: '  ' }], ['téléphone invalide', { tel: '12345' }], ['e-mail invalide', { email: 'camille@' }],
    ['consentement absent', { consentement: false }], ['date passée', { date: inDays(-5) }], ['date trop lointaine', { date: inDays(800) }],
    ['date mal formée', { date: '15/07/2027' }], ['logement inconnu', { type: 'chateau' }], ['étage inconnu', { etageArr: '12' }],
    ['ascenseur manquant au 3e', { ascDep: '' }], ['service inconnu', { services: ['piano'] }], ['volume absurde', { volumeManuel: 5000 }],
    ['adresse de départ vide', { dep: { label: '' } }], ['code postal invalide', { arr: { ...LEAD().arr, cp: '7500' } }], ['flexibilité inconnue', { flex: 'jamais' }],
  ];
  const bad = [];
  const n = mails().length;
  for (const [name, patch] of cases) { const r = await post({ ...LEAD(), ...patch }); if (r.status !== 400 || r.data.ok !== false || !r.data.errors?.length) bad.push(`${name} → ${r.status}`); }
  ok(bad.length === 0 && mails().length === n, `validation serveur : ${cases.length} champs invalides refusés (400), aucun e-mail`, bad.join(', '));
  const house = await post({ ...LEAD(), type: 'maison', etageDep: '', ascDep: '' });
  ok(house.status === 200, 'maison : pas d\'étage ni d\'ascenseur demandé au départ', JSON.stringify(house));
  const r1 = await post('prenom=x', { raw: true, type: 'application/x-www-form-urlencoded' });
  const r2 = await post('{pas du json', { raw: true });
  const r3 = await post(JSON.stringify({ ...LEAD(), estimationAffichee: 'x'.repeat(30000) }), { raw: true });
  ok(r1.status === 415 && r2.status === 400 && r3.status === 413, 'format non JSON (415), JSON illisible (400), demande trop longue (413)', [r1.status, r2.status, r3.status].join(','));
}
{
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post(LEAD(), { ipAddr: '10.99.99.99' })).status);
  const other = await post(LEAD(), { ipAddr: '10.99.99.98' });
  const r = await post(LEAD(), { ipAddr: '10.99.99.99' });
  ok(codes.join(',') === '200,200,200,200,200,429' && other.status === 200 && r.status === 429 && /plusieurs demandes/.test(r.data.message), 'anti-spam : 5 demandes par heure et par IP, la 6e refusée (429), une autre IP passe', codes.join(','));
}
{
  const n = mails().length;
  const r = await post({ ...LEAD(), email: 'echec@exemple.fr' });
  ok(r.status === 502 && r.data.ok === false && /n'a pas abouti/.test(r.data.message) && mails().length === n, 'panne de Resend (simulée) : erreur 502, message clair, aucun e-mail client', JSON.stringify(r));
}
{
  const S = (a) => computeSource(a);
  const t = [
    [S({ gclid: 'abc', referrer: 'https://www.google.fr/' }), 'google_ads'], [S({ utm_source: 'google', utm_medium: 'cpc' }), 'google_ads'],
    [S({ referrer: 'https://chatgpt.com/' }), 'ia'], [S({ utm_source: 'chatgpt.com' }), 'ia'], [S({ referrer: 'https://www.perplexity.ai/search?q=x' }), 'ia'],
    [S({ referrer: 'https://gemini.google.com/app' }), 'ia'], [S({ referrer: 'https://claude.ai/chat/1' }), 'ia'], [S({ referrer: 'https://copilot.microsoft.com/' }), 'ia'],
    [S({ referrer: 'https://www.google.fr/' }), 'seo'], [S({ referrer: 'https://www.bing.com/search?q=x' }), 'seo'], [S({ referrer: 'https://duckduckgo.com/' }), 'seo'],
    [S({}), 'direct'], [S({ referrer: 'https://www.facebook.com/' }), 'autre'], [S({ utm_source: 'newsletter' }), 'autre'],
  ];
  const bad = t.map(([got, want], i) => (got === want ? '' : `${i}:${got}≠${want}`)).filter(Boolean);
  ok(bad.length === 0, 'source calculée : google_ads, ia (chatgpt, perplexity, gemini, claude, copilot), seo, direct, autre', bad.join(', '));
  const n = mails().length;
  await post({ ...LEAD(), attribution: { ...LEAD().attribution, gclid: 'Cj0KCQ', utm_source: 'google', utm_medium: 'cpc', utm_campaign: 'lyon-hiver', referrer: '' } });
  const f = fields(mails().slice(n).find((x) => x.to[0] === 'contact@moveocompare.fr'));
  ok(/^google_ads /.test(f['Source calculée'] || '') && f['GCLID'] === 'Cj0KCQ' && f['Campagne (utm_campaign)'] === 'lyon-hiver', 'visite Google Ads : gclid et campagne dans l\'e-mail, source « google_ads »', JSON.stringify(f).slice(0, 200));
}
{
  const src = ['app', 'lib', 'public/js'].flatMap((d) => fs.readdirSync(new URL(`../${d}`, import.meta.url), { recursive: true }).map((f) => `${d}/${f}`)).filter((f) => /\.(ts|tsx|mjs|js)$/.test(f));
  const leaks = src.filter((f) => /re_[A-Za-z0-9]{8,}|359a5eac|web3forms\.com\/submit/.test(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')));
  const env = fs.readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  ok(leaks.length === 0 && /^RESEND_API_KEY=$/m.test(env), 'aucune clé dans le code (Resend, ancienne clé Web3Forms) ; .env.example sans valeur', leaks.join(', '));
}
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
