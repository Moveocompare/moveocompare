// Moveocompare : moteur des pages (appelé par Next.js à la construction, voir app/[[...slug]]/page.tsx).
//  - toutes les pages : en-tête, pied de page, scripts communs ;
//  - accueil, blog, articles (content/blog/*.mdx) et outils : pages entières, générées ici ;
//  - villes, pages légales, merci, 404 (content/pages/…) : contenu écrit à la main, en-tête et pied générés.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { mdxToHtml } from './mdx.mjs';
import { fullTitle, cityDesc, cityTitle } from './meta.mjs';
import { SITE, CITIES, KEPT, PARTNER_PAGE, BADGE_PAGE, HOW_PAGE, ABOUT_PAGE, clean } from './routes.mjs';
import { makeSeo, VILLES, V, TRAJETS, NOUVELLES, HUB, cityRel, TOP_TRAJETS, TRAJETS_NOINDEX } from './seo.mjs';
import { MC_PRICING } from '../tarifs.ts';
import { readLastmod } from './lastmod.mjs';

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
      <details class="fcol" data-fcol open>
        <summary class="footer__title">Le service${icon('chevron')}</summary>
        <div class="fcol__body">
        <ul class="footer__list">
          <li><a href="${anchorHome('comment-ca-marche')}">Comment ça marche</a></li>
          <li><a href="${anchorHome('faq')}">Questions fréquentes</a></li>
          <li><a href="${link('blog.html')}">Blog</a></li>
          <li><a href="${link(PARTNER_PAGE)}">Déménageurs : devenir partenaire</a></li>
          ${TOOLS.map((t) => `<li><a href="${link(t.href)}">${t.nom}</a></li>`).join('\n          ')}
          <li><a href="mailto:${EMAIL}">${EMAIL}</a></li>
          <li><a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a></li>
        </ul>
        </div>
      </details>
      <details class="fcol" data-fcol open>
        <summary class="footer__title">Villes et trajets${icon('chevron')}</summary>
        <div class="fcol__body">
        <ul class="footer__list footer__list--cols">
          ${VILLES.map((v) => `<li><a href="${link(cityRel(v))}">${v.nom}</a></li>`).join('\n          ')}
        </ul>
        <p class="footer__title footer__title--next">Trajets fréquents</p>
        <ul class="footer__list">
          ${TOP_TRAJETS.map((t) => `<li><a href="${link(t.rel)}">${t.a.nom} → ${t.b.nom}</a></li>`).join('\n          ')}
          <li><a href="${link(HUB)}">Tous les trajets</a></li>
        </ul>
        </div>
      </details>
      <details class="fcol" data-fcol open>
        <summary class="footer__title">Informations${icon('chevron')}</summary>
        <div class="fcol__body">
        <ul class="footer__list">
          <li><a href="${link(HOW_PAGE)}">Comment nous fonctionnons</a></li>
          <li><a href="${link(ABOUT_PAGE)}">À propos</a></li>
          <li><a href="${link('mentions-legales.html')}">Mentions légales</a></li>
          <li><a href="${link('cgu.html')}">Conditions d'utilisation</a></li>
          <li><a href="${link('politique-confidentialite.html')}">Confidentialité</a></li>
          <li><a href="${link('cookies.html')}">Cookies</a></li>
        </ul>
        </div>
      </details>
    </div>
    <div class="footer__bottom">
      <p>© <span data-year>2026</span> Moveocompare · <a href="${link('mentions-legales.html')}">Mentions légales</a> · <a href="${link('politique-confidentialite.html')}">Confidentialité</a> · <a href="${link('cgu.html')}">CGU</a> · <button type="button" data-cookie-settings>Gérer les cookies</button></p>
    </div>
  </div>
</footer>
<script>try{if(matchMedia('(max-width: 1023.98px)').matches)document.querySelectorAll('[data-fcol]').forEach(function(d){d.open=false})}catch(e){}</script>
${sticky ? `<div class="sticky-cta" data-sticky-cta aria-hidden="true"><a class="btn btn--primary btn--lg" href="#estimation" data-goto-form tabindex="-1"><span data-sticky-label>${CTA}</span>${icon('arrow')}</a></div>\n` : ''}<div class="cookie" id="cookie-banner" role="region" aria-label="Choix des cookies" hidden>
  <p><strong>Mesure d'audience</strong> Avec votre accord, Google Analytics et Google Ads mesurent l'audience<span class="m-hide"> du site. Modifiable à tout moment</span>. <a href="${link('cookies.html')}">Gestion des cookies</a></p>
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
/* desk : photo affichée sur ordinateur seulement ; sur mobile, une image vide de 1 px évite le téléchargement */
const BLANK = 'assets/img/vide.gif';
/* mobile : { name, widths, sizes } : découpe propre au mobile (ex. 16:9 quand la photo y est affichée en bandeau),
   pour ne pas télécharger la photo entière ; ordinateur : la photo normale. */
const MOBILE = '(max-width: 1023.98px)';
function picture({ p = '', name, widths, sizes, w, h, alt, lazy = false, high = false, desk = false, mobile = null }) {
  const u = IMG(p, name);
  const set = (ext) => widths.map((x) => `${u(x, ext)} ${x}w`).join(', ');
  const mset = (ext) => mobile.widths.map((x) => `${IMG(p, mobile.name)(x, ext)} ${x}w`).join(', ');
  const mob = mobile ? ['avif', 'webp'].map((ext) => `<source media="${MOBILE}" type="image/${ext}" srcset="${mset(ext)}" sizes="${mobile.sizes}">`).join('') : '';
  return `<picture>${desk ? `<source media="${MOBILE}" srcset="${p}${BLANK}">` : ''}${mob}<source type="image/avif" srcset="${set('avif')}" sizes="${sizes}"><source type="image/webp" srcset="${set('webp')}" sizes="${sizes}"><img src="${u(widths[widths.length - 1], 'jpg')}" srcset="${set('jpg')}" sizes="${sizes}" width="${w}" height="${h}" alt="${escAttr(alt)}"${lazy ? ' loading="lazy"' : ''}${high ? ' fetchpriority="high"' : ''} decoding="async"></picture>`;
}
const preloadImg = ({ p = '', name, widths, sizes, desk = false, mobile = null }) => (mobile ? `<link rel="preload" as="image" type="image/avif" media="${MOBILE}" imagesrcset="${mobile.widths.map((x) => `${IMG(p, mobile.name)(x, 'avif')} ${x}w`).join(', ')}" imagesizes="${mobile.sizes}" fetchpriority="high">\n` : '')
  + `<link rel="preload" as="image" type="image/avif"${desk || mobile ? ' media="(min-width: 1024px)"' : ''} imagesrcset="${widths.map((x) => `${IMG(p, name)(x, 'avif')} ${x}w`).join(', ')}" imagesizes="${sizes}" fetchpriority="high">`;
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
/* Corps de page : fourchettes « 1 300 à 1 840 € » insécables, trajets « Paris → Lyon », plus de tiret long ;
   tableaux : chaque cellule reçoit l'intitulé de sa colonne (cartes sur mobile) */
const NUM = '\\d[\\d\u202f\u00a0 ]*\\d|\\d';
const RANGE = new RegExp(`(${NUM})(?:&nbsp;|\\s)*(?:€(?:&nbsp;|\\s)*)?[–—](?:&nbsp;|\\s)*(${NUM})(?:&nbsp;|\\s)*€`, 'g');
const nbsp = (x) => x.replace(/[ \u00a0]/g, '&nbsp;');
function bodyTypo(body) {
  body = body.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/).map((part, i) => (i % 2 ? part
    : part.replace(/>([^<]+)</g, (m, t) => '>' + t
      .replace(RANGE, (r, a, b) => `${nbsp(a)}&nbsp;à&nbsp;${nbsp(b)}&nbsp;€`)
      .replace(/([A-ZÀ-Ý][A-Za-zÀ-ÿ'’-]+)(?:&nbsp;| )[–—](?:&nbsp;| )(?=[A-ZÀ-Ý])/g, '$1&nbsp;→ ')
      .replace(/(\d) – (\d)/g, '$1 à $2')
      .replace(/UE–/g, 'UE-')
      .replace(/\bjour J\b/g, 'jour&nbsp;J') + '<'))).join('');
  // Titres : les deux derniers mots restent ensemble (jamais un mot seul sur la dernière ligne)
  body = body.replace(/<(h[1-4])([^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, inner) => {
    // Jamais de retour à la ligne juste après un trait d'union (« souhaitez-vous » reste entier)
    inner = inner.split(/(<[^>]+>)/).map((x) => (x.startsWith('<') ? x : x.replace(/([0-9A-Za-zÀ-ÿ'’]+(?:-[0-9A-Za-zÀ-ÿ'’]+)+)/g, '<span class="nw">$1</span>'))).join('');
    const parts = inner.split(/(<[^>]+>)/);
    for (let i = parts.length - 1; i >= 0; i--) {
      if (parts[i].startsWith('<') || !/\S \S/.test(parts[i])) continue;
      parts[i] = parts[i].replace(/ (?=\S+\s*$)/, (sp, off, str) => { const pair = str.slice(str.lastIndexOf(' ', off - 1) + 1).replace(/&nbsp;/g, ' ').trim(); return pair.length <= 16 ? '&nbsp;' : ' '; });
      break;
    }
    return `<${tag}${attrs}>${parts.join('')}</${tag}>`;
  });
  // Tout tableau est dans un .table-wrap (cadre, cartes sur mobile)
  body = body.replace(/<table[\s\S]*?<\/table>/g, (m, off, all) => (/<div class="table-wrap">\s*$/.test(all.slice(Math.max(0, off - 40), off)) ? m : `<div class="table-wrap">${m}</div>`));
  return body.replace(/<table([^>]*)>([\s\S]*?)<\/table>/g, (m, attrs, inner) => {
    const th = [...(inner.match(/<thead>([\s\S]*?)<\/thead>/) || ['', ''])[1].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/g)].map((x) => stripTags(x[1]));
    if (!th.length) return m;
    return `<table${attrs}>${inner.replace(/<tr>([\s\S]*?)<\/tr>/g, (row, cells) => { let k = 0; return `<tr>${cells.replace(/<td(?![^>]*data-label)([^>]*)>/g, (c, a) => (k++ === 0 ? c : `<td data-label="${escAttr(th[k - 1] || '')}"${a}>`))}</tr>`; })}</table>`;
  });
}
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
    // hauteur de base 28 px (mobile) / 32 px (ordinateur) × « echelle » (partenaires.json, réglée dans le back-office) :
    // tous les logos à la même taille perçue (un logo texte large paraît plus gros à hauteur égale)
    const sc = Number(x.echelle) > 0 ? Number(x.echelle) : 1;
    const H = Math.round(32 * sc);
    return `<li class="logos__item"><img src="${escAttr(p + x.logo)}" alt="${copy ? '' : escAttr(x.nom)}" width="${Math.round(H * w / h)}" height="${H}"${sc !== 1 ? ` style="--s:${sc}"` : ''} loading="eager" decoding="async" fetchpriority="low"></li>`; // chargés tout de suite (les copies du bandeau défilant ne doivent jamais apparaître vides), en priorité basse, décodage hors du fil principal
  }).join('');
  return `<div class="marquee"><div class="marquee__track"><ul class="logos" data-partners>${items(false)}</ul><ul class="logos logos--copy" aria-hidden="true">${items(true)}</ul></div></div>`;
}
/* Bloc de confiance unique : logos des partenaires, puis (accueil) les chiffres, dans le même fond */
const trustHTML = (p = '', stats = false) => `<section class="trust" data-trust aria-label="Déménageurs partenaires"${PARTNERS.length || stats ? '' : ' hidden'}>
  <div class="container">
    <div class="trust__inner">
      <p class="trust__label"${PARTNERS.length ? '' : ' hidden'}>Nos déménageurs partenaires</p>
      ${partnersHTML(p)}
    </div>${stats ? `
    <div data-stats-wrap hidden><ul class="stats" data-stats aria-label="Moveocompare en chiffres"></ul></div>` : ''}
  </div>
</section>`;

