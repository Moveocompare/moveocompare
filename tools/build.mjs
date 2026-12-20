// Moveocompare : met à jour les pages HTML du site.
//  - toutes les pages : en-tête (logo), pied de page, scripts communs ;
//  - accueil (index.html) : page entière, générée ici.
// Le contenu des autres pages (villes, blog, pages légales, merci, 404) se modifie
// directement dans leur fichier HTML : cet outil ne touche qu'à l'en-tête et au pied de page.
// Utilisation : node tools/build.mjs   (depuis la racine du site, Node 18 ou plus)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://moveocompare.fr';
const PHONE_DISPLAY = '01 89 62 92 42';
const PHONE_INTL = '+33189629242';
const EMAIL = 'contact@moveocompare.fr';
const CITIES = [['paris', 'Paris'], ['lyon', 'Lyon'], ['marseille', 'Marseille'], ['bordeaux', 'Bordeaux'], ['toulouse', 'Toulouse'], ['nice', 'Nice']];

const ICON = {
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  phone: '<path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M7 7l10 10M17 7L7 17"/>',
  voicemail: '<circle cx="6.5" cy="12" r="3.5"/><circle cx="17.5" cy="12" r="3.5"/><path d="M6.5 15.5h11"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/>',
};
const icon = (n, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[n]}</svg>`;
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const stripTags = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

/* ── Logo (piste A) : « move », un carton à la place du « o », « compare » ── */
export const BOX = (c, a, k) => `<rect x="8" y="12" width="48" height="44" rx="9" fill="${c}"/><rect x="27" y="12" width="10" height="20" fill="${a}"/><path d="M8 26h48" stroke="${k}" stroke-width="4"/>`;
const logo = (dark = false) => `<span class="logo${dark ? ' logo--dark' : ''}" aria-hidden="true">move<svg class="logo__o" viewBox="8 12 48 44" focusable="false">${dark ? BOX('#fff', '#8db8ff', '#0b1b3a') : BOX('#0b1b3a', '#2563eb', '#fff')}</svg><span class="logo__c">compare</span></span>`;

/* ── En-tête et pied de page communs ──────────────────────────────────── */
function header({ p, isHome, hasForm }) {
  const abs = p === '/';
  const home = abs ? '/' : (p || './');
  const anchor = (id) => (isHome ? `#${id}` : abs ? `/#${id}` : `${p}index.html#${id}`);
  const est = hasForm ? '#estimation' : anchor('estimation');
  const blog = abs ? '/blog.html' : `${p}blog.html`;
  const arrow = icon('arrow', 'icon--sm');
  return `<a class="skip-link" href="#contenu">Aller au contenu</a>
<header class="site-header">
  <div class="container site-header__inner">
    <a class="brand" href="${home}" >${logo()}<span class="sr-only">Moveocompare, accueil</span></a>
    <nav class="site-nav" aria-label="Navigation principale">
      <a href="${anchor('comment-ca-marche')}">Comment ça marche</a>
      <a href="${anchor('prix')}">Prix</a>
      <a href="${anchor('faq')}">Questions</a>
    </nav>
    <a class="header-phone" href="tel:${PHONE_INTL}" aria-label="Appelez-nous au ${PHONE_DISPLAY}">${icon('phone')}<span class="header-phone__txt" aria-hidden="true">${PHONE_DISPLAY}</span></a>
    <a class="btn btn--dark" href="${est}" data-goto-form>Estimer mon déménagement</a>
    <button class="menu-btn" type="button" data-menu-toggle aria-expanded="false" aria-controls="mobile-menu" aria-label="Ouvrir le menu"><span class="menu-btn__bars"></span></button>
  </div>
</header>
<div class="mobile-menu" id="mobile-menu" hidden>
  <div class="mobile-menu__panel">
    <nav aria-label="Navigation mobile">
      <a href="${anchor('comment-ca-marche')}">Comment ça marche ${arrow}</a>
      <a href="${anchor('prix')}">Prix ${arrow}</a>
      <a href="${anchor('faq')}">Questions fréquentes ${arrow}</a>
      <a href="${blog}">Blog ${arrow}</a>
    </nav>
    <a class="btn btn--dark btn--lg btn--block" href="${est}" data-goto-form>Estimer mon déménagement</a>
    <a class="mobile-menu__phone" href="tel:${PHONE_INTL}">Une question ? Appelez-nous<strong>${PHONE_DISPLAY}</strong></a>
  </div>
</div>
`;
}

