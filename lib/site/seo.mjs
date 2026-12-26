// Pages de référencement : trajets ville à ville (demenagement/a-b.html), nouvelles pages villes
// (villes/demenagement-x.html) et page de tous les trajets (demenagement.html).
// Contenu : faits vérifiés de content/data/villes.json (source citée sur la page) et prix
// calculés par le moteur de prix du site (lib/tarifs.ts) : aucun chiffre sans source.
import fs from 'node:fs';
import path from 'node:path';
import { routeDesc, cityDesc, cityTitle, cityH1 } from './meta.mjs';

const DATA = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/data/villes.json'), 'utf8'));
export const VILLES = DATA.villes;
/* Règles locales de la page Paris (sources et dates de vérification) */
export const PARIS = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/data/paris.json'), 'utf8'));
/* Trajets passés en noindex (texte trop proche d'un autre trajet) : tenu à jour par « node tools/doublons.mjs --ecrire » */
const NOINDEX_FILE = path.join(process.cwd(), 'content/data/trajets-noindex.json');
export const TRAJETS_NOINDEX = new Set(fs.existsSync(NOINDEX_FILE) ? JSON.parse(fs.readFileSync(NOINDEX_FILE, 'utf8')).trajets.map((x) => x.trajet) : []);
const VITESSE = DATA.hypotheses.vitesse_camion_kmh;
export const V = Object.fromEntries(VILLES.map((v) => [v.slug, v]));
export const TRAJETS = DATA.trajets.map(([a, b]) => ({ a: V[a], b: V[b], slug: `${a}-${b}`, rel: `demenagement/${a}-${b}.html` }));
export const NOUVELLES = VILLES.filter((v) => v.page === 'nouvelle');
export const cityRel = (v) => `villes/demenagement-${v.slug}.html`;
export const routeRel = (t) => t.rel;
export const HUB = 'demenagement.html';
/* Trajets mis en avant dans le pied de page */
export const TOP_TRAJETS = ['paris-lyon', 'paris-marseille', 'paris-bordeaux', 'paris-toulouse', 'paris-nantes'].map((s) => TRAJETS.find((t) => t.slug === s));