/* ── Accueil ──────────────────────────────────────────────────────────── */
const FAQ = [ // 4 thèmes × 4 questions ; réponses courtes, un mot clé en gras
  { theme: 'Le prix', court: 'Prix', items: [
    { q: 'Est-ce vraiment gratuit pour moi ?', a: `Oui, <strong>entièrement gratuit</strong>, de l'estimation aux devis. Ce sont les déménageurs qui nous versent une commission, et seulement quand une mission est conclue avec eux.` },
    { q: 'L\'estimation est-elle fiable ?', a: `C'est un <strong>ordre de grandeur</strong> calculé avec la distance, le volume, l'étage et la saison. Le détail s'affiche avec « Pourquoi ce prix ? ». Seul le devis du déménageur fait foi.` },
    { q: 'Le prix peut-il changer le jour J ?', a: `Pas si les informations du devis sont justes : le prix y est <strong>ferme</strong>. Un volume plus gros ou un accès non signalé (étage, portage) peut entraîner un supplément : décrivez tout dès le départ.` },
    { q: 'Que comprend un devis de déménagement ?', a: `Le volume, la date, les accès, la formule, l'assurance et un <strong>prix TTC</strong>. Demandez-le toujours écrit et détaillé : c'est lui qui engage le déménageur.` },
  ] },
  { theme: 'Le déménagement', court: 'Déménagement', items: [
    { q: 'Faut-il une visite à domicile ?', a: `<strong>Pas toujours.</strong> Pour un studio ou un T2, un appel ou une visite vidéo suffit souvent. Pour une maison ou un accès difficile, une visite permet un devis plus juste.` },
    { q: 'Que se passe-t-il en cas de casse ?', a: `Le déménageur est <strong>responsable</strong> des biens transportés, dans la limite de la valeur déclarée au devis. Notez les dégâts le jour même sur la lettre de voiture, puis confirmez par écrit sous 10 jours.` },
    { q: 'Puis-je déménager vers ou depuis l\'étranger ?', a: `Notre estimation couvre les <strong>trajets en France</strong>. Pour l'étranger, appelez-nous : nous vous dirons honnêtement si un déménageur partenaire peut s'en charger.` },
    { q: 'Combien de temps à l\'avance réserver ?', a: `En haute saison (juin à septembre, fins de mois), <strong>4 à 6 semaines</strong> à l'avance. Le reste de l'année, 2 à 3 semaines suffisent souvent.` },
  ] },
  { theme: 'Vos données', court: 'Données', items: [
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
const CALLS = [ // journal d'appels illustratif, 6 lignes (écran rempli) : aucun vrai nom, aucune heure
  ['missed', 'Déménageur', 'Appel manqué'],
  ['voicemail', 'Déménageur', 'Messagerie'],
  ['bell', 'Rappel', 'Rappeler demain ?'],
  ['message', 'Déménageur', 'Devis : sur place uniquement'],
  ['missed', 'Numéro inconnu', 'Appel manqué'],
  ['voicemail', 'Déménageur', 'Messagerie'],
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
            <p class="ps__price"><span class="nw">${P.num(DEMO.est.bas)} à</span><br><span class="nw">${P.euros(DEMO.est.haut)}</span></p>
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

const STEPS = [ // [titre, texte, onglet court (mobile)]
  ['Vous décrivez votre déménagement', 'Le logement, le trajet, l\'étage, la date. Une question par écran, une réponse d\'un geste.', 'Décrire'],
  ['Vous voyez le prix', 'Une fourchette chiffrée s\'affiche avant de laisser la moindre coordonnée, avec le détail du calcul.', 'Prix'],
  ['Les déménageurs vous rappellent', 'Jusqu\'à 5 devis de déménageurs qui couvrent votre trajet, en général sous 24 h. Vous choisissez librement.', 'Rappel'],
];

const HERO_IMG = { name: 'accueil-couple-cartons', widths: [560, 960], sizes: '(min-width: 1024px) 480px, 100vw', w: 960, h: 1200, alt: 'Un couple assis parmi les cartons de leur nouveau logement', high: true, desk: true };
const homeMain = () => `
<section class="hero" data-hero aria-labelledby="hero-title">
  <div class="container">
    <div class="hero__grid">
      <h1 id="hero-title">Votre déménagement au bon prix<span class="m-hide">, sans passer vos soirées au téléphone</span>.</h1>
      <p class="lede"><span class="m-hide">Indiquez votre trajet : le prix s'affiche tout de suite. Ensuite, les déménageurs qui couvrent ce trajet vous envoient leurs devis.</span><span class="m-only">Le prix s'affiche tout de suite, puis les déménageurs vous rappellent.</span></p>
      <figure class="hero__visual">
        ${picture(HERO_IMG)}
        ${EX.deck(EXDATA, P)}
      </figure>
      <div class="hero__form" id="estimation">
        <div class="lead-mount" data-lead-form>
          <noscript><p class="notice">Le formulaire nécessite JavaScript. Vous pouvez aussi nous écrire à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p></noscript>
        </div>
      </div>
    </div>
  </div>
</section>

${trustHTML('', true)}

<section class="section section--sky section--fit" id="comment-ca-marche" aria-labelledby="ccm-title">
  <div class="container">
    <div class="story" data-story>
      <div class="story__head">
        <span class="kicker">Comment ça marche</span>
        <h2 id="ccm-title">Deux minutes de questions<span class="m-hide">. Aucun coup de fil à passer</span>.</h2>
      </div>
      <div class="story__stage">
        <div class="story__tabs" role="tablist" aria-label="Étapes">
          ${STEPS.map((s, i) => `<button type="button" role="tab" class="story__tab" data-story-tab="${i + 1}" aria-selected="${i === 0}"><span aria-hidden="true">${i + 1}<span class="story__tab-l"> · ${s[2]}</span></span><span class="sr-only">${i + 1} : ${s[0]}</span></button>`).join('\n          ')}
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
                <p class="lk__price">930 à 1&#8239;070&nbsp;€</p>
                <p class="lk__next">${icon('check', 'icon--sm')}3 déménageurs vont vous rappeler</p>
              </div>
              <div class="lk__recap">
                <p class="lk__h">Votre demande</p>
                <p class="lk__row"><span>Trajet</span><b>Lyon 3e → Lyon 9e</b></p>
                <p class="lk__row"><span>Logement</span><b>T2, environ 20&nbsp;m³</b></p>
                <p class="lk__row"><span>Distance</span><b>5&nbsp;km</b></p>
                <p class="lk__row"><span>Appels</span><b>en général sous 24&nbsp;h</b></p>
              </div>
            </div>
          </div></div>
        </div>
        <ul class="vs__list">
          ${VS.map(([, yes]) => `<li><span class="vs__mark vs__mark--yes">${icon('check', 'icon--sm')}</span><span class="sr-only">Avec Moveocompare : </span>${yes}</li>`).join('\n          ')}
        </ul>
      </div>
      <ul class="vs__pairs">
        ${VS.map(([no, yes]) => `<li><p class="vs__no"><span class="vs__mark vs__mark--no">${icon('close', 'icon--sm')}</span><span class="sr-only">Seul : </span>${no}</p><p class="vs__yes"><span class="vs__mark vs__mark--yes">${icon('check', 'icon--sm')}</span><span class="sr-only">Avec Moveocompare : </span>${yes}</p></li>`).join('\n        ')}
      </ul>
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
      <figure class="founder__photo" data-founder-photo></figure>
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
          ${FAQ.map((g, k) => `<button type="button" role="tab" class="faqx__tab" id="faq-tab-${k + 1}" aria-controls="faq-panel-${k + 1}" aria-selected="${k === 0}"${k ? ' tabindex="-1"' : ''}>${g.court ? `<span class="m-hide">${g.theme}</span><span class="m-only">${g.court}</span>` : g.theme}</button>`).join('\n          ')}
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
  const title = 'Devis déménagement gratuit, comparez les prix | Moveocompare';
  const desc = 'Devis de déménagement gratuit : votre prix immédiat en ligne, puis les devis des déménageurs qui couvrent votre trajet. Comparez, sans engagement.';
  const schema = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#organization`, name: 'Moveocompare', legalName: LEGAL.raisonSociale, url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/brand/icon-512.png`, width: 512, height: 512 }, telephone: PHONE_INTL, email: EMAIL,
      address: { '@type': 'PostalAddress', streetAddress: LEGAL.adresse.split(',')[0].trim(), postalCode: (LEGAL.adresse.match(/\b\d{5}\b/) || [])[0], addressLocality: LEGAL.adresse.replace(/^.*\d{5}\s*/, ''), addressCountry: 'FR' }, contactPoint: { '@type': 'ContactPoint', telephone: PHONE_INTL, email: EMAIL, contactType: 'customer service', availableLanguage: 'French' } },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Moveocompare', inLanguage: 'fr-FR', publisher: { '@id': `${SITE}/#organization` } },
    crumbs([['Accueil', `${SITE}/`]]),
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
<link rel="preload" href="assets/fonts/manrope-800.woff2" as="font" type="font/woff2" crossorigin>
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

/* Pages au contenu conservé : tout bouton qui mène au formulaire devient le bouton orange
   « Voir mon prix ». Sans effet une fois la page convertie. */
function ctaFix(main) {
  return main.replace(/<a class="btn btn--(?:dark|primary)( btn--lg)?" href="([^"]*#estimation)" data-goto-form>[^<]*(<svg[\s\S]*?<\/svg>)?\s*<\/a>/g,
    (m, lg, href) => `<a class="btn btn--primary${lg || ''}" href="${href}" data-goto-form>${CTA} ${icon('arrow')}</a>`);
}

/* ══ Pages générées : outils, blog, articles ════════════════════════════ */
const TODAY = '2026-12-22';
const frDate = (iso) => new Date(iso + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');
const crumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });
const ORG = { '@type': 'Organization', name: 'Moveocompare', url: `${SITE}/`, logo: { '@type': 'ImageObject', url: `${SITE}/brand/icon-512.png` } };
const NOSCRIPT = `<noscript><p class="notice notice--info">Le formulaire nécessite JavaScript. Vous pouvez aussi nous écrire à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p></noscript>`;
/* ══ Identité légale : une seule source, content/data/entreprise.json ═══ */
const LEGAL = JSON.parse(fs.readFileSync(CONTENT('data/entreprise.json'), 'utf8'));
const MED = LEGAL.mediateur || {};
/* Médiateur : texte complet (mentions légales, CGU), adresse du site cliquable */
const medText = () => (MED.texte || MED.nom || '').replace(/ : /g, '&nbsp;: ')
  .replace(MED.url || '\u0000', (u) => `<a href="${escAttr(u)}" rel="noopener" target="_blank">${u.replace(/^https:\/\//, '')}</a>`)
  .replace(LEGAL.email, `<a href="mailto:${LEGAL.email}">${LEGAL.email}</a>`);
const IDENT = {
  nom: () => `la société ${LEGAL.raisonSociale}`,
  editeur: () => `<p>Le site <strong>${LEGAL.marque}</strong> (moveocompare.fr) est édité par la société ${LEGAL.raisonSociale}.</p>
<ul>
  <li><strong>Dénomination&nbsp;:</strong> ${LEGAL.raisonSociale}</li>
  <li><strong>Forme juridique&nbsp;:</strong> ${LEGAL.formeJuridique}</li>
  <li><strong>Capital social&nbsp;:</strong> <span class="nw">${LEGAL.capital}</span></li>
  <li><strong>Siège social&nbsp;:</strong> ${LEGAL.adresse}</li>
  <li><strong>Immatriculation&nbsp;:</strong> <span class="nw">${LEGAL.registre}</span></li>
  <li><strong>SIREN&nbsp;:</strong> <span class="nw">${LEGAL.siren}</span></li>
  <li><strong>SIRET&nbsp;:</strong> <span class="nw">${LEGAL.siret}</span></li>
  <li><strong>TVA intracommunautaire&nbsp;:</strong> ${LEGAL.tva}</li>
  <li><strong>E-mail&nbsp;:</strong> <a href="mailto:${LEGAL.email}">${LEGAL.email}</a></li>
  <li><strong>Téléphone&nbsp;:</strong> <a href="tel:${PHONE_INTL}">${LEGAL.telephone}</a></li>
</ul>`,
  directeur: () => `<p>${LEGAL.directeurPublication.replace(/^./, (c) => c.toUpperCase())}, joignable à <a href="mailto:${LEGAL.email}">${LEGAL.email}</a>.</p>`,
  mediateur: () => `<p><strong>Médiateur de la consommation.</strong> ${medText()}</p>`,
  contact: () => `<p>${LEGAL.raisonSociale}, ${LEGAL.adresse}<br>E-mail&nbsp;: <a href="mailto:${LEGAL.email}">${LEGAL.email}</a> · Téléphone&nbsp;: <a href="tel:${PHONE_INTL}">${LEGAL.telephone}</a></p>`,
  responsable: () => `<ul>
  <li><strong>Responsable&nbsp;:</strong> la société ${LEGAL.raisonSociale} (${LEGAL.formeJuridique.replace(/ \(.*\)$/, '')}), éditrice du site ${LEGAL.marque}</li>
  <li><strong>Adresse&nbsp;:</strong> ${LEGAL.adresse}</li>
  <li><strong>SIRET&nbsp;:</strong> <span class="nw">${LEGAL.siret}</span></li>
  <li><strong>Contact&nbsp;:</strong> <a href="mailto:${LEGAL.email}">${LEGAL.email}</a> · <a href="tel:${PHONE_INTL}">${LEGAL.telephone}</a></li>
  <li><strong>Délégué à la protection des données&nbsp;:</strong> non désigné (non obligatoire pour cette activité)&nbsp;; écrivez à l'adresse ci-dessus.</li>
</ul>`,
  courrier: () => `${LEGAL.raisonSociale}, ${LEGAL.adresse}`,
};
const identity = (html) => html.replace(/<!-- identite:([a-z]+) -->/g, (m, k) => (IDENT[k] ? IDENT[k]() : m));

/* ══ Composants de page (voir /design-system) ══════════════════════════ */
/* Fil d'Ariane : [[libellé, lien], …], le dernier élément est la page courante */
const crumbNav = (items) => `<nav class="breadcrumb" aria-label="Fil d'Ariane"><ol>${items.map(([t, h], i) => (i === items.length - 1 ? `<li><span aria-current="page">${t}</span></li>` : `<li><a href="${h}">${t}</a></li>`)).join('')}</ol></nav>`;
/* Haut de page : 2 colonnes (texte | photo ou fiche) ; sans visuel, une seule colonne */
const ptop = ({ crumbs, meta = '', h1, lede = '', body = '', media = '', cls = '' }) => `<section class="ptop${media ? '' : ' ptop--solo'}${cls}" data-hero aria-labelledby="hero-title">
  <div class="container">
    ${crumbs}
    <div class="ptop__grid">
      <div class="ptop__text">
        ${meta}<h1 id="hero-title">${h1}</h1>${lede ? `
        <p class="lede">${lede}</p>` : ''}${body ? `
        ${body}` : ''}
      </div>${media ? `
      ${media}` : ''}
    </div>
  </div>
</section>`;
const leadMount = (attrs = '') => `<div class="lead-mount" data-lead-form${attrs}>
        ${NOSCRIPT}
      </div>`;
/* Carte « Voir mon prix » : les 4 boutons logement ; collante à droite des articles */
const priceCard = ({ title = CTA, text = 'Choisissez votre logement : le prix s\'affiche tout de suite.', attrs = '', id = '', tag = 'div', cls = '' } = {}) => `<${tag} class="pricecard${cls}"${id ? ` id="${id}"` : ''}>
  <p class="pricecard__title">${title}</p>
  <p>${text}</p>
  ${leadMount(attrs)}
</${tag}>`;
/* Bande d'action avant le pied de page (toutes les pages) */
const formBand = (titre = 'Combien coûtera votre déménagement ?', { text = 'Choisissez votre logement : vous voyez une fourchette chiffrée avant de laisser vos coordonnées.', id = '', attrs = '' } = {}) => `<section class="ctaband" aria-labelledby="cta-title">
  <div class="container ctaband__grid">
    <div>
      <h2 id="cta-title">${titre}</h2>
      <p class="lede">${text}</p>
    </div>
    <div class="ctaband__card"${id ? ` id="${id}"` : ''}>
      ${leadMount(attrs)}
    </div>
  </div>
</section>`;
/* Sommaire : chaque H2 du texte reçoit un identifiant (data-toc : libellé court) */
const slugify = (t) => stripTags(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
function withToc(html) {
  const items = [], seen = new Set();
  html = html.replace(/<h2((?:\s+[a-z-]+="[^"]*")*)>([\s\S]*?)<\/h2>/g, (m, attrs, inner) => {
    let id = (attrs.match(/\sid="([^"]+)"/) || [])[1] || slugify(inner);
    while (seen.has(id)) id += '-2';
    seen.add(id);
    items.push([id, (attrs.match(/data-toc="([^"]+)"/) || [])[1] || stripTags(inner)]);
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html, items };
}
const tocList = (items) => `<ol>${items.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join('')}</ol>`;
/* Gabarit article : sommaire collant | texte 680 px | carte collante (ordinateur) */
function layout({ body, side = '', label = 'Sommaire' }) {
  const { html, items } = withToc(body);
  return `<div class="layout">
  <div class="container layout__grid">
    <aside class="layout__toc">${items.length > 1 ? `<nav class="toc toc--side" aria-label="${label}"><p>Sommaire</p>${tocList(items)}</nav>` : ''}</aside>
    <div class="layout__body prose">
      ${items.length > 2 ? `<details class="toc toc--top"><summary>Sommaire</summary><nav aria-label="${label} de la page">${tocList(items)}</nav></details>` : ''}
${html.trim()}
    </div>
    <aside class="layout__side">${side}</aside>
  </div>
</div>`;
}
/* Pastilles de liens */
const chips = (links) => `<ul class="chips">${links.map((l) => `<li>${l}</li>`).join('')}</ul>`;
const faqBlock = (items, name) => `<div class="faqx__list">
    ${items.map(([q, a], i) => `<details class="acc" name="${name}"${i === 0 ? ' open' : ''}>
      <summary><span>${q}</span><i class="acc__sign" aria-hidden="true"></i></summary>
      <div class="acc__a"><p>${a}</p></div>
    </details>`).join('\n    ')}
  </div>`;
const faqSchema = (items) => ({ '@type': 'FAQPage', mainEntity: items.map(([q, a]) => ({ '@type': 'Question', name: stripTags(q), acceptedAnswer: { '@type': 'Answer', text: stripTags(a) } })) });
const cityLinks = (p) => `<p class="note">Déménagement par ville : ${VILLES.map((v) => `<a href="${p}${cityRel(v)}">${v.nom}</a>`).join(', ')}. <a href="${p}${HUB}">Tous les trajets</a>.</p>`;

/* <head> des pages générées : mêmes balises que l'accueil, chemins relatifs à la page */
function pageHead({ rel, title, desc, type = 'website', schema, preload = '', noindex = false }) {
  const p = '../'.repeat(rel.split('/').length - 1);
  const url = `${SITE}/${rel}`;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${fullTitle(title)}</title>
<meta name="description" content="${escAttr(desc)}">
<meta name="robots" content="${noindex === 'follow' ? 'noindex, follow' : noindex ? 'noindex, nofollow' : 'index, follow'}">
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
<link rel="preload" href="${p}assets/fonts/manrope-800.woff2" as="font" type="font/woff2" crossorigin>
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
  const title = 'Calculateur de volume de déménagement gratuit (en m³)';
  const desc = 'Calculez gratuitement le volume de votre déménagement : ajoutez vos meubles pièce par pièce, le total en m³ s\'affiche, puis voyez le prix pour ce volume.';
  const url = `${SITE}/${rel}`;
  const schema = [
    { '@type': 'WebApplication', name: 'Calculateur de volume de déménagement', url, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Tous', inLanguage: 'fr-FR', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, publisher: ORG },
    faqSchema(VOL_FAQ),
    crumbs([['Accueil', `${SITE}/`], ['Calculateur de volume', url]]),
  ];
  const cta = (cls, arrow) => `<a class="btn btn--primary${cls}" href="#estimation" data-goto-form data-vol-go><span data-vol-cta>${CTA}</span>${arrow ? ` ${icon('arrow')}` : ''}</a>`;
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Calculateur de volume']]), h1: 'Calculez le volume de votre déménagement, pièce par pièce', lede: 'Ajoutez vos meubles pièce par pièce : le total en m³ s\'affiche au fur et à mesure. Ensuite, voyez le prix de votre déménagement pour ce volume.' })}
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
      <p class="note">Volume indicatif. Le déménageur le confirme. Votre sélection reste enregistrée dans ce navigateur.</p>
    </div>
    <aside class="tool__side vtotal" aria-label="Volume total">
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
${formBand('Voir le prix pour votre volume', { id: 'estimation' })}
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
  const title = 'Checklist de déménagement interactive et datée';
  const desc = 'Entrez la date de votre déménagement : chaque tâche reçoit sa date, de 2 mois avant à l\'après. Cases à cocher, progression enregistrée, version imprimable.';
  const url = `${SITE}/${rel}`;
  const schema = [
    { '@type': 'WebApplication', name: 'Checklist de déménagement', url, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Tous', inLanguage: 'fr-FR', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, publisher: ORG },
    faqSchema(PLAN_FAQ),
    crumbs([['Accueil', `${SITE}/`], ['Checklist de déménagement', url]]),
  ];
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Checklist de déménagement']]), h1: 'Votre checklist de déménagement, datée jour par jour', lede: 'Entrez la date de votre déménagement : chaque étape reçoit sa date, de deux mois avant jusqu\'après le jour J. Cochez au fur et à mesure.' })}
<section class="tool" aria-label="Checklist">
  <div class="container tool__grid" data-plan>
    <aside class="tool__side summary" aria-label="Date et progression">
      <div class="plan-date">
        <label for="plan-date">Date de votre déménagement</label>
        <input type="date" id="plan-date" name="plan-date">
        <p>Les dates de chaque étape se calculent à partir de ce jour. Vos cases cochées restent enregistrées dans ce navigateur.</p>
      </div>
      <div class="progress">
        <p class="progress__txt"><span data-plan-count>0 sur ${TASK_COUNT} tâches faites</span><span data-plan-pct>0 %</span></p>
        <div class="progress__bar" role="progressbar" aria-label="Progression de la checklist" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span data-plan-bar></span></div>
      </div>
      <a class="btn btn--primary btn--block no-print" href="#estimation" data-goto-form>${CTA} ${icon('arrow')}</a>
    </aside>
    <div class="tool__main">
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
  </div>
</section>
<section class="section faq-sec" aria-labelledby="faq-outil">
  <div class="container">
    ${faqSplit({ id: 'faq-outil', title: 'Préparer son déménagement en 4 questions', intro: 'Les réponses courtes aux questions qu\'on nous pose le plus.', inner: faqBlock(PLAN_FAQ, 'faq-checklist') })}
  </div>
</section>
${readAlso(p, ['checklist-demenagement', 'demenager-haute-saison', 'prix-demenagement-ce-qui-fait-varier'])}
${formBand(undefined, { id: 'estimation' })}
</main>`;
  return { head: pageHead({ rel, title, desc, schema }), main, hasForm: true, extra: ['js/checklist.js'] };
}

/* ── Articles (sources : contenu/blog/*.html, en-tête JSON en commentaire) ── */
let ARTICLES = [];
/* Prix dans les articles : jamais tapés à la main. « @@prix:Départ>Arrivée:type@@ » → fourchette du moteur d'estimation
   (même calcul que le formulaire : sans option, hors haute saison, sans étage à pied) ; « @@km:Départ>Arrivée@@ » → distance de route.
   Lieux : content/data/exemples-devis.json (« lieux »). Test : tests/tarifs.test.mjs. */
export function articlePrices(src) {
  const est = (d, a, t) => { const e = P.estimate({ dep: place(d.trim()), arr: place(a.trim()), type: t, volume: P.autoVolume(t, 'normal'), etage: 0, mois: 3, services: [] }); if (e.surMesure) throw new Error(`prix d'article impossible : ${d} → ${a}`); return e; };
  return src.replace(/@@prix:([^>@]+)>([^:@]+):([a-z0-9]+)@@/g, (m, d, a, t) => { const e = est(d, a, t); return `${P.num(e.bas)} – ${P.euros(e.haut)}`; })
    .replace(/@@km:([^>@]+)>([^@]+)@@/g, (m, d, a) => P.num(Math.round(est(d, a, 'studio').km / 10) * 10))
    .replace(/@@[^@\n]*@@/g, (m) => { throw new Error(`marqueur inconnu dans un article : ${m}`); });
}
function loadArticles() {
  ARTICLES = fs.readdirSync(CONTENT('blog')).filter((f) => f.endsWith('.mdx')).map((f) => {
    const { meta, html: body } = mdxToHtml(articlePrices(fs.readFileSync(CONTENT(`blog/${f}`), 'utf8')));
    const words = stripTags(body.replace(/(<\/(?:li|tr|p|h[1-6]|div|thead|tbody|table|ul|ol)>)/g, '$1 ')).split(' ').length;
    return { ...meta, slug: f.replace(/\.mdx$/, ''), rel: `blog/${f.replace(/\.mdx$/, '.html')}`, body, words, minutes: Math.max(3, Math.round(words / 200)) };
  }).sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
const metaLine = (a, p = '') => `<div class="article-meta"><span class="article-meta__cat">${a.categorie}</span><time datetime="${a.date}">${frDate(a.date)}</time>${a.modif && a.modif !== a.date ? `<span class="article-meta__upd">Mis à jour le <time datetime="${a.modif}">${frDate(a.modif)}</time></span>` : ''}<span class="article-meta__by">Par <a href="${p}${ABOUT_PAGE}">Moveocompare</a></span><span>${a.minutes} min de lecture</span></div>`;
/* Image 16:9 de chaque article (tools/blog-images.mjs) : largeurs disponibles sur le disque */
const blogImg = (a, p, sizes, opts = {}) => {
  const widths = [480, 640, 960, 1280].filter((w) => fs.existsSync(PUB(`assets/img/blog/${a.slug}-${w}.jpg`)));
  if (!widths.length) return '';
  const w = widths[widths.length - 1];
  return picture({ p, name: `blog/${a.slug}`, widths, sizes, w, h: Math.round(w * 9 / 16), alt: '', ...opts });
};
/* Encadré « Et pour votre déménagement ? » au milieu des articles (mobile ; sur ordinateur, la carte collante le remplace) */
const planbox = () => priceCard({ title: 'Et pour votre déménagement ?', text: 'Choisissez votre logement : vous voyez une fourchette chiffrée avant de laisser vos coordonnées.', tag: 'aside', cls: ' planbox' });
function articlePage(a) {
  const p = '../';
  const url = `${SITE}/${a.rel}`;
  const schema = [
    { '@type': 'Article', headline: stripTags(a.h1), description: a.description, datePublished: a.date, dateModified: a.modif, inLanguage: 'fr-FR', image: `${SITE}/brand/og-image.png`, mainEntityOfPage: url, wordCount: a.words, author: { '@type': 'Organization', name: 'Moveocompare', url: `${SITE}/${ABOUT_PAGE}` }, publisher: ORG },
    crumbs([['Accueil', `${SITE}/`], ['Blog', `${SITE}/blog.html`], [a.titre, url]]),
  ];
  const [first, second = ''] = a.body.split('<!-- milieu -->');
  const main = `<main id="contenu">
<article class="article">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Blog', `${p}blog.html`], [a.titre]]), meta: metaLine(a, p), h1: a.h1, lede: a.chapo, cls: ' article-head',
    media: `<figure class="ptop__media ptop__media--wide article-img">${blogImg(a, p, '(min-width: 1024px) 480px, calc(100vw - 40px)', { high: true })}</figure>` })}
${layout({ body: `${first.trim()}\n${planbox()}\n${second.trim()}\n<h2 id="outils">Nos outils gratuits</h2>\n${toolLinks(p)}\n${cityLinks(p)}`,
    side: priceCard({ title: 'Et pour votre déménagement ?', id: 'estimation' }) })}
</article>
${formBand()}
</main>`;
  return { head: pageHead({ rel: a.rel, title: a.titre, desc: a.description, type: 'article', schema }), main, hasForm: true };
}

/* Grilles de cartes : jamais de dernière ligne incomplète.
   3 colonnes (ordinateur) : n % 3 = 2 → la 1re carte prend 2 colonnes ; n % 3 = 1 → la 1re et la dernière.
   2 colonnes (tablette) : n impair → la dernière carte prend toute la largeur. Même règle dans js/site.js (filtres). */
const gridAttrs = () => ' data-cols="3"';
const wideClass = (i, n) => { const c = [], r = n % 3; if (n > 1 && r && (i === 0 || (r === 1 && i === n - 1))) c.push('wide-3'); if (n % 2 === 1 && n > 1 && i === n - 1) c.push('wide-2'); return c.length ? ` class="${c.join(' ')}"` : ''; };
/* « À lire aussi » : 3 articles en cartes (photo 16:9, catégorie, titre), défilement horizontal sur mobile */
const readAlso = (p, slugs) => `<section class="section section--cream" aria-labelledby="lire-aussi">
  <div class="container">
    <div class="shead"><h2 id="lire-aussi">À lire aussi</h2></div>
    <ul class="pgrid pgrid--row" data-cols="3">
      ${slugs.map((sl) => ARTICLES.find((a) => a.slug === sl)).map((a) => `<li><a class="pcard" href="${p}${a.rel}">
        ${blogImg(a, p, '(min-width: 1024px) 384px, 80vw', { lazy: true })}
        <span class="pcard__cat">${a.categorie}</span>
        <h3>${a.h1}</h3>
        <span class="pcard__meta">${a.minutes} min de lecture</span>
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
  const desc = 'Prix d\'un déménagement, calcul du volume, checklist datée, haute saison, stationnement, Paris : nos articles pour bien préparer votre déménagement.';
  const schema = [
    { '@type': 'Blog', name: 'Blog Moveocompare', url: `${SITE}/${rel}`, inLanguage: 'fr-FR', publisher: ORG, blogPost: ARTICLES.map((a) => ({ '@type': 'BlogPosting', headline: stripTags(a.h1), url: `${SITE}/${a.rel}`, datePublished: a.date })) },
    crumbs([['Accueil', `${SITE}/`], ['Blog', `${SITE}/${rel}`]]),
  ];
  const CATS = ['Prix', 'Préparer', 'Villes'];
  // Grille strictement régulière : toutes les cartes au même format (image 16:9 en haut). L'article à la une ouvre la grille.
  const all = [une, ...rest];
  const card = (a, i) => `<li data-cat="${a.categorie}"><a class="pcard" href="${a.rel}">
          ${blogImg(a, p, '(min-width: 1024px) 384px, (min-width: 640px) 45vw, calc(100vw - 40px)', i < 3 ? { high: i === 0 } : { lazy: true })}
          <span class="pcard__cat">${i === 0 ? 'À la une · ' : ''}${a.categorie}</span>
          <h3>${a.h1}</h3>
          <p>${a.extrait}</p>
          <span class="pcard__meta">${a.minutes} min de lecture</span>
        </a></li>`;
  // Cartes de complément, même format : « Voir mon prix » toujours, puis les 2 outils si la dernière ligne reste incomplète (site.js)
  const fill = (k, big, cat, h, txt, href, cta, attrs = '') => `<li class="pfill" data-fill="${k}"${k ? ' hidden' : ''}><a class="pcard pcard--fill${k ? '' : ' pcard--cta'}" href="${href}"${attrs}>
          <span class="pcard__panel" aria-hidden="true">${big}</span>
          <span class="pcard__cat">${cat}</span>
          <h3>${h}</h3>
          <p>${txt}</p>
          <span class="pcard__meta">${cta}</span>
        </a></li>`;
  const fillers = [
    fill(0, 'Votre prix', 'Estimation', 'Et pour votre déménagement&nbsp;?', 'Le prix s\'affiche tout de suite, sans donner votre numéro.', '#estimation', `<span class="btn btn--primary btn--block">Voir mon prix ${icon('arrow')}</span>`, ' data-goto-form'),
    fill(1, '30&nbsp;m³', 'Outil gratuit', 'Calculer le volume de votre déménagement', 'Pièce par pièce, meuble par meuble, en 3 minutes.', 'outils/calcul-volume-demenagement.html', 'Ouvrir le calculateur'),
    fill(2, 'J-60', 'Outil gratuit', 'Votre checklist de déménagement', 'Chaque tâche datée à partir de votre jour J.', 'outils/checklist-demenagement.html', 'Ouvrir la checklist'),
  ];
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['Blog']]), h1: 'Le blog du déménagement', lede: 'Prix, volume, calendrier et démarches : des articles pratiques pour préparer votre déménagement.',
    body: `<div class="pills" role="group" aria-label="Filtrer les articles" data-blog-filter>
      <button type="button" class="pill" aria-pressed="true" data-cat="">Tous</button>
      ${CATS.map((c) => `<button type="button" class="pill" aria-pressed="false" data-cat="${c}">${c}</button>`).join('\n      ')}
    </div>` })}