function footer({ p, hasForm, sticky, extra = [] }) {
  const abs = p === '/';
  const link = (f) => (abs ? `/${f}` : `${p}${f}`);
  const anchorHome = (id) => (abs ? `/#${id}` : `${p}index.html#${id}`);
  const scripts = ['js/site.js', ...(hasForm ? ['js/tarifs.js', 'js/lead-form.js'] : []), ...extra];
  return `<footer class="site-footer" data-footer>
  <div class="container">
    <div class="footer__grid">
      <div class="footer__brand">
        <a class="brand" href="${abs ? '/' : (p || './')}" >${logo(true)}<span class="sr-only">Moveocompare, accueil</span></a>
        <p>Une estimation chiffrée, puis les devis des déménageurs qui couvrent votre trajet. Gratuit pour les particuliers.</p>
        <a class="footer__phone" href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>
      </div>
      <div>
        <p class="footer__title">Le service</p>
        <ul class="footer__list">
          <li><a href="${anchorHome('comment-ca-marche')}">Comment ça marche</a></li>
          <li><a href="${anchorHome('faq')}">Questions fréquentes</a></li>
          <li><a href="${link('blog.html')}">Blog</a></li>
          <li><a href="mailto:${EMAIL}">${EMAIL}</a></li>
          <li><a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></li>
        </ul>
      </div>
      <div>
        <p class="footer__title">Déménagement par ville</p>
        <ul class="footer__list">
          ${CITIES.map(([s, n]) => `<li><a href="${link(`villes/demenagement-${s}.html`)}">Déménagement ${n}</a></li>`).join('\n          ')}
        </ul>
      </div>
      <div>
        <p class="footer__title">Informations</p>
        <ul class="footer__list">
          <li><a href="${link('mentions-legales.html')}">Mentions légales</a></li>
          <li><a href="${link('cgu.html')}">Conditions d'utilisation</a></li>
          <li><a href="${link('politique-confidentialite.html')}">Confidentialité</a></li>
          <li><a href="${link('cookies.html')}">Cookies</a></li>
        </ul>
      </div>
    </div>
    <div class="footer__legal" data-legal-identity hidden></div>
    <div class="footer__bottom">
      <p style="margin:0">© <span data-year>2026</span> Moveocompare</p>
      <button type="button" data-cookie-settings>Gérer les cookies</button>
    </div>
  </div>
</footer>
${sticky ? `<div class="sticky-cta" data-sticky-cta aria-hidden="true"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form tabindex="-1"><span data-sticky-label>Estimer mon déménagement</span></a></div>\n` : ''}<div class="cookie" id="cookie-banner" role="region" aria-label="Choix des cookies" hidden>
  <p><strong>Mesure d'audience</strong>Avec votre accord, nous utilisons Google Analytics et le suivi de conversion Google Ads pour savoir comment le site est utilisé. Vous pouvez changer d'avis à tout moment. <a href="${link('cookies.html')}">En savoir plus</a></p>
  <div class="cookie__actions">
    <button type="button" class="btn btn--choice" data-consent="refuse">Refuser</button>
    <button type="button" class="btn btn--choice" data-consent="accept">Accepter</button>
  </div>
</div>
<script>try{if(!localStorage.getItem('cookieConsent'))document.getElementById('cookie-banner').hidden=false;}catch(e){}</script>
${scripts.map((s) => `<script src="${link(s)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

/* Typographie française : espaces insécables, ponctuation des grands titres */
function typo(html) {
  html = html.replace(/<(h[1-3]|summary)([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, inner) =>
    `<${tag}${attrs}>${inner.replace(/([a-zà-ÿ])([.,])(?=\s|$|<)/g, '$1<span class="pk">$2</span>')}</${tag}>`);
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/).map((part, i) => (i % 2 ? part
    : part.replace(/>([^<]+)</g, (m, t) => '>' + t.replace(/ ([:;?!»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;') + '<'))).join('');
}

/* ── Moteur de prix et exemples (mêmes fichiers que le site) ─────────── */
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/tarifs.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/exemples.js'), 'utf8').replace("typeof window !== 'undefined' ? window : globalThis", 'window'), ctx);
const P = ctx.window.MC_PRICING;
const EX = ctx.window.MC_EXAMPLES;
const EXDATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/exemples-devis.json'), 'utf8'));

/* Logos partenaires écrits dans la page (visibles sans JavaScript) ; site.js les
   remplace ensuite par le bandeau défilant. Même règle de taille : surface égale. */
function partnersHTML() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/partenaires.json'), 'utf8'));
  const list = (data.partenaires || []).filter((x) => x && x.afficher === true && x.logo && x.nom);
  if (!list.length) return '<div class="logos" data-partners hidden><ul class="logos__track"></ul></div>';
  const items = list.map((x) => {
    const b = fs.readFileSync(path.join(ROOT, x.logo));
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20); // en-tête PNG
    const hh = Math.round(Math.max(28, Math.min(56, Math.sqrt(5200 / (w / h)))));
    return `<li class="logos__item"><img src="${escAttr(x.logo)}" alt="${escAttr(x.nom)}" width="${Math.round(hh * w / h)}" height="${hh}" style="height:${hh}px" loading="lazy" decoding="async"></li>`;
  }).join('');
  return `<div class="logos" data-partners><ul class="logos__track">${items}</ul></div>`;
}

/* ── Accueil ──────────────────────────────────────────────────────────── */
const FAQ = [ // 4 thèmes × 4 questions ; réponses courtes, un mot clé en gras
  { theme: 'Le prix', items: [
    { q: 'Est-ce vraiment gratuit pour moi ?', a: `Oui, <strong>entièrement gratuit</strong>, de l'estimation aux devis. Ce sont les déménageurs qui nous versent une commission, et seulement quand une mission est conclue avec eux.` },
    { q: 'L\'estimation est-elle fiable ?', a: `C'est un <strong>ordre de grandeur</strong> calculé avec la distance, le volume, l'étage et la saison. Le détail s'affiche avec « Pourquoi ce prix ? ». Seul le devis du déménageur fait foi.` },
    { q: 'Le prix peut-il changer le jour J ?', a: `Pas si les informations du devis sont justes : le prix y est <strong>ferme</strong>. Un volume plus gros ou un accès non signalé (étage, portage) peut entraîner un supplément : décrivez tout dès le départ.` },
    { q: 'Que comprend un devis de déménagement ?', a: `Le volume, la date, les accès, la formule, l'assurance et un <strong>prix TTC</strong>. Demandez-le toujours écrit et détaillé : c'est lui qui engage le déménageur.` },
  ] },
  { theme: 'Le déménagement', items: [
    { q: 'Faut-il une visite à domicile ?', a: `<strong>Pas toujours.</strong> Pour un studio ou un T2, un appel ou une visite vidéo suffit souvent. Pour une maison ou un accès difficile, une visite permet un devis plus juste.` },
    { q: 'Que se passe-t-il en cas de casse ?', a: `Le déménageur est <strong>responsable</strong> des biens transportés, dans la limite de la valeur déclarée au devis. Notez les dégâts le jour même sur la lettre de voiture, puis confirmez par écrit sous 10 jours.` },
    { q: 'Puis-je déménager vers ou depuis l\'étranger ?', a: `Notre estimation couvre les <strong>trajets en France</strong>. Pour l'étranger, appelez-nous : nous vous dirons honnêtement si un déménageur partenaire peut s'en charger.` },
    { q: 'Combien de temps à l\'avance réserver ?', a: `En haute saison (juin à septembre, fins de mois), <strong>4 à 6 semaines</strong> à l'avance. Le reste de l'année, 2 à 3 semaines suffisent souvent.` },
  ] },
  { theme: 'Vos données', items: [
    { q: 'Que deviennent mes coordonnées ?', a: `Elles sont transmises <strong>uniquement aux déménageurs de votre trajet</strong>. Jamais revendues, jamais utilisées pour vous envoyer de la publicité.` },
    { q: 'Pourquoi demander mon numéro ?', a: `Pour que les déménageurs puissent <strong>préciser votre volume</strong> et vos accès avant de chiffrer. Il n'est demandé qu'après l'estimation.` },
    { q: 'Vais-je être démarché ?', a: `<strong>Non.</strong> Seuls les déménageurs de votre trajet vous contactent, et uniquement pour votre déménagement. Pas de newsletter, pas d'appels pour autre chose.` },
    { q: 'Puis-je faire supprimer mes données ?', a: `Oui, <strong>à tout moment</strong> : écrivez à <a href="mailto:${EMAIL}">${EMAIL}</a> et nous les effaçons.` },
  ] },
  { theme: 'Après la demande', items: [
    { q: 'Combien de devis vais-je recevoir ?', a: `<strong>Jusqu'à 5</strong>, selon les déménageurs disponibles sur votre trajet et à vos dates. En pleine saison, parfois moins : nous préférons vous le dire.` },
    { q: 'Qui va me contacter, et quand ?', a: `Les déménageurs de votre trajet, en général <strong>sous 24 heures</strong>. Chacun vous contacte une seule fois pour établir son devis.` },
    { q: 'Suis-je obligé d\'accepter un devis ?', a: `<strong>Non, jamais.</strong> Les devis sont gratuits et sans engagement : vous comparez, vous choisissez, ou vous ne donnez pas suite.` },
    { q: 'Et si je change d\'avis ?', a: `Prévenez simplement les déménageurs qui vous ont contacté. Si vous avez déjà <strong>signé un devis</strong>, ses conditions d'annulation s'appliquent : lisez-les avant de signer.` },
  ] },
];
const FAQ_ALL = FAQ.flatMap((g) => g.items);
const CALLS = [ // journal d'appels illustratif : aucun vrai nom, aucune heure
  ['missed', 'Déménageur', 'Appel manqué'],
  ['voicemail', 'Déménageur', 'Messagerie'],
  ['bell', 'Rappel', 'Rappeler demain ?'],
  ['message', 'Déménageur', '« Devis : sur place uniquement »'],
  ['missed', 'Déménageur', 'Appel manqué'],
  ['phone', 'Déménageur', 'Pas de réponse'],
];
const VS = [ // « Seul » / « Avec Moveocompare » : chaque ligne face à son équivalent
  ['Appeler les déménageurs un par un', 'Une seule demande, en 2&nbsp;minutes'],
  ['Répéter dix fois la même chose', 'Le prix avant votre numéro'],
  ['Découvrir le prix à la fin', 'Les déménageurs vous rappellent'],
];

const place = (n) => EX.place(EXDATA, n);
const DEMO = (() => { // trajet de démonstration du téléphone : Lyon → Bordeaux, T3
  const dep = { label: 'Lyon', city: 'Lyon', lat: 45.764, lon: 4.8357, cp: '69001' };
  const arr = { label: 'Bordeaux', city: 'Bordeaux', lat: 44.8378, lon: -0.5792, cp: '33000' };
  const vol = P.autoVolume('t3', 'normal');
  return { est: P.estimate({ dep, arr, type: 't3', volume: vol, etage: 0, mois: 3, services: [] }), vol };
})();
const HELPBAND = `<div class="helpband">
        <p>Pas trouvé votre réponse ? Appelez-nous au <a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></p>
        <a class="btn btn--ghost" href="tel:${PHONE_INTL}">${icon('phone')}Appeler</a>
      </div>`;

const phoneTop = (n) => `<div class="ps__top"><span class="ps__back">${icon('back', 'icon--sm')}Retour</span><span>Étape ${n} sur 7</span>${icon('close', 'icon--sm')}</div>
          <div class="ps__bar"><span style="width:${Math.round(n / 7 * 100)}%"></span></div>
          <p class="ps__trip">Votre déménagement : <strong>Lyon → Bordeaux</strong>, ${P.num(DEMO.est.km)} km${n > 2 ? ', T3' : ''}</p>`;
const PHONE = `<div class="phone" aria-hidden="true">
      <div class="phone__screen">
        <div class="ps is-active" data-ps="1">
          ${phoneTop(2)}
          <p class="ps__title">Vous quittez quel type de logement ?</p>
          <div class="ps__tiles">
            <span>Studio<small>environ 10 m³</small></span>
            <span>T2<small>environ 20 m³</small></span>
            <span class="is-on">T3<small>environ 30 m³</small>${icon('check', 'icon--sm')}</span>
            <span>Maison<small>environ 60 m³</small></span>
          </div>
        </div>
        <div class="ps" data-ps="2">
          ${phoneTop(6)}
          <p class="ps__title">Votre estimation</p>
          <div class="ps__estimate">
            <p class="ps__label">Prix habituel pour votre déménagement</p>
            <p class="ps__price">${P.euros(DEMO.est.bas)}<br>– ${P.euros(DEMO.est.haut)}</p>
            <p class="ps__meta">${P.num(DEMO.est.km)} km, environ ${DEMO.vol} m³</p>
            <p class="ps__why">Pourquoi ce prix ?</p>
          </div>
          <span class="ps__btn">Recevoir mes devis gratuits</span>
        </div>
        <div class="ps ps--done" data-ps="3">
          <span class="ps__check">${icon('check')}</span>
          <p class="ps__title">Vos devis arrivent</p>
          <p class="ps__text">Les déménageurs de votre trajet vous contactent, en général sous 24 heures.</p>
          <ul class="ps__list">
            <li>${icon('check', 'icon--sm')}Demande envoyée</li>
            <li>${icon('check', 'icon--sm')}Transmise aux déménageurs de votre trajet</li>
            <li class="is-next"><span></span>Premiers appels sous 24 h</li>
          </ul>
        </div>
      </div>
    </div>`;

const STEPS = [
  ['Vous décrivez votre déménagement', 'Le trajet, le logement, l\'étage, la date. Une question par écran, une réponse d\'un geste.'],
  ['Vous voyez le prix', 'Une fourchette chiffrée s\'affiche avant de laisser la moindre coordonnée, avec le détail du calcul.'],
  ['Les déménageurs vous rappellent', 'Jusqu\'à 5 devis de déménageurs qui couvrent votre trajet, en général sous 24 heures. Vous choisissez librement.'],
];

const homeMain = () => `
<section class="hero hero--home" data-hero aria-labelledby="hero-title">
  <div class="container">
    <div class="hero__grid">
      <div class="hero__main">
        <h1 id="hero-title">Votre déménagement au bon prix, sans passer vos soirées au téléphone.</h1>
        <p class="lede">Indiquez votre trajet : le prix s'affiche tout de suite. Ensuite, les déménageurs qui couvrent ce trajet vous envoient leurs devis.</p>
        <div id="estimation">
          <div class="lead-mount" data-lead-form>
            <noscript><p class="notice">Le formulaire nécessite JavaScript. Vous pouvez aussi nous écrire à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p></noscript>
          </div>
        </div>
      </div>
      <figure class="hero__photo">
        <img src="assets/img/accueil-couple-cartons-960.webp" srcset="assets/img/accueil-couple-cartons-560.webp 560w, assets/img/accueil-couple-cartons-960.webp 960w" sizes="(min-width: 1000px) 40vw, 100vw" width="960" height="1200" alt="Un couple assis parmi les cartons de leur nouveau logement" fetchpriority="high" decoding="async">
        ${EX.deck(EXDATA, P)}
      </figure>
    </div>
  </div>
</section>

<section class="trust" data-trust aria-label="Déménageurs partenaires">
  <div class="container trust__inner">
    <p class="trust__label">Nos déménageurs partenaires</p>
    ${partnersHTML()}
    <p class="trust__rating" data-rating hidden></p>
  </div>
</section>

<section class="section section--sky" id="comment-ca-marche" aria-labelledby="ccm-title">
  <div class="container">
    <div class="section__head">
      <span class="kicker">Comment ça marche</span>
      <h2 id="ccm-title">Deux minutes de questions. Aucun coup de fil à passer.</h2>
    </div>
    <div class="story" data-story>
      <div class="story__stage">
        <div class="story__tabs" role="tablist" aria-label="Étapes">
          ${STEPS.map((s, i) => `<button type="button" role="tab" class="story__tab" data-story-tab="${i + 1}" aria-selected="${i === 0}"><span>${i + 1}</span><span class="sr-only"> : ${s[0]}</span></button>`).join('\n          ')}
        </div>
        ${PHONE}
      </div>
      <ol class="story__steps">
        ${STEPS.map((s, i) => `<li class="story__step${i === 0 ? ' is-active' : ''}" data-story-step="${i + 1}"><span class="story__n">${i + 1}</span><div><h3>${s[0]}</h3><p>${s[1]}</p></div></li>`).join('\n        ')}
      </ol>
    </div>
    <p class="section__cta"><a class="btn btn--dark btn--lg" href="#estimation" data-goto-form>Commencer mon estimation ${icon('arrow')}</a></p>
  </div>
</section>

<section class="section section--navy" aria-labelledby="eviter-title">
  <div class="container">
    <div class="section__head">
      <span class="kicker">Ce que vous évitez</span>
      <h2 id="eviter-title">Déménager coûte assez cher. Inutile d'y laisser aussi vos soirées.</h2>
    </div>
    <div class="vs" data-vs>
      <div class="vs__col vs__col--alone">
        <h3 class="vs__label">Seul</h3>
        <div class="phone phone--vs phone--dull" aria-hidden="true">
          <div class="phone__screen">
            <div class="cl">
              <p class="cl__kicker">Journal d'appels</p>
              <p class="cl__title">Récents</p>
              <ul class="cl__list">
                ${CALLS.map(([ic, who, what], i) => `<li class="cl__row${ic === 'missed' ? ' is-missed' : ''}"><span class="cl__ic">${icon(ic === 'missed' ? 'phone' : ic, 'icon--sm')}</span><span><b>${who}</b><small>${what}</small></span></li>`).join('\n                ')}
              </ul>
            </div>
          </div>
        </div>
        <ul class="vs__list">
          ${VS.map(([no]) => `<li><span class="vs__mark vs__mark--no">${icon('close', 'icon--sm')}</span><span class="sr-only">Sans nous : </span>${no}</li>`).join('\n          ')}
        </ul>
      </div>
      <span class="vs__arrow" aria-hidden="true">${icon('arrow')}</span>
      <div class="vs__col vs__col--with">
        <h3 class="vs__label">Avec Moveocompare</h3>
        <div class="phone phone--vs phone--glow" aria-hidden="true">
          <div class="phone__screen">
            <div class="lk">
              <div class="lk__notif">
                <p class="lk__app"><svg class="lk__logo" viewBox="8 12 48 44" focusable="false">${BOX('#0b1b3a', '#2563eb', '#fff')}</svg>Moveocompare</p>
                <p class="lk__title">Votre estimation est prête</p>
                <p class="lk__price">930&nbsp;€ à 1&#8239;070&nbsp;€</p>
                <p class="lk__next">${icon('check', 'icon--sm')}3 déménageurs vont vous rappeler</p>
              </div>
            </div>
          </div>
        </div>
        <ul class="vs__list">
          ${VS.map(([, yes]) => `<li><span class="vs__mark vs__mark--yes">${icon('check', 'icon--sm')}</span>${yes}</li>`).join('\n          ')}
        </ul>
      </div>
    </div>
    <p class="vs__cta"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form>Estimer mon déménagement ${icon('arrow')}</a></p>
  </div>
</section>

<section class="section section--warm" id="prix" aria-labelledby="prix-title">
  <div class="container">
    <div class="section__head">
      <span class="kicker">Combien ça coûte</span>
      <h2 id="prix-title">Votre déménagement ressemble à…</h2>
      <p class="lede">Choisissez votre logement et un trajet proche du vôtre : voici ce que trois déménageurs pourraient vous proposer.</p>
      <p class="ex__illus ex__illus--head" data-ex-label${EXDATA.illustratif ? '' : ' hidden'}>${EXDATA.etiquette}</p>
    </div>
    <div class="ex" data-ex data-ex-type="t2">
      ${EX.render(EXDATA, P, { type: 't2', trip: 0 })}
    </div>
  </div>
</section>

<section class="section" id="avis" data-reviews aria-labelledby="avis-title" hidden>
  <div class="container">
    <div class="section__head">
      <span class="kicker">Avis</span>
      <h2 id="avis-title">Ils ont déménagé avec nous.</h2>
    </div>
    <p class="reviews__summary" data-reviews-summary></p>
    <div class="quotes"></div>
    <p class="reviews__more" hidden><a class="text-link" href="#" data-reviews-link target="_blank" rel="noopener">Laisser un avis ${icon('arrow', 'icon--sm')}</a></p>
  </div>
</section>

<section class="section" id="qui" aria-labelledby="qui-title">
  <div class="container">
    <ul class="stats" data-stats hidden></ul>
    <div class="founder" data-founder hidden>
      <figure class="founder__photo" data-founder-photo style="margin:0"></figure>
      <div>
        <span class="kicker">Qui est derrière</span>
        <h2 data-founder-name></h2>
        <p class="founder__role" data-founder-role></p>
        <div class="founder__text" data-founder-text></div>
        <p class="founder__phone">Une question ? Appelez-moi au <a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></p>
      </div>
    </div>
    <div class="founder founder--fallback" data-founder-fallback>
      <div>
        <span class="kicker">Qui est derrière</span>
        <h2 id="qui-title">Un service indépendant, et un vrai numéro de téléphone.</h2>
        <div class="founder__text">
          <p>Moveocompare n'est ni un centre d'appels ni un annuaire. Vous décrivez votre déménagement, nous transmettons votre demande aux seuls déménageurs qui couvrent votre trajet.</p>
          <p>Nous sommes rémunérés par les déménageurs, uniquement quand une mission est conclue avec eux. Vous ne payez jamais Moveocompare.</p>
        </div>
      </div>
      <div class="callbox">
        <p class="callbox__label">Une question avant de commencer ?</p>
        <a class="callbox__num" href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>
        <p class="callbox__meta">Numéro non surtaxé</p>
      </div>
    </div>
  </div>
</section>

<section class="section section--warm" id="faq" aria-labelledby="faq-title">
  <div class="container">
    <div class="faqx" data-faq-tabs>
      <span class="kicker">Questions fréquentes</span>
      <h2 id="faq-title" class="faqx__title">Vos questions, nos réponses.</h2>
      <div class="faqx__tabs" role="tablist" aria-label="Thèmes">
        ${FAQ.map((g, k) => `<button type="button" role="tab" class="faqx__tab" id="faq-tab-${k + 1}" aria-controls="faq-panel-${k + 1}" aria-selected="${k === 0}"${k ? ' tabindex="-1"' : ''}>${g.theme}</button>`).join('\n        ')}
      </div>
      ${FAQ.map((g, k) => `<div class="faqx__panel${k === 0 ? ' is-active' : ''}" id="faq-panel-${k + 1}" role="tabpanel" aria-labelledby="faq-tab-${k + 1}">
        <h3 class="faqx__theme">${g.theme}</h3>
        ${g.items.map((f, i) => `<details class="acc" name="faq-${k + 1}"${i === 0 ? ' open' : ''}>
          <summary><span>${f.q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
          <div class="acc__a"><p>${f.a}</p></div>
        </details>`).join('\n        ')}
      </div>`).join('\n      ')}
      ${HELPBAND}
    </div>
  </div>
</section>

<section class="final" aria-labelledby="final-title">
  <figure class="final__bg">
    <img src="assets/img/appel-final-pieces-cartons-1920.webp" srcset="assets/img/appel-final-pieces-cartons-960.webp 960w, assets/img/appel-final-pieces-cartons-1920.webp 1920w" sizes="100vw" width="1920" height="1280" alt="" loading="lazy" decoding="async">
  </figure>
  <div class="container final__grid">
    <div>
      <h2 id="final-title">Dans deux minutes, vous saurez combien coûte votre déménagement.</h2>
      <p>Et vous n'aurez donné votre numéro qu'après avoir vu le prix.</p>
    </div>
    <div class="final__card">
      <div class="lead-mount" data-lead-form></div>
    </div>
  </div>
</section>`;

function homeHead() {
  const title = 'Moveocompare : le prix de votre déménagement, puis les devis';
  const desc = 'Indiquez votre trajet : une estimation chiffrée tout de suite, puis les devis des déménageurs qui couvrent votre trajet. Gratuit, sans engagement.';
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'Moveocompare', url: `${SITE}/`, logo: `${SITE}/assets/logo/icon-512.png`, email: EMAIL, contactPoint: { '@type': 'ContactPoint', telephone: PHONE_INTL, email: EMAIL, contactType: 'customer service', availableLanguage: 'French' } },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Moveocompare', inLanguage: 'fr-FR', publisher: { '@id': `${SITE}/#organization` } },
    { '@type': 'FAQPage', mainEntity: FAQ_ALL.map((f) => ({ '@type': 'Question', name: stripTags(f.q), acceptedAnswer: { '@type': 'Answer', text: stripTags(f.a) } })) },
  ] };
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${escAttr(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${SITE}/">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}/">
<meta property="og:title" content="${escAttr(title)}">
<meta property="og:description" content="${escAttr(desc)}">
<meta property="og:image" content="${SITE}/assets/logo/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Moveocompare">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<meta name="theme-color" content="#0b1b3a">
<link rel="preload" href="assets/fonts/jakarta-800.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" as="image" href="assets/img/accueil-couple-cartons-960.webp" imagesrcset="assets/img/accueil-couple-cartons-560.webp 560w, assets/img/accueil-couple-cartons-960.webp 960w" imagesizes="(min-width: 1000px) 40vw, 100vw" fetchpriority="high">
<link rel="stylesheet" href="css/site.css">
<script>document.documentElement.classList.add('js')</script>
<!-- Google tag (Google Ads AW-18203640088) : chargé sur toutes les pages.
     Mode consentement : aucun cookie publicitaire avant accord du visiteur. -->
<script>
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
(function(){var ok=false;try{ok=localStorage.getItem('cookieConsent')==='accepted';}catch(e){}
var v=ok?'granted':'denied';gtag('consent','default',{ad_storage:v,ad_user_data:v,ad_personalization:v,analytics_storage:v});})();
gtag('js',new Date());gtag('config','AW-18203640088');
</script>
<script async src="https://www.googletagmanager.com/gtag/js?id=AW-18203640088"></script>
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>`;
}

/* FAQ des pages villes : même composant que l'accueil (cartes, une question ouverte,
   bande d'appel). Sans onglets : moins de 5 questions. Convertit l'ancien balisage
   en deux colonnes ; sans effet une fois la page convertie. */
function cityFaq(main) {
  const m = main.match(/<div class="container"><div class="faq">[\s\S]*?<\/div><\/div><\/div>/);
  if (!m) return main;
  const items = [...m[0].matchAll(/<summary><span>([\s\S]*?)<\/span>[\s\S]*?<\/summary>\s*<div class="faq__a">([\s\S]*?)<\/div>/g)];
  const html = `<div class="container"><div class="faqx faqx--plain">
    ${items.map(([, q, a], i) => `<details class="acc" name="faq-ville"${i === 0 ? ' open' : ''}>
      <summary><span>${q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
      <div class="acc__a">${a.trim()}</div>
    </details>`).join('\n    ')}
    ${HELPBAND}
  </div></div>`;
  return main.replace(m[0], html);
}

/* ── Écriture ─────────────────────────────────────────────────────────── */
const PAGES = ['index.html', '404.html', 'merci.html', 'blog.html', 'cgu.html', 'cookies.html', 'mentions-legales.html', 'politique-confidentialite.html',
  ...CITIES.map(([s]) => `villes/demenagement-${s}.html`), ...fs.readdirSync(path.join(ROOT, 'blog')).filter((f) => f.endsWith('.html')).map((f) => `blog/${f}`)];

for (const rel of PAGES) {
  const file = path.join(ROOT, rel);
  const old = fs.readFileSync(file, 'utf8');
  const isHome = rel === 'index.html';
  const p = rel === '404.html' ? '/' : '../'.repeat(rel.split('/').length - 1);
  const hasForm = isHome || old.includes('js/lead-form.js');
  const sticky = isHome || old.includes('data-sticky-cta');
  const headPart = isHome ? homeHead() : old.slice(0, old.indexOf('</head>') + 7);
  let main = isHome ? `<main id="contenu">\n${homeMain()}\n</main>` : old.slice(old.indexOf('<main'), old.indexOf('</main>') + 7);
  if (rel.startsWith('villes/')) main = cityFaq(main);
  const html = typo(`${headPart.replace(/css\/site(\.min)?\.css/, 'css/site.min.css')}\n<body>\n${header({ p, isHome, hasForm })}${main}\n${footer({ p, hasForm, sticky, extra: isHome ? ['js/exemples.js'] : [] })}`);
  fs.writeFileSync(file, html);
}
/* Feuille de style minifiée servie aux visiteurs (css/site.css reste la source à modifier) */
const css = fs.readFileSync(path.join(ROOT, 'css/site.css'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([{};,>])\s*/g, '$1')
  .replace(/:\s+/g, ':')
  .replace(/;}/g, '}')
  .trim();
fs.writeFileSync(path.join(ROOT, 'css/site.min.css'), css + '\n');
console.log(`${PAGES.length} pages mises à jour · css/site.min.css : ${Math.round(css.length / 1024)} Ko`);
