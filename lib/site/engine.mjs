// Moveocompare : moteur des pages (appelé par Next.js à la construction, voir app/[[...slug]]/page.tsx).
//  - toutes les pages : en-tête, pied de page, scripts communs ;
//  - accueil, blog, articles (content/blog/*.mdx) et outils : pages entières, générées ici ;
//  - villes, pages légales, merci, 404 (content/pages/…) : contenu écrit à la main, en-tête et pied générés.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { mdxToHtml } from './mdx.mjs';
import { SITE, CITIES, KEPT } from './routes.mjs';
import { makeSeo, VILLES, V, TRAJETS, NOUVELLES, HUB, cityRel, TOP_TRAJETS } from './seo.mjs';
import { MC_PRICING } from '../tarifs.ts';

/* Dossiers du projet Next.js : public/ (fichiers servis tels quels), content/ (contenus) */
const ROOT = process.cwd();
const PUB = (p) => path.join(ROOT, 'public', p);
const CONTENT = (p) => path.join(ROOT, 'content', p);
const PHONE_DISPLAY = '01 89 62 92 42';
const PHONE_INTL = '+33189629242';
const EMAIL = 'contact@moveocompare.fr';

/* Texte unique des boutons vers le formulaire : la récompense, pas la tâche */
const CTA = 'Voir mon prix';
const ICON = {
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  phone: '<path d="M5 4h3.5l1.8 4.5-2.3 1.4a11 11 0 0 0 6.1 6.1l1.4-2.3L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.6 20 4 13.4 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  close: '<path d="M7 7l10 10M17 7L7 17"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  voicemail: '<circle cx="6.5" cy="12" r="3.5"/><circle cx="17.5" cy="12" r="3.5"/><path d="M6.5 15.5h11"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/>',
  cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2"/>',
};
const icon = (n, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON[n]}</svg>`;
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const stripTags = (s) => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Logo : public/brand/ (tools/brand.mjs). Texte en tracés, 405 × 72 ; le nom est lu par le texte « sr-only » du lien.
const logo = (dark = false, p = '') => `<img class="logo" src="${p}brand/${dark ? 'logo-fond-nuit' : 'logo'}.svg" width="405" height="72" alt=""${dark ? ' loading="lazy"' : ''} decoding="async">`;
const ICONE = '<polygon points="32,0 64,16 32,32 0,16" fill="#E2B57A"/><polygon points="0,16 32,32 32,72 0,56" fill="#B07C42"/><polygon points="32,32 64,16 64,56 32,72" fill="#C8935A"/><polygon points="12,10 20,6 52,22 44,26" fill="#2563EB"/>';

/* ── En-tête et pied de page communs ──────────────────────────────────── */
function header({ p, isHome, hasForm, blogActive = false }) {
  const cur = blogActive ? ' aria-current="page"' : '';
  const abs = p === '/';
  const home = abs ? '/' : (p || './');
  const anchor = (id) => (isHome ? `#${id}` : abs ? `/#${id}` : `${p}index.html#${id}`);
  const est = hasForm ? '#estimation' : anchor('estimation');
  const blog = abs ? '/blog.html' : `${p}blog.html`;
  const arrow = icon('arrow', 'icon--sm');
  return `<a class="skip-link" href="#contenu">Aller au contenu</a>
<header class="site-header">
  <div class="container site-header__inner">
    <a class="brand" href="${home}" >${logo(false, p)}<span class="sr-only">Moveocompare, accueil</span></a>
    <nav class="site-nav" aria-label="Navigation principale">
      <a href="${anchor('comment-ca-marche')}">Comment ça marche</a>
      <a href="${anchor('prix')}">Prix</a>
      <a href="${anchor('faq')}">Questions</a>
      <a href="${blog}"${cur}>Blog</a>
    </nav>
    <a class="header-phone" href="tel:${PHONE_INTL}" aria-label="Appelez-nous au ${PHONE_DISPLAY}">${icon('phone')}<span class="header-phone__txt" aria-hidden="true">${PHONE_DISPLAY}</span></a>
    <a class="btn btn--dark" href="${est}" data-goto-form>${CTA}</a>
    <button class="menu-btn" type="button" data-menu-toggle aria-expanded="false" aria-controls="mobile-menu" aria-label="Ouvrir le menu"><span class="menu-btn__bars"></span></button>
  </div>
</header>
<div class="mobile-menu" id="mobile-menu" hidden>
  <div class="mobile-menu__panel">
    <nav aria-label="Navigation mobile">
      <a href="${anchor('comment-ca-marche')}">Comment ça marche ${arrow}</a>
      <a href="${anchor('prix')}">Prix ${arrow}</a>
      <a href="${anchor('faq')}">Questions fréquentes ${arrow}</a>
      <a href="${blog}"${cur}>Blog ${arrow}</a>
    </nav>
    <a class="btn btn--primary btn--lg btn--block" href="${est}" data-goto-form>${CTA} ${icon('arrow')}</a>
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
        <a class="brand" href="${abs ? '/' : (p || './')}" >${logo(true, abs ? "/" : p)}<span class="sr-only">Moveocompare, accueil</span></a>
        <p>Une estimation chiffrée, puis les devis des déménageurs qui couvrent votre trajet. Gratuit pour les particuliers.</p>
        <a class="footer__phone" href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>
      </div>
      <div>
        <p class="footer__title">Le service</p>
        <ul class="footer__list">
          <li><a href="${anchorHome('comment-ca-marche')}">Comment ça marche</a></li>
          <li><a href="${anchorHome('faq')}">Questions fréquentes</a></li>
          <li><a href="${link('blog.html')}">Blog</a></li>
          ${TOOLS.map((t) => `<li><a href="${link(t.href)}">${t.nom}</a></li>`).join('\n          ')}
          <li><a href="mailto:${EMAIL}">${EMAIL}</a></li>
          <li><a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></li>
        </ul>
      </div>
      <div>
        <p class="footer__title">Déménagement par ville</p>
        <ul class="footer__list footer__list--cols">
          ${VILLES.map((v) => `<li><a href="${link(cityRel(v))}">${v.nom}</a></li>`).join('\n          ')}
        </ul>
        <p class="footer__title footer__title--next">Trajets fréquents</p>
        <ul class="footer__list">
          ${TOP_TRAJETS.map((t) => `<li><a href="${link(t.rel)}">${t.a.nom} – ${t.b.nom}</a></li>`).join('\n          ')}
          <li><a href="${link(HUB)}">Tous les trajets</a></li>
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
${sticky ? `<div class="sticky-cta" data-sticky-cta aria-hidden="true"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form tabindex="-1"><span data-sticky-label>${CTA}</span>${icon('arrow')}</a></div>\n` : ''}<div class="cookie" id="cookie-banner" role="region" aria-label="Choix des cookies" hidden>
  <p><strong>Mesure d'audience</strong> Avec votre accord, Google Analytics et Google Ads mesurent l'usage du site. Modifiable à tout moment. <a href="${link('cookies.html')}">En savoir plus</a></p>
  <div class="cookie__actions">
    <button type="button" class="btn btn--choice" data-consent="refuse">Tout refuser</button>
    <button type="button" class="btn btn--choice" data-consent="accept">Tout accepter</button>
  </div>
</div>
<script>try{if(!localStorage.getItem('cookieConsent'))document.getElementById('cookie-banner').hidden=false;}catch(e){}</script>
${scripts.map((s) => `<script src="${link(s)}" defer></script>`).join('\n')}
</body>
</html>
`;
}

/* Photo responsive : AVIF puis WebP, JPEG de repli (fichiers produits par tools/images.mjs) */
const IMG = (p, name) => (w, ext) => `${p}assets/img/${name}-${w}.${ext}`;
function picture({ p = '', name, widths, sizes, w, h, alt, lazy = false, high = false }) {
  const u = IMG(p, name);
  const set = (ext) => widths.map((x) => `${u(x, ext)} ${x}w`).join(', ');
  return `<picture><source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="${u(widths[widths.length - 1], 'jpg')}" srcset="${set('jpg')}" sizes="${sizes}" width="${w}" height="${h}" alt="${escAttr(alt)}"${lazy ? ' loading="lazy"' : ''}${high ? ' fetchpriority="high"' : ''} decoding="async"></picture>`;
}
const preloadImg = ({ p = '', name, widths, sizes }) => `<link rel="preload" as="image" type="image/avif" imagesrcset="${widths.map((x) => `${IMG(p, name)(x, 'avif')} ${x}w`).join(', ')}" imagesizes="${sizes}" fetchpriority="high">`;
/* Pages au contenu conservé (villes…) : une ancienne balise <img> WebP devient un <picture>,
   et son préchargement vise l'AVIF. Sans effet une fois la page convertie. */