<section class="section section--flush">
  <div class="container">
    <div class="blog-posts" data-blog-posts>
    <ul class="pgrid pgrid--even" data-cols="3" data-fill-grid>
        ${all.map((a, i) => card(a, i)).join('\n        ')}
        ${fillers.join('\n        ')}
    </ul>
    <p class="blog-empty" data-blog-empty hidden>Aucun article dans cette catégorie pour l'instant.</p>
    </div>
  </div>
</section>
<section class="section section--cream" aria-labelledby="outils">
  <div class="container">
    <div class="shead"><h2 id="outils">Nos outils gratuits</h2></div>
    ${toolLinks(p)}
  </div>
</section>
${formBand(undefined, { id: 'estimation' })}
</main>`;
  return { head: pageHead({ rel, title, desc, schema }), main, hasForm: true };
}

/* ── Pages légales (texte conservé dans content/pages) : gabarit article ── */
function legalPage(main, rel) {
  const get = (re) => (main.match(re) || [])[1] || '';
  const h1 = get(/<h1>([\s\S]*?)<\/h1>/), meta = get(/<p class="article-meta">([\s\S]*?)<\/p>/);
  const i = main.indexOf('prose">') + 7, j = main.lastIndexOf('</div>', main.lastIndexOf('</section>'));
  const side = `<div class="card callout--line">
  <p class="pricecard__title">Une question&nbsp;?</p>
  <p>Écrivez-nous à <a href="mailto:${EMAIL}">${EMAIL}</a> ou appelez le <a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>.</p>
