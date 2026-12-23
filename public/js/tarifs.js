/* Moveocompare — moteur d'estimation. Fichier généré depuis lib/tarifs.ts : ne pas modifier ici. */
"use strict";
(() => {
  // lib/tarifs.ts
  var TARIFS = {
    forfaitDossier: 150,
    // € : déplacement de l'équipe, matériel, couvertures
    mainOeuvreParM3: 35,
    // € par m³ : chargement + déchargement
    coutKmBase: 0.9,
    // € par km de route : camion
    coutKmParM3: 0.025,
    // € par km et par m³ : camion plus grand, carburant
    coefRoutier: 1.25,
    // distance route ≈ distance à vol d'oiseau × 1,25
    courteDistanceKm: 15,
    // en dessous (ou même commune) : trajet intra-ville
    forfaitCourteDistance: 60,
    // € : remplace le coût kilométrique pour un trajet court
    longueDistance: { seuilKm: 600, supplement: 250 },
    // € : nuit de l'équipe
    etageSansAscenseurParM3: 3,
    // € par m³ et par étage, sans ascenseur (au départ et à l'arrivée)
    // Étage retenu pour chaque tranche du formulaire (milieu de la tranche ; 5 pour « 5 et plus »)
    etages: { "0": 0, "1-2": 1.5, "3-4": 3.5, "5+": 5 },
    etagesLibelles: { "0": "rez-de-chauss\xE9e", "1-2": "1er ou 2e \xE9tage", "3-4": "3e ou 4e \xE9tage", "5+": "5e \xE9tage ou plus" },
    hauteSaison: { mois: [6, 7, 8, 9], coef: 1.15 },
    // juin à septembre : +15 %
    services: {
      emballage: { fixe: 0, parM3: 12, libelle: "Emballage des cartons" },
      montage: { fixe: 120, parM3: 3, libelle: "D\xE9montage et remontage" },
      gardeMeuble: { fixe: 150, parM3: 20, libelle: "Garde-meuble (1er mois)" }
    },
    prixMinimum: 290,
    // € : en dessous, aucun déménageur ne se déplace
    fourchette: { bas: 0.85, haut: 1.2 },
    // fourchette affichée autour du calcul
    arrondi: 10,
    // arrondi à 10 €
    corseSurMesure: true
    // traversée maritime : pas d'estimation automatique
  };
  var VOLUMES = {
    logement: { studio: 10, t2: 20, t3: 30, t4: 45, maison: 60 },
    quantite: { peu: 0.75, normal: 1, beaucoup: 1.3 },
    // Au-delà, on soupçonne une confusion entre m² (surface) et m³ (volume)
    maxPlausible: { studio: 20, t2: 35, t3: 50, t4: 75, maison: 130 },
    habituel: { studio: "6 \xE0 15", t2: "15 \xE0 30", t3: "25 \xE0 45", t4: "40 \xE0 65", maison: "50 \xE0 100" },
    // Calculateur : tranches qui se suivent sans trou ni chevauchement (volumes arrondis à 0,5 m³).
    // Sous « petit » : petit volume ; puis studio jusqu'à 15 exclu, T2 jusqu'à 25 exclu, etc.
    petit: 6,
    bornes: { studio: 15, t2: 25, t3: 40, t4: 55 }
  };
  function haversine(a, b) {
    const R = 6371;
    const rad = (d) => d * Math.PI / 180;
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function hasCoords(p) {
    return !!p && typeof p.lat === "number" && typeof p.lon === "number" && !isNaN(p.lat) && !isNaN(p.lon);
  }
  function zone(p) {
    const cp = p.cp || "";
    if (/^9[78]/.test(cp)) return "outremer";
    if (/^20/.test(cp) || !cp && p.lon > 8.4 && p.lat < 43.1) return "corse";
    if (p.lat < 41.2 || p.lat > 51.2 || p.lon < -5.3 || p.lon > 9.7) return "outremer";
    return "metro";
  }
  function roadKm(a, b) {
    return Math.round(haversine(a, b) * TARIFS.coefRoutier);
  }
  function typeFromVolume(v) {
    const order = ["studio", "t2", "t3", "t4"], B = VOLUMES.bornes, r = Math.round(v * 2) / 2;
    for (const t of order) if (r < B[t]) return t;
    return "maison";
  }
  function autoVolume(type, quantite) {
    if (!type || !VOLUMES.logement[type]) return null;
    return Math.round(VOLUMES.logement[type] * (VOLUMES.quantite[quantite || "normal"] || 1));
  }
  function num(n) {
    return Math.round(n).toLocaleString("fr-FR").replace(/[  \s]/g, "\xA0");
  }
  var round = (n) => Math.round(n / TARIFS.arrondi) * TARIFS.arrondi;
  function half(v) {
    return Math.round(v * 2) / 2;
  }
  function vol(v) {
    return String(half(v)).replace(".", ",");
  }
  function euros(n) {
    return num(n) + "\xA0\u20AC";
  }
  function estimate(p) {
    const d = p.dep, a = p.arr, v = p.volume;
    if (!hasCoords(d) || !hasCoords(a)) return { surMesure: true, raison: "adresse" };
    const zd = zone(d), za = zone(a);
    if (zd === "outremer" || za === "outremer") return { surMesure: true, raison: "hors-metropole" };
    if (TARIFS.corseSurMesure && zd === "corse" !== (za === "corse")) return { surMesure: true, raison: "corse" };
    if (!v) return { surMesure: true, raison: "volume" };
    const km = roadKm(d, a);
    const court = km < TARIFS.courteDistanceKm || !!d.citycode && d.citycode === a.citycode;
    const detail = [];
    const forfait = TARIFS.forfaitDossier;
    const mo = v * TARIFS.mainOeuvreParM3;
    let transport = court ? TARIFS.forfaitCourteDistance : km * (TARIFS.coutKmBase + TARIFS.coutKmParM3 * v);
    if (km >= TARIFS.longueDistance.seuilKm) transport += TARIFS.longueDistance.supplement;
    detail.push({ cle: "distance", libelle: court ? "Trajet court (moins de " + TARIFS.courteDistanceKm + " km)" : "Transport sur environ " + num(km) + " km" + (km >= TARIFS.longueDistance.seuilKm ? ", nuit de l'\xE9quipe comprise" : ""), montant: transport });
    detail.push({ cle: "volume", libelle: "Chargement et d\xE9chargement de " + vol(v) + " m\xB3", montant: mo });
    detail.push({ cle: "forfait", libelle: "D\xE9placement de l'\xE9quipe et mat\xE9riel", montant: forfait });
    let total = forfait + mo + transport;
    const acces = p.acces || [{ cote: "", etage: p.type === "maison" ? 0 : parseInt(String(p.etage), 10) || 0, ascenseur: p.ascenseur }];
    acces.forEach((x) => {
      const n = typeof x.etage === "number" ? x.etage : TARIFS.etages[x.etage] || 0;
      if (!n) return;
      let lib = typeof x.etage === "number" ? n + (n === 1 ? "er" : "e") + " \xE9tage" : TARIFS.etagesLibelles[x.etage];
      lib = (x.cote ? x.cote + " : " : "") + lib + (x.ascenseur === "non" ? " sans ascenseur" : " avec ascenseur");
      const et = x.ascenseur === "non" ? n * v * TARIFS.etageSansAscenseurParM3 : 0;
      total += et;
      detail.push({ cle: "etage", libelle: lib.charAt(0).toUpperCase() + lib.slice(1), montant: et });
    });
    (p.services || []).forEach((s) => {
      const t = TARIFS.services[s];
      if (!t) return;
      const m = t.fixe + t.parM3 * v;
      total += m;
      detail.push({ cle: "service", libelle: t.libelle, montant: m });
    });
    if (p.mois && TARIFS.hauteSaison.mois.indexOf(p.mois) !== -1) {
      const s = total * (TARIFS.hauteSaison.coef - 1);
      total += s;
      detail.push({ cle: "saison", libelle: "Haute saison (juin \xE0 septembre) : +" + Math.round((TARIFS.hauteSaison.coef - 1) * 100) + " %", montant: s });
    } else {
      detail.push({ cle: "saison", libelle: p.mois ? "Hors haute saison" : "Date non pr\xE9cis\xE9e : tarif hors haute saison", montant: 0 });
    }
    if (total < TARIFS.prixMinimum) {
      detail.push({ cle: "minimum", libelle: "Minimum de facturation d'un d\xE9m\xE9nageur", montant: TARIFS.prixMinimum - total });
      total = TARIFS.prixMinimum;
    }
    return {
      surMesure: false,
      km,
      court,
      volume: v,
      total,
      bas: round(total * TARIFS.fourchette.bas),
      haut: round(total * TARIFS.fourchette.haut),
      detail
    };
  }
  var MC_PRICING = {
    TARIFS,
    VOLUMES,
    estimate,
    autoVolume,
    typeFromVolume,
    roadKm,
    hasCoords,
    zone,
    num,
    half,
    vol,
    euros
  };

  // lib/tarifs-browser.ts
  window.MC_PRICING = MC_PRICING;
})();