export function makeSeo(h) {
  const { P, icon, NOSCRIPT, CTA, pageHead, crumbNav, ptop, layout, priceCard, chips, crumbs, faqSchema, faqBlock, faqSplit, toolLinks, trustHTML, picture, preloadImg, SITE, articleLink } = h;
  /* Page ville : 2 articles utiles, ancres descriptives (Paris : son guide complet) */
  const cityReads = (p, v) => `<p class="note">À lire aussi&nbsp;: ${v.slug === 'paris' ? articleLink(p, 'demenagement-paris-guide-complet', 'le guide complet pour déménager à Paris') : articleLink(p, 'prix-demenagement-ce-qui-fait-varier', 'ce qui fait varier le prix d\'un déménagement')}, ${articleLink(p, 'stationnement-demenagement', `réserver une place pour le camion ${v.a}`)}.</p>`;
  const { euros, num } = P;
  const TYPES = [['studio', 'Studio'], ['t2', 'T2'], ['t3', 'T3'], ['maison', 'Maison']];
  const lieu = (v) => ({ lat: v.lat, lon: v.lon, cp: '', citycode: v.citycode });
  const est = (a, b, type, mois, extra = {}) => P.estimate({ dep: lieu(a), arr: lieu(b), volume: P.VOLUMES.logement[type], acces: [], mois, ...extra });
  const fourchette = (e) => `<span class="nw">${num(e.bas)} à ${num(e.haut)}&nbsp;€</span>`;
  const HS = Math.round((P.TARIFS.hauteSaison.coef - 1) * 100);
  const LD = P.TARIFS.longueDistance;
  const zfe = (v) => `<p><strong>Zone à faibles émissions (ZFE).</strong> Les règles des ZFE évoluent : vérifiez celles en vigueur à la date du déménagement sur le site de la métropole ${v.de === 'de Paris' ? 'du Grand Paris' : v.de.replace(/^de /, 'de ').replace(/^d'/, 'd\'')}, et demandez au déménageur si son camion est autorisé à y circuler.</p>`;
  const parking = (v) => (v.stationnement
    ? `<p><strong>Stationnement du camion.</strong> ${v.stationnement.texte} <span class="note">Source&nbsp;: <a href="${v.stationnement.source}" rel="noopener" target="_blank">${v.stationnement.sourceNom}</a>, page consultée en décembre 2026.</span></p>`
    : `<p><strong>Stationnement du camion.</strong> Stationner un camion sur la voie publique demande une autorisation de la mairie. Renseignez-vous auprès de la Ville ${v.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.</p>`);
  const sourcePrix = (p) => `<p class="note">Fourchettes calculées par Moveocompare avec le même calcul que <a href="#estimation" data-goto-form>l'estimation du formulaire</a> : formule standard (chargement, transport, déchargement), accès de plain-pied ou avec ascenseur, sans option. Volumes retenus : studio ${P.VOLUMES.logement.studio}&nbsp;m³, T2 ${P.VOLUMES.logement.t2}&nbsp;m³, T3 ${P.VOLUMES.logement.t3}&nbsp;m³, maison ${P.VOLUMES.logement.maison}&nbsp;m³. Seul le devis du déménageur fait foi.</p>`;
  const tripAttrs = (a, b) => ` data-depart-label="${a.nom}" data-depart-lat="${a.lat}" data-depart-lon="${a.lon}" data-depart-citycode="${a.citycode}"${b ? ` data-arrivee-label="${b.nom}" data-arrivee-lat="${b.lat}" data-arrivee-lon="${b.lon}" data-arrivee-citycode="${b.citycode}"` : ''}`;
  const leadMount = (a, b) => `<div class="lead-mount" data-lead-form data-depart-label="${a.nom}" data-depart-lat="${a.lat}" data-depart-lon="${a.lon}" data-depart-citycode="${a.citycode}"${b ? ` data-arrivee-label="${b.nom}" data-arrivee-lat="${b.lat}" data-arrivee-lon="${b.lon}" data-arrivee-citycode="${b.citycode}"` : ''}>
          ${NOSCRIPT}
        </div>`;
  const faqSection = (id, title, intro, items) => `<section class="section faq-sec" aria-labelledby="${id}">
  <div class="container">
    ${faqSplit({ id, title, intro, inner: faqBlock(items, id) })}
  </div>
</section>`;
  const routesOf = (v) => TRAJETS.filter((t) => t.a === v || t.b === v);
  const other = (t, v) => (t.a === v ? t.b : t.a);
  const routeLink = (p, t, from) => `<a href="${p}${t.rel}">${from ? `${from.nom} → ${other(t, from).nom}` : `${t.a.nom} → ${t.b.nom}`}</a>`;
  const cityLink = (p, v) => `<a href="${p}${cityRel(v)}">${v.nom}</a>`;

  /* 3 trajets proches : ceux qui partagent une ville, à la distance la plus voisine */
  function proches(t) {
    const km = est(t.a, t.b, 't2', 3).km;
    return TRAJETS.filter((x) => x !== t && (x.a === t.a || x.b === t.a || x.a === t.b || x.b === t.b))
      .map((x) => [x, Math.abs(est(x.a, x.b, 't2', 3).km - km)]).sort((x, y) => x[1] - y[1]).slice(0, 3).map((x) => x[0]);
  }

  /* ── Page trajet ─────────────────────────────────────────────────────── */
  function routePage(t) {
    if (t.a.slug === 'paris') return parisRoutePage(t);
    const p = '../';
    const { a, b } = t;
    const nom = `${a.nom}&nbsp;→&nbsp;${b.nom}`;
    const rows = TYPES.map(([k, lib]) => ({ k, lib, bas: est(a, b, k, 3), haut: est(a, b, k, 7) }));
    const t2 = rows[1], t3 = rows[2];
    const km = t2.bas.km;
    const longue = km >= LD.seuilKm;
    const transportT2 = t2.bas.detail.find((d) => d.cle === 'distance').montant;
    const partTransport = Math.round((transportT2 / t2.bas.total) * 100);
    const etageT2 = est(a, b, 't2', 3, { acces: [{ cote: 'Départ', etage: '3-4', ascenseur: 'non' }] });
    const emballageT2 = est(a, b, 't2', 3, { services: ['emballage'] });
    const ecartHS = t3.haut.total - t3.bas.total;
    const title = `Déménagement ${a.nom} ${b.nom} : prix et devis`;
    const desc = routeDesc(a.nom, b.nom, num(km));
    const url = `${SITE}/${t.rel}`;
    const faq = [
      [`Combien coûte un déménagement ${a.nom} → ${b.nom} ?`, `Pour un T2 (environ ${P.VOLUMES.logement.t2} m³), notre calcul donne <strong>${fourchette(t2.bas)}</strong> d'octobre à mai, et ${fourchette(t2.haut)} de juin à septembre. Pour une maison (environ ${P.VOLUMES.logement.maison} m³) : ${fourchette(rows[3].bas)} hors haute saison. Le prix exact dépend du volume, de l'étage et des options.`],
      [`Quelle distance entre ${a.nom} et ${b.nom} pour un déménagement ?`, `Environ <strong>${num(km)} km de route</strong> d'après notre calcul (distance à vol d'oiseau multipliée par ${String(P.TARIFS.coefRoutier).replace('.', ',')}). Sur ce trajet, le transport représente environ ${partTransport} % du prix calculé pour un T2.${longue ? ` Au-delà de ${LD.seuilKm} km, notre calcul compte aussi une nuit pour l'équipe.` : ''}`],
      [`Faut-il réserver une place pour le camion ${b.a} ?`, b.stationnement ? `Oui. ${b.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${b.stationnement.sourceNom}.` : `Oui, une autorisation de la mairie est nécessaire pour stationner sur la voie publique. Renseignez-vous auprès de la Ville ${b.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.`],
      [`Quand déménager entre ${a.nom} et ${b.nom} pour payer moins cher ?`, `En dehors de juin à septembre : notre calcul ajoute <strong>${HS} %</strong> en haute saison, soit environ ${euros(Math.round(ecartHS / 10) * 10)} de plus pour un T3 sur ce trajet. Les fins de mois sont aussi très demandées.`],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Ville à ville', `${SITE}/${HUB}`], [nom.replace(/&nbsp;/g, ' '), url]]), faqSchema(faq)];
    const near = proches(t);
    const card = `<aside class="route-card" aria-label="Le trajet en bref">
        <p class="route-card__trip"><span>${a.nom}</span>${icon('arrow')}<span>${b.nom}</span></p>
        <dl class="route-card__list">
          <div><dt>Distance</dt><dd>environ ${num(km)} km</dd></div>
          <div><dt>T2, octobre à mai</dt><dd>${fourchette(t2.bas)}</dd></div>
          <div><dt>T2, juin à septembre</dt><dd>${fourchette(t2.haut)}</dd></div>
          <div><dt>Part du transport (T2)</dt><dd>environ ${partTransport} %</dd></div>
        </dl>
        <p class="route-card__note">Calcul Moveocompare, formule standard, sans option.</p>
      </aside>`;
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Ville à ville', `${p}${HUB}`], [nom]]), h1: `Déménagement ${a.nom} →&nbsp;${b.nom}`,
    lede: `Environ ${num(km)} km de route. Le trajet est déjà rempli : choisissez votre logement, le prix s'affiche tout de suite. Ensuite, les déménageurs qui couvrent ce trajet vous envoient leurs devis.`,
    body: `<div id="estimation">${leadMount(a, b)}</div>`, media: card })}
${trustHTML(p)}
${layout({ side: priceCard({ text: `Trajet ${nom} déjà rempli : choisissez votre logement.`, attrs: tripAttrs(a, b) }), body: `
    <h2 data-toc="Les prix">Prix d'un déménagement ${nom}</h2>
    <p>Fourchettes pour un déménagement complet avec un professionnel, dans un sens comme dans l'autre&nbsp;: le calcul est le même de ${a.nom} vers ${b.nom} et de ${b.nom} vers ${a.nom}.</p>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Logement</th><th scope="col">Octobre à mai</th><th scope="col">Juin à septembre</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td data-label="Octobre à mai">${fourchette(r.bas)}</td><td data-label="Juin à septembre">${fourchette(r.haut)}</td></tr>`).join('')}</tbody>
    </table></div>
    ${sourcePrix(p)}

    <h2 data-toc="Ce qui fait varier le prix">Ce qui fait varier le prix sur ce trajet</h2>
    <ul>
      <li><strong>La distance</strong>&nbsp;: sur environ ${num(km)} km, le transport pèse environ ${partTransport} % du prix d'un T2.${longue ? ` Au-delà de ${LD.seuilKm} km, une nuit de l'équipe s'ajoute (${euros(LD.supplement)} dans notre calcul).` : ''}</li>
      <li><strong>Le volume</strong>&nbsp;: chaque m³ compte pour le chargement, le déchargement et la taille du camion. <a href="${p}outils/calcul-volume-demenagement.html">Calculez le vôtre</a> pièce par pièce.</li>
      <li><strong>L'étage sans ascenseur</strong>&nbsp;: un T2 au 3e ou 4e étage sans ascenseur au départ ajoute environ ${euros(Math.round((etageT2.total - t2.bas.total) / 10) * 10)} au calcul. Même chose à l'arrivée.</li>
      <li><strong>Les options</strong>&nbsp;: l'emballage des cartons par le déménageur ajoute environ ${euros(Math.round((emballageT2.total - t2.bas.total) / 10) * 10)} pour un T2.</li>
      <li><strong>La date</strong>&nbsp;: voir ci-dessous.</li>
    </ul>

    <h2 data-toc="Haute saison">Haute saison&nbsp;: +${HS}&nbsp;%</h2>
    <p>De juin à septembre, les déménageurs sont très demandés&nbsp;: notre calcul ajoute ${HS}&nbsp;%. Pour un T3 ${nom}, cela représente environ ${euros(Math.round(ecartHS / 10) * 10)} de plus. Si vous avez le choix, visez d'octobre à mai, et plutôt le milieu du mois. Plus de conseils dans ${articleLink(p, 'demenager-haute-saison', 'notre article sur la haute saison')}.</p>

    <h2 data-toc="Au départ">Partir ${a.de}</h2>
    ${parking(a)}
    ${zfe(a)}
    <p>Prix d'un déménagement dans la ville, conseils et questions fréquentes&nbsp;: <a href="${p}${cityRel(a)}">déménagement ${a.a}</a>.</p>

    <h2 data-toc="À l'arrivée">Arriver ${b.a}</h2>
    ${parking(b)}
    ${zfe(b)}
    <p>Prix d'un déménagement dans la ville, conseils et questions fréquentes&nbsp;: <a href="${p}${cityRel(b)}">déménagement ${b.a}</a>.</p>

    <h2 data-toc="Trajets proches">Trajets proches</h2>
    ${chips([...near.map((x) => routeLink(p, x)), `<a href="${p}${HUB}">Tous les trajets</a>`])}

    <h2 id="outils" data-toc="Outils gratuits">Nos outils gratuits</h2>
    ${toolLinks(p)}
    <p class="note">À lire aussi&nbsp;: ${articleLink(p, 'demenagement-longue-distance', 'déménagement longue distance')}, ${articleLink(p, 'comparer-devis-demenagement', 'comparer des devis de déménagement')}.</p>
` })}
${faqSection('faq-trajet', `Vos questions sur ${nom}`, `Ce qu'on nous demande le plus souvent avant un déménagement entre ${a.nom} et ${b.nom}.`, faq)}
${h.formBand(`Votre prix pour ${nom}`, { text: 'Le trajet est déjà rempli : choisissez votre logement, l\'estimation s\'affiche tout de suite.', attrs: tripAttrs(a, b) })}
</main>`;
    return { head: pageHead({ rel: t.rel, title, desc, schema, noindex: TRAJETS_NOINDEX.has(t.slug) ? 'follow' : false }), main, hasForm: true };
  }
  /* ══ Paris ═══════════════════════════════════════════════════════════════
     Page ville la plus complète et trajets au départ de Paris : chaque prix, écart et distance vient du moteur
     (lib/tarifs.ts) ; chaque règle locale vient de content/data/paris.json (source officielle + date de vérification). */
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const jour = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MOIS[m - 1]} ${y}`; };
  const todo = (t) => `<mark class="todo">[À COMPLÉTER&nbsp;: ${t}]</mark>`;
  const r10 = (n) => Math.round(n / 10) * 10;
  /* Ligne « Source : … · vérifié le … » sous une section (ou le marqueur à compléter si la section n'est pas sourcée) */
  const sourceLine = (sec) => {
    if (!sec.sources.length || !sec.verifie_le) return `<p class="note">${todo('source')}</p>`;
    const l = sec.sources.map((x) => (x.url ? `<a href="${x.url}" rel="noopener" target="_blank">${x.nom}</a>` : x.nom));
    return `<p class="note source-line">${l.length > 1 ? 'Sources' : 'Source'}&nbsp;: ${l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l[0]} · vérifié le ${jour(sec.verifie_le)}</p>`;
  };
  /* Temps de conduite estimé : distance ÷ vitesse moyenne de l'hypothèse (content/data/villes.json), arrondie à 10 min */
  const duree = (km) => { const m = Math.round((km / VITESSE) * 6) * 10; const h = Math.floor(m / 60), mm = m % 60; return `${h}&nbsp;h${mm ? `&nbsp;${String(mm).padStart(2, '0')}` : ''}`; };
  const parisTrajets = () => TRAJETS.filter((t) => t.a.slug === 'paris');
  const montant = (e, cle) => (e.detail.find((d) => d.cle === cle) || { montant: 0 }).montant;

  /* ── Page trajet au départ de Paris : contenu calculé propre au trajet ── */
  function parisRoutePage(t) {
    const p = '../';
    const { a, b } = t;
    const nom = `${a.nom}&nbsp;→&nbsp;${b.nom}`, inv = `${b.nom}&nbsp;→&nbsp;${a.nom}`;
    const rows = TYPES.map(([k, lib]) => ({ k, lib, bas: est(a, b, k, 3), haut: est(a, b, k, 7) }));
    const [st, t2, t3, mai] = rows;
    const km = t2.bas.km, longue = km >= LD.seuilKm;
    const transport = montant(t2.bas, 'distance'), charge = montant(t2.bas, 'volume'), forfait = montant(t2.bas, 'forfait');
    const part = Math.round((transport / t2.bas.total) * 100);
    const etage = r10(est(a, b, 't2', 3, { acces: [{ cote: 'Départ', etage: '3-4', ascenseur: 'non' }] }).total - t2.bas.total);
    const emballage = r10(est(a, b, 't2', 3, { services: ['emballage'] }).total - t2.bas.total);
    const ecart = (r) => r10(r.haut.total - r.bas.total);
    // Sens inverse : même calcul (le moteur ne dépend que des deux villes, pas du sens)
    const retour = est(b, a, 't2', 3), memePrix = retour.bas === t2.bas.bas && retour.haut === t2.bas.haut;
    // 2 trajets au départ de Paris à la distance la plus proche
    const voisins = parisTrajets().filter((x) => x !== t).map((x) => ({ x, e: est(x.a, x.b, 't2', 3) }))
      .sort((u, w) => Math.abs(u.e.km - km) - Math.abs(w.e.km - km)).slice(0, 2);
    const signe = (n) => (n > 0 ? `+${euros(n)}` : n < 0 ? `−${euros(-n)}` : 'même prix');
    const title = `Déménagement ${a.nom} ${b.nom} : prix et devis`;
    const desc = routeDesc(a.nom, b.nom, num(km));
    const url = `${SITE}/${t.rel}`;
    const faq = [
      [`Combien coûte un déménagement ${a.nom} → ${b.nom} ?`, `T2 (${P.VOLUMES.logement.t2} m³) : <strong>${fourchette(t2.bas)}</strong> d'octobre à mai, ${fourchette(t2.haut)} de juin à septembre. Studio : ${fourchette(st.bas)}. Maison (${P.VOLUMES.logement.maison} m³) : ${fourchette(mai.bas)} hors été.`],
      [`Combien de temps de conduite entre ${a.nom} et ${b.nom} en camion ?`, `Temps de conduite estimé&nbsp;: environ <strong>${duree(km)}</strong> pour ${num(km)} km (camion, environ ${VITESSE}&nbsp;km/h de moyenne), sans les pauses.`],
      b.stationnement ? [`Faut-il réserver une place pour le camion ${b.a} ?`, `Oui. ${b.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${b.stationnement.sourceNom}.`]
        : [`Et pour une maison ${a.nom} → ${b.nom} ?`, `Environ ${P.VOLUMES.logement.maison} m³ : ${fourchette(mai.bas)} d'octobre à mai, ${fourchette(mai.haut)} l'été, soit ${euros(ecart(mai))} d'écart.`],
      [`${a.nom} → ${b.nom} : quel mois choisir pour payer moins ?`, `Octobre à mai. En été, un T3 ${a.nom} → ${b.nom} passe de ${fourchette(t3.bas)} à ${fourchette(t3.haut)}, soit environ ${euros(ecart(t3))} de plus.`],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Ville à ville', `${SITE}/${HUB}`], [nom.replace(/&nbsp;/g, ' '), url]]), faqSchema(faq)];
    const card = `<aside class="route-card" aria-label="Le trajet en bref">
        <p class="route-card__trip"><span>${a.nom}</span>${icon('arrow')}<span>${b.nom}</span></p>
        <dl class="route-card__list">
          <div><dt>Distance</dt><dd>environ ${num(km)} km</dd></div>
          <div><dt>Temps de conduite estimé</dt><dd>environ ${duree(km)}</dd></div>
          <div><dt>T2, octobre à mai</dt><dd>${fourchette(t2.bas)}</dd></div>
          <div><dt>T2, juin à septembre</dt><dd>${fourchette(t2.haut)}</dd></div>
        </dl>
        <p class="route-card__note">Temps de conduite estimé&nbsp;: camion, environ ${VITESSE}&nbsp;km/h de moyenne, sans les pauses.</p>
      </aside>`;
    const arrivee = b.intro ? `<p>${b.intro}</p>` : '';
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Ville à ville', `${p}${HUB}`], [nom]]), h1: `Déménagement ${a.nom} →&nbsp;${b.nom}`,
    lede: `${num(km)} km de route. Temps de conduite estimé&nbsp;: environ ${duree(km)} (camion, environ ${VITESSE}&nbsp;km/h de moyenne). Trajet déjà rempli&nbsp;: choisissez votre logement.`,
    body: `<div id="estimation">${leadMount(a, b)}</div>`, media: card })}