</div>`;
  return `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], [stripTags(h1)]]), meta: `<p class="ptop__meta note">${meta}</p>`, h1 })}
${layout({ body: identity(main.slice(i, j)), side })}
<section class="ctaband" aria-labelledby="cta-title">
  <div class="container ctaband__grid">
    <div>
      <h2 id="cta-title">Combien coûtera votre déménagement&nbsp;?</h2>
      <p class="lede">Choisissez votre logement&nbsp;: le prix s'affiche tout de suite, avant de laisser vos coordonnées.</p>
    </div>
    <div><a class="btn btn--primary btn--lg" href="index.html#estimation">${CTA} ${icon('arrow')}</a></div>
  </div>
</section>
</main>`;
}

/* ── /design-system (interne, non indexée) : chaque jeton et chaque composant ── */
function designSystemPage(rel) {
  const p = '';
  const sw = [['Bleu nuit', '--navy', '#0b1b3a'], ['Bleu', '--blue', '#2563eb'], ['Bleu foncé (survol des boutons)', '--blue-dark', '#1d4ed8'], ['Texte', '--text', '#3a475c'], ['Texte discret', '--muted', '#5a6679'], ['Crème', '--cream', '#f7f3ed'], ['Trait', '--line', '#e3e7ee'], ['Validé', '--ok', '#15803d']];
  const block = (id, title, inner) => `<section class="ds-block" aria-labelledby="ds-${id}"><h2 id="ds-${id}">${title}</h2>${inner}</section>`;
  const sampleTable = `<div class="table-wrap"><table><thead><tr><th scope="col">Logement</th><th scope="col">Octobre à mai</th><th scope="col">Juin à septembre</th></tr></thead><tbody><tr><td>Studio <small>(10&nbsp;m³)</small></td><td>480 – 670 €</td><td>550 – 770 €</td></tr><tr><td>T2 <small>(20&nbsp;m³)</small></td><td>770 – 1 090 €</td><td>890 – 1 260 €</td></tr></tbody></table></div>`;
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['Design system']]), h1: 'Le design system', lede: 'Page interne, non indexée. Chaque page du site est assemblée avec ces jetons et ces composants : aucun style propre à une page.' })}
<section class="section section--flush">
  <div class="container">
    ${block('couleurs', 'Couleurs', `<ul class="ds-sw">${sw.map(([n, v, h]) => `<li><i style="background:var(${v})"></i><strong>${n}</strong><br><code>${v}</code> ${h}</li>`).join('')}</ul>`)}
    ${block('typo', 'Typographie', `<p class="kicker">Petit titre · 13 px, capitales</p><span class="t-h1">Titre 1 · 56 px (34 mobile)</span><h2>Titre 2 · 40 px (28 mobile)</h2><h3>Titre 3 · 24 px (20 mobile)</h3><p class="lede">Chapeau · 20 px (16 mobile). Une phrase qui donne l'idée de la section.</p><p>Texte courant · 17 px (16 mobile), interligne 1,6. Les fourchettes s'écrivent <span class="nw">1 300 à 1 840 €</span> et ne se coupent jamais.</p><p class="note">Petit texte · 14 px, gris discret.</p>`)}
    ${block('espaces', 'Espacements (échelle de 8 px), grille et formes', `<div class="ds-space">${[8, 16, 24, 32, 40, 48, 64, 80, 96].map((x) => `<span style="width:${x * 4}px">${x}</span>`).join('')}</div><p class="note">Conteneur 1200 px centré · marge 40 px (ordinateur), 20 px (mobile) · sections 96 px (ordinateur), 56 px (mobile) · rayons 8, 12 (champs et boutons), 16 (cartes), 999 (pastilles) · bascule mobile sous 1024 px.</p>`)}
    ${block('boutons', 'Boutons', `<div class="ds-row"><a class="btn btn--primary btn--lg" href="#">${CTA} ${icon('arrow')}</a><a class="btn btn--dark" href="#">Secondaire</a><a class="btn btn--ghost" href="#">Contour</a><button class="btn--link" type="button">Lien</button><span class="btn btn--primary is-inactive">Désactivé</span></div><p class="note">États : survol (orange foncé, flèche décalée), appui (enfoncé), focus clavier (anneau bleu 3 px), désactivé (gris).</p>`)}
    ${block('voir-prix', 'Bloc « Voir mon prix » (4 boutons logement)', `<div class="ds-row" style="align-items:start"><div style="flex:1 1 520px">${leadMount()}</div><div style="flex:0 1 280px">${priceCard()}</div></div>`)}
    ${block('cartes', 'Cartes', `<ul class="pgrid" data-cols="3">${ARTICLES.slice(0, 3).map((a) => `<li><a class="pcard" href="${a.rel}">${blogImg(a, p, '(min-width: 1024px) 384px, 100vw', { lazy: true })}<span class="pcard__cat">${a.categorie}</span><h3>${a.h1}</h3><p>${a.extrait}</p><span class="pcard__meta">${a.minutes} min de lecture</span></a></li>`).join('')}</ul><div style="margin-top:32px">${toolLinks(p)}</div>`)}
    ${block('prix', 'Carte de prix et fiche trajet', `<div class="ds-row" style="align-items:start"><div class="card" style="flex:0 1 280px"><p class="kicker">Exemple illustratif</p><p class="price">930 à 1 070 €<small>T2, Lyon → Lyon, octobre à mai</small></p></div>${SEO.routeCardDemo()}</div>`)}
    ${block('tableau', 'Tableau responsive (cartes sur mobile)', sampleTable)}
    ${block('encadre', 'Encadré, pastilles de liens, fil d\'Ariane', `<div class="callout"><p><strong>À savoir&nbsp;:</strong> un encadré crème pour une information à retenir.</p></div>${chips(['<a href="#">Paris</a>', '<a href="#">Lyon</a>', '<a href="#">Paris → Lyon</a>'])}<div style="margin-top:24px">${crumbNav([['Accueil', '#'], ['Ville à ville', '#'], ['Paris → Lyon']])}</div>`)}
    ${block('faq', 'FAQ', faqBlock([['Une question courte et claire ?', 'Une réponse brève, avec <strong>le mot clé en gras</strong>.'], ['Une deuxième question ?', 'Une seule question ouverte à la fois.']], 'ds-faq'))}
    ${block('confiance', 'Bloc de confiance', '<p class="note">Logos des partenaires, puis les chiffres (accueil), dans un seul bloc crème, juste sous le haut de page.</p>')}
  </div>
</section>
${trustHTML(p)}
${formBand('Bande d\'action finale', { id: 'estimation', text: 'Présente avant le pied de page sur toutes les pages : une seule action, « Voir mon prix ».' })}
</main>`;
  return { head: pageHead({ rel, title: 'Design system', desc: 'Bibliothèque interne des composants du site Moveocompare.', schema: [], noindex: true }), main, hasForm: true };
}

