// Pages de référencement : trajets ville à ville (demenagement/a-b.html), nouvelles pages villes
// (villes/demenagement-x.html) et page de tous les trajets (demenagement.html).
// Contenu : faits vérifiés de content/data/villes.json (source citée sur la page) et prix
// calculés par le moteur de prix du site (lib/tarifs.ts) : aucun chiffre sans source.
import fs from 'node:fs';
import path from 'node:path';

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
  const { P, icon, NOSCRIPT, CTA, pageHead, crumbs, faqSchema, faqBlock, faqSplit, toolLinks, trustHTML, picture, preloadImg, SITE, articleLink } = h;
  const { euros, num } = P;
  const TYPES = [['studio', 'Studio'], ['t2', 'T2'], ['t3', 'T3'], ['maison', 'Maison']];
  const lieu = (v) => ({ lat: v.lat, lon: v.lon, cp: '', citycode: v.citycode });
  const est = (a, b, type, mois, extra = {}) => P.estimate({ dep: lieu(a), arr: lieu(b), volume: P.VOLUMES.logement[type], acces: [], mois, ...extra });
  const fourchette = (e) => `${num(e.bas)}&nbsp;–&nbsp;${num(e.haut)}&nbsp;€`;
  const HS = Math.round((P.TARIFS.hauteSaison.coef - 1) * 100);
  const LD = P.TARIFS.longueDistance;
  const zfe = (v) => `<p><strong>Zone à faibles émissions (ZFE).</strong> Les règles des ZFE évoluent : vérifiez celles en vigueur à la date du déménagement sur le site de la métropole ${v.de === 'de Paris' ? 'du Grand Paris' : v.de.replace(/^de /, 'de ').replace(/^d'/, 'd\'')}, et demandez au déménageur si son camion est autorisé à y circuler.</p>`;
  const parking = (v) => (v.stationnement
    ? `<p><strong>Stationnement du camion.</strong> ${v.stationnement.texte} <span class="note">Source&nbsp;: <a href="${v.stationnement.source}" rel="noopener" target="_blank">${v.stationnement.sourceNom}</a>, page consultée en décembre 2026.</span></p>`
    : `<p><strong>Stationnement du camion.</strong> Stationner un camion sur la voie publique demande une autorisation de la mairie. Renseignez-vous auprès de la Ville ${v.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.</p>`);
  const sourcePrix = (p) => `<p class="note">Fourchettes calculées par Moveocompare avec le même calcul que <a href="#estimation" data-goto-form>l'estimation du formulaire</a> : formule standard (chargement, transport, déchargement), accès de plain-pied ou avec ascenseur, sans option. Volumes retenus : studio ${P.VOLUMES.logement.studio}&nbsp;m³, T2 ${P.VOLUMES.logement.t2}&nbsp;m³, T3 ${P.VOLUMES.logement.t3}&nbsp;m³, maison ${P.VOLUMES.logement.maison}&nbsp;m³. Seul le devis du déménageur fait foi.</p>`;
  const leadMount = (a, b) => `<div class="lead-mount" data-lead-form data-depart-label="${a.nom}" data-depart-lat="${a.lat}" data-depart-lon="${a.lon}" data-depart-citycode="${a.citycode}"${b ? ` data-arrivee-label="${b.nom}" data-arrivee-lat="${b.lat}" data-arrivee-lon="${b.lon}" data-arrivee-citycode="${b.citycode}"` : ''}>
          ${NOSCRIPT}
        </div>`;
  const steps3 = `<section class="steps3" aria-label="Comment ça marche">
  <div class="container">
    <ol class="steps3__list">
      ${['Vous décrivez votre déménagement', 'Vous voyez le prix', 'Les déménageurs vous rappellent'].map((t, i) => `<li><span class="steps3__n" aria-hidden="true">${i + 1}</span>${t}</li>`).join('\n      ')}
    </ol>
  </div>
</section>`;
  const faqSection = (id, title, intro, items) => `<section class="section faq-sec" aria-labelledby="${id}">
  <div class="container">
    ${faqSplit({ id, title, intro, inner: faqBlock(items, id) })}
  </div>
</section>`;
  const routesOf = (v) => TRAJETS.filter((t) => t.a === v || t.b === v);
  const other = (t, v) => (t.a === v ? t.b : t.a);
  const routeLink = (p, t, from) => `<a href="${p}${t.rel}">${from ? `${from.nom} – ${other(t, from).nom}` : `${t.a.nom} – ${t.b.nom}`}</a>`;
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
    const nom = `${a.nom} – ${b.nom}`;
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
    const desc = `Déménagement entre ${a.nom} et ${b.nom} (environ ${num(km)} km) : prix calculés du studio à la maison, effet de la haute saison, stationnement à l'arrivée. Estimation immédiate et devis gratuits.`;
    const url = `${SITE}/${t.rel}`;
    const faq = [
      [`Combien coûte un déménagement ${a.nom} – ${b.nom} ?`, `Pour un T2 (environ ${P.VOLUMES.logement.t2} m³), notre calcul donne <strong>${fourchette(t2.bas)}</strong> d'octobre à mai, et ${fourchette(t2.haut)} de juin à septembre. Pour une maison (environ ${P.VOLUMES.logement.maison} m³) : ${fourchette(rows[3].bas)} hors haute saison. Le prix exact dépend du volume, de l'étage et des options.`],
      [`Quelle distance entre ${a.nom} et ${b.nom} pour un déménagement ?`, `Environ <strong>${num(km)} km de route</strong> d'après notre calcul (distance à vol d'oiseau multipliée par ${String(P.TARIFS.coefRoutier).replace('.', ',')}). Sur ce trajet, le transport représente environ ${partTransport} % du prix calculé pour un T2.${longue ? ` Au-delà de ${LD.seuilKm} km, notre calcul compte aussi une nuit pour l'équipe.` : ''}`],
      [`Faut-il réserver une place pour le camion ${b.a} ?`, b.stationnement ? `Oui. ${b.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${b.stationnement.sourceNom}.` : `Oui, une autorisation de la mairie est nécessaire pour stationner sur la voie publique. Renseignez-vous auprès de la Ville ${b.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.`],
      [`Quand déménager entre ${a.nom} et ${b.nom} pour payer moins cher ?`, `En dehors de juin à septembre : notre calcul ajoute <strong>${HS} %</strong> en haute saison, soit environ ${euros(Math.round(ecartHS / 10) * 10)} de plus pour un T3 sur ce trajet. Les fins de mois sont aussi très demandées.`],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Déménagement ville à ville', `${SITE}/${HUB}`], [nom, url]]), faqSchema(faq)];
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
<section class="hero hero--city hero--route" data-hero aria-labelledby="hero-title">
  <div class="container">
    <div class="hero__grid">
      <div class="hero__main">
        <h1 id="hero-title">Déménagement ${a.nom}&nbsp;– ${b.nom}</h1>
        <p class="lede">Environ ${num(km)} km de route. Choisissez votre logement : le trajet est déjà rempli, vous voyez le prix tout de suite, puis les déménageurs qui couvrent ${a.nom} – ${b.nom} vous envoient leurs devis.</p>
        <div id="estimation">
          ${leadMount(a, b)}
        </div>
      </div>
      ${card}
    </div>
  </div>
</section>
${trustHTML(p)}
${steps3}

<section class="section section--near">
  <div class="container container--narrow prose">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="${p}index.html">Accueil</a> › <a href="${p}${HUB}">Déménagement ville à ville</a> › <span aria-current="page">${nom}</span></nav>
    <h2>Prix d'un déménagement ${a.nom} – ${b.nom}</h2>
    <p>Fourchettes pour un déménagement complet avec un professionnel, dans un sens comme dans l'autre&nbsp;: le calcul est le même de ${a.nom} vers ${b.nom} et de ${b.nom} vers ${a.nom}.</p>
    <div class="table-wrap"><table class="table--fit">
      <thead><tr><th scope="col">Logement</th><th scope="col">Octobre à mai</th><th scope="col">Juin à septembre</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td>${fourchette(r.bas)}</td><td>${fourchette(r.haut)}</td></tr>`).join('')}</tbody>
    </table></div>
    ${sourcePrix(p)}

    <h2>Ce qui fait varier le prix sur ce trajet</h2>
    <ul>
      <li><strong>La distance</strong>&nbsp;: sur environ ${num(km)} km, le transport pèse environ ${partTransport} % du prix d'un T2.${longue ? ` Au-delà de ${LD.seuilKm} km, une nuit de l'équipe s'ajoute (${euros(LD.supplement)} dans notre calcul).` : ''}</li>
      <li><strong>Le volume</strong>&nbsp;: chaque m³ compte pour le chargement, le déchargement et la taille du camion. <a href="${p}outils/calcul-volume-demenagement.html">Calculez le vôtre</a> pièce par pièce.</li>
      <li><strong>L'étage sans ascenseur</strong>&nbsp;: un T2 au 3e ou 4e étage sans ascenseur au départ ajoute environ ${euros(Math.round((etageT2.total - t2.bas.total) / 10) * 10)} au calcul. Même chose à l'arrivée.</li>
      <li><strong>Les options</strong>&nbsp;: l'emballage des cartons par le déménageur ajoute environ ${euros(Math.round((emballageT2.total - t2.bas.total) / 10) * 10)} pour un T2.</li>
      <li><strong>La date</strong>&nbsp;: voir ci-dessous.</li>
    </ul>

    <h2>Haute saison&nbsp;: +${HS}&nbsp;%</h2>
    <p>De juin à septembre, les déménageurs sont très demandés&nbsp;: notre calcul ajoute ${HS}&nbsp;%. Pour un T3 ${a.nom} – ${b.nom}, cela représente environ ${euros(Math.round(ecartHS / 10) * 10)} de plus. Si vous avez le choix, visez d'octobre à mai, et plutôt le milieu du mois. Plus de conseils dans ${articleLink(p, 'demenager-haute-saison', 'notre article sur la haute saison')}.</p>

    <h2>Partir ${a.de}</h2>
    ${parking(a)}
    ${zfe(a)}
    <p>Prix d'un déménagement dans la ville, conseils et questions fréquentes&nbsp;: <a href="${p}${cityRel(a)}">déménagement ${a.a}</a>.</p>

    <h2>Arriver ${b.a}</h2>
    ${parking(b)}
    ${zfe(b)}
    <p>Prix d'un déménagement dans la ville, conseils et questions fréquentes&nbsp;: <a href="${p}${cityRel(b)}">déménagement ${b.a}</a>.</p>

    <div class="inline-cta">
      <h3>Votre prix pour ${a.nom} – ${b.nom}</h3>
      <p>Le trajet est déjà rempli&nbsp;: choisissez votre logement, l'estimation s'affiche tout de suite.</p>
      <a class="btn btn--primary" href="#estimation" data-goto-form>${CTA} ${icon('arrow')}</a>
    </div>

    <h2>Trajets proches</h2>
    <ul class="city-links">${near.map((x) => `<li>${routeLink(p, x)}</li>`).join('')}<li><a href="${p}${HUB}">Tous les trajets</a></li></ul>

    <h2 id="outils">Nos outils gratuits</h2>
    ${toolLinks(p)}
    <p class="note">À lire aussi&nbsp;: ${articleLink(p, 'demenagement-longue-distance', 'déménagement longue distance')}, ${articleLink(p, 'comparer-devis-demenagement', 'comparer des devis de déménagement')}.</p>
  </div>
</section>
${faqSection('faq-trajet', `Vos questions sur ${nom}`, `Ce qu'on nous demande le plus souvent avant un déménagement entre ${a.nom} et ${b.nom}.`, faq)}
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
    const img = { p, name: `ville-${v.slug}`, widths: [560, 960], sizes: '(min-width: 1000px) 44vw, 100vw', w: 960, h: 1200, alt: v.photo.alt, high: true };
    const title = `Déménagement ${v.nom} : estimation et devis gratuits`;
    const desc = `Déménagement au départ ou à destination ${v.de.replace(/^de /, 'de ')} : prix calculés du studio à la maison, stationnement du camion, trajets fréquents. Estimation immédiate et devis gratuits.`;
    const faq = [
      [`Faut-il réserver une place pour le camion ${v.a} ?`, v.stationnement ? `Oui. ${v.stationnement.texte.replace(/<[^>]+>/g, '')} Source : ${v.stationnement.sourceNom}.` : `Oui, une autorisation de la mairie est nécessaire pour stationner sur la voie publique. Renseignez-vous auprès de la Ville ${v.de.replace(/^de /, 'de ')} dès que la date est fixée, ou demandez au déménageur s'il s'en charge.`],
      [`Combien coûte un déménagement dans ${v.nom} ?`, `Pour un déménagement dans la même ville, notre calcul donne <strong>${fourchette(local[1].e)}</strong> pour un T2 et ${fourchette(local[3].e)} pour une maison, hors haute saison et sans étage. Votre prix exact s'affiche en choisissant votre logement en haut de page.`],
      [`Y a-t-il une zone à faibles émissions ${v.a} ?`, `Les règles des zones à faibles émissions évoluent. Vérifiez celles en vigueur à la date du déménagement sur le site de la métropole, et demandez au déménageur si son camion est autorisé à y circuler.`],
      ['Combien de temps à l\'avance réserver ?', 'En haute saison (juin à septembre, fins de mois), réservez 4&nbsp;à&nbsp;6 semaines à l\'avance. Le reste de l\'année, 2&nbsp;à&nbsp;3 semaines suffisent souvent. Pensez aussi au délai de la demande de stationnement.'],
    ];
    const schema = [crumbs([['Accueil', `${SITE}/`], [`Déménagement ${v.nom}`, url]]), faqSchema(faq)];
    const main = `<main id="contenu">

<section class="hero hero--city" data-hero aria-labelledby="hero-title">
  <div class="container">
    <div class="hero__grid">
      <div class="hero__main">
        <h1 id="hero-title">Déménager ${v.a}, au bon prix.</h1>
        <p class="lede">Départ ou arrivée ${v.a}&nbsp;: vous voyez tout de suite combien ça coûte, puis les déménageurs qui couvrent votre trajet vous envoient leurs devis.</p>
        <div id="estimation">
          ${leadMount(v)}
        </div>
      </div>
      <figure class="hero__photo">
        ${picture(img)}
      </figure>
    </div>
  </div>
</section>
${trustHTML(p)}
${steps3}

<section class="section section--near">
  <div class="container container--narrow prose">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="${p}index.html">Accueil</a> › <span aria-current="page">Déménagement ${v.nom}</span></nav>
    <h2>Déménager ${v.a}&nbsp;: ce qu'il faut savoir</h2>
    <p>${v.intro}</p>
    ${parking(v)}
    ${zfe(v)}

    <h2>Prix d'un déménagement ${v.a}</h2>
    <p>Fourchettes pour un déménagement dans la même ville avec un professionnel, d'octobre à mai&nbsp;:</p>
    <div class="table-wrap"><table class="table--fit">
      <thead><tr><th scope="col">Logement</th><th scope="col">Prix calculé</th></tr></thead>
      <tbody>${local.map((r) => `<tr><td>${r.lib} <small>(${P.VOLUMES.logement[r.k]}&nbsp;m³)</small></td><td>${fourchette(r.e)}</td></tr>`).join('')}</tbody>
    </table></div>
    ${sourcePrix(p)}
    <p>De juin à septembre, notre calcul ajoute ${HS}&nbsp;%. Un étage sans ascenseur, l'emballage ou le démontage des meubles s'ajoutent aussi&nbsp;: le formulaire les prend en compte.</p>
${routes.length ? `
    <h2>Trajets fréquents ${v.de.replace(/^de /, 'depuis ')}</h2>
    <p>Prix, distance et stationnement à l'arrivée, trajet par trajet&nbsp;:</p>
    <ul class="city-links">${routes.map((x) => `<li>${routeLink(p, x, v)}</li>`).join('')}</ul>
` : ''}
    <h2>Bien choisir son déménageur</h2>
    <ul>
      <li>Demandez un devis écrit et détaillé&nbsp;: volume, prestations, date, prix toutes taxes comprises.</li>
      <li>Comparez les devis sur la même base&nbsp;: mêmes services, même volume, même date. La méthode est dans ${articleLink(p, 'comparer-devis-demenagement', 'notre article sur la comparaison des devis')}.</li>
      <li>Pour un gros volume ou un accès difficile, demandez une visite ou un échange vidéo avant le devis.</li>
    </ul>

    <div class="inline-cta">
      <h3>Et pour votre déménagement à vous&nbsp;?</h3>
      <p>Indiquez votre trajet en haut de page&nbsp;: l'estimation s'affiche tout de suite.</p>
      <a class="btn btn--primary" href="#estimation" data-goto-form>${CTA} ${icon('arrow')}</a>
    </div>
    <h2 id="outils">Nos outils gratuits</h2>
    ${toolLinks(p)}
  </div>
</section>
${faqSection('faq-ville', `Vos questions sur ${v.nom}`, `Ce qu'on nous demande le plus souvent avant un déménagement ${v.a}.`, faq)}
<section class="section section--tight">
  <div class="container">
    ${autresVilles(p, v)}
  </div>
</section>
</main>`;
    return { head: pageHead({ rel, title, desc, schema, preload: preloadImg(img) + '\n' }), main, hasForm: true };
  }

  /* Liens en bas des pages villes : autres villes, puis trajets de la ville */
  function autresVilles(p, v) {
    return `<p style="font-weight:700;color:var(--ink);margin-bottom:4px">Autres villes</p>
    <ul class="city-links">${VILLES.filter((x) => x !== v).map((x) => `<li>${cityLink(p, x)}</li>`).join('')}<li><a href="${p}${HUB}">Tous les trajets</a></li></ul>`;
  }

  /* ── Page de tous les trajets, classés par ville de départ ───────────── */
  function hubPage() {
    const p = '';
    const url = `${SITE}/${HUB}`;
    const title = 'Déménagement ville à ville : prix des trajets en France';
    const desc = `Les trajets de déménagement entre les grandes villes françaises, classés par ville : distance, prix calculés du studio à la maison, stationnement à l'arrivée.`;
    const schema = [crumbs([['Accueil', `${SITE}/`], ['Déménagement ville à ville', url]]),
      { '@type': 'ItemList', name: 'Trajets de déménagement', itemListElement: TRAJETS.map((t, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/${t.rel}`, name: `Déménagement ${t.a.nom} – ${t.b.nom}` })) }];
    const bloc = (v) => {
      const rs = routesOf(v);
      return `<section class="hub-city" aria-labelledby="hub-${v.slug}">
      <h2 id="hub-${v.slug}">${v.nom}</h2>
      <p><a href="${p}${cityRel(v)}">Déménagement ${v.a}</a>${rs.length ? '' : ' : prix d\'un déménagement dans la ville et stationnement du camion.'}</p>
      ${rs.length ? `<div class="table-wrap"><table class="table--fit">
        <thead><tr><th scope="col">Trajet</th><th scope="col">Distance</th><th scope="col">T2, octobre à mai</th></tr></thead>
        <tbody>${rs.map((t) => { const e = est(t.a, t.b, 't2', 3); return `<tr><td>${routeLink(p, t, v)}</td><td>${num(e.km)}&nbsp;km</td><td>${fourchette(e)}</td></tr>`; }).join('')}</tbody>
      </table></div>` : ''}
    </section>`;
    };
    const main = `<main id="contenu">
<section class="blog-head" data-hero>
  <div class="container container--narrow">
    <nav class="breadcrumb" aria-label="Fil d'Ariane"><a href="index.html">Accueil</a> › <span aria-current="page">Déménagement ville à ville</span></nav>
    <h1>Déménagement ville à ville</h1>
    <p class="article-lead">Les trajets entre les grandes villes françaises, classés par ville. Pour chacun&nbsp;: la distance, les prix du studio à la maison et le stationnement à l'arrivée.</p>
    <p class="hub-jump">${VILLES.map((v) => `<a href="#hub-${v.slug}">${v.nom}</a>`).join(' ')}</p>
  </div>
</section>
<section class="section section--near">
  <div class="container container--narrow prose">
    ${VILLES.map(bloc).join('\n    ')}
    ${sourcePrix(p).replace('href="#estimation" data-goto-form', 'href="#estimation" data-goto-form')}
  </div>
</section>
${h.formBand('Votre trajet n\'est pas dans la liste ?')}
</main>`;
    return { head: pageHead({ rel: HUB, title, desc, schema }), main, hasForm: true };
  }

  return { routePage, cityPage, hubPage, autresVilles, routesOf, routeLink };
}