${trustHTML(p)}
${layout({ side: priceCard({ text: `Trajet ${nom} déjà rempli : choisissez votre logement.`, attrs: tripAttrs(a, b) }), body: `
    <h2 data-toc="Les prix">Prix d'un déménagement ${nom}</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">${a.nom} → ${b.nom}</th><th scope="col">Octobre à mai</th><th scope="col">Juin à septembre</th><th scope="col">Écart été</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td data-label="Octobre à mai">${fourchette(r.bas)}</td><td data-label="Juin à septembre">${fourchette(r.haut)}</td><td data-label="Écart été">+${euros(ecart(r))}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="note">Calcul Moveocompare, sans étage ni option&nbsp;: le même que <a href="#estimation" data-goto-form>votre estimation</a>.</p>

    <h2 data-toc="La part du transport">${part}&nbsp;% du prix&nbsp;: la route ${a.nom} → ${b.nom}</h2>
    <p>Sur un T2 ${nom}, le transport compte pour ${euros(transport)}${longue ? `, nuit de l'équipe comprise (${euros(LD.supplement)} au-delà de ${LD.seuilKm}&nbsp;km)` : ''}. Les ${euros(t2.bas.total - transport)} restants suivent <a href="${p}outils/calcul-volume-demenagement.html">votre volume</a>, pas les ${num(km)}&nbsp;km.</p>

    <h2 data-toc="Dans l'autre sens">${inv}&nbsp;: ${memePrix ? 'le même prix' : 'le prix du retour'}</h2>
    <p>${memePrix ? `De ${b.nom} vers ${a.nom}, un T2 reste à ${fourchette(retour)}&nbsp;: notre calcul ne dépend pas du sens.` : `De ${b.nom} vers ${a.nom}, un T2 revient à ${fourchette(retour)}.`} </p>

    <h2 data-toc="Trajets proches">${nom}, ${voisins.map((v) => v.x.b.nom).join(' et ')}</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Depuis ${a.nom}</th><th scope="col">Distance</th><th scope="col">T2, octobre à mai</th><th scope="col">Écart avec ${b.nom}</th></tr></thead>
      <tbody><tr><td>${b.nom}</td><td data-label="Distance">${num(km)}&nbsp;km</td><td data-label="T2, octobre à mai">${fourchette(t2.bas)}</td><td data-label="Écart avec ${b.nom}">référence</td></tr>${voisins.map((v) => `<tr><td>${routeLink(p, v.x)}</td><td data-label="Distance">${num(v.e.km)}&nbsp;km</td><td data-label="T2, octobre à mai">${fourchette(v.e)}</td><td data-label="Écart avec ${b.nom}">${signe(r10(v.e.total - t2.bas.total))}</td></tr>`).join('')}</tbody>
    </table></div>

    <h2 data-toc="À l'arrivée">Arriver ${b.a}</h2>
    ${arrivee}${b.stationnement ? parking(b) : `<p>Pour garer le camion ${b.a}, renseignez-vous auprès de la mairie.</p>`}
    <p>Sur place&nbsp;: <a href="${p}${cityRel(b)}">déménageur ${b.a}</a>. Au départ&nbsp;: <a href="${p}${cityRel(a)}">déménageur ${a.a}</a>.</p>
    ${(() => { const autres = routesOf(b).filter((x) => x !== t && x.a !== a && x.b !== a).map((x) => ({ x, e: est(x.a, x.b, 't2', 3) })).sort((u, w) => u.e.km - w.e.km);
      return autres.length ? `<p>${b.nom} est aussi sur nos trajets ${autres.map((u) => `${routeLink(p, u.x, b)} (${num(u.e.km)}&nbsp;km, T2 ${fourchette(u.e)})`).join(', ')}.</p>` : ''; })()}

    <h2 id="outils" data-toc="Outils gratuits">Nos outils gratuits</h2>
    ${toolLinks(p)}
    ${chips([...proches(t).map((x) => routeLink(p, x)), `<a href="${p}${HUB}">Tous les trajets</a>`])}
    <p class="note">${articleLink(p, longue ? 'demenagement-longue-distance' : 'demenager-haute-saison', longue ? `Plus de ${LD.seuilKm} km : notre guide longue distance` : 'Déménager en haute saison')}.</p>
` })}
${faqSection('faq-trajet', `Vos questions sur ${nom}`, `${num(km)} km, environ ${duree(km)} de conduite estimée&nbsp;: ce qu'on nous demande sur ${nom}.`, faq)}
${h.formBand(`Votre prix pour ${nom}`, { text: 'Le trajet est déjà rempli : choisissez votre logement, l\'estimation s\'affiche tout de suite.', attrs: tripAttrs(a, b) })}
</main>`;
    return { head: pageHead({ rel: t.rel, title, desc, schema, noindex: TRAJETS_NOINDEX.has(t.slug) ? 'follow' : false }), main, hasForm: true };
  }

  /* ── Page Paris : trouver un déménageur et un prix (le guide pratique est l'article du blog) ── */
  function parisPage(v) {
    const p = '../';
    const rel = cityRel(v);
    const url = `${SITE}/${rel}`;
    const S = PARIS.sections;
    const local = TYPES.map(([k, lib]) => ({ k, lib, bas: est(v, v, k, 3), haut: est(v, v, k, 7) }));
    const ts = parisTrajets().map((t) => ({ t, rows: TYPES.map(([k]) => est(t.a, t.b, k, 3)) })).sort((x, y) => x.rows[1].km - y.rows[1].km);
    const proche = ts[0], loin = ts[ts.length - 1];
    const province = (i) => ({ bas: Math.min(...ts.map((x) => x.rows[i].bas)), haut: Math.max(...ts.map((x) => x.rows[i].haut)) });
    const st = S.stationnement, zf = S.zfe, mm = S.monte_meuble, qu = S.quartiers;
    const tarif = (row) => `${row.slice(1).map((n) => euros(n)).join(', ')}`;
    const minMax = (row) => `de ${euros(Math.min(...row.slice(1)))} à ${euros(Math.max(...row.slice(1)))}`;
    const img = { p, name: 'ville-paris', widths: [560, 960], sizes: '(min-width: 1024px) 480px, 100vw', mobile: { name: 'ville-paris-mobile', widths: [720], sizes: 'calc(100vw - 40px)' }, w: 960, h: 1200, alt: 'L\'avenue des Champs-Élysées vue depuis l\'Arc de triomphe, à Paris', high: true };
    const guide = 'demenagement-paris-guide-complet';
    const faq = [
      ['Combien coûte un déménagement dans Paris ?', `D'un arrondissement à l'autre, notre calcul donne <strong>${fourchette(local[1].bas)}</strong> pour un T2 et ${fourchette(local[3].bas)} pour une maison, d'octobre à mai, sans étage ni option. Votre prix exact s'affiche en choisissant votre logement en haut de page.`],
      ['Combien coûte un déménagement de Paris vers la province ?', `Pour un T2, de ${fourchette(proche.rows[1])} vers ${proche.t.b.nom} (${num(proche.rows[1].km)} km) à ${fourchette(loin.rows[1])} vers ${loin.t.b.nom} (${num(loin.rows[1].km)} km), d'octobre à mai. Le détail est sur chaque page trajet.`],
      ['Faut-il une autorisation pour garer le camion à Paris ?', `Pas toujours. Sans autorisation, le camion peut stationner ${st.sans_autorisation.replace(/<[^>]+>/g, '')} Hors place payante, au-delà de 6 heures ou avec un monte-meuble, il faut l'autorisation de déménagement de la Ville de Paris, à demander en ligne au moins 15 jours avant. Source : Ville de Paris.`],
      ['Combien coûte l\'autorisation de stationnement à Paris ?', `${st.tarifs.lignes.map((l) => `${l[0]} : ${minMax(l)}`).join(' ; ')}, selon la durée (demi-journée ou journée) et l'emplacement (sur place payante ou non). Source : Ville de Paris.`],
      ['Un camion de déménagement peut-il circuler dans Paris (ZFE) ?', `${zf.intro.replace(/<[^>]+>/g, '')} ${zf.regles.join(' ').replace(/<[^>]+>/g, '')} ${zf.amendes.replace(/<[^>]+>/g, '')} Source : Ville de Paris.`],
      ['Quand déménager à Paris pour payer moins cher ?', `D'octobre à mai. De juin à septembre, notre calcul ajoute ${HS}&nbsp;% : un T2 dans Paris passe de ${fourchette(local[1].bas)} à ${fourchette(local[1].haut)}.`],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Déménagement Paris', url]]), faqSchema(faq)];
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], ['Déménagement Paris']]), h1: cityH1(v.a),
    lede: 'Départ ou arrivée à Paris&nbsp;: votre prix s\'affiche tout de suite, puis les déménageurs qui couvrent votre trajet vous envoient leurs devis.',
    body: `<div id="estimation">${leadMount(v)}</div>`, media: `<figure class="ptop__media">${picture(img)}</figure>` })}
