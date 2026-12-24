// Les deux e-mails d'une demande de devis, construits avec les composants partagés (lib/email/components.ts).
//  1. au client : confirmation, estimation, ce qui va se passer, récapitulatif (réponse vers contact@) ;
//  2. à Moveocompare : la demande complète, son origine, et un texte à copier pour le déménageur (réponse vers le client).
// Chaque e-mail a une version HTML et une version texte brut.
import { estimate, autoVolume, euros, num, vol, TARIFS, VOLUMES, type Estimation } from '../tarifs';
import { formatPhone, type Lead } from './validate';
import { SOURCE_LABEL, type Source } from './source';
import {
  SITE, PHONE, PHONE_INTL, CONTACT, esc, telHref, layout, row, h1, h2, p, small, link, button,
  priceBlock, summaryTable, callout, steps, copyBlock, textTitle, textRows, textFooter, C, FONT, frenchText,
} from '../email/components';

export { PHONE, PHONE_INTL, CONTACT };

const TYPE_LABEL: Record<string, string> = { studio: 'studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'maison' };
const FL: Record<string, string> = { '0': 'Rez-de-chaussée', '1-2': '1er ou 2e étage', '3-4': '3e ou 4e étage', '5+': '5e étage ou plus' };
const FLEX: Record<string, string> = { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' };
const MOMENT: Record<string, string> = { matin: 'Matin', midi: 'Midi', soir: 'Soir' };
const MOMENT_PHRASE: Record<string, string> = { matin: 'le matin', midi: 'le midi', soir: 'le soir' };
const SOURCE_SHORT: Record<Source, string> = { google_ads: 'Google Ads', seo: 'SEO', ia: 'IA', direct: 'Direct', autre: 'Autre site' };
const frDate = (v: string) => (v ? v.split('-').reverse().join('/') : '');
const placeName = (pl: Lead['dep']) => pl.city || pl.label.split(',')[0];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nb = (s: string) => s.replace(/ /g, ' '); // montants insécables : « 1 240 € »

export function leadVolume(l: Lead): number { return l.volumeManuel != null ? l.volumeManuel : (autoVolume(l.type, l.quantite) as number); }

export function leadEstimate(l: Lead): Estimation {
  const acces = [];
  if (l.type !== 'maison') acces.push({ cote: 'Départ', etage: l.etageDep, ascenseur: l.ascDep });
  acces.push({ cote: 'Arrivée', etage: l.etageArr, ascenseur: l.ascArr });
  return estimate({ dep: l.dep, arr: l.arr, volume: leadVolume(l), type: l.type, acces, mois: parseInt(l.date.split('-')[1], 10), services: l.services });
}
const range = (e: Estimation) => (e.surMesure ? 'Devis sur mesure' : `${euros(e.bas)} – ${euros(e.haut)}`);
/** Hors zone : outre-mer, ou trajet entre la Corse et le continent (prix au cas par cas). */
export const horsZone = (e: Estimation) => e.surMesure && (e.raison === 'hors-metropole' || e.raison === 'corse');

const accesText = (l: Lead, side: 'dep' | 'arr') => {
  if (side === 'dep' && l.type === 'maison') return 'Maison';
  const etage = side === 'dep' ? l.etageDep : l.etageArr, asc = side === 'dep' ? l.ascDep : l.ascArr;
  return `${FL[etage] || 'non renseigné'}${asc ? (asc === 'oui' ? ', avec ascenseur' : ', sans ascenseur') : ''}`;
};
const servicesText = (l: Lead) => (l.services.length ? l.services.map((s) => TARIFS.services[s]?.libelle || s).join(', ') : 'Aucun');

/* ── Champs de la demande (mêmes libellés que l'ancien envoi Web3Forms) ── */
export function leadFields(l: Lead, e: Estimation): [string, string][] {
  const asc = (side: 'dep' | 'arr') => {
    const etage = side === 'dep' ? l.etageDep : l.etageArr;
    const needs = !!etage && etage !== '0' && !(side === 'dep' && l.type === 'maison');
    return needs ? ((side === 'dep' ? l.ascDep : l.ascArr) === 'oui' ? 'Oui' : 'Non') : 'Sans objet';
  };
  const coords = (pl: Lead['dep']) => (pl.lat != null && pl.lon != null ? `${pl.lat.toFixed(5)}, ${pl.lon.toFixed(5)}` : 'non localisée');
  const v = leadVolume(l);
  const alerte = l.volumeManuel != null && v > VOLUMES.maxPlausible[l.type]
    ? `${vol(v)} m³ indiqués pour un ${TYPE_LABEL[l.type]} (habituellement ${VOLUMES.habituel[l.type]} m³) : confusion m² / m³ possible` : 'Aucune';
  const dist = e.surMesure ? (e.raison === 'adresse' ? 'non calculée (adresse non localisée)' : 'non calculée') : `${e.km} km (route, estimation)`;
  return [
    ['Prénom', l.prenom], ['Téléphone', formatPhone(l.tel)], ['E-mail', l.email],
    ['Adresse de départ', l.dep.label], ['Code postal de départ', l.dep.cp || 'non renseigné'], ['Ville de départ', l.dep.city || 'non renseignée'], ['Coordonnées de départ', coords(l.dep)],
    ['Adresse d\'arrivée', l.arr.label], ['Code postal d\'arrivée', l.arr.cp || 'non renseigné'], ['Ville d\'arrivée', l.arr.city || 'non renseignée'], ['Coordonnées d\'arrivée', coords(l.arr)],
    ['Distance estimée', dist],
    ['Date souhaitée', frDate(l.date)], ['Flexibilité', FLEX[l.flex]],
    ['Type de logement', TYPE_LABEL[l.type]],
    ['Étage au départ', l.type === 'maison' ? 'Maison' : (FL[l.etageDep] || 'non renseigné')], ['Ascenseur au départ', asc('dep')],
    ['Étage à l\'arrivée', FL[l.etageArr] || 'non renseigné'], ['Ascenseur à l\'arrivée', asc('arr')],
    ['Quantité d\'affaires', { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' }[l.quantite]],
    ['Volume estimé', `${vol(v)} m³ (${l.volumeManuel != null ? (l.volumeSource === 'calculateur' ? 'calculateur de volume, pièce par pièce' : 'saisi par le client') : 'déduit du logement'})`],
    ['Alerte volume', alerte],
    ['Services souhaités', servicesText(l)],
    ['Moment d\'appel préféré', MOMENT[l.moment] || 'Pas de préférence'],
    ['Estimation (calcul serveur)', range(e)],
    ['Estimation affichée au client', l.estimationAffichee || '—'],
    ['Consentement transmission aux déménageurs', `Oui (${new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })})`],
    ['Page d\'envoi', l.page || '—'],
  ];
}

export function originFields(l: Lead, source: Source): [string, string][] {
  const a = l.attribution;
  return [
    ['Source calculée', `${source} (${SOURCE_LABEL[source]})`],
    ['Page d\'arrivée sur le site', a.landing || '—'], ['Site référent', a.referrer || '—'], ['GCLID', a.gclid || '—'],
    ['Source (utm_source)', a.utm_source || '—'], ['Support (utm_medium)', a.utm_medium || '—'], ['Campagne (utm_campaign)', a.utm_campaign || '—'],
    ['Mot-clé (utm_term)', a.utm_term || '—'], ['Contenu (utm_content)', a.utm_content || '—'],
  ];
}

/** Texte propre pour le déménageur : la demande, sans l'origine du contact ni notre estimation. */
export function moverText(l: Lead): string {
  const lines = [
    'Demande de devis de déménagement',
    `Client : ${l.prenom} · ${formatPhone(l.tel)} · ${l.email}`,
    ...(l.moment ? [`À appeler de préférence : ${MOMENT_PHRASE[l.moment]}`] : []),
    '',
    `Départ : ${l.dep.label}`,
    `Accès au départ : ${accesText(l, 'dep')}`,
    `Arrivée : ${l.arr.label}`,
    `Accès à l'arrivée : ${accesText(l, 'arr')}`,
    '',
    `Date souhaitée : ${frDate(l.date)} (${FLEX[l.flex].toLowerCase()})`,
    `Logement : ${cap(TYPE_LABEL[l.type])}, environ ${vol(leadVolume(l))} m³${l.volumeSource === 'calculateur' ? ' (calculé pièce par pièce)' : ''}`,
    `Services souhaités : ${servicesText(l)}`,
  ];
  return lines.join('\n');
}

export interface Mail { to: string; subject: string; html: string; text: string; replyTo: string; headers?: Record<string, string> }
/** assets : racine des images (aperçus locaux) ; par défaut le site en ligne. */
export interface MailOptions { assets?: string }

const REASON_CLIENT = 'Vous recevez cet e-mail suite à votre demande de devis sur moveocompare.fr.';
const REASON_INTERNAL = 'E-mail interne : nouvelle demande de devis reçue sur moveocompare.fr.';
const label = (t: string) => small(esc(t), 'font-weight:600;text-transform:uppercase;letter-spacing:.06em;font-size:12px');

/* ───────────────────────── E-mail interne ───────────────────────── */

export function internalEmail(l: Lead, e: Estimation, source: Source, o: MailOptions = {}): Mail {
  const trajet = `${placeName(l.dep)} → ${placeName(l.arr)}`;
  const hz = horsZone(e);
  const subject = `${hz ? 'HORS ZONE · ' : ''}Nouvelle demande · ${trajet} · ${cap(TYPE_LABEL[l.type])} · ${frDate(l.date)} · ${SOURCE_SHORT[source]}`;
  const fields = leadFields(l, e), origin = originFields(l, source), mover = moverText(l);
  const tel = formatPhone(l.tel);
  const hzWhy = e.surMesure && e.raison === 'corse' ? 'trajet entre la Corse et le continent' : 'trajet hors de la métropole';
  const body = [
    hz ? row(callout(`<strong>HORS ZONE</strong> : ${hzWhy}. Prix au cas par cas.`), '20px 40px 0') : '',
    row(`${label('Nouvelle demande de devis')}
<div style="height:6px;line-height:6px;font-size:0">&nbsp;</div>${h1(esc(l.prenom))}
<p style="margin:10px 0 0;font-family:${FONT};font-size:30px;line-height:36px;font-weight:800"><a class="em-a em-big" href="${telHref(l.tel)}" style="color:${C.blueDark};text-decoration:none">${esc(tel)}</a></p>
${p(link(`mailto:${l.email}`, esc(l.email)), 'margin-top:6px')}
${p(`Moment d'appel préféré : <strong class="em-h" style="color:${C.navy}">${esc(MOMENT[l.moment] || 'pas de préférence')}</strong>`, 'margin-top:4px')}`, '20px 40px 20px'),
    row(button(telHref(l.tel), `Appeler ${l.prenom}`, 260)),
    row(priceBlock({ label: 'La demande', amount: esc(trajet), context: `${cap(TYPE_LABEL[l.type])} · ${frDate(l.date)} (${FLEX[l.flex].toLowerCase()}) · environ ${vol(leadVolume(l))} m³`, note: `Estimation : ${range(e)} · Origine : ${SOURCE_LABEL[source]}` })),
    row(h2('La demande complète') + summaryTable(fields.map(([k, v]) => [k, esc(v)]))),
    row(h2('Origine du contact') + summaryTable(origin.map(([k, v]) => [k, esc(v)]))),
    row(h2('À copier pour le déménageur') + small('La demande seule, sans son origine ni notre estimation.', 'margin:-6px 0 10px') + copyBlock(mover)),
  ].join('\n');
  const html = layout({ title: subject, preheader: `${tel} · ${trajet} · ${cap(TYPE_LABEL[l.type])} · ${frDate(l.date)}`, body, reason: REASON_INTERNAL, assets: o.assets });
  const text = `${subject}

${hz ? `HORS ZONE : ${hzWhy}. Prix au cas par cas.\n\n` : ''}${l.prenom}
Téléphone : ${tel}
E-mail : ${l.email}
Moment d'appel : ${MOMENT[l.moment] || 'pas de préférence'}

${textTitle('La demande')}
${textRows(fields)}

${textTitle('Origine du contact')}
${textRows(origin)}

${textTitle('À copier pour le déménageur')}
${mover}

${textFooter(REASON_INTERNAL)}
`;
  return { to: CONTACT, subject: frenchText(subject), html, text: frenchText(text), replyTo: l.email };
}

/* ───────────────────────── E-mail au client ───────────────────────── */

export function clientEmail(l: Lead, e: Estimation, o: MailOptions = {}): Mail {
  const trajet = `${placeName(l.dep)} → ${placeName(l.arr)}`;
  const subject = e.surMesure ? `${trajet} : votre demande de devis est bien reçue` : `${trajet} : votre estimation, ${euros(e.bas)} à ${euros(e.haut)}`;
  const preheader = 'Les déménageurs de votre trajet vous appellent en général sous 24 h. Voici comment ça se passe.';
  const v = leadVolume(l);
  const contexte = `${trajet} · ${cap(TYPE_LABEL[l.type])}, environ ${vol(v)} m³`;
  const NOTE = 'Estimation indicative : le devis définitif dépend du déménageur.';
  const surMesureNote = !e.surMesure ? '' : e.raison === 'adresse'
    ? 'Une adresse n\'a pas pu être localisée : les déménageurs établiront le prix avec vous.'
    : e.raison === 'volume' ? 'Le volume sera précisé avec les déménageurs, qui établiront le prix avec vous.'
      : 'Pour ce trajet, le prix s\'établit au cas par cas avec les déménageurs.';
  const creneau = l.moment ? ` Créneau préféré : ${MOMENT_PHRASE[l.moment]}.` : '';
  const stepsList = [
    { when: 'Aujourd\'hui', text: 'Votre demande part chez les déménageurs qui couvrent votre trajet (jusqu\'à 5).' },
    { when: 'En général sous 24 h', text: `Ils vous appellent pour préciser le volume et les accès.${creneau}` },
    { when: 'Ensuite', text: 'Vous recevez leurs devis écrits et vous choisissez librement, sans obligation.' },
  ];
  const recap: [string, string][] = [
    ['Départ', l.dep.label], ['Arrivée', l.arr.label],
    ['Date souhaitée', frDate(l.date) + ({ fixe: '', semaine: ' (± 1 semaine)', mois: ' (± 1 mois)' }[l.flex])],
    ['Logement', cap(TYPE_LABEL[l.type])], ['Volume estimé', `environ ${vol(v)} m³`],
    ['Accès au départ', accesText(l, 'dep')], ['Accès à l\'arrivée', accesText(l, 'arr')],
    ['Services', servicesText(l)],
    ['Votre téléphone', formatPhone(l.tel)],
    ['Créneau d\'appel', MOMENT[l.moment] || 'Pas de préférence'],
  ];
  const IMPORTANT = 'Important : les déménageurs vous appellent depuis leur propre numéro. Pensez à répondre aux numéros inconnus ces prochains jours.';
  const checklist = `${SITE}/outils/checklist-demenagement.html`, volume = `${SITE}/outils/calcul-volume-demenagement.html`;
  const amount = e.surMesure ? 'Devis sur mesure'
    : `${euros(e.bas)} à ${euros(e.haut)}`;
  const body = [
    row(h1(`Merci ${esc(l.prenom)}, c'est bien reçu.`), '20px 40px 20px'),
    row(priceBlock({ label: 'Votre estimation', amount, context: `${contexte}${e.surMesure || e.court ? '' : ` · ${num(e.km)} km`}`, note: e.surMesure ? surMesureNote : NOTE })),
    row(h2('Ce qui va se passer') + steps(stepsList), '8px 40px 24px'),
    row(callout('<strong>Important</strong> : les déménageurs vous appellent depuis leur propre numéro. <strong>Pensez à répondre aux numéros inconnus</strong> ces prochains jours.')),
    row(h2('Votre demande') + summaryTable(recap.map(([k, val]) => [k, esc(val)]))),
    row(h2('Préparez votre déménagement') + p('Deux outils pour avancer en attendant les appels.', 'margin-bottom:16px') + button(checklist, 'Ouvrir la checklist', 280)
      + p(link(volume, 'Calculer mon volume pièce par pièce'), 'margin-top:14px')),
    row(p(`Une question ? Appelez-nous au ${link(telHref(PHONE), PHONE, 'font-weight:700;white-space:nowrap')}.`), '0 40px 8px'),
  ].join('\n');
  const html = layout({ title: subject, preheader, body, reason: REASON_CLIENT, assets: o.assets });
  const estText = e.surMesure
    ? `Votre estimation : devis sur mesure (${contexte}).\n${surMesureNote}`
    : `Votre estimation : ${euros(e.bas)} à ${euros(e.haut)}\n${contexte}${e.court ? '' : ` · ${num(e.km)} km`}\n${NOTE}`;
  const text = `Merci ${l.prenom}, c'est bien reçu.

${estText}

${textTitle('Ce qui va se passer')}
${stepsList.map((s, i) => `${i + 1}. ${s.when} : ${s.text}`).join('\n')}

${IMPORTANT}

${textTitle('Votre demande')}
${textRows(recap)}

${textTitle('Préparez votre déménagement')}
Checklist : ${checklist}
Calculateur de volume : ${volume}

Une question ? Appelez-nous au ${PHONE}.

${textFooter(REASON_CLIENT)}
`;
  return { to: l.email, subject: frenchText(subject), html, text: frenchText(text), replyTo: CONTACT };
}