function modernImages(html) {
  html = html.replace(/<img src="([^"]*)assets\/img\/([a-z-]+)-(\d+)\.webp" srcset="([^"]+)" sizes="([^"]+)" width="(\d+)" height="(\d+)" alt="([^"]*)"([^>]*)>/g, (m, p, name, w0, srcset, sizes, w, h, alt, rest) => {
    const widths = [...srcset.matchAll(/-(\d+)\.webp (\d+)w/g)].map((x) => +x[1]);
    if (!widths.every((x) => fs.existsSync(PUB(`assets/img/${name}-${x}.avif`)))) return m;
    return picture({ p, name, widths, sizes, w, h, alt: alt.replace(/&quot;/g, '"').replace(/&amp;/g, '&'), lazy: /loading="lazy"/.test(rest), high: /fetchpriority="high"/.test(rest) });
  });
  return html.replace(/<link rel="preload" as="image" href="([^"]*)assets\/img\/([a-z-]+)-\d+\.webp" imagesrcset="([^"]+)" imagesizes="([^"]+)" fetchpriority="high">/g, (m, p, name, set, sizes) => {
    const widths = [...set.matchAll(/-(\d+)\.webp (\d+)w/g)].map((x) => +x[1]);
    return preloadImg({ p, name, widths, sizes });
  });
}
/* En-tête <head> de toutes les pages : zone de sécurité iPhone, favicon 16 px, connexion
   anticipée au service d'adresses (pages avec formulaire). Sans effet si déjà présent. */