/* ── /partenaires/badge (non indexée) : badge « Partenaire Moveocompare » à poser sur le site d'un partenaire, avec lien retour ── */
const BADGE_SRC = 'assets/badge/partenaire-moveocompare.svg';
export const badgeCode = () => `<a href="${SITE}/" title="Moveocompare, comparateur de devis de déménagement"><img src="${SITE}/${BADGE_SRC}" alt="Partenaire Moveocompare, comparateur de devis de déménagement" width="190" height="64" loading="lazy"></a>`;
function badgePage(rel) {
  const p = '../';
  const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', p + 'index.html'], ['Devenir partenaire', p + PARTNER_PAGE], ['Badge partenaire']]), h1: 'Le badge&nbsp;partenaire', lede: 'Vous êtes déménageur partenaire ? Affichez le badge sur votre site : vos clients voient que vous recevez des demandes par Moveocompare.' })}
<section class="section section--flush">
  <div class="container prose badge-page">
    <h2>Aperçu</h2>
    <p class="badge-page__preview"><img src="${p}${BADGE_SRC}" alt="Partenaire Moveocompare" width="190" height="64"></p>
    <h2>Le code à&nbsp;copier</h2>
    <p>Collez ce code dans le pied de page de votre site, ou sur votre page « Nos partenaires ». Il affiche le badge et renvoie vers Moveocompare.</p>
    <pre class="badge-page__code"><code id="badge-code">${esc(badgeCode())}</code></pre>
    <p><button class="btn btn--dark" type="button" data-copy="badge-code">Copier le code</button> <span class="note" data-copy-ok="badge-code" hidden>Code copié.</span></p>
    <h2>Conditions d'utilisation</h2>
    <ul>
      <li>Le badge est réservé aux déménageurs partenaires actifs de Moveocompare.</li>
      <li>Ne modifiez pas l'image (couleurs, proportions, texte). Taille conseillée&nbsp;: 190 × 64 px.</li>
      <li>Si le partenariat prend fin, retirez le badge de votre site.</li>
    </ul>
    <p>Pas encore partenaire&nbsp;? <a href="${p}${PARTNER_PAGE}">Déposez votre candidature de déménageur partenaire</a>.</p>
  </div>
</section>
</main>`;
  return { head: pageHead({ rel, title: 'Badge Partenaire Moveocompare', desc: 'Le badge Partenaire Moveocompare à afficher sur le site des déménageurs partenaires, avec le code HTML à copier et ses conditions d\'utilisation.', schema: [], noindex: true }), main, hasForm: false };
}

/* ── /devenir-partenaire : candidature des déménageurs (enregistrée dans le back-office) ── */
function partnerPage(rel) {
  const title = 'Devenir déménageur partenaire';
  const desc = 'Déménageurs professionnels : recevez des demandes de devis de particuliers dans votre zone. Inscription gratuite, commission sur les déménagements conclus.';
  const chk = (name, items) => items.map(([v, t]) => `<label class="consent pjoin__opt"><input type="checkbox" name="${name}" value="${v}"> <span>${t}</span></label>`).join('');
  const f = (id, label, input, hint = '', opt = false) => `<div class="field"><label class="field__label" for="pj-${id}">${label}${opt ? '<span class="field__opt">facultatif</span>' : ''}</label>${input}${hint ? `<p class="field__hint">${hint}</p>` : ''}</div>`;
  const inp = (id, attrs = '') => `<input class="input" id="pj-${id}" name="${id}" ${attrs}>`;
  const form = `<form class="pjoin__form card" method="post" action="/api/partenaire" data-partner-form novalidate>
      <h2 id="formulaire">Votre candidature</h2>
      <p class="note">Tous les champs sont obligatoires sauf mention contraire. Réponse sous quelques jours ouvrés.</p>
      <div class="pjoin__grid2">
        ${f('raison_sociale', 'Raison sociale', inp('raison_sociale', 'required autocomplete="organization" maxlength="160"'))}
        ${f('siren', 'SIREN', inp('siren', 'required inputmode="numeric" pattern="[0-9 ]{9,11}" maxlength="11"'), '9 chiffres')}
        ${f('registre_numero', 'N° d\'inscription au registre des transporteurs', inp('registre_numero', 'required maxlength="60"'))}
        ${f('contact_nom', 'Nom du contact', inp('contact_nom', 'required autocomplete="name" maxlength="120"'))}
        ${f('telephone', 'Téléphone', inp('telephone', 'required type="tel" autocomplete="tel" maxlength="20"'))}
        ${f('whatsapp', 'WhatsApp', inp('whatsapp', 'type="tel" maxlength="20"'), 'Si différent du téléphone', true)}
        ${f('email', 'E-mail professionnel', inp('email', 'required type="email" autocomplete="email" maxlength="160"'), 'Les demandes de devis vous seront envoyées à cette adresse')}
        ${f('volume_max', 'Volume maximum par déménagement (m³)', inp('volume_max', 'inputmode="decimal" maxlength="6"'), '', true)}
        ${f('dep_depart', 'Départements couverts au départ', inp('dep_depart', 'required maxlength="400" placeholder="ex. 75, 92, 93, 94"'), 'Numéros séparés par des virgules. « Toute la France » accepté.')}
        ${f('dep_arrivee', 'Départements couverts à l\'arrivée', inp('dep_arrivee', 'required maxlength="400" placeholder="ex. toute la France"'))}
      </div>
      <fieldset class="field pjoin__set"><legend class="field__label">Formules proposées<span class="field__opt">facultatif</span></legend><div class="pjoin__opts">${chk('formules', [['economique', 'Économique'], ['standard', 'Standard'], ['cle_en_main', 'Clé en main']])}</div></fieldset>
      <fieldset class="field pjoin__set"><legend class="field__label">Services<span class="field__opt">facultatif</span></legend><div class="pjoin__opts">${chk('options', [['emballage', 'Emballage des cartons'], ['montage', 'Démontage et remontage'], ['gardeMeuble', 'Garde-meuble']])}</div></fieldset>
      ${f('message', 'Message', '<textarea class="input pjoin__msg" id="pj-message" name="message" rows="4" maxlength="2000"></textarea>', '', true)}
      <div class="sr-only" aria-hidden="true"><label for="pj-site">Ne pas remplir ce champ</label><input id="pj-site" name="site_web" tabindex="-1" autocomplete="off" size="1" style="width:1px"></div>
      <input type="hidden" name="t" value="">
      <div class="field"><label class="consent"><input type="checkbox" name="consentement" value="oui" required> <span>J'accepte que Moveocompare utilise ces informations pour étudier ma candidature et me recontacter. <a href="politique-confidentialite.html">Politique de confidentialité</a>.</span></label></div>
      <p class="field__error" data-partner-error role="alert"></p>
      <button class="btn btn--primary btn--lg btn--block" type="submit">Envoyer ma candidature ${icon('arrow')}</button>
    </form>
    <div class="pjoin__done card" id="merci" tabindex="-1" data-partner-done>
      <h2>Merci, votre candidature est envoyée</h2>
      <p>Nous vérifions votre inscription au registre et vos assurances, puis nous revenons vers vous sous quelques jours ouvrés. Un e-mail de confirmation vient de vous être envoyé.</p>
    </div>
    <div class="pjoin__done pjoin__done--err card" id="erreur" tabindex="-1">
      <h2>L'envoi n'a pas abouti</h2>
      <p>Vérifiez les champs obligatoires et réessayez, ou écrivez-nous à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>
    </div>`;
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['Devenir partenaire']]), h1: 'Déménageurs&nbsp;: recevez des demandes de devis dans votre zone', lede: 'Des particuliers qui préparent leur déménagement et attendent votre appel. Inscription gratuite, commission seulement sur les déménagements conclus.' })}
<section class="section section--flush" aria-labelledby="formulaire">
  <div class="container pjoin">
    <div class="pjoin__side">
      <h2>Comment ça marche</h2>
      <ol class="pjoin__steps">
        <li><strong>Vous candidatez</strong> avec le formulaire.</li>
        <li><strong>Nous vérifions</strong> votre inscription au registre des transporteurs, votre Kbis et vos assurances.</li>
        <li><strong>Vous recevez des demandes</strong> qui correspondent à vos départements, par e-mail, avec toutes les informations du client.</li>
        <li><strong>Vous ne payez qu'en cas de succès</strong>&nbsp;: une commission sur le montant HT des déménagements conclus.</li>
      </ol>
      <h3>Documents demandés</h3>
      <p>Extrait Kbis, attestation d'assurance RC professionnelle, assurance marchandises transportées, attestation URSSAF et licence de transport.</p>
    </div>
    <div class="pjoin__main">
    ${form}
    </div>
  </div>
</section>
</main>`;
  return { head: pageHead({ rel, title, desc, schema: [] }), main, hasForm: false, extra: ['js/partenaire.js'] };
}

