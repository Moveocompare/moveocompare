// Les deux e-mails d'une demande de devis : version HTML sobre (lisible en mode sombre) + version texte.
//  1. à Moveocompare (contact@moveocompare.fr) : la demande complète et son origine ;
//  2. au client : le récapitulatif et l'estimation.
import { estimate, autoVolume, euros, num, vol, TARIFS, VOLUMES, type Estimation } from '../tarifs';
import { formatPhone, type Lead } from './validate';
import { SOURCE_LABEL, type Source } from './source';

export const PHONE = '01 89 62 92 42';
export const PHONE_INTL = '+33189629242';
export const CONTACT = 'contact@moveocompare.fr';
const SITE = 'https://moveocompare.fr';

const TYPE_LABEL: Record<string, string> = { studio: 'studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'maison' };
const FL: Record<string, string> = { '0': 'Rez-de-chaussée', '1-2': '1er ou 2e étage', '3-4': '3e ou 4e étage', '5+': '5e étage ou plus' };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const frDate = (v: string) => (v ? v.split('-').reverse().join('/') : '');
const placeName = (p: Lead['dep']) => p.city || p.label.split(',')[0];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function leadVolume(l: Lead): number { return l.volumeManuel != null ? l.volumeManuel : (autoVolume(l.type, l.quantite) as number); }

export function leadEstimate(l: Lead): Estimation {
  const acces = [];
  if (l.type !== 'maison') acces.push({ cote: 'Départ', etage: l.etageDep, ascenseur: l.ascDep });
  acces.push({ cote: 'Arrivée', etage: l.etageArr, ascenseur: l.ascArr });
  return estimate({ dep: l.dep, arr: l.arr, volume: leadVolume(l), type: l.type, acces, mois: parseInt(l.date.split('-')[1], 10), services: l.services });
}
const range = (e: Estimation) => (e.surMesure ? 'Devis sur mesure' : `${euros(e.bas)} – ${euros(e.haut)}`);

/* ── Champs de la demande (mêmes libellés que l'ancien envoi Web3Forms) ── */
export function leadFields(l: Lead, e: Estimation): [string, string][] {
  const asc = (side: 'dep' | 'arr') => {
    const etage = side === 'dep' ? l.etageDep : l.etageArr;
    const needs = !!etage && etage !== '0' && !(side === 'dep' && l.type === 'maison');
    return needs ? ((side === 'dep' ? l.ascDep : l.ascArr) === 'oui' ? 'Oui' : 'Non') : 'Sans objet';
  };
  const coords = (p: Lead['dep']) => (p.lat != null && p.lon != null ? `${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}` : 'non localisée');
  const v = leadVolume(l);
  const alerte = l.volumeManuel != null && v > VOLUMES.maxPlausible[l.type]
    ? `${vol(v)} m³ indiqués pour un ${TYPE_LABEL[l.type]} (habituellement ${VOLUMES.habituel[l.type]} m³) : confusion m² / m³ possible` : 'Aucune';
  const services = l.services.map((s) => TARIFS.services[s]?.libelle || s);
  const dist = e.surMesure ? (e.raison === 'adresse' ? 'non calculée (adresse non localisée)' : 'non calculée') : `${e.km} km (route, estimation)`;
  return [
    ['Prénom', l.prenom], ['Téléphone', formatPhone(l.tel)], ['E-mail', l.email],
    ['Adresse de départ', l.dep.label], ['Code postal de départ', l.dep.cp || 'non renseigné'], ['Ville de départ', l.dep.city || 'non renseignée'], ['Coordonnées de départ', coords(l.dep)],
    ['Adresse d\'arrivée', l.arr.label], ['Code postal d\'arrivée', l.arr.cp || 'non renseigné'], ['Ville d\'arrivée', l.arr.city || 'non renseignée'], ['Coordonnées d\'arrivée', coords(l.arr)],
    ['Distance estimée', dist],
    ['Date souhaitée', frDate(l.date)], ['Flexibilité', { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' }[l.flex]],
    ['Type de logement', TYPE_LABEL[l.type]],
    ['Étage au départ', l.type === 'maison' ? 'Maison' : (FL[l.etageDep] || 'non renseigné')], ['Ascenseur au départ', asc('dep')],
    ['Étage à l\'arrivée', FL[l.etageArr] || 'non renseigné'], ['Ascenseur à l\'arrivée', asc('arr')],
    ['Quantité d\'affaires', { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' }[l.quantite]],
    ['Volume estimé', `${vol(v)} m³ (${l.volumeManuel != null ? (l.volumeSource === 'calculateur' ? 'calculateur de volume, pièce par pièce' : 'saisi par le client') : 'déduit du logement'})`],
    ['Alerte volume', alerte],
    ['Services souhaités', services.length ? services.join(', ') : 'Aucun'],
    ['Moment d\'appel préféré', ({ matin: 'Matin', midi: 'Midi', soir: 'Soir' } as Record<string, string>)[l.moment] || 'Pas de préférence'],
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

/* ── Gabarit commun : une colonne, texte sur fond uni, couleurs inversées en mode sombre ── */
function layout(title: string, inner: string): string {
  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(title)}</title>
<style>
  body { margin: 0; padding: 0; background: #f5f7fa; color: #0b1b3a; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
  .card { background: #ffffff; border: 1px solid #e3e7ee; border-radius: 12px; }
  .muted { color: #4b5668; } .brand { color: #0b1b3a; } .accent { color: #c2410c; }
  td.k { color: #4b5668; } a { color: #1d4ed8; }
  @media (prefers-color-scheme: dark) {
    body, .bg { background: #0f1420 !important; color: #e8ecf3 !important; }
    .card { background: #182033 !important; border-color: #2b3550 !important; }
    .muted, td.k { color: #aab4c5 !important; } .brand { color: #ffffff !important; } .accent { color: #fb923c !important; } a { color: #93b4ff !important; }
  }
</style></head>
<body class="bg"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="bg" style="background:#f5f7fa"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px">
<tr><td style="padding:0 4px 16px"><strong class="brand" style="font-size:20px;letter-spacing:-.01em">Moveocompare</strong></td></tr>
<tr><td class="card" style="padding:28px 24px;background:#ffffff;border:1px solid #e3e7ee;border-radius:12px">${inner}</td></tr>
<tr><td class="muted" style="padding:16px 4px;font-size:13px;line-height:1.5;color:#4b5668">Moveocompare · <a href="${SITE}/">moveocompare.fr</a> · ${PHONE}</td></tr>
</table></td></tr></table></body></html>`;
}
const rows = (fields: [string, string][]) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.45">${fields.map(([k, v]) =>
  `<tr><td class="k" style="padding:6px 12px 6px 0;vertical-align:top;color:#4b5668;width:42%">${esc(k)}</td><td style="padding:6px 0;vertical-align:top">${esc(v)}</td></tr>`).join('')}</table>`;
const textRows = (fields: [string, string][]) => fields.map(([k, v]) => `${k} : ${v}`).join('\n');

export interface Mail { to: string; subject: string; html: string; text: string; replyTo: string }

export function internalEmail(l: Lead, e: Estimation, source: Source): Mail {
  const subject = `Nouvelle demande de devis : ${l.dep.city || l.dep.label} → ${l.arr.city || l.arr.label} (${TYPE_LABEL[l.type]})`;
  const fields = leadFields(l, e), origin = originFields(l, source);
  const html = layout(subject, `<h1 style="margin:0 0 4px;font-size:20px;line-height:1.3">${esc(subject)}</h1>
<p class="muted" style="margin:0 0 20px;color:#4b5668">Origine : <strong>${esc(SOURCE_LABEL[source])}</strong> · Estimation : <strong>${esc(range(e))}</strong></p>
<h2 style="margin:0 0 8px;font-size:16px">La demande</h2>${rows(fields)}
<h2 style="margin:24px 0 8px;font-size:16px">Origine du contact</h2>${rows(origin)}`);
  const text = `${subject}\n\nLA DEMANDE\n${textRows(fields)}\n\nORIGINE DU CONTACT\n${textRows(origin)}\n`;
  return { to: CONTACT, subject, html, text, replyTo: l.email };
}

export function clientEmail(l: Lead, e: Estimation): Mail {
  const subject = 'Votre demande de devis de déménagement est bien reçue';
  const trajet = `${placeName(l.dep)} → ${placeName(l.arr)}`;
  const recap: [string, string][] = [
    ['Trajet', trajet], ['Date souhaitée', frDate(l.date) + ({ fixe: '', semaine: ' (± 1 semaine)', mois: ' (± 1 mois)' }[l.flex])],
    ['Logement', cap(TYPE_LABEL[l.type])], ['Volume estimé', `environ ${vol(leadVolume(l))} m³`],
    ['Départ', l.type === 'maison' ? 'Maison' : `${FL[l.etageDep]}${l.ascDep ? (l.ascDep === 'oui' ? ', avec ascenseur' : ', sans ascenseur') : ''}`],
    ['Arrivée', `${FL[l.etageArr]}${l.ascArr ? (l.ascArr === 'oui' ? ', avec ascenseur' : ', sans ascenseur') : ''}`],
  ];
  if (l.services.length) recap.push(['Services', l.services.map((s) => TARIFS.services[s]?.libelle || s).join(', ')]);
  const estLine = e.surMesure
    ? 'Votre trajet demande un devis sur mesure : les déménageurs vous feront une proposition adaptée.'
    : `Prix habituel pour ce déménagement : ${range(e)} (${e.court ? 'trajet court' : `${num(e.km)} km`}). Estimation indicative : le devis définitif dépend du déménageur.`;
  const html = layout(subject, `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Merci ${esc(l.prenom)}, votre demande est bien reçue.</h1>
<p style="margin:0 0 20px;font-size:16px;line-height:1.55">Les déménageurs qui couvrent votre trajet vont vous rappeler pour préciser votre devis. Vous n'avez rien d'autre à faire.</p>
${e.surMesure ? '' : `<p style="margin:0 0 4px;font-size:14px" class="muted">Prix habituel pour votre déménagement</p><p class="accent" style="margin:0 0 6px;font-size:26px;font-weight:700;color:#c2410c">${esc(range(e))}</p>`}
<p class="muted" style="margin:0 0 24px;font-size:14px;line-height:1.5;color:#4b5668">${esc(e.surMesure ? estLine : 'Estimation indicative : le devis définitif dépend du déménageur.')}</p>
<h2 style="margin:0 0 8px;font-size:16px">Votre demande</h2>${rows(recap)}
<p style="margin:24px 0 0;font-size:15px;line-height:1.55">Une question ? Appelez-nous au <a href="tel:${PHONE_INTL}">${PHONE}</a> ou répondez simplement à cet e-mail.</p>`);
  const text = `Merci ${l.prenom}, votre demande est bien reçue.

Les déménageurs qui couvrent votre trajet vont vous rappeler pour préciser votre devis. Vous n'avez rien d'autre à faire.

${estLine}

VOTRE DEMANDE
${textRows(recap)}

Une question ? Appelez-nous au ${PHONE} ou répondez simplement à cet e-mail.

Moveocompare · ${SITE}/
`;
  return { to: l.email, subject, html, text, replyTo: CONTACT };
}