function headFix(head, p, hasForm) {
  head = head.replace('<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  if (!head.includes('favicon-16.png')) head = head.replace(/(<link rel="icon" href="([^"]*)brand\/favicon-32\.png" sizes="32x32" type="image\/png">)/, '$1\n<link rel="icon" href="$2brand/favicon-16.png" sizes="16x16" type="image/png">');
  if (hasForm && !head.includes('data.geopf.fr')) head = head.replace(/(<link rel="stylesheet")/, '<link rel="preconnect" href="https://data.geopf.fr" crossorigin>\n$1');
  return head;
}

/* Typographie française : espaces insécables, ponctuation des grands titres */
function typo(html) {
  html = html.replace(/<(h[1-3]|summary)([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, inner) =>
    `<${tag}${attrs}>${inner.replace(/([a-zà-ÿ])([.,])(?=\s|$|<)/g, '$1<span class="pk">$2</span>')}</${tag}>`);
  return html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/).map((part, i) => (i % 2 ? part
    : part.replace(/>([^<]+)</g, (m, t) => '>' + t.replace(/ ([:;?!»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;').replace(/(\d) ([–à]) (?=\d)/g, '$1&nbsp;$2&nbsp;') + '<'))).join('');
}

/* ── Moteur de prix et exemples (mêmes fichiers que le site) ─────────── */
const ctx = { window: { MC_PRICING } };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(PUB('js/exemples.js'), 'utf8').replace("typeof window !== 'undefined' ? window : globalThis", 'window'), ctx);
const P = ctx.window.MC_PRICING;
const EX = ctx.window.MC_EXAMPLES;
const EXDATA = JSON.parse(fs.readFileSync(CONTENT('data/exemples-devis.json'), 'utf8'));

/* Logos partenaires : écrits dans la page. Défilement horizontal continu en CSS (transform),
   sans script : la liste est écrite deux fois (la copie est masquée aux lecteurs d'écran),
   la piste recule de la moitié de sa largeur, en boucle. Mouvement réduit : liste fixe. */
const PARTNERS = (() => {
  const data = JSON.parse(fs.readFileSync(CONTENT('data/partenaires.json'), 'utf8'));
  return (data.partenaires || []).filter((x) => x && x.afficher === true && x.logo && x.nom);
})();
function partnersHTML(p = '') {
  if (!PARTNERS.length) return '';
  const items = (copy) => PARTNERS.map((x) => {
    const b = fs.readFileSync(PUB(x.logo));
    const w = b.readUInt32BE(16), h = b.readUInt32BE(20); // en-tête PNG
    // « echelle » (partenaires.json) : hauteur relative, pour que les noms se lisent à la même taille
    const sc = Number(x.echelle) > 0 ? Number(x.echelle) : 1;
    const H = Math.round(40 * sc);
    return `<li class="logos__item"><img src="${escAttr(p + x.logo)}" alt="${copy ? '' : escAttr(x.nom)}" width="${Math.round(H * w / h)}" height="${H}"${sc !== 1 ? ` style="--s:${sc}"` : ''} loading="eager" decoding="async" fetchpriority="low"></li>`; // chargés tout de suite (les copies du bandeau défilant ne doivent jamais apparaître vides), en priorité basse, décodage hors du fil principal
  }).join('');
  return `<div class="marquee"><div class="marquee__track"><ul class="logos" data-partners>${items(false)}</ul><ul class="logos logos--copy" aria-hidden="true">${items(true)}</ul></div></div>`;
}
const trustHTML = (p = '') => `<section class="trust" data-trust aria-label="Déménageurs partenaires"${PARTNERS.length ? '' : ' hidden'}>
  <div class="container trust__inner">
    <p class="trust__label"${PARTNERS.length ? '' : ' hidden'}>Nos déménageurs partenaires</p>
    ${partnersHTML(p)}
  </div>
</section>`;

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
  { theme: 'Après', items: [
    { q: 'Combien de devis vais-je recevoir ?', a: `<strong>Jusqu'à 5</strong>, selon les déménageurs disponibles sur votre trajet et à vos dates. En pleine saison, parfois moins : nous préférons vous le dire.` },
    { q: 'Qui va me contacter, et quand ?', a: `Les déménageurs de votre trajet, en général <strong>sous 24 h</strong>. Chacun vous contacte une seule fois pour établir son devis.` },
    { q: 'Suis-je obligé d\'accepter un devis ?', a: `<strong>Non, jamais.</strong> Les devis sont gratuits et sans engagement : vous comparez, vous choisissez, ou vous ne donnez pas suite.` },
    { q: 'Et si je change d\'avis ?', a: `Prévenez simplement les déménageurs qui vous ont contacté. Si vous avez déjà <strong>signé un devis</strong>, ses conditions d'annulation s'appliquent : lisez-les avant de signer.` },
  ] },
];
const FAQ_ALL = FAQ.flatMap((g) => g.items);
const CALLS = [ // journal d'appels illustratif, 4 lignes : aucun vrai nom, aucune heure
  ['missed', 'Déménageur', 'Appel manqué'],
  ['voicemail', 'Déménageur', 'Messagerie'],
  ['bell', 'Rappel', 'Rappeler demain ?'],
  ['message', 'Déménageur', 'Devis : sur place uniquement'],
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
/* Outils gratuits : liens depuis le pied de page, les FAQ, les articles et les pages villes */
const TOOLS = [
  { href: 'outils/calcul-volume-demenagement.html', nom: 'Calculateur de volume', lien: 'calculateur de volume', titre: 'Calculer mon volume', texte: 'Vos meubles pièce par pièce : le total en m³ s\'affiche tout de suite.' },
  { href: 'outils/checklist-demenagement.html', nom: 'Checklist de déménagement', lien: 'checklist de déménagement', titre: 'Ma checklist de déménagement', texte: 'Les tâches à faire et leurs dates, de 2 mois avant jusqu\'après le jour J.' },
];
const toolLinks = (p, sauf = '') => `<div class="toolcards">${TOOLS.filter((t) => t.href !== sauf).map((t) => `<a class="toolcard" href="${p}${t.href}"><span><strong>${t.titre}</strong><span>${t.texte}</span></span>${icon('arrow')}</a>`).join('')}</div>`;
/* FAQ commune (accueil, villes, outils) : à gauche titre + numéro, à droite les questions.
   Sur mobile, le numéro passe sous la liste (ordre CSS). */
const FAQ_CALL = `<div class="faqx__call"><p>Une question ?</p><a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></div>`;
const faqSplit = ({ id, title, intro, inner, tabs = false }) => `<div class="faqx faqx--split"${tabs ? ' data-faq-tabs' : ''}>
      <div class="faqx__aside">
        <div class="faqx__head">
          <span class="kicker">Questions fréquentes</span>
          <h2 id="${id}" class="faqx__title">${title}</h2>
          <p class="faqx__intro">${intro}</p>
        </div>
        ${FAQ_CALL}
      </div>
      <div class="faqx__main">
        ${inner}
      </div>
    </div>`;

const phoneTop = (n) => `<div class="ps__top"><span class="ps__back">${icon('back', 'icon--sm')}${n === 1 ? 'Revenir' : 'Retour'}</span><span>Étape ${n} sur 8</span>${icon('close', 'icon--sm')}</div>
          <div class="ps__bar"><span style="width:${Math.round(n / 8 * 100)}%"></span></div>
          ${n > 2 ? `<p class="ps__trip">Votre déménagement : <strong>Lyon → Bordeaux</strong>, ${P.num(DEMO.est.km)} km, T3</p>` : ''}`;
const PHONE = `<div class="phone" aria-hidden="true">
      <div class="phone__screen">
        <div class="ps is-active" data-ps="1">
          ${phoneTop(1)}
          <p class="ps__title">Vous quittez quel type de logement ?</p>
          <div class="ps__tiles">
            <span>Studio<small>environ 10 m³</small></span>
            <span>T2<small>environ 20 m³</small></span>
            <span class="is-on">T3<small>environ 30 m³</small>${icon('check', 'icon--sm')}</span>
            <span>Maison<small>environ 60 m³</small></span>
          </div>
        </div>
        <div class="ps" data-ps="2">
          ${phoneTop(7)}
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
          <p class="ps__text">Les déménageurs de votre trajet vous contactent, en général sous 24 h.</p>
          <ul class="ps__list">
            <li>${icon('check', 'icon--sm')}Demande envoyée</li>
            <li>${icon('check', 'icon--sm')}Transmise aux déménageurs de votre trajet</li>
            <li class="is-next"><span></span>Premiers appels sous 24 h</li>
          </ul>
        </div>
      </div>
    </div>`;

const STEPS = [
  ['Vous décrivez votre déménagement', 'Le logement, le trajet, l\'étage, la date. Une question par écran, une réponse d\'un geste.'],
  ['Vous voyez le prix', 'Une fourchette chiffrée s\'affiche avant de laisser la moindre coordonnée, avec le détail du calcul.'],
  ['Les déménageurs vous rappellent', 'Jusqu\'à 5 devis de déménageurs qui couvrent votre trajet, en général sous 24 h. Vous choisissez librement.'],
];

const HERO_IMG = { name: 'accueil-couple-cartons', widths: [560, 960], sizes: '(min-width: 1000px) 456px, 100vw', w: 960, h: 1200, alt: 'Un couple assis parmi les cartons de leur nouveau logement', high: true };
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
        ${picture(HERO_IMG)}
        ${EX.deck(EXDATA, P)}
      </figure>
    </div>
  </div>
</section>

${trustHTML()}

<section class="figures" data-stats-wrap aria-label="Moveocompare en chiffres" hidden>
  <div class="container"><ul class="stats" data-stats></ul></div>
</section>

<section class="section section--sky section--fit" id="comment-ca-marche" aria-labelledby="ccm-title">
  <div class="container">
    <div class="story" data-story>
      <div class="story__head">
        <span class="kicker">Comment ça marche</span>
        <h2 id="ccm-title">Deux minutes de questions. Aucun coup de fil à passer.</h2>
      </div>
      <div class="story__stage">
        <div class="story__tabs" role="tablist" aria-label="Étapes">
          ${STEPS.map((s, i) => `<button type="button" role="tab" class="story__tab" data-story-tab="${i + 1}" aria-selected="${i === 0}"><span>${i + 1}</span><span class="sr-only"> : ${s[0]}</span></button>`).join('\n          ')}
        </div>
        ${PHONE}
      </div>
      <ol class="story__steps">
        ${STEPS.map((s, i) => `<li class="story__step${i === 0 ? ' is-active' : ''}" data-story-step="${i + 1}">
          <span class="story__n" aria-hidden="true">${i + 1}</span>
          <div class="story__txt"><h3><button type="button" class="story__btn" data-story-go="${i + 1}"${i === 0 ? ' aria-current="step"' : ''}>${s[0]}</button></h3><p>${s[1]}</p></div>
        </li>`).join('\n        ')}
      </ol>
      <p class="section__cta story__cta"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form>${CTA} ${icon('arrow')}</a></p>
    </div>
  </div>
</section>

<section class="section section--navy section--fit" aria-labelledby="eviter-title">
  <div class="container">
    <div class="section__head">
      <span class="kicker">Ce que vous évitez</span>
      <h2 id="eviter-title">Déménager coûte assez cher. Inutile d'y laisser aussi vos soirées.</h2>
    </div>
    <div class="vs" data-vs>
      <div class="vs__switch" role="group" aria-label="Comparer">
        <button type="button" class="vs__opt" data-vs-set="alone" aria-pressed="true">Seul</button>
        <button type="button" class="vs__opt" data-vs-set="with" aria-pressed="false">Avec Moveocompare</button>
      </div>
      <div class="vs__col vs__col--alone">
        <h3 class="vs__label">Seul</h3>
        <div class="vs__phone" aria-hidden="true">
          <div class="phone phone--vs phone--dull"><div class="phone__screen">
            <div class="cl">
              <p class="cl__title">Récents</p>
              <ul class="cl__list">
                ${CALLS.map(([ic, who, what]) => `<li class="cl__row"><span class="cl__ic">${icon(ic === 'missed' ? 'phone' : ic, 'icon--sm')}</span><span><b>${who}</b><small>${what}</small></span></li>`).join('\n                ')}
              </ul>
            </div>
          </div></div>
        </div>
        <ul class="vs__list">
          ${VS.map(([no]) => `<li><span class="vs__mark vs__mark--no">${icon('close', 'icon--sm')}</span><span class="sr-only">Seul : </span>${no}</li>`).join('\n          ')}
        </ul>
      </div>
      <div class="vs__col vs__col--with">
        <h3 class="vs__label">Avec Moveocompare</h3>
        <div class="vs__phone" aria-hidden="true">
          <div class="phone phone--vs"><div class="phone__screen">
            <div class="lk">
              <div class="lk__notif">
                <p class="lk__app"><svg class="lk__logo" viewBox="0 0 64 72" focusable="false" aria-hidden="true">${ICONE}</svg>Moveocompare</p>
                <p class="lk__title">Votre estimation est prête</p>
                <p class="lk__price">930&nbsp;€ à 1&#8239;070&nbsp;€</p>
                <p class="lk__next">${icon('check', 'icon--sm')}3 déménageurs vont vous rappeler</p>
              </div>
            </div>
          </div></div>
        </div>
        <ul class="vs__list">
          ${VS.map(([, yes]) => `<li><span class="vs__mark vs__mark--yes">${icon('check', 'icon--sm')}</span><span class="sr-only">Avec Moveocompare : </span>${yes}</li>`).join('\n          ')}
        </ul>
      </div>
    </div>
    <p class="vs__cta"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form>${CTA} ${icon('arrow')}</a></p>
  </div>
</section>

<section class="section section--warm" id="avis" data-reviews aria-labelledby="avis-title" hidden>
  <div class="container">
    <div class="section__head">
      <span class="kicker">Avis clients</span>
      <h2 id="avis-title">Ils ont déménagé avec nous.</h2>
    </div>
    <div class="quotes" data-quotes></div>
    <div class="quotes__dots" data-quotes-dots></div>
    <p class="quotes__src" data-reviews-src>Avis recueillis directement auprès de nos clients.</p>
    <p class="reviews__more" hidden><a class="text-link" href="#" data-reviews-link target="_blank" rel="noopener">Laisser un avis ${icon('arrow', 'icon--sm')}</a></p>
  </div>
</section>

<section class="section" id="prix" aria-labelledby="prix-title">
  <div class="container">
    <div class="section__head">
      <span class="kicker">Combien ça coûte</span>
      <h2 id="prix-title">Votre déménagement ressemble à…</h2>
      <p class="ex__illus" data-ex-label${EXDATA.illustratif ? '' : ' hidden'}>Exemple illustratif : noms et prix fictifs</p>
    </div>
    <div class="ex" data-ex data-ex-type="t2">
      ${EX.render(EXDATA, P, { type: 't2', trip: 0 })}
    </div>
  </div>
</section>


<section class="section section--warm" id="qui" aria-labelledby="qui-title">
  <div class="container">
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
      <div class="founder__main">
        <figure class="founder__avatar" data-founder-avatar hidden></figure>
        <div>
        <span class="kicker">Qui est derrière</span>
        <h2 id="qui-title">Un service indépendant, et un vrai numéro de téléphone.</h2>
        <p class="founder__sig" data-founder-sig hidden></p>
        <div class="founder__text">
          <p>Moveocompare n'est ni un centre d'appels ni un annuaire.<span class="m-hide"> Vous décrivez votre déménagement, nous transmettons votre demande aux seuls déménageurs qui couvrent votre trajet.</span></p>
          <p><span class="m-hide">Nous sommes rémunérés par les déménageurs, uniquement quand une mission est conclue avec eux. </span>Vous ne payez jamais Moveocompare.</p>
        </div>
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

<section class="section faq-sec" id="faq" aria-labelledby="faq-title">
  <div class="container">
    ${faqSplit({ id: 'faq-title', title: 'Vos questions, nos réponses.', intro: 'Les réponses aux questions qu\'on nous pose le plus souvent, classées par thème.', tabs: true, inner: `<div class="faqx__tabs" role="tablist" aria-label="Thèmes">
          ${FAQ.map((g, k) => `<button type="button" role="tab" class="faqx__tab" id="faq-tab-${k + 1}" aria-controls="faq-panel-${k + 1}" aria-selected="${k === 0}"${k ? ' tabindex="-1"' : ''}>${g.theme}</button>`).join('\n          ')}
        </div>
        ${FAQ.map((g, k) => `<div class="faqx__panel${k === 0 ? ' is-active' : ''}" id="faq-panel-${k + 1}" role="tabpanel" aria-labelledby="faq-tab-${k + 1}">
          <h3 class="faqx__theme">${g.theme}</h3>
          ${g.items.map((f, i) => `<details class="acc" name="faq-${k + 1}"${i === 0 ? ' open' : ''}>
            <summary><span>${f.q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
            <div class="acc__a"><p>${f.a}</p></div>
          </details>`).join('\n          ')}
        </div>`).join('\n        ')}` })}
  </div>
</section>

<section class="final" aria-labelledby="final-title">
  <figure class="final__bg">
    ${picture({ name: 'appel-final-pieces-cartons', widths: [960, 1920], sizes: '100vw', w: 1920, h: 1280, alt: '', lazy: true })}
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
    { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'Moveocompare', url: `${SITE}/`, logo: `${SITE}/brand/icon-512.png`, email: EMAIL, contactPoint: { '@type': 'ContactPoint', telephone: PHONE_INTL, email: EMAIL, contactType: 'customer service', availableLanguage: 'French' } },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Moveocompare', inLanguage: 'fr-FR', publisher: { '@id': `${SITE}/#organization` } },
    { '@type': 'FAQPage', mainEntity: FAQ_ALL.map((f) => ({ '@type': 'Question', name: stripTags(f.q), acceptedAnswer: { '@type': 'Answer', text: stripTags(f.a) } })) },
  ] };
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="${escAttr(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${SITE}/">
<meta property="og:type" content="website">
<meta property="og:url" content="${SITE}/">
<meta property="og:title" content="${escAttr(title)}">
<meta property="og:description" content="${escAttr(desc)}">
<meta property="og:image" content="${SITE}/brand/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Moveocompare">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="brand/favicon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="brand/apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<meta name="theme-color" content="#0b1b3a">
<link rel="preload" href="assets/fonts/jakarta-800.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
${preloadImg(HERO_IMG)}
<link rel="preconnect" href="https://data.geopf.fr" crossorigin>
<link rel="stylesheet" href="css/site.css">
<script>document.documentElement.classList.add('js')</script>
<!-- Mesure Google (GA4 et Google Ads) : mode consentement v2, tout refusé par défaut.
     Le script Google n'est chargé qu'après « Accepter » (js/site.js). -->
<script>
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});
try{if(localStorage.getItem('cookieConsent'))document.documentElement.classList.add('has-consent')}catch(e){}
</script>
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>`;
}

/* FAQ des pages villes : même composant que l'accueil (cartes, une question ouverte,
   bande d'appel). Sans onglets : moins de 5 questions. Convertit l'ancien balisage
   en deux colonnes ; sans effet une fois la page convertie. */
/* Pages villes : la FAQ sort du texte et prend sa propre section, au même gabarit que l'accueil.
   Bloc entre repères : reconstruit à chaque passage (forme d'origine reconnue au premier). */
function cityFaq(main, p) {
  const re = /\s*<!-- faq:debut -->[\s\S]*?<!-- faq:fin -->|\s*<h2 id="faq-ville">[\s\S]*?<\/h2>\s*<\/div>\s*<div class="container"><div class="faqx faqx--plain">[\s\S]*?<\/details>\s*(?:<div class="helpband">[\s\S]*?<\/div>\s*)?<\/div><\/div>/;
  const m = main.match(re);
  if (!m) return main;
  const ville = (m[0].match(/data-ville="([^"]+)"/) || m[0].match(/déménagement à ([^<]+)<\/h2>/))[1].trim();
  const items = [...m[0].matchAll(/<summary><span>([\s\S]*?)<\/span>[\s\S]*?<\/summary>\s*<div class="acc__a">([\s\S]*?)<\/div>\s*<\/details>/g)];
  const list = `<div class="faqx__list">
    ${items.map(([, q, a], i) => `<details class="acc" name="faq-ville"${i === 0 ? ' open' : ''}>
      <summary><span>${q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
      <div class="acc__a">${a.trim()}</div>
    </details>`).join('\n    ')}
  </div>`;
  return main.replace(m[0], `
  <!-- faq:debut -->
  </div>
</section>
<section class="section faq-sec" aria-labelledby="faq-ville" data-ville="${ville}">
  <div class="container">
    ${faqSplit({ id: 'faq-ville', title: `Vos questions sur ${ville}`, intro: `Ce qu'on nous demande le plus souvent avant un déménagement à ${ville}.`, inner: list })}
  </div>
  <!-- faq:fin -->`);
}

/* Mentions légales : crédits des photos (licences CC BY-SA : auteur et licence cités). Bloc entre repères. */
const PHOTO_CREDITS = [
  ['Paris (page ville)', 'Jebulon', 'CC0', 'https://commons.wikimedia.org/wiki/File:Avenue_des_Champs-Elys%C3%A9es_from_top_of_Arc_de_triomphe_Paris.jpg'],
  ['Marseille (page ville)', 'Chensiyuan', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:1_marseille_vieux_port_pano.jpg'],
  ['Bordeaux (page ville)', 'Patrick Despoix', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:138_-_Place_de_la_Bourse_et_le_miroir_d%27eau_-_Bordeaux.jpg'],
  ['Nice (page ville)', 'Spike', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/wiki/File:Nice_from_Castle_Hill_01.jpg'],
];
function legalCredits(main) {
  const block = `<!-- credits:debut -->
<h3>Crédits photo</h3>
<p>Les autres photos du site proviennent de Pexels (licence Pexels). Photos sous licence libre, recadrées pour le site&nbsp;:</p>
<ul>
  ${PHOTO_CREDITS.map(([page, who, lic, url]) => `<li>${page}&nbsp;: <a href="${url}" rel="noopener">${who}</a>, ${lic.startsWith('CC BY') ? `<a href="https://creativecommons.org/licenses/by-sa/${lic.match(/[\d.]+/)[0]}/deed.fr" rel="noopener">${lic}</a>` : lic}, via Wikimedia Commons</li>`).join('\n  ')}
</ul>
<!-- credits:fin -->`;
  main = main.replace(/\n?<!-- credits:debut -->[\s\S]*?<!-- credits:fin -->/, '');
  return main.replace(/(<h2>5\. Données personnelles<\/h2>)/, `${block}\n$1`);
}

/* Pages villes : une photo propre à chaque ville en haut de page (tools/photos.mjs, crédits dans CREDITS.md) */
const CITY_PHOTO = {
  paris: 'L\'avenue des Champs-Élysées vue depuis l\'Arc de triomphe, à Paris',
  lyon: 'La basilique de Fourvière et la Saône, vues du ciel, à Lyon',
  marseille: 'Le Vieux-Port de Marseille vu d\'en haut',
  bordeaux: 'La place de la Bourse et le miroir d\'eau, à Bordeaux',
  toulouse: 'Une rue animée du centre historique de Toulouse',
  nice: 'La baie des Anges et la promenade des Anglais, à Nice',
};
function cityPhoto(html, slug) {
  if (!CITY_PHOTO[slug]) return html;
  html = html.replace(/assets\/img\/ville-[a-z]+-(\d+)\./g, `assets/img/ville-${slug}-$1.`);
  return html.replace(/(assets\/img\/ville-[a-z]+-\d+\.jpg"[^>]*? alt=")[^"]*"/, `$1${escAttr(CITY_PHOTO[slug])}"`);
}

/* Pages villes : sous le hero, les logos partenaires puis 3 étapes compactes ; espace réduit
   avant le fil d'Ariane. Bloc entre repères : reconstruit à chaque passage. */
const CITY_STEPS = ['Vous décrivez votre déménagement', 'Vous voyez le prix', 'Les déménageurs vous rappellent'];
function cityTop(main, p) {
  main = main.replace(/\n?<!-- confiance:debut -->[\s\S]*?<!-- confiance:fin -->\n?/, '\n');
  main = main.replace('<section class="hero" data-hero', '<section class="hero hero--city" data-hero');
  const end = main.indexOf('</section>', main.indexOf('<section class="hero')) + '</section>'.length;
  const block = `\n<!-- confiance:debut -->\n${trustHTML(p)}\n<section class="steps3" aria-label="Comment ça marche">
  <div class="container">
    <ol class="steps3__list">
      ${CITY_STEPS.map((t, i) => `<li><span class="steps3__n" aria-hidden="true">${i + 1}</span>${t}</li>`).join('\n      ')}
    </ol>
  </div>
</section>\n<!-- confiance:fin -->`;
  main = main.slice(0, end) + block + main.slice(end);
  return main.replace(/<!-- confiance:fin -->\s*<section class="section">/, '<!-- confiance:fin -->\n\n<section class="section section--near">');
}

/* Pages au contenu conservé : tout bouton qui mène au formulaire devient le bouton orange
   « Voir mon prix ». Sans effet une fois la page convertie. */
function ctaFix(main) {
  return main.replace(/<a class="btn btn--(?:dark|primary)( btn--lg)?" href="([^"]*#estimation)" data-goto-form>[^<]*(<svg[\s\S]*?<\/svg>)?\s*<\/a>/g,
    (m, lg, href) => `<a class="btn btn--primary${lg || ''}" href="${href}" data-goto-form>${CTA} ${icon('arrow')}</a>`);
}

