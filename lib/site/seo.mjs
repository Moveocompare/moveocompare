// Pages de référencement : trajets ville à ville (demenagement/a-b.html), nouvelles pages villes
// (villes/demenagement-x.html) et page de tous les trajets (demenagement.html).
// Contenu : faits vérifiés de content/data/villes.json (source citée sur la page) et prix
// calculés par le moteur de prix du site (lib/tarifs.ts) : aucun chiffre sans source.
import fs from 'node:fs';
import path from 'node:path';
import { routeDesc, cityDesc } from './meta.mjs';

const DATA = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/data/villes.json'), 'utf8'));
export const VILLES = DATA.villes;
export const V = Object.fromEntries(VILLES.map((v) => [v.slug, v]));
export const TRAJETS = DATA.trajets.map(([a, b]) => ({ a: V[a], b: V[b], slug: `${a}-${b}`, rel: `demenagement/${a}-${b}.html` }));
export const NOUVELLES = VILLES.filter((v) => v.page === 'nouvelle');
export const cityRel = (v) => `villes/demenagement-${v.slug}.html`;
export const routeRel = (t) => t.rel;
export const HUB = 'demenagement.html';
/* Trajets mis en avant dans le pied de page */
export const TOP_TRAJETS = ['paris-lyon', 'paris-marseille', 'paris-bordeaux', 'lyon-marseille', 'paris-nantes'].map((s) => TRAJETS.find((t) => t.slug === s));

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
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Déménagement ville à ville', `${SITE}/${HUB}`], [nom.replace(/&nbsp;/g, ' '), url]]), faqSchema(faq)];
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
    return { head: pageHead({ rel: t.rel, title, desc, schema }), main, hasForm: true };
  }

  /* ── Nouvelle page ville (même plan que Lyon) ────────────────────────── */
  function cityPage(v) {
    const p = '../';
    const rel = cityRel(v);
    const url = `${SITE}/${rel}`;
    const local = TYPES.map(([k, lib]) => ({ k, lib, e: P.estimate({ dep: lieu(v), arr: lieu(v), volume: P.VOLUMES.logement[k], acces: [], mois: 3 }) }));
    const routes = routesOf(v);
    const img = { p, name: `ville-${v.slug}`, widths: [560, 960], sizes: '(min-width: 1024px) 480px, 100vw', w: 960, h: 1200, alt: v.photo.alt, high: true };
    const title = `Déménagement ${v.nom} : estimation et devis gratuits`;
    const desc = cityDesc(v.nom, v.de);
    const faq = [
      [`Faut-il réserver une place pour le camion ${v.a} ?`, v.stationnement ? `Oui. ${v.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${v.stationnement.sourceNom}.` : `Oui, une autorisation de la mairie est nécessaire pour stationner sur la voie publique. Renseignez-vous auprès de la Ville ${v.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.`],
      [`Combien coûte un déménagement dans ${v.nom} ?`, `Pour un déménagement dans la même ville, notre calcul donne <strong>${fourchette(local[1].e)}</strong> pour un T2 et ${fourchette(local[3].e)} pour une maison, hors haute saison et sans étage. Votre prix exact s'affiche en choisissant votre logement en haut de page.`],
      [`Y a-t-il une zone à faibles émissions ${v.a} ?`, `Les règles des zones à faibles émissions évoluent. Vérifiez celles en vigueur à la date du déménagement sur le site de la métropole, et demandez au déménageur si son camion est autorisé à y circuler.`],
      ['Combien de temps à l\'avance réserver ?', 'En haute saison (juin à septembre, fins de mois), réservez 4&nbsp;à&nbsp;6 semaines à l\'avance. Le reste de l\'année, 2&nbsp;à&nbsp;3 semaines suffisent souvent. Pensez aussi au délai de la demande de stationnement.'],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], [`Déménagement ${v.nom}`, url]]), faqSchema(faq)];
    const main = `<main id="contenu">
${ptop({ crumbs: crumbNav([['Accueil', `${p}index.html`], [`Déménagement ${v.nom}`]]), h1: `Déménager ${v.a}, au bon prix.`,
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
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Déménagement ville à ville', url]]),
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
    const h1 = get(/<h1 id="hero-title">([\s\S]*?)<\/h1>/);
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
  return { routePage, cityPage, hubPage, oldCityPage, routeCardDemo, autresVilles, routesOf, routeLink };
}