${trustHTML(p)}
${layout({ side: priceCard({ text: 'Départ de Paris déjà rempli : choisissez votre logement.', attrs: tripAttrs(v) }), body: `
    <div class="toolcards"><a class="toolcard" href="${p}blog/${guide}.html"><span><strong>Guide pratique&nbsp;: déménager à Paris</strong><span>Calendrier semaine par semaine, démarches, conseils pour payer moins cher.</span></span>${icon('arrow')}</a></div>

    <h2 id="ce-qui-change" data-toc="Ce qui change">Déménager à Paris, ce qui change</h2>
    <p>À Paris, le prix se calcule comme ailleurs&nbsp;: volume, distance, étage, options. Ce qui change, c'est l'organisation du jour J.</p>
    <ul>
      <li><strong>Le stationnement du camion</strong>&nbsp;: au-delà d'une courte durée sur une place payante, il faut une autorisation de la Ville, à demander à l'avance (<a href="#stationnement">la démarche</a>).</li>
      <li><strong>La circulation</strong>&nbsp;: Paris est en zone à faibles émissions&nbsp;; la vignette Crit'Air du camion compte (<a href="#zfe">les règles</a>).</li>
      <li><strong>Le monte-meuble</strong>&nbsp;: dans la rue, il demande lui aussi l'autorisation de la Ville (<a href="#monte-meuble">quand en a-t-on besoin</a>).</li>
    </ul>

    <h2 id="prix" data-toc="Les prix">Prix d'un déménagement à Paris</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Logement</th><th scope="col">Dans Paris</th><th scope="col">Paris → province</th></tr></thead>
      <tbody>${local.map((r, i) => { const pr = province(i); return `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td data-label="Dans Paris">${fourchette(r.bas)}</td><td data-label="Paris → province"><span class="nw">${num(pr.bas)} à ${num(pr.haut)}&nbsp;€</span></td></tr>`; }).join('')}</tbody>
    </table></div>
    <p class="note">D'octobre à mai, sans étage ni option. «&nbsp;Paris → province&nbsp;»&nbsp;: du trajet le plus court (${proche.t.b.nom}, ${num(proche.rows[1].km)}&nbsp;km) au plus long (${loin.t.b.nom}, ${num(loin.rows[1].km)}&nbsp;km) parmi <a href="#trajets">nos trajets depuis Paris</a>. De juin à septembre, notre calcul ajoute ${HS}&nbsp;%.</p>
    ${sourcePrix(p)}

    <h2 id="quartiers" data-toc="Quartier par quartier">Quartier par quartier&nbsp;: les accès à vérifier</h2>
    <p>${qu.intro}</p>
    <ul>${qu.points.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p>${qu.conseil}</p>
    ${sourceLine(qu)}

    <h2 id="stationnement" data-toc="Stationnement">Stationnement du camion&nbsp;: la démarche</h2>
    <p>${st.intro}</p>
    <ul>
      <li><strong>Sans autorisation</strong>&nbsp;: ${st.sans_autorisation}</li>
      <li><strong>Avec autorisation</strong>&nbsp;: ${st.avec_autorisation}</li>
    </ul>
    <h3>Comment l'obtenir</h3>
    <ul>${st.demarche.map((x) => `<li>${x}</li>`).join('')}</ul>
    <h3>${st.tarifs.titre}</h3>
    <div class="table-wrap"><table>
      <thead><tr>${st.tarifs.colonnes.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>
      <tbody>${st.tarifs.lignes.map((l) => `<tr><td>${l[0]}</td>${l.slice(1).map((n, i) => `<td data-label="${st.tarifs.colonnes[i + 1]}">${euros(n)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>
    <p><strong>Bon à savoir</strong>&nbsp;: ${st.bon_a_savoir}</p>
    ${sourceLine(st)}

    <h2 id="zfe" data-toc="Circulation et ZFE">Circulation et zone à faibles émissions</h2>
    <p>${zf.intro}</p>
    <ul>${zf.regles.map((x) => `<li>${x}</li>`).join('')}</ul>
    <p>${zf.amendes}</p>
    <p>${zf.conseil}</p>
    ${sourceLine(zf)}

    <h2 id="monte-meuble" data-toc="Monte-meuble">Monte-meuble&nbsp;: quand en a-t-on besoin&nbsp;?</h2>
    <p>Le monte-meuble fait passer les meubles par la fenêtre ou le balcon, sans passer par l'escalier. Il sert quand un meuble ne passe ni par la cage d'escalier ni par l'ascenseur (canapé, armoire, piano), ou quand un étage élevé sans ascenseur rendrait le portage trop long. Signalez-le dès la demande de devis&nbsp;: le déménageur prévoit le matériel et le compte dans son prix.</p>
    <p>${mm.regle}</p>
    ${sourceLine(mm)}

    <h2 id="calendrier" data-toc="Le bon calendrier">Le bon calendrier</h2>
    <ul>
      <li><strong>Choisir le mois</strong>&nbsp;: d'octobre à mai, un T2 dans Paris revient à ${fourchette(local[1].bas)}&nbsp;; de juin à septembre, ${fourchette(local[1].haut)} (+${HS}&nbsp;% dans notre calcul).</li>
      <li><strong>Réserver le déménageur</strong>&nbsp;: 4 à 6 semaines à l'avance en haute saison, 2 à 3 semaines le reste de l'année.</li>
      <li><strong>Demander l'autorisation de stationnement</strong>&nbsp;: au moins 15 jours avant, une demande par adresse parisienne (<a href="#stationnement">voir la démarche</a>).</li>
      <li><strong>Le jour J</strong>&nbsp;: déménagement entre 7 h et 20 h, avec l'immatriculation du camion déclarée à l'avance.</li>
    </ul>
    <p>Toutes les tâches datées à partir de votre jour J&nbsp;: <a href="${p}outils/checklist-demenagement.html">notre checklist de déménagement</a>.</p>

    <h2 id="trajets" data-toc="Trajets depuis Paris">Trajets depuis Paris</h2>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Trajet</th><th scope="col">Distance</th><th scope="col">T2, octobre à mai</th></tr></thead>
      <tbody>${ts.map((x) => `<tr><td>${routeLink(p, x.t, v)}</td><td data-label="Distance">${num(x.rows[1].km)}&nbsp;km</td><td data-label="T2, octobre à mai">${fourchette(x.rows[1])}</td></tr>`).join('')}</tbody>
    </table></div>
    <p><a href="${p}${HUB}">Tous les trajets ville à ville</a>.</p>

    <h2 id="outils" data-toc="Outils gratuits">Nos outils gratuits</h2>
    ${toolLinks(p)}
    <p class="note">À lire aussi&nbsp;: ${articleLink(p, guide, 'le guide pratique pour déménager à Paris')}, ${articleLink(p, 'prix-demenagement-ce-qui-fait-varier', 'ce qui fait varier le prix d\'un déménagement')}.</p>
` })}
${faqSection('faq-ville', 'Vos questions sur Paris', 'Ce qu\'on nous demande le plus souvent avant un déménagement à Paris.', faq)}
${autresVilles(p, v)}
${h.formBand('Votre prix à Paris', { text: 'Choisissez votre logement : l\'estimation s\'affiche tout de suite, avant de laisser vos coordonnées.', attrs: tripAttrs(v) })}
</main>`;
    return { head: pageHead({ rel, title: cityTitle(v.nom), desc: cityDesc(v.nom), schema, preload: preloadImg(img) + '\n' }), main, hasForm: true };
  }
  /* ── Nouvelle page ville (même plan que Lyon) ────────────────────────── */
  function cityPage(v) {
    const p = '../';
    const rel = cityRel(v);
    const url = `${SITE}/${rel}`;
    const local = TYPES.map(([k, lib]) => ({ k, lib, e: P.estimate({ dep: lieu(v), arr: lieu(v), volume: P.VOLUMES.logement[k], acces: [], mois: 3 }) }));
    const routes = routesOf(v);
    const img = { p, name: `ville-${v.slug}`, widths: [560, 960], sizes: '(min-width: 1024px) 480px, 100vw', w: 960, h: 1200, alt: v.photo.alt, high: true };
    const title = cityTitle(v.nom);
    const desc = cityDesc(v.nom);
    const faq = [
      [`Faut-il réserver une place pour le camion ${v.a} ?`, v.stationnement ? `Oui. ${v.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${v.stationnement.sourceNom}.` : `Oui, une autorisation de la mairie est nécessaire pour stationner sur la voie publique. Renseignez-vous auprès de la Ville ${v.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.`],
      [`Combien coûte un déménagement dans ${v.nom} ?`, `Pour un déménagement dans la même ville, notre calcul donne <strong>${fourchette(local[1].e)}</strong> pour un T2 et ${fourchette(local[3].e)} pour une maison, hors haute saison et sans étage. Votre prix exact s'affiche en choisissant votre logement en haut de page.`],
      [`Y a-t-il une zone à faibles émissions ${v.a} ?`, `Les règles des zones à faibles émissions évoluent. Vérifiez celles en vigueur à la date du déménagement sur le site de la métropole, et demandez au déménageur si son camion est autorisé à y circuler.`],
      ['Combien de temps à l\'avance réserver ?', 'En haute saison (juin à septembre, fins de mois), réservez 4&nbsp;à&nbsp;6 semaines à l\'avance. Le reste de l\'année, 2&nbsp;à&nbsp;3 semaines suffisent souvent. Pensez aussi au délai de la demande de stationnement.'],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], [`Déménagement ${v.nom}`, url]]), faqSchema(faq)];
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], [`Déménagement ${v.nom}`]]), h1: cityH1(v.a),
    lede: `Départ ou arrivée ${v.a}&nbsp;: vous voyez tout de suite combien ça coûte, puis les déménageurs qui couvrent votre trajet vous envoient leurs devis.`,
    body: `<div id="estimation">${leadMount(v)}</div>`, media: `<figure class="ptop__media">${picture(img)}</figure>` })}