/* Pages villes : bande d'aide à jour (liens outils) et liens vers les outils avant la FAQ.
   Bloc entre repères : reconstruit à chaque passage. */
function cityTools(main, p) {
  main = main.replace(/\n?<!-- outils:debut -->[\s\S]*?<!-- outils:fin -->\n?/, '\n');
  return main.replace(/(\s*)<!-- faq:debut -->/, `\n    <!-- outils:debut -->\n    <h2 id="outils">Nos outils gratuits</h2>\n    ${toolLinks(p)}\n    <!-- outils:fin -->$1<!-- faq:debut -->`);
}

/* Pages villes conservées : trajets fréquents de la ville (avant « Bien choisir… ») et liens vers
   toutes les villes en bas de page. Blocs entre repères : reconstruits à chaque passage. */
function cityRoutes(main, p, v) {
  main = main.replace(/\n?<!-- trajets:debut -->[\s\S]*?<!-- trajets:fin -->\n?/, '\n');
  const rs = SEO.routesOf(v);
  if (rs.length) main = main.replace(/(\s*)<h2>Bien choisir son déménageur<\/h2>/, `\n    <!-- trajets:debut -->\n    <h2>Trajets fréquents ${v.de.replace(/^de /, 'depuis ')}</h2>\n    <p>Prix, distance et stationnement à l'arrivée, trajet par trajet&nbsp;:</p>\n    <ul class="city-links">${rs.map((t) => `<li>${SEO.routeLink(p, t, v)}</li>`).join('')}</ul>\n    <!-- trajets:fin -->$1<h2>Bien choisir son déménageur</h2>`);
  return main.replace(/<p style="font-weight:700;color:var\(--ink\);margin-bottom:4px">Autres villes<\/p>\s*<ul class="city-links">[\s\S]*?<\/ul>/, SEO.autresVilles(p, v));
}