/* ── Pages ────────────────────────────────────────────────────────────── */
const LEGAL_PAGES = ['mentions-legales.html', 'politique-confidentialite.html', 'cgu.html', 'cookies.html'];
let GENERATED = null;
let SEO = null;
/* ── /comment-nous-fonctionnons et /a-propos (information loyale, art. L111-7 du Code de la consommation) ──
   Texte factuel : chaque montant du calcul est lu dans le moteur de prix (lib/tarifs.ts) ; ce qui n'est pas encore
   connu est marqué [À COMPLÉTER] (surligné), à remplir avant publication. */
const todo = (t) => `<mark class="todo">[À COMPLÉTER&nbsp;: ${t}]</mark>`;
const eur = (n) => (Number.isInteger(n) ? P.num(n) : n.toFixed(Math.abs(n * 100 - Math.round(n * 100)) < 1e-9 ? 2 : 3).replace('.', ',')) + '&nbsp;€'; // 0,90 € ; 0,025 €
const sideContact = `<div class="card callout--line">
  <p class="pricecard__title">Une question&nbsp;?</p>
  <p>Écrivez-nous à <a href="mailto:${EMAIL}">${EMAIL}</a> ou appelez le <a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>.</p>
</div>`;
function howPage(rel) {
  const p = '';
  const T = P.TARIFS, url = `${SITE}/${rel}`;
  const pct = (x) => Math.round(Math.abs(x - 1) * 100) + '&nbsp;%';
  const body = `
<h2 id="qui" data-toc="Qui nous sommes">Qui nous sommes</h2>
<p>Moveocompare est un service en ligne qui aide les particuliers à préparer leur déménagement&nbsp;: une estimation chiffrée du prix, puis les devis de déménageurs professionnels partenaires. Le service est édité par la société ${LEGAL.raisonSociale}, ${LEGAL.formeJuridique.replace(/ \(.*\)/, '')} au capital de ${LEGAL.capital.replace(/ /g, "&nbsp;")}, dont le siège est au ${LEGAL.adresse} (${LEGAL.registre}).</p>
<p><strong>Moveocompare est un service de mise en relation.</strong> Nous ne réalisons aucun déménagement et nous ne sommes ni déménageur ni transporteur&nbsp;: le contrat de déménagement est conclu directement entre vous et le déménageur que vous choisissez.</p>
<p>Pour en savoir plus sur nous&nbsp;: <a href="${p}${ABOUT_PAGE}">à propos de Moveocompare</a>.</p>

<h2 id="prix" data-toc="D'où vient le prix">D'où vient le prix affiché</h2>
<p>Le prix est calculé à partir des informations que vous donnez&nbsp;: le volume à déménager, la distance entre les deux adresses, les étages et la présence d'un ascenseur, la période (haute saison de juin à septembre) et les options choisies (emballage, démontage…).</p>
<p>Le calcul s'appuie sur un barème établi par Moveocompare à partir des prix pratiqués sur le marché du déménagement. <strong>Dernière révision du barème&nbsp;: décembre 2026.</strong> Il est le même pour tout le monde et ne dépend d'aucun déménageur&nbsp;:</p>
<ul>
  <li><strong>Déplacement de l'équipe et matériel&nbsp;:</strong> ${eur(T.forfaitDossier)}.</li>
  <li><strong>Chargement et déchargement&nbsp;:</strong> ${eur(T.mainOeuvreParM3)} par m³ de volume.</li>
  <li><strong>Transport&nbsp;:</strong> ${eur(T.coutKmBase)} par kilomètre de route, plus ${eur(T.coutKmParM3)} par kilomètre et par m³ (un plus gros volume demande un plus gros camion). La distance de route est estimée à ${String(T.coefRoutier).replace('.', ',')} fois la distance à vol d'oiseau.</li>
  <li><strong>Trajet court</strong> (moins de ${T.courteDistanceKm}&nbsp;km, ou dans la même commune)&nbsp;: un forfait de ${eur(T.forfaitCourteDistance)} remplace le coût au kilomètre.</li>
  <li><strong>Longue distance</strong> (${P.num(T.longueDistance.seuilKm)}&nbsp;km et plus)&nbsp;: ${eur(T.longueDistance.supplement)} pour la nuit de l'équipe.</li>
  <li><strong>Étages sans ascenseur&nbsp;:</strong> ${eur(T.etageSansAscenseurParM3)} par m³ et par étage, au départ comme à l'arrivée.</li>
  <li><strong>Services demandés&nbsp;:</strong> ${Object.values(T.services).map((s) => `${s.libelle.toLowerCase()} (${s.fixe ? eur(s.fixe) + ' + ' : ''}${eur(s.parM3)} par m³)`).join(', ')}.</li>
  <li><strong>Haute saison</strong> (juin à septembre)&nbsp;: +${pct(T.hauteSaison.coef)}.</li>
  <li><strong>Minimum&nbsp;:</strong> ${eur(T.prixMinimum)}, en dessous duquel un déménageur ne se déplace pas.</li>
</ul>
<p>Nous affichons ensuite une fourchette, de ${pct(T.fourchette.bas)} en dessous à ${pct(T.fourchette.haut)} au-dessus de ce calcul, arrondie à ${T.arrondi}&nbsp;€, pour tenir compte des écarts entre déménageurs. Le bouton «&nbsp;Pourquoi ce prix&nbsp;?&nbsp;» du formulaire détaille chaque ligne pour votre déménagement. Pour la Corse et l'outre-mer, il n'y a pas d'estimation automatique&nbsp;: le prix se fait sur devis.</p>
<p><strong>C'est une estimation&nbsp;:</strong> seul le devis du déménageur fait foi.</p>

<h2 id="choix" data-toc="Le choix des déménageurs">Comment les déménageurs sont choisis</h2>
<p>Seuls des déménageurs partenaires reçoivent votre demande. Pour devenir partenaire, un déménageur dépose une candidature, puis nous vérifions son inscription au registre des transporteurs, son extrait Kbis et ses assurances. Les documents demandés&nbsp;: extrait Kbis, attestation d'assurance responsabilité civile professionnelle, assurance des marchandises transportées, attestation URSSAF et licence de transport.</p>
<p>Les partenaires inscrits avant la mise en place de ce contrôle sont en cours de vérification.</p>
<p>Votre demande est transmise aux partenaires actifs qui remplissent toutes ces conditions&nbsp;:</p>
<ul>
  <li>ils couvrent votre département de départ <strong>et</strong> votre département d'arrivée&nbsp;;</li>
  <li>ils acceptent votre volume&nbsp;;</li>
  <li>ils proposent la formule que vous avez choisie, si vous en avez choisi une.</li>
</ul>
<p>Au plus 5 déménageurs reçoivent votre demande, selon le nombre de partenaires qui couvrent votre trajet. Vous pouvez donc recevoir jusqu'à 5 devis, parfois moins en pleine saison.</p>

<h2 id="classement" data-toc="L'ordre des déménageurs">Comment les déménageurs sont classés</h2>
<p>Votre demande est transmise aux partenaires actifs qui couvrent votre trajet et acceptent votre volume.</p>
<ol>
  <li><strong>Pour répartir les demandes équitablement</strong>, les partenaires qui en ont reçu le moins au cours des 30 derniers jours passent en premier&nbsp;: c'est ce qui permet aux petites entreprises et aux nouveaux partenaires d'être visibles, pas seulement aux grandes enseignes.</li>
  <li><strong>Ensuite, un ordre de priorité fixé par Moveocompare</strong> départage les partenaires, selon les avis des clients après le déménagement et la réactivité.</li>
</ol>
<p>Chaque déménageur vous contacte ensuite pour confirmer sa disponibilité à vos dates.</p>
<p>Moveocompare est rémunéré par une commission versée par les déménageurs partenaires. <strong>Cette commission n'influence pas le classement.</strong> Le service est gratuit pour vous.</p>
<p>Nous ne classons pas les devis que vous recevez&nbsp;: chaque déménageur vous envoie le sien, et vous comparez librement. Les exemples de devis affichés sur le site (par exemple «&nbsp;Meilleur rapport qualité-prix&nbsp;») sont illustratifs&nbsp;: les noms et les prix sont fictifs, et ils sont signalés comme tels.</p>
<p><strong>Quand un partenaire ne reçoit plus de demandes&nbsp;:</strong> le partenariat est mis en pause en cas d'avis clients mauvais et répétés, d'impayés, d'absence de réponse aux clients, ou de documents expirés (assurance, extrait Kbis).</p>

<h2 id="remuneration" data-toc="Notre rémunération">Comment nous sommes rémunérés</h2>
<p><strong>Le service est gratuit pour vous</strong>, de l'estimation aux devis, et sans engagement. Aucun paiement ne vous est demandé.</p>
<p>Moveocompare est rémunéré par les déménageurs partenaires&nbsp;: ils nous versent une commission sur le montant hors taxes des déménagements conclus avec un client venu par Moveocompare, et seulement dans ce cas. L'inscription des déménageurs est gratuite.</p>

<h2 id="donnees" data-toc="Vos données">Ce que deviennent vos informations</h2>
<p>Vos coordonnées ne sont demandées qu'après l'estimation. Elles sont transmises uniquement aux déménageurs retenus pour votre trajet, et jamais revendues. Le détail figure dans la <a href="${p}politique-confidentialite.html">politique de confidentialité</a>&nbsp;; les règles du service, dans les <a href="${p}cgu.html">conditions d'utilisation</a>.</p>

<h2 id="cadre" data-toc="Cadre légal">Le cadre légal</h2>
<p>Cette page répond à l'obligation d'information des plateformes en ligne prévue par l'article L111-7 du Code de la consommation&nbsp;: elle présente comment les déménageurs sont référencés, choisis, classés et déréférencés, et le fait que Moveocompare est rémunéré par eux. En cas de litige non résolu avec Moveocompare, vous pouvez recourir gratuitement au médiateur de la consommation ${MED.nom} (<a href="${MED.url}" rel="noopener">${MED.url.replace(/^https?:\/\/(www\.)?/, '')}</a>), après une réclamation écrite à <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`;
  const title = 'Comment fonctionne Moveocompare : prix, choix, rémunération';
  const desc = 'Comment Moveocompare calcule votre estimation, choisit et classe les déménageurs partenaires, et comment le service, gratuit pour vous, est rémunéré.';
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['Comment nous fonctionnons']]), h1: 'Comment nous&nbsp;fonctionnons', lede: 'Le calcul du prix, le choix et l\'ordre des déménageurs, notre rémunération&nbsp;: tout ce qui se passe entre votre demande et vos devis.' })}
${layout({ body, side: sideContact })}
${formBand()}
</main>`;
  return { head: pageHead({ rel, title, desc, schema: [{ '@type': 'WebPage', '@id': url, url, name: title, description: desc, inLanguage: 'fr-FR', publisher: { '@id': `${SITE}/#organization` } }] }), main, hasForm: true };
}
function aboutPage(rel) {
  const url = `${SITE}/${rel}`;
  const body = `
<h2 id="mission" data-toc="Ce que nous faisons">Ce que nous faisons</h2>
<p>Moveocompare aide les particuliers à savoir combien coûtera leur déménagement, puis à recevoir les devis de déménageurs professionnels qui couvrent leur trajet. Le prix s'affiche tout de suite, avant toute coordonnée&nbsp;; le service est gratuit et sans engagement.</p>
<h2 id="pourquoi" data-toc="Pourquoi Moveocompare">Pourquoi Moveocompare</h2>
<p>Moveocompare est né d'une expérience vécue. Son fondateur a déménagé plusieurs fois, et à chaque fois c'était la même galère&nbsp;: trouver un déménageur disponible, comprendre des devis impossibles à comparer, deviner si le prix était correct.</p>
<p>Moveocompare donne le prix tout de suite, puis met en relation avec des déménageurs qui couvrent votre trajet. Avec une conviction&nbsp;: les petites entreprises de déménagement, souvent excellentes, méritent d'être trouvées autant que les grandes enseignes.</p>
<h2 id="principes" data-toc="Nos principes">Nos principes</h2>
<ul>
  <li><strong>Le prix d'abord&nbsp;:</strong> une estimation chiffrée avant de demander votre numéro.</li>
  <li><strong>Vos informations restent pour votre déménagement&nbsp;:</strong> transmises seulement aux déménageurs de votre trajet, jamais revendues.</li>
  <li><strong>Des exemples signalés comme tels&nbsp;:</strong> les exemples de devis du site sont illustratifs, avec des noms et des prix fictifs.</li>
  <li><strong>La transparence sur notre modèle&nbsp;:</strong> les déménageurs partenaires nous rémunèrent, vous ne payez rien. Le détail est sur la page <a href="${HOW_PAGE}">comment nous fonctionnons</a>.</li>
</ul>
<h2 id="equipe" data-toc="Qui est derrière">Qui est derrière</h2>
<p>Moveocompare est un projet indépendant, porté et géré par son fondateur. Pas de centre d'appels ni de revente de vos coordonnées&nbsp;: votre demande va uniquement aux déménageurs qui couvrent votre trajet.</p>
<h2 id="societe" data-toc="La société">La société</h2>
<p>Moveocompare est édité par ${LEGAL.raisonSociale}, ${LEGAL.formeJuridique.replace(/ \(.*\)/, '')} au capital de ${LEGAL.capital.replace(/ /g, "&nbsp;")}, ${LEGAL.adresse} (${LEGAL.registre}). Toutes les informations légales sont dans les <a href="mentions-legales.html">mentions légales</a>.</p>
<p>Contact&nbsp;: <a href="mailto:${EMAIL}">${EMAIL}</a> · <a href="tel:${PHONE_INTL}">${PHONE_DISPLAY}</a>.</p>`;
  const title = 'À propos : qui nous sommes, nos principes';
  const desc = 'Moveocompare aide les particuliers à estimer le prix de leur déménagement, puis à comparer les devis de déménageurs partenaires. Qui nous sommes.';
  const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['À propos']]), h1: 'À propos de Moveocompare', lede: 'Un service en ligne pour connaître le prix de votre déménagement, puis comparer les devis de déménageurs professionnels.' })}