${trustHTML(p)}
${layout({ side: priceCard({ text: `Départ ${v.de} déjà rempli : choisissez votre logement.`, attrs: tripAttrs(v) }), body: `
    <h2 data-toc="L'essentiel">Déménager ${v.a}&nbsp;: ce qu'il faut savoir</h2>
    <p>${v.intro}</p>
    ${parking(v)}
    ${zfe(v)}

    <h2 data-toc="Les prix">Prix d'un déménagement ${v.a}</h2>
    <p>Fourchettes pour un déménagement dans la même ville avec un professionnel, d'octobre à mai&nbsp;:</p>
    <div class="table-wrap"><table>
      <thead><tr><th scope="col">Logement</th><th scope="col">Prix calculé</th></tr></thead>
      <tbody>${local.map((r) => `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td data-label="Prix calculé">${fourchette(r.e)}</td></tr>`).join('')}</tbody>
    </table></div>
    ${sourcePrix(p)}
    <p>De juin à septembre, notre calcul ajoute ${HS}&nbsp;%. Un étage sans ascenseur, l'emballage ou le démontage des meubles s'ajoutent aussi&nbsp;: le formulaire les prend en compte.</p>
${routes.length ? `
    <h2 data-toc="Trajets fréquents">Trajets fréquents ${v.de.replace(/^de /, 'depuis ')}</h2>
    <p>Prix, distance et stationnement à l'arrivée, trajet par trajet&nbsp;:</p>
    ${chips(routes.map((x) => routeLink(p, x, v)))}
` : ''}
    <h2 data-toc="Choisir son déménageur">Bien choisir son déménageur</h2>
    <ul>
      <li>Demandez un devis écrit et détaillé&nbsp;: volume, prestations, date, prix toutes taxes comprises.</li>
      <li>Comparez les devis sur la même base&nbsp;: mêmes services, même volume, même date. La méthode est dans ${articleLink(p, 'comparer-devis-demenagement', 'notre article sur la comparaison des devis')}.</li>
      <li>Pour un gros volume ou un accès difficile, demandez une visite ou un échange vidéo avant le devis.</li>
    </ul>

    <h2 id="outils" data-toc="Outils gratuits">Nos outils gratuits</h2>
    ${toolLinks(p)}
    ${cityReads(p, v)}
` })}
${faqSection('faq-ville', `Vos questions sur ${v.nom}`, `Ce qu'on nous demande le plus souvent avant un déménagement ${v.a}.`, faq)}
${autresVilles(p, v)}
${h.formBand(`Votre prix ${v.a}`, { text: 'Choisissez votre logement : l\'estimation s\'affiche tout de suite, avant de laisser vos coordonnées.', attrs: tripAttrs(v) })}
</main>`;
    return { head: pageHead({ rel, title, desc, schema, preload: preloadImg(img) + '\n' }), main, hasForm: true };
  }

  /* Liens en bas des pages villes : autres villes, puis trajets de la ville */
  function autresVilles(p, v) {
    return `<section class="section section--cream" aria-labelledby="autres-villes">
  <div class="container">
    <div class="shead"><h2 id="autres-villes">Autres villes</h2></div>
    ${chips([...VILLES.filter((x) => x !== v).map((x) => cityLink(p, x)), `<a href="${p}${HUB}">Tous les trajets</a>`])}
  </div>