/* ══ Pages générées : outils, blog, articles ════════════════════════════ */
const TODAY = '2026-12-22';
const frDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });
const ORG = { '@type': 'Organization', name: 'Moveocompare', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/brand/icon-512.png` } };
const NOSCRIPT = `<noscript><p class="notice notice--info">Le formulaire nécessite JavaScript. Vous pouvez aussi nous écrire à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p></noscript>`;
const formBand = (titre = 'Combien coûtera votre déménagement ?') => `<section class="form-band" aria-labelledby="estimation-title">
  <div class="container form-band__grid">
    <div>
      <h2 id="estimation-title">${titre}</h2>
      <p class="lede">Indiquez votre trajet : vous voyez une fourchette chiffrée avant de laisser vos coordonnées.</p>
    </div>
    <div id="estimation">
      <div class="lead-mount" data-lead-form>
        ${NOSCRIPT}
      </div>
    </div>
  </div>
</section>`;
const faqBlock = (items, name) => `<div class="faqx__list">
    ${items.map(([q, a], i) => `<details class="acc" name="${name}"${i === 0 ? ' open' : ''}>
      <summary><span>${q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
      <div class="acc__a"><p>${a}</p></div>
    </details>`).join('\n    ')}
  </div>`;
const faqSchema = (items) => ({ '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: stripTags(q), acceptedAnswer: { '@type': 'Answer', text: stripTags(a) } })) });
const cityLinks = (p) => `<p class="note">Déménagement par ville : ${VILLES.map((v) => `<a href="${p}${cityRel(v)}">${v.nom}</a>`).join(', ')}. <a href="${p}${HUB}">Tous les trajets</a>.</p>`;

/* <head> des pages générées : mêmes balises que l'accueil, chemins relatifs à la page */
function pageHead({ rel, title, desc, type = 'website', schema, preload = '' }) {
  const p = '../'.repeat(rel.split('/').length - 1);
  const url = `${SITE}/${rel}`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${title} | Moveocompare</title>
<meta name="description" content="${escAttr(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="${url}">
<meta property="og:type" content="${type}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${escAttr(title)}">
<meta property="og:description" content="${escAttr(desc)}">
<meta property="og:image" content="${SITE}/brand/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Moveocompare">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${p}brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="${p}brand/favicon-32.png" sizes="32x32" type="image/png">
<link rel="icon" href="${p}brand/favicon-16.png" sizes="16x16" type="image/png">
<link rel="apple-touch-icon" href="${p}brand/apple-touch-icon.png">
<link rel="manifest" href="${p}site.webmanifest">
<meta name="theme-color" content="#0b1b3a">
<link rel="preload" href="${p}assets/fonts/jakarta-800.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${p}assets/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
${preload}<link rel="preconnect" href="https://data.geopf.fr" crossorigin>
<link rel="stylesheet" href="${p}css/site.css">
<script>document.documentElement.classList.add('js')</script>
<!-- Mesure Google (GA4 et Google Ads) : mode consentement v2, tout refusé par défaut.
     Le script Google n'est chargé qu'après « Accepter » (js/site.js). -->
<script>
window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'});
try{if(localStorage.getItem('cookieConsent'))document.documentElement.classList.add('has-consent')}catch(e){}
</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': schema })}</script>
</head>`;
}