${layout({ body, side: sideContact })}
${formBand()}
</main>`;
  return { head: pageHead({ rel, title, desc, schema: [{ '@type': 'AboutPage', '@id': url, url, name: title, description: desc, inLanguage: 'fr-FR', about: { '@id': `${SITE}/#organization` }, publisher: { '@id': `${SITE}/#organization` } }] }), main, hasForm: true };
}

function init() {
  if (GENERATED) return;
  loadArticles();
  SEO = makeSeo({ P, icon, NOSCRIPT, CTA, pageHead, wideClass, crumbNav, ptop, layout, priceCard, chips, crumbs, faqSchema, faqBlock, faqSplit, toolLinks, trustHTML, picture, preloadImg, SITE, formBand,
    articleLink: (p, slug, txt) => (ARTICLES.some((a) => a.slug === slug) ? `<a href="${p}blog/${slug}.html">${txt}</a>` : txt) });
  GENERATED = {
    [HUB]: () => SEO.hubPage(),
    ...Object.fromEntries(TRAJETS.map((t) => [t.rel, () => SEO.routePage(t)])),
    ...Object.fromEntries(NOUVELLES.map((v) => [cityRel(v), () => SEO.cityPage(v)])),
    [cityRel(V.paris)]: () => SEO.parisPage(V.paris), // page Paris générée (remplace content/pages/villes/demenagement-paris.html)
    'blog.html': blogPage,
    'design-system.html': designSystemPage,
    'devenir-partenaire.html': partnerPage,
    [HOW_PAGE]: howPage,
    [ABOUT_PAGE]: aboutPage,
    [BADGE_PAGE]: badgePage,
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
    hasForm = old.includes('js/lead-form.js') || rel === '404.html'; // 404 : les 4 boutons logement
    sticky = old.includes('data-sticky-cta');
    headPart = modernImages(headFix(old.slice(0, old.indexOf('</head>') + 7), p, hasForm));
    main = old.slice(old.indexOf('<main'), old.indexOf('</main>') + 7);
    if (rel.startsWith('villes/')) {
      const slug = rel.match(/demenagement-([a-z]+)\.html/)[1];
      main = cityPhoto(SEO.oldCityPage(V[slug], main), slug).replace(/sizes="\(min-width: 1000px\) 44vw, 100vw"/g, 'sizes="(min-width: 1024px) 480px, 100vw"');
      headPart = cityMeta(cityPhoto(headPart, slug), V[slug]);
    }
    if (rel === 'merci.html') main = main.replace('</main>', `${nextSteps(p)}\n</main>`);
    if (rel === '404.html') main = notFound(p);
    if (rel === 'mentions-legales.html') main = legalCredits(main);
    if (LEGAL_PAGES.includes(rel)) main = legalPage(main, rel);
    main = ctaFix(modernImages(main));
  } else return null;
  headPart = withCrumbsLd(headPart, main, rel);
  return cleanUrls(typo(`${headPart.replace(/css\/site(\.min)?\.css/, 'css/site.min.css')}\n<body>\n${header({ p, isHome, hasForm, blogActive: rel === 'blog.html' || rel.startsWith('blog/') })}${bodyTypo(main)}\n${footer({ p, hasForm, sticky, extra })}`));
}