</section>`;
  }

  /* ── Page de tous les trajets, classés par ville de départ ───────────── */
  function hubPage() {
    const p = '';
    const url = `${SITE}/${HUB}`;
    const title = 'Déménagement ville à ville : prix des trajets en France';
    const desc = 'Les trajets de déménagement entre grandes villes françaises, classés par ville : distance, prix du studio à la maison, stationnement à l\'arrivée.';
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Ville à ville', url]]),
      { '@type': 'ItemList', name: 'Trajets de déménagement', itemListElement: TRAJETS.map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/${t.rel}`, name: `Déménagement ${t.a.nom} → ${t.b.nom}` })) }];
    const bloc = (v) => {
      const rs = routesOf(v);
      return `<section class="citycard" id="hub-${v.slug}" aria-labelledby="hub-t-${v.slug}">
        <h2 id="hub-t-${v.slug}">${v.nom}</h2>
        <a class="citycard__link" href="${p}${cityRel(v)}">Déménagement ${v.a}</a>
        ${rs.length ? `<ul class="citycard__routes">${rs.map((t) => { const e = est(t.a, t.b, 't2', 3); return `<li>${routeLink(p, t, v)}<span>${num(e.km)}&nbsp;km · T2 <b>${fourchette(e)}</b></span></li>`; }).join('')}</ul>` : '<p>Prix d\'un déménagement dans la ville et stationnement du camion.</p>'}
      </section>`;
    };
    const wide = h.wideClass;
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', 'index.html'], ['Ville à ville']]), h1: 'Déménagement ville à ville',
    lede: 'Les trajets entre les grandes villes françaises, classés par ville. Pour chacun&nbsp;: la distance, le prix d\'un T2 et le stationnement à l\'arrivée.',
    body: `<ul class="hub-jump chips">${VILLES.map((v) => `<li><a href="#hub-${v.slug}">${v.nom}</a></li>`).join('')}</ul>` })}