/* ── Calculateur de volume ─────────────────────────────────────────────── */
const VOL = JSON.parse(fs.readFileSync(CONTENT('data/volumes-meubles.json'), 'utf8'));
const m3 = (n) => String(n).replace('.', ',') + ' m³';
const VOL_FAQ = [
  ['Comment calculer le volume de son déménagement ?', 'Listez ce que vous emportez <strong>pièce par pièce</strong>, attribuez à chaque meuble son volume habituel, ajoutez les cartons, puis additionnez. Ce calculateur fait l\'addition pour vous. La méthode est détaillée dans notre article <a href="../blog/calculer-volume-demenagement.html">Calculer le volume de son déménagement</a>.'],
  ['Quel volume pour un studio, un T2, un T3 ou une maison ?', `En général : studio ${P.VOLUMES.habituel.studio} m³, T2 ${P.VOLUMES.habituel.t2} m³, T3 ${P.VOLUMES.habituel.t3} m³, T4 ${P.VOLUMES.habituel.t4} m³, maison ${P.VOLUMES.habituel.maison} m³. Les écarts sont larges : deux logements de même taille ne sont <strong>jamais meublés pareil</strong>.`],
  ['Comment compter les cartons ?', 'Un carton standard de 55 × 35 × 30 cm représente <strong>environ 0,06 m³</strong> : dix cartons font environ 0,6 m³. Les cartons à livres, plus petits, font environ 0,03 m³. Regardez vos étagères et vos placards pour estimer leur nombre.'],
  ['Le volume calculé est-il définitif ?', 'Non : c\'est un <strong>volume indicatif</strong>. Il est transmis avec votre demande, et le déménageur le confirme, si besoin par une visite ou un échange en vidéo, avant d\'établir son devis.'],
];
function volumePage(rel) {
  const p = '../';
  const title = 'Calculateur de volume de déménagement en m³, pièce par pièce';
  const desc = 'Calculez gratuitement le volume de votre déménagement : ajoutez vos meubles pièce par pièce, le total en m³ s\'affiche, puis voyez le prix pour ce volume.';
  const url = `${SITE}/${rel}`;
  const schema = [
    { '@type': 'WebApplication', name: 'Calculateur de volume de déménagement', url, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Tous', inLanguage: 'fr-FR', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, publisher: ORG },
    faqSchema(VOL_FAQ),
    crumbs([['Accueil', `${SITE}/`], ['Calculateur de volume', url]]),
  ];
  const cta = (cls, arrow) => `<a class="btn btn--primary${cls}" href="#estimation" data-goto-form data-vol-go><span data-vol-cta>${CTA}</span>${arrow ? ` ${icon('arrow')}` : ''}</a>`;
  const main = `<main id="contenu">
<section class="page-head" data-hero>
  <div class="container">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="${p}index.html">Accueil</a> › <span aria-current="page">Calculateur de volume</span></nav>
    <h1>Calculez le volume de votre déménagement</h1>
    <p class="article-lead">Ajoutez vos meubles pièce par pièce : le total en m³ s'affiche au fur et à mesure. Ensuite, voyez le prix de votre déménagement pour ce volume.</p>
  </div>
</section>
<section class="tool" aria-label="Calculateur">
  <div class="container tool__grid">
    <div data-vol>
      ${VOL.pieces.map((r, i) => `<details class="room" data-room="${r.id}"${i === 0 ? ' open' : ''}>
        <summary>${r.nom}<span class="room__sum" data-room-sum></span></summary>
        <ul class="room__list">
          ${r.meubles.map((m) => `<li class="item" data-item="${m.id}" data-m3="${m.m3}"${m.pas ? ` data-pas="${m.pas}"` : ''}>
            <span class="item__name">${m.nom}<small>${m3(m.m3)}${m.pas ? ` l'unité, par ${m.pas}` : ''}</small></span>
            <span class="step"><button type="button" data-dec aria-label="Retirer : ${escAttr(m.nom)}" disabled>−</button><output aria-label="Nombre : ${escAttr(m.nom)}">0</output><button type="button" data-inc aria-label="Ajouter : ${escAttr(m.nom)}">+</button></span>
          </li>`).join('\n          ')}
        </ul>
      </details>`).join('\n      ')}
      <p class="note" style="margin-top:16px">Volume indicatif. Le déménageur le confirme. Votre sélection reste enregistrée dans ce navigateur.</p>
    </div>
    <aside class="vtotal" aria-label="Volume total">
      <p class="vtotal__label">Volume total</p>
      <p class="vtotal__num" data-vol-total aria-live="polite">0 m³</p>
      <p class="vtotal__type" data-vol-type>Ajoutez vos meubles pièce par pièce.</p>
      ${cta(' btn--lg', true)}
      <p class="vtotal__note">Volume indicatif. Le déménageur le confirme.</p>
      <button type="button" class="vtotal__reset" data-vol-reset>Tout remettre à zéro</button>
    </aside>
  </div>
</section>
<div class="vbar" role="region" aria-label="Volume total">
  <p class="vbar__num"><span data-vol-total>0 m³</span><small>volume indicatif</small></p>
  ${cta('')}
</div>
<section class="section faq-sec" aria-labelledby="faq-outil">
  <div class="container">
    ${faqSplit({ id: 'faq-outil', title: 'Le volume de déménagement en 4 questions', intro: 'Les réponses courtes aux questions qu\'on nous pose le plus.', inner: faqBlock(VOL_FAQ, 'faq-volume') })}
  </div>
</section>
${readAlso(p, ['calculer-volume-demenagement', 'prix-demenagement-ce-qui-fait-varier', 'checklist-demenagement'])}
${formBand('Voir le prix pour votre volume')}
</main>`;
  return { head: pageHead({ rel, title, desc, schema }), main, hasForm: true, extra: ['js/volume.js'] };
}

/* ── Checklist ─────────────────────────────────────────────────────────── */
const PHASES = [
  { id: 'm2', nom: '2 mois avant', taches: [
    ['devis', 'Demander et comparer des devis', 'Plus tôt vous réservez, plus vous avez le choix des dates. Comparez des devis établis sur la même base : même volume, mêmes adresses, même date, mêmes services.', true],
    ['preavis', 'Donner votre préavis si vous êtes locataire', 'Par lettre recommandée avec accusé de réception, acte de commissaire de justice ou remise en main propre contre récépissé. En principe 3 mois pour un logement vide ; 1 mois pour un meublé, en zone tendue et dans certains cas prévus par la loi.'],
    ['tri', 'Faire le tri', 'Vendez, donnez ou jetez ce que vous n\'emportez pas : chaque meuble en moins réduit le volume, donc le prix. Comptez ensuite ce qui part avec le <a href="calcul-volume-demenagement.html">calculateur de volume</a>.'],
    ['ecole', 'Prévenir l\'école ou la crèche', 'Demandez un certificat de radiation et renseignez-vous auprès de la mairie de votre nouvelle commune pour l\'inscription.'],
    ['conges', 'Poser vos congés', 'Certaines conventions collectives prévoient un jour de congé pour déménagement : renseignez-vous auprès de votre employeur.'],
  ] },
  { id: 'm1', nom: '1 mois avant', taches: [
    ['reserver', 'Réserver votre déménageur', 'Relisez le devis : volume, date, adresses, étages, services, prix toutes taxes comprises, assurance.'],
    ['stationnement', 'Demander l\'autorisation de stationnement', 'Pour garer le camion dans la rue, une autorisation de la mairie est souvent nécessaire, au départ comme à l\'arrivée. Beaucoup de déménageurs s\'en chargent : vérifiez-le sur le devis.'],
    ['energie', 'Organiser électricité, gaz, eau et internet', 'Résiliez ou transférez vos contrats à la date du départ, et prévoyez la mise en service au nouveau logement.'],
    ['assurance', 'Assurer le nouveau logement', 'L\'assurance habitation est obligatoire pour un locataire : le nouveau logement doit être couvert dès votre entrée.'],
    ['cartons', 'Rassembler cartons et matériel', 'Cartons solides, adhésif, papier de protection, marqueur.'],
  ] },
  { id: 'j15', nom: '15 jours avant', taches: [
    ['courrier', 'Faire suivre votre courrier', 'La Poste propose un contrat de réexpédition du courrier (service payant), en ligne ou en bureau de poste.'],
    ['adresse', 'Déclarer votre changement d\'adresse', 'Le service en ligne de changement d\'adresse de service-public.fr prévient plusieurs organismes en une seule démarche (impôts, caisses de sécurité sociale et d\'allocations familiales, certains fournisseurs d\'énergie).'],
    ['banque', 'Prévenir banque, employeur et assurances', 'Mettez à jour votre adresse dans vos espaces clients : ces organismes ne sont pas tous concernés par le service en ligne.'],
    ['emballer', 'Commencer les cartons', 'D\'abord ce dont vous ne vous servez pas : livres, décoration, vêtements de l\'autre saison. Notez sur chaque carton la pièce d\'arrivée.'],
  ] },
  { id: 'j7', nom: '1 semaine avant', taches: [
    ['confirmer', 'Confirmer l\'horaire avec le déménageur', 'Et l\'accès : code, étage, ascenseur, stationnement.'],
    ['edl', 'Fixer les états des lieux', 'Sortie de l\'ancien logement si vous êtes locataire, entrée dans le nouveau, remise des clés.'],
    ['demonter', 'Démonter ce qui doit l\'être', 'Si le démontage n\'est pas prévu au devis. Gardez les vis dans un sachet scotché au meuble.'],
    ['congelateur', 'Vider le congélateur', 'Progressivement : il ne voyagera pas plein.'],
  ] },
  { id: 'j1', nom: 'La veille', taches: [
    ['frigo', 'Vider, débrancher et dégivrer le réfrigérateur', 'Laissez la porte ouverte pour qu\'il sèche.'],
    ['sac', 'Préparer un sac pour les premiers jours', 'Papiers importants, médicaments, chargeurs, clés, vêtements, de quoi manger et dormir le premier soir. Il voyage avec vous.'],
    ['valeur', 'Mettre de côté les objets de valeur', 'Bijoux, papiers, ordinateur : transportez-les vous-même.'],
  ] },
  { id: 'j0', nom: 'Le jour J', taches: [
    ['compteurs', 'Relever les compteurs', 'Électricité, gaz et eau, aux deux adresses, photos à l\'appui.'],
    ['livraison', 'Contrôler la livraison avant de signer', 'Si un meuble est abîmé ou si un carton manque, notez des réserves précises sur la lettre de voiture remise par le déménageur.'],
    ['cles', 'Faire l\'état des lieux et rendre les clés', 'De l\'ancien logement, puis récupérez celles du nouveau.'],
  ] },
  { id: 'apres', nom: 'Après le déménagement', taches: [
    ['reserves', 'Confirmer vos réserves', 'En cas de dommage ou de perte, par lettre recommandée au déménageur dans les 10 jours qui suivent la livraison.'],
    ['cartegrise', 'Mettre à jour votre carte grise', 'Obligatoire dans le mois qui suit le déménagement, en ligne sur le site officiel ants.gouv.fr.'],
    ['electorales', 'S\'inscrire sur les listes électorales', 'Dans votre nouvelle commune, en ligne sur service-public.fr ou en mairie.'],
    ['depot', 'Suivre la restitution du dépôt de garantie', 'Le bailleur dispose d\'un mois si l\'état des lieux de sortie est conforme à celui d\'entrée, de deux mois sinon.'],
  ] },
];
const PLAN_FAQ = [
  ['Quand commencer à préparer son déménagement ?', 'Idéalement <strong>deux mois avant</strong> : c\'est le moment de demander des devis, de donner son préavis et de commencer le tri. En été, les déménageurs se réservent plus tôt.'],
  ['Quel préavis donner à son propriétaire ?', 'En principe <strong>3 mois</strong> pour un logement vide. Il est réduit à <strong>1 mois</strong> pour un logement meublé, en zone tendue et dans certaines situations prévues par la loi. Le délai court à partir de la réception du courrier par le bailleur.'],
  ['Quelles démarches pour changer d\'adresse ?', 'La réexpédition du courrier auprès de La Poste (payante), le <strong>service en ligne de changement d\'adresse</strong> de service-public.fr pour plusieurs organismes publics, puis la banque, l\'employeur et les assurances dans leurs espaces clients.'],
  ['Que faire après le déménagement ?', 'Confirmer d\'éventuelles réserves au déménageur dans les <strong>10 jours</strong>, mettre à jour la carte grise dans le mois, s\'inscrire sur les listes électorales et suivre la restitution du dépôt de garantie.'],
];
const TASK_COUNT = PHASES.reduce((n, ph) => n + ph.taches.length, 0);
function checklistPage(rel) {
  const p = '../';
  const title = 'Checklist de déménagement : le planning daté, de 2 mois avant au jour J';
  const desc = 'Entrez la date de votre déménagement : chaque tâche reçoit sa date, de 2 mois avant à l\'après. Cases à cocher, progression enregistrée, version imprimable.';
  const url = `${SITE}/${rel}`;
  const schema = [
    { '@type': 'WebApplication', name: 'Checklist de déménagement', url, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Tous', inLanguage: 'fr-FR', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, publisher: ORG },
    faqSchema(PLAN_FAQ),
    crumbs([['Accueil', `${SITE}/`], ['Checklist de déménagement', url]]),
  ];
  const main = `<main id="contenu">
<section class="page-head" data-hero>
  <div class="container container--narrow">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="${p}index.html">Accueil</a> › <span aria-current="page">Checklist de déménagement</span></nav>
    <h1>Votre checklist de déménagement, datée</h1>
    <p class="article-lead">Entrez la date de votre déménagement : chaque étape reçoit sa date, de deux mois avant jusqu'après le jour J. Cochez au fur et à mesure.</p>
  </div>
</section>
<section class="tool" aria-label="Checklist">
  <div class="container container--narrow" data-plan>
    <div class="plan-date">
      <div>
        <label for="plan-date">Date de votre déménagement</label>
        <input type="date" id="plan-date" name="plan-date">
      </div>
      <p>Les dates de chaque étape se calculent à partir de ce jour. Vos cases cochées restent enregistrées dans ce navigateur.</p>
    </div>
    <div class="progress">
      <p class="progress__txt"><span data-plan-count>0 sur ${TASK_COUNT} tâches faites</span><span data-plan-pct>0 %</span></p>
      <div class="progress__bar" role="progressbar" aria-label="Progression de la checklist" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-plan-bar></span></div>
    </div>
    ${PHASES.map((ph) => `<section class="phase" data-phase="${ph.id}" aria-labelledby="ph-${ph.id}">
      <div class="phase__head"><h2 id="ph-${ph.id}">${ph.nom}</h2><time class="phase__date" data-phase-date></time><span class="phase__late" data-phase-late hidden>En retard : à faire dès que possible</span></div>
      <ul class="tasks">
        ${ph.taches.map(([id, t, txt, cta]) => `<li class="task" data-task="${id}"><input type="checkbox" id="t-${id}"><div class="task__body"><div class="task__head"><label for="t-${id}">${t}</label><button type="button" class="task__more" aria-expanded="false" aria-controls="d-${id}"><span class="sr-only">Explications : ${escAttr(t)}</span>${icon('chevron')}</button></div><p id="d-${id}">${txt}</p>${cta ? `<a class="btn btn--primary no-print" href="#estimation" data-goto-form data-plan-go>${CTA} ${icon('arrow')}</a>` : ''}</div></li>`).join('\n        ')}
      </ul>
    </section>`).join('\n    ')}
    <div class="plan-actions">
      <button type="button" class="btn btn--ghost" data-plan-print>Imprimer</button>
      <button type="button" class="btn btn--ghost" data-plan-reset>Tout décocher</button>
    </div>
  </div>
</section>
<section class="section faq-sec" aria-labelledby="faq-outil">
  <div class="container">
    ${faqSplit({ id: 'faq-outil', title: 'Préparer son déménagement en 4 questions', intro: 'Les réponses courtes aux questions qu\'on nous pose le plus.', inner: faqBlock(PLAN_FAQ, 'faq-checklist') })}
  </div>
</section>
${readAlso(p, ['checklist-demenagement', 'demenager-haute-saison', 'prix-demenagement-ce-qui-fait-varier'])}
${formBand()}
</main>`;
  return { head: pageHead({ rel, title, desc, schema }), main, hasForm: true, extra: ['js/checklist.js'] };
}

/* ── Articles (sources : contenu/blog/*.html, en-tête JSON en commentaire) ── */
let ARTICLES = [];
function loadArticles() {
  ARTICLES = fs.readdirSync(CONTENT('blog')).filter((f) => f.endsWith('.mdx')).map((f) => {
    const { meta, html: body } = mdxToHtml(fs.readFileSync(CONTENT(`blog/${f}`), 'utf8'));
    const words = stripTags(body.replace(/(<\/(?:li|tr|p|h[1-6]|div|thead|tbody|table|ul|ol)>)/g, '$1 ')).split(' ').length;
    return { ...meta, slug: f.replace(/\.mdx$/, ''), rel: `blog/${f.replace(/\.mdx$/, '.html')}`, body, words, minutes: Math.max(3, Math.round(words / 200)) };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
const metaLine = (a) => `<div class="article-meta"><span class="article-meta__cat">${a.categorie}</span><time datetime="${a.date}">${frDate(a.date)}</time><span>${a.minutes} min de lecture</span></div>`;
/* Image 16:9 de chaque article (tools/blog-images.mjs) : largeurs disponibles sur le disque */
const blogImg = (a, p, sizes, opts = {}) => {
  const widths = [480, 640, 960, 1280].filter((w) => fs.existsSync(PUB(`assets/img/blog/${a.slug}-${w}.jpg`)));
  if (!widths.length) return '';
  const w = widths[widths.length - 1];
  return picture({ p, name: `blog/${a.slug}`, widths, sizes, w, h: Math.round(w * 9 / 16), alt: '', ...opts });
};
const planbox = (n) => `<aside class="planbox"${n === 1 ? ' id="estimation"' : ''} aria-labelledby="planbox-${n}">
  <h2 id="planbox-${n}">Et pour votre déménagement ?</h2>
  <p>Choisissez votre logement : vous voyez une fourchette chiffrée avant de laisser vos coordonnées.</p>
  <div class="lead-mount" data-lead-form>
    ${NOSCRIPT}
  </div>
</aside>`;
function articlePage(a) {
  const p = '../';
  const url = `${SITE}/${a.rel}`;
  const schema = [
    { '@type': 'Article', headline: stripTags(a.h1), description: a.description, datePublished: a.date, dateModified: a.modif, inLanguage: 'fr-FR', image: `${SITE}/brand/og-image.png`, mainEntityOfPage: url, wordCount: a.words, author: { '@type': 'Organization', name: 'Moveocompare', url: `${SITE}/` }, publisher: ORG },
    crumbs([['Accueil', `${SITE}/`], ['Blog', `${SITE}/blog.html`], [stripTags(a.h1), url]]),
  ];
  const toc = [...a.body.matchAll(/<h2 id="([^"]+)"(?: data-toc="([^"]+)")?>([\s\S]*?)<\/h2>/g)].map(([, id, short, full]) => `<li><a href="#${id}">${short || stripTags(full)}</a></li>`).join('');
  const [first, second = ''] = a.body.replace(/ data-toc="[^"]*"/g, '').split('<!-- milieu -->');
  const main = `<main id="contenu">
<article class="article">
  <header class="article-head" data-hero>
    <div class="container article-wrap">
      <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="${p}index.html">Accueil</a> › <a href="${p}blog.html">Blog</a> › <span aria-current="page">${a.h1}</span></nav>
      ${metaLine(a)}
      <h1>${a.h1}</h1>
      <p class="article-lead">${a.chapo}</p>
      <figure class="article-img">${blogImg(a, p, '(min-width: 1040px) 964px, calc(100vw - 40px)', { high: true })}</figure>
    </div>
  </header>
  <div class="container article-wrap article-body">
    <aside class="article-side"><nav class="toc toc--side" aria-label="Sommaire"><p>Sommaire</p><ol>${toc}</ol></nav></aside>
    <div class="prose">
    <details class="toc toc--top"><summary>Sommaire</summary><nav aria-label="Sommaire de l'article"><ol>${toc}</ol></nav></details>
${first.trim()}
${planbox(1)}
${second.trim()}
${planbox(2)}
    <h2 id="outils">Nos outils gratuits</h2>
    ${toolLinks(p)}
    ${cityLinks(p)}
    </div>
  </div>
</article>
</main>`;
  return { head: pageHead({ rel: a.rel, title: a.titre, desc: a.description, type: 'article', schema }), main, hasForm: true };
}

/* Grilles de cartes : jamais une carte seule sur la dernière ligne.
   3 colonnes (ordinateur) : n % 3 = 1 → 2 colonnes si n pair, sinon la 1re carte prend 2 colonnes.
   2 colonnes (tablette) : n impair → la dernière carte prend toute la largeur. Même règle dans js/site.js (filtres). */
const gridAttrs = (n) => ` data-cols="${n % 3 === 1 && n > 1 && n % 2 === 0 ? 2 : 3}"`;
const wideClass = (i, n) => { const c = []; if (n % 3 === 1 && n > 1 && n % 2 === 1 && i === 0) c.push('wide-3'); if (n % 2 === 1 && n > 1 && i === n - 1) c.push('wide-2'); return c.length ? ` class="${c.join(' ')}"` : ''; };
/* « À lire aussi » : 3 articles en cartes (photo 16:9, catégorie, titre), défilement horizontal sur mobile */
const readAlso = (p, slugs) => `<section class="section next-sec" aria-labelledby="lire-aussi">
  <div class="container">
    <h2 id="lire-aussi">À lire aussi</h2>
    <ul class="pgrid pgrid--row" data-cols="3">
      ${slugs.map((sl) => ARTICLES.find((a) => a.slug === sl)).map((a) => `<li><a class="pcard" href="${p}${a.rel}">
        ${blogImg(a, p, '(min-width: 1000px) 368px, 80vw', { lazy: true })}
        <span class="pcard__cat">${a.categorie}</span>
        <h3>${a.h1}</h3>
      </a></li>`).join('\n      ')}
    </ul>
  </div>
</section>`;

/* ── Page blog : l'article à la une en grand, puis une liste sobre ─────── */
function blogPage(rel) {
  const p = '';
  const une = ARTICLES.find((a) => a.une) || ARTICLES[0];
  const rest = ARTICLES.filter((a) => a !== une);
  const title = 'Blog déménagement : prix, volume, checklist et conseils';
  const desc = 'Prix d\'un déménagement, calcul du volume, checklist datée, haute saison, guide de Paris : nos articles pour préparer votre déménagement.';
  const schema = [
    { '@type': 'Blog', name: 'Blog Moveocompare', url: `${SITE}/${rel}`, inLanguage: 'fr-FR', publisher: ORG, blogPost: ARTICLES.map((a) => ({ '@type': 'BlogPosting', headline: stripTags(a.h1), url: `${SITE}/${a.rel}`, datePublished: a.date })) },
    crumbs([['Accueil', `${SITE}/`], ['Blog', `${SITE}/${rel}`]]),
  ];
  const CATS = ['Prix', 'Préparer', 'Villes'];
  const card = (a, i) => `<li data-cat="${a.categorie}"${wideClass(i, rest.length)}><a class="pcard" href="${a.rel}">
          ${blogImg(a, p, '(min-width: 1000px) 368px, (min-width: 640px) 45vw, calc(100vw - 40px)', { lazy: true })}
          <span class="pcard__cat">${a.categorie}</span>
          <h3>${a.h1}</h3>
          <p>${a.extrait}</p>
          <span class="pcard__meta">${a.minutes} min de lecture</span>
        </a></li>`;
  const main = `<main id="contenu">
<section class="blog-head" data-hero>
  <div class="container">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="index.html">Accueil</a> › <span aria-current="page">Blog</span></nav>
    <h1>Le blog du déménagement</h1>
    <p class="article-lead">Prix, volume, calendrier et démarches : des articles pratiques pour préparer votre déménagement.</p>
    <div class="pills" role="group" aria-label="Filtrer les articles" data-blog-filter>
      <button type="button" class="pill" aria-pressed="true" data-cat="">Tous</button>
      ${CATS.map((c) => `<button type="button" class="pill" aria-pressed="false" data-cat="${c}">${c}</button>`).join('\n      ')}
    </div>
  </div>
</section>
<section class="section blog-body">
  <div class="container">
    <div class="blog-posts" data-blog-posts>
    <a class="feature" href="${une.rel}" data-cat="${une.categorie}">
      ${blogImg(une, p, '(min-width: 1000px) 640px, calc(100vw - 40px)', { high: true })}
      <div class="feature__txt">
        <span class="pcard__cat">À la une · ${une.categorie}</span>
        <h2>${une.h1}</h2>
        <p>${une.extrait}</p>
        <span class="pcard__meta"><time datetime="${une.date}">${frDate(une.date)}</time> · ${une.minutes} min de lecture</span>
      </div>
    </a>
    <ul class="pgrid"${gridAttrs(rest.length)}>
        ${rest.map((a, i) => card(a, i)).join('\n        ')}
    </ul>
    <p class="blog-empty" data-blog-empty hidden>Aucun article dans cette catégorie pour l'instant.</p>
    </div>
    <div class="blog-tools">
      <h2>Nos outils gratuits</h2>
      ${toolLinks(p)}
    </div>
  </div>
</section>
${formBand()}
</main>`;
  return { head: pageHead({ rel, title, desc, schema }), main, hasForm: true };
}

/* ── Pages ────────────────────────────────────────────────────────────── */
let GENERATED = null;
let SEO = null;
function init() {
  if (GENERATED) return;
  loadArticles();
  SEO = makeSeo({ P, icon, NOSCRIPT, CTA, pageHead, crumbs, faqSchema, faqBlock, faqSplit, toolLinks, trustHTML, picture, preloadImg, SITE, formBand,
    articleLink: (p, slug, txt) => (ARTICLES.some((a) => a.slug === slug) ? `<a href="${p}blog/${slug}.html">${txt}</a>` : txt) });
  GENERATED = {
    [HUB]: () => SEO.hubPage(),
    ...Object.fromEntries(TRAJETS.map((t) => [t.rel, () => SEO.routePage(t)])),
    ...Object.fromEntries(NOUVELLES.map((v) => [cityRel(v), () => SEO.cityPage(v)])),
    'blog.html': blogPage,
    'outils/calcul-volume-demenagement.html': volumePage,
    'outils/checklist-demenagement.html': checklistPage,
    ...Object.fromEntries(ARTICLES.map((a) => [a.rel, () => articlePage(a)])),
  };
}

/* Document HTML complet d'une page (« index.html », « blog/x.html », « villes/… ») */
export function renderPage(rel) {
  init();
  const isHome = rel === 'index.html';
  const p = rel === '404.html' ? '/' : '../'.repeat(rel.split('/').length - 1);
  let headPart, main, hasForm, sticky, extra = [];
  if (isHome) {
    headPart = homeHead(); main = `<main id="contenu" class="home">\n${homeMain()}\n</main>`; hasForm = sticky = true; extra = ['js/exemples.js'];
  } else if (GENERATED[rel]) {
    const g = GENERATED[rel](rel);
    headPart = g.head; main = g.main; hasForm = g.hasForm; sticky = false; extra = g.extra || [];
  } else if (KEPT.includes(rel)) {
    const old = fs.readFileSync(CONTENT(`pages/${rel}`), 'utf8');
    hasForm = old.includes('js/lead-form.js');
    sticky = old.includes('data-sticky-cta');
    headPart = modernImages(headFix(old.slice(0, old.indexOf('</head>') + 7), p, hasForm));
    main = old.slice(old.indexOf('<main'), old.indexOf('</main>') + 7);
    if (rel.startsWith('villes/')) {
      const slug = rel.match(/demenagement-([a-z]+)\.html/)[1];
      main = cityPhoto(cityTools(cityTop(cityFaq(main, p), p), p), slug);
      main = cityRoutes(main, p, V[slug]);
      headPart = cityPhoto(headPart, slug);
    }
    if (rel === 'mentions-legales.html') main = legalCredits(main);
    main = ctaFix(modernImages(main));
  } else return null;
  return typo(`${headPart.replace(/css\/site(\.min)?\.css/, 'css/site.min.css')}\n<body>\n${header({ p, isHome, hasForm, blogActive: rel === 'blog.html' || rel.startsWith('blog/') })}${main}\n${footer({ p, hasForm, sticky, extra })}`);
}

/* ── Plan du site ─────────────────────────────────────────────────────── */
export function sitemapEntries() {
  init();
  const INDEXABLE = ['index.html', ...VILLES.map(cityRel), HUB, ...TRAJETS.map((t) => t.rel), ...TOOLS.map((t) => t.href), 'blog.html', ...ARTICLES.map((a) => a.rel)];
  const lastmod = (rel) => (ARTICLES.find((a) => a.rel === rel) || {}).modif || TODAY;
  const prio = (rel) => (rel === 'index.html' ? ['weekly', 1.0] : rel.startsWith('villes/') || rel.startsWith('outils/') || rel === HUB ? ['monthly', 0.8] : rel.startsWith('demenagement/') ? ['monthly', 0.7] : rel === 'blog.html' ? ['weekly', 0.6] : ['monthly', 0.6]);
  return INDEXABLE.map((rel) => ({ url: `${SITE}/${rel === 'index.html' ? '' : rel}`, lastModified: lastmod(rel), changeFrequency: prio(rel)[0], priority: prio(rel)[1] }));
}

/* Feuille de style minifiée servie aux visiteurs (styles/site.css reste la source à modifier) */
export function minifyCss(src) {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,>])\s*/g, '$1')
    .replace(/:\s+/g, ':')
    .replace(/;}/g, '}')
    .trim() + '\n';
}