/* Fil d'Ariane en données structurées (BreadcrumbList) sur chaque page qui n'en a pas encore : construit depuis le fil
   d'Ariane visible de la page (mêmes libellés, mêmes liens) ; sans fil visible, « Accueil › titre de la page ». Pas sur la 404. */
function withCrumbsLd(head, main, rel) {
  if (rel === '404.html' || /"BreadcrumbList"/.test(head)) return head;
  const url = rel === 'index.html' ? `${SITE}/` : `${SITE}/${rel}`;
  const nav = (main.match(/<nav class="breadcrumb"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  let items;
  if (nav) items = [...nav.matchAll(/<li>(?:<a href="([^"]*)">([\s\S]*?)<\/a>|<span[^>]*>([\s\S]*?)<\/span>)<\/li>/g)].map((m) => [stripTags(m[2] || m[3]), m[1] !== undefined ? new URL(m[1] || './', url).href : url]);
  else items = [['Accueil', `${SITE}/`], [stripTags((main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ''])[1]) || 'Page', url]];
  const ld = `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...crumbs(items) })}</script>\n`;
  return head.replace('</head>', `${ld}</head>`);
}

/* Adresses canoniques sans .html partout (liens internes, canonical, og:url, données structurées, plan du site) :
   « villes/demenagement-lyon.html#prix » → « villes/demenagement-lyon#prix », « ../index.html » → « ../ »,
   « https://moveocompare.fr/blog.html » → « https://moveocompare.fr/blog ». Les liens vers d'autres sites ne changent pas. */
export function cleanUrls(html) {
  const site = SITE.replace(/[.]/g, '\\.');
  return html
    .replace(new RegExp(site + '/((?:[a-z0-9-]+/)*)index\\.html', 'g'), (m, d) => SITE + '/' + d)
    .replace(new RegExp(site + '/([a-z0-9/-]+)\\.html', 'g'), (m, path) => SITE + '/' + path)
    .replace(/(\s(?:href|action)=")(?![a-z][a-z0-9+.-]*:|\/\/|#)([^"#?]*?)\.html([#?][^"]*)?"/g, (m, attr, path, rest = '') => {
      const dir = path.match(/^(.*\/)?index$/);
      return attr + (dir ? (dir[1] || './') : path) + rest + '"';
    });
}

/* Anciennes pages villes : titre (60 caractères au plus) et description (140 à 155) du même modèle que les nouvelles */
function cityMeta(head, v) {
  const t = fullTitle(cityTitle(v.nom)), d = escAttr(cityDesc(v.nom));
  return head.replace(/<title>[^<]*<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*"/, `$1${d}"`)
    .replace(/(<meta property="og:description" content=")[^"]*"/, `$1${d}"`)
    .replace(/(<meta name="twitter:description" content=")[^"]*"/, `$1${d}"`);
}

/* Merci : 2 cartes « Préparez la suite » avant le pied de page (même format que les cartes du blog) */
function nextSteps(p) {
  const c = (big, cat, h, txt, href, cta) => `<li><a class="pcard pcard--fill" href="${p}${href}">
          <span class="pcard__panel" aria-hidden="true">${big}</span>
          <span class="pcard__cat">${cat}</span>
          <h3>${h}</h3>
          <p>${txt}</p>
          <span class="pcard__meta">${cta}</span>
        </a></li>`;
  return `<section class="section section--cream" aria-labelledby="suite">
  <div class="container">
    <div class="shead"><h2 id="suite">Préparez la suite</h2></div>
    <ul class="pgrid" data-cols="2">
        ${c('J-60', 'Outil gratuit', 'Votre checklist de déménagement', 'Chaque tâche datée à partir de votre jour J, de 2 mois avant jusqu\'au lendemain.', 'outils/checklist-demenagement.html', 'Ouvrir la checklist')}
        ${c('30&nbsp;m³', 'Outil gratuit', 'Calculer le volume de votre déménagement', 'Pièce par pièce, meuble par meuble : le total en m³ pour comparer les devis.', 'outils/calcul-volume-demenagement.html', 'Ouvrir le calculateur')}
    </ul>
  </div>
</section>`;
}
/* 404 : titre, une phrase, les 4 boutons logement, puis le retour à l'accueil */
function notFound(p) {
  return `<main id="contenu">
<section class="status nf">
  <div class="container nf__inner">
    <h1>Cette page n'existe pas<span class="pk">.</span></h1>
    <p class="lede">Elle a peut-être été déplacée. Choisissez votre logement pour voir votre prix tout de suite.</p>
    <div class="nf__form" id="estimation">${leadMount()}</div>
    <p class="nf__home"><a class="text-link" href="${p}">Revenir à l'accueil</a></p>
  </div>
</section>
</main>`;
}

/* ── Plan du site ─────────────────────────────────────────────────────── */
/* Pages du plan du site (indexées) ; /design-system et le badge partenaire en sont exclus (pages internes) */
export function indexablePages() {
  init();
  return ['index.html', ...VILLES.map(cityRel), HUB, ...TRAJETS.filter((t) => !TRAJETS_NOINDEX.has(t.slug)).map((t) => t.rel), ...TOOLS.map((t) => t.href), 'blog.html', ...ARTICLES.map((a) => a.rel), PARTNER_PAGE, HOW_PAGE, ABOUT_PAGE];
}
/* Articles : texte propre de l'article (pour la date de modification) */
export function articleSources() { init(); return Object.fromEntries(ARTICLES.map((a) => [a.rel, { file: `content/blog/${a.slug}.mdx`, date: a.date, modif: a.modif, src: articlePrices(fs.readFileSync(CONTENT(`blog/${a.slug}.mdx`), 'utf8')) }])); }
export function sitemapEntries() {
  init();
  /* /design-system exclue du plan du site (page interne) */
  const INDEXABLE = indexablePages();
  // date du dernier changement réel du contenu (content/data/lastmod.json, tenu à jour par « npm run lastmod ») ; articles : champ « modif »
  const LM = readLastmod(ROOT);
  const lastmod = (rel) => (ARTICLES.find((a) => a.rel === rel) || {}).modif || (LM[rel] || {}).date || TODAY;
  const prio = (rel) => (rel === 'index.html' ? ['weekly', 1.0] : rel.startsWith('villes/') || rel.startsWith('outils/') || rel === HUB ? ['monthly', 0.8] : rel.startsWith('demenagement/') ? ['monthly', 0.7] : rel === 'blog.html' ? ['weekly', 0.6] : ['monthly', 0.6]);
  return INDEXABLE.map((rel) => ({ url: SITE + clean(rel), lastModified: lastmod(rel), changeFrequency: prio(rel)[0], priority: prio(rel)[1] }));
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