<section class="section section--flush">
  <div class="container">
    <ul class="pgrid" data-cols="3">
      ${VILLES.map((v, i) => `<li${wide(i, VILLES.length)}>${bloc(v)}</li>`).join('\n      ')}
    </ul>
    ${sourcePrix(p)}
  </div>
</section>
${h.formBand('Votre trajet n\'est pas dans la liste ?', { id: 'estimation' })}
</main>`;
    return { head: pageHead({ rel: HUB, title, desc, schema }), main, hasForm: true };
  }

  /* ── Pages villes écrites à la main (Paris, Lyon…) : texte d'origine, gabarit commun ── */
  function oldCityPage(v, old) {
    const p = '../';
    const get = (re) => (old.match(re) || [])[1] || '';
    const h1 = cityH1(v.a);
    const lede = get(/<p class="lede">([\s\S]*?)<\/p>/);
    const photo = get(/<figure class="hero__photo">([\s\S]*?)<\/figure>/).trim();
    const near = old.indexOf('<section class="section section--near">');
    let prose = old.slice(old.indexOf('</nav>', near) + 6, old.indexOf('<div class="inline-cta">', near));
    const rs = routesOf(v);
    if (rs.length) prose = prose.replace(/(\s*)<h2>Bien choisir son déménageur<\/h2>/, `\n    <h2 data-toc="Trajets fréquents">Trajets fréquents ${v.de.replace(/^de /, 'depuis ')}</h2>\n    <p>Prix, distance et stationnement à l'arrivée, trajet par trajet&nbsp;:</p>\n    ${chips(rs.map((t) => routeLink(p, t, v)))}$1<h2 data-toc="Choisir son déménageur">Bien choisir son déménageur</h2>`);
    prose = prose.replace(/<h2>Déménager à [^<]*?&nbsp;: ce qu'il faut savoir<\/h2>/, (m) => m.replace('<h2>', '<h2 data-toc="L\'essentiel">'))
      .replace(/<h2>Prix d'un déménagement/, '<h2 data-toc="Les prix">Prix d\'un déménagement')
      .replace(/<h2>Quartier par quartier/, '<h2 data-toc="Les quartiers">Quartier par quartier');
    const items = [...old.matchAll(/<summary><span>([\s\S]*?)<\/span>[\s\S]*?<\/summary>\s*<div class="acc__a">([\s\S]*?)<\/div>\s*<\/details>/g)].map(([, q, a]) => [q, a.trim().replace(/^<p>|<\/p>$/g, '')]);
    return `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], [`Déménagement ${v.nom}`]]), h1, lede,
    body: `<div id="estimation">${leadMount(v)}</div>`, media: `<figure class="ptop__media">${photo}</figure>` })}
${trustHTML(p)}
${layout({ side: priceCard({ text: `Départ ${v.de} déjà rempli : choisissez votre logement.`, attrs: tripAttrs(v) }), body: `${prose.trim()}

    <h2 id="outils" data-toc="Outils gratuits">Nos outils gratuits</h2>
    ${toolLinks(p)}
    ${cityReads(p, v)}
` })}
${faqSection('faq-ville', `Vos questions sur ${v.nom}`, `Ce qu'on nous demande le plus souvent avant un déménagement ${v.a}.`, items)}
${autresVilles(p, v)}
${h.formBand(`Votre prix ${v.a}`, { text: 'Choisissez votre logement : l\'estimation s\'affiche tout de suite, avant de laisser vos coordonnées.', attrs: tripAttrs(v) })}
</main>`;
  }

  const routeCardDemo = () => { const t = TRAJETS.find((x) => x.slug === 'paris-lyon'); const e = est(t.a, t.b, 't2', 3), f = est(t.a, t.b, 't2', 7);
    return `<aside class="route-card" aria-label="Le trajet en bref" style="flex:0 1 380px"><p class="route-card__trip"><span>${t.a.nom}</span>${icon('arrow')}<span>${t.b.nom}</span></p><dl class="route-card__list"><div><dt>Distance</dt><dd>environ ${num(e.km)} km</dd></div><div><dt>T2, octobre à mai</dt><dd>${fourchette(e)}</dd></div><div><dt>T2, juin à septembre</dt><dd>${fourchette(f)}</dd></div></dl><p class="route-card__note">Calcul Moveocompare, formule standard, sans option.</p></aside>`; };
  return { routePage, cityPage, parisPage, hubPage, oldCityPage, routeCardDemo, autresVilles, routesOf, routeLink };
}
