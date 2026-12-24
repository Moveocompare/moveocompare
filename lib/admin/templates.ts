// Modèles d'e-mails du back-office. Tous reprennent la base commune (logo, couleurs, pied de page légal) :
// lib/email/components.ts. Chaque modèle renvoie { to, subject, html, text, replyTo }.
import { layout, row, h1, h2, p, small, button, summaryTable, callout, copyBlock, divider, esc, textTitle, textRows, textFooter, link, PHONE, CONTACT } from '../email/components';
import type { Mail } from '../lead/emails';
import { LOGEMENT_LABEL, FLEX_LABEL, MOMENT_LABEL, ETAGE_LABEL, OPTIONS, DOCS, DOC_TYPES, frDate, formatPhone, siteUrl, showDepts } from './model';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
const REPLY = CONTACT;
const R_CLIENT = 'Vous recevez cet e-mail suite à votre demande de devis sur moveocompare.fr.';
const R_PARTNER = 'Vous recevez cet e-mail en tant que déménageur partenaire de Moveocompare.';
const R_CANDIDAT = 'Vous recevez cet e-mail suite à votre candidature de partenaire sur moveocompare.fr.';
const R_ADMIN = 'E-mail interne du back-office Moveocompare.';

const mail = (to: string, subject: string, preheader: string, body: string, text: string, reason: string, headers?: Record<string, string>): Mail => ({
  to, subject, replyTo: REPLY, headers,
  html: layout({ title: subject, preheader, body, reason }),
  text: `${text}\n\n${textFooter(reason)}`,
});
const trajet = (l: Row) => `${l.dep_ville || (l.dep_label || '').split(',')[0]} → ${l.arr_ville || (l.arr_label || '').split(',')[0]}`;
const acces = (l: Row, side: 'dep' | 'arr') => {
  if (side === 'dep' && l.logement === 'maison') return 'Maison';
  const e = l[`etage_${side}`], a = l[`asc_${side}`];
  return `${ETAGE_LABEL[e] || 'non renseigné'}${a ? (a === 'oui' ? ', avec ascenseur' : ', sans ascenseur') : ''}`;
};
const vol = (v: unknown) => (v == null ? '' : String(Math.round(Number(v) * 10) / 10).replace('.', ','));
const optionsText = (l: Row) => ((l.options || []).length ? (l.options as string[]).map((o) => OPTIONS[o] || o).join(', ') : 'Aucun');

/** La demande, telle que transmise à un déménageur (sans l'origine du contact ni notre estimation). */
export function demandeRows(l: Row): [string, string][] {
  return [
    ['Client', `${l.prenom} · ${formatPhone(l.telephone)} · ${l.email}`],
    ...(l.moment_appel ? [['À appeler', MOMENT_LABEL[l.moment_appel] || l.moment_appel] as [string, string]] : []),
    ['Départ', l.dep_label || ''], ['Accès au départ', acces(l, 'dep')],
    ['Arrivée', l.arr_label || ''], ['Accès à l\'arrivée', acces(l, 'arr')],
    ['Date souhaitée', `${frDate(l.date_demenagement)}${l.flexibilite ? ` (${(FLEX_LABEL[l.flexibilite] || '').toLowerCase()})` : ''}`],
    ['Logement', `${LOGEMENT_LABEL[l.logement] || l.logement || ''}, environ ${vol(l.volume)} m³`],
    ['Services souhaités', optionsText(l)],
  ];
}
export const demandeText = (l: Row) => ['Demande de devis de déménagement (Moveocompare)', ...demandeRows(l).map(([k, v]) => `${k} : ${v}`)].join('\n');
const table = (rows: [string, string][]) => summaryTable(rows.map(([k, v]) => [k, esc(v)]));

/* ── Leads ─────────────────────────────────────────────────────────── */

/** Mise en relation : la demande au partenaire, avec le rappel des conditions de commission. */
export function miseEnRelation(l: Row, partner: Row, conditions: string): Mail {
  const s = `Nouvelle demande : ${trajet(l)}, ${frDate(l.date_demenagement)}`;
  const body = row(h1(esc('Une nouvelle demande pour vous')), '8px 40px 12px')
    + row(p(`Bonjour${partner.contact_nom ? ' ' + esc(partner.contact_nom) : ''}, voici une demande de devis qui correspond à votre zone. Le client attend votre appel.`))
    + row(table(demandeRows(l)))
    + row(callout(`<strong>Conditions de la mise en relation.</strong> ${esc(conditions)}`))
    + row(small(`Une question sur cette demande : ${PHONE} · ${CONTACT}`));
  const text = `${textTitle('Une nouvelle demande pour vous')}\n${demandeText(l)}\n\nConditions : ${conditions}`;
  return mail(partner.email, s, `${trajet(l)} : le client attend votre appel.`, body, text, R_PARTNER);
}

/** Informer le client : les déménageurs retenus et leur numéro d'inscription au registre. */
export function informerClient(l: Row, partners: Row[]): Mail {
  const s = 'Les déménageurs qui vont vous contacter';
  const rows: [string, string][] = partners.map((x) => [x.nom_commercial || x.raison_sociale, `${x.telephone ? formatPhone(x.telephone) + ' · ' : ''}Inscription au registre des transporteurs : ${x.registre_numero || 'en cours de vérification'}`]);
  const body = row(h1(esc(`${l.prenom}, voici vos déménageurs`)), '8px 40px 12px')
    + row(p(`Pour votre déménagement ${esc(trajet(l))}, nous avons transmis votre demande à ${partners.length > 1 ? `ces ${partners.length} déménageurs` : 'ce déménageur'}. Ils vont vous appeler pour préciser le volume et les accès, puis vous envoyer un devis écrit.`))
    + row(table(rows))
    + row(callout('Comparez les devis sur la même base (volume, services, date, prix TTC). Vous restez libre de ne rien signer.'))
    + row(small(`Une question : ${PHONE} · ${CONTACT}`));
  const text = `${textTitle(`${l.prenom}, voici vos déménageurs`)}\n${textRows(rows)}`;
  return mail(l.email, s, 'Ils vont vous appeler pour préparer votre devis.', body, text, R_CLIENT);
}

/* ── Relances ──────────────────────────────────────────────────────── */
const answer = (l: Row, q: string, r: string) => `${siteUrl()}/relance?t=${l.token}&q=${q}&r=${encodeURIComponent(r)}`;
const unsub = (l: Row) => `${siteUrl()}/desinscription?t=${l.token}`;
const unsubLine = (l: Row) => small(`Vous ne souhaitez plus recevoir ces messages ? ${link(unsub(l), 'Se désinscrire')}.`);
const unsubHeaders = (l: Row) => ({ 'List-Unsubscribe': `<${unsub(l)}>` });
const choice = (href: string, label: string) => `<a href="${esc(href)}" style="display:inline-block;margin:0 8px 8px 0;padding:12px 20px;border:1.5px solid #c9d2e0;border-radius:12px;color:#0b1b3a;font-weight:700;text-decoration:none;font-family:Inter,Arial,sans-serif">${esc(label)}</a>`;

export function relanceContact(l: Row): Mail {
  const s = 'Les déménageurs vous ont-ils contacté ?';
  const body = row(h1(esc(`${l.prenom}, les déménageurs vous ont-ils appelé ?`)), '8px 40px 12px')
    + row(p(`Nous avons transmis votre demande ${esc(trajet(l))} il y a deux jours. Dites-nous en un clic où vous en êtes.`))
    + row(choice(answer(l, 'contact_j2', 'oui'), 'Oui') + choice(answer(l, 'contact_j2', 'pas_encore'), 'Pas encore'))
    + row(small('Si personne ne vous a appelé, nous relançons les déménageurs pour vous.'))
    + row(unsubLine(l));
  const text = `${s}\nOui : ${answer(l, 'contact_j2', 'oui')}\nPas encore : ${answer(l, 'contact_j2', 'pas_encore')}\n\nSe désinscrire : ${unsub(l)}`;
  return mail(l.email, s, 'Un clic suffit.', body, text, R_CLIENT, unsubHeaders(l));
}

export function relanceApres(l: Row, partners: Row[]): Mail {
  const s = 'Avec qui avez-vous déménagé ?';
  const opts = [...partners.map((x) => [x.id, x.nom_commercial || x.raison_sociale]), ['autre', 'Un autre déménageur'], ['pas_encore', 'Pas encore déménagé']];
  const body = row(h1(esc(`${l.prenom}, avec qui avez-vous déménagé ?`)), '8px 40px 12px')
    + row(p('Votre réponse nous aide à garder les meilleurs déménageurs. Un clic suffit.'))
    + row(opts.map(([v, lab]) => choice(answer(l, 'apres_demenagement', v), lab)).join(''))
    + row(unsubLine(l));
  const text = `${s}\n${opts.map(([v, lab]) => `${lab} : ${answer(l, 'apres_demenagement', v)}`).join('\n')}\n\nSe désinscrire : ${unsub(l)}`;
  return mail(l.email, s, 'Votre réponse nous aide à garder les meilleurs déménageurs.', body, text, R_CLIENT, unsubHeaders(l));
}

export function relanceAvis(l: Row, googleUrl: string): Mail {
  const s = 'Votre avis compte';
  const body = row(h1(esc(`${l.prenom}, comment s'est passé votre déménagement ?`)), '8px 40px 12px')
    + row(p('Si Moveocompare vous a aidé, votre avis aide d\'autres personnes à déménager au bon prix. Cela prend une minute.'))
    + row(button(googleUrl || siteUrl(), 'Laisser un avis'))
    + row(unsubLine(l));
  const text = `${s}\nLaisser un avis : ${googleUrl}\n\nSe désinscrire : ${unsub(l)}`;
  return mail(l.email, s, 'Une minute pour aider d\'autres personnes.', body, text, R_CLIENT, unsubHeaders(l));
}

/* ── Candidatures partenaires ──────────────────────────────────────── */
const appRows = (a: Row): [string, string][] => [
  ['Entreprise', a.raison_sociale], ['SIREN', a.siren || '—'], ['Registre des transporteurs', a.registre_numero || '—'],
  ['Contact', `${a.contact_nom} · ${formatPhone(a.telephone)} · ${a.email}`],
  ['Départements au départ', showDepts(a.dep_depart)], ['Départements à l\'arrivée', showDepts(a.dep_arrivee)],
  ['Volume maximum', a.volume_max ? `${vol(a.volume_max)} m³` : '—'],
];
const dossier = (docs: Row[]) => {
  const by = Object.fromEntries(docs.map((d) => [d.type, d]));
  return DOC_TYPES.map((t) => [DOCS[t], by[t] && by[t].recu ? `Reçu${by[t].valide_jusqu ? `, valable jusqu'au ${frDate(by[t].valide_jusqu)}` : ''}` : 'À envoyer'] as [string, string]);
};

export function candidatureNotif(a: Row, to: string): Mail {
  const s = `Nouvelle candidature partenaire : ${a.raison_sociale}`;
  const body = row(h1(esc('Nouvelle candidature partenaire')), '8px 40px 12px') + row(table(appRows(a)))
    + (a.message ? row(p(`<strong>Message :</strong> ${esc(a.message)}`)) : '')
    + row(button(`${siteUrl()}/admin/candidatures/${a.id}`, 'Ouvrir la candidature'));
  return mail(to, s, `${a.raison_sociale} veut rejoindre le réseau.`, body, `${textTitle(s)}\n${textRows(appRows(a))}`, R_ADMIN);
}

export function candidatureConfirmation(a: Row): Mail {
  const s = 'Nous avons bien reçu votre candidature';
  const body = row(h1(esc('Merci, votre candidature est enregistrée')), '8px 40px 12px')
    + row(p(`Bonjour ${esc(a.contact_nom)}, nous vérifions les informations de ${esc(a.raison_sociale)} (inscription au registre, assurances), puis nous revenons vers vous, en général sous quelques jours ouvrés.`))
    + row(callout('Pour gagner du temps, préparez : extrait Kbis, attestation d\'assurance RC professionnelle, assurance marchandises transportées, attestation URSSAF et licence de transport.'))
    + row(small(`Une question : ${PHONE} · ${CONTACT}`));
  return mail(a.email, s, 'Nous revenons vers vous sous quelques jours ouvrés.', body, `${s}\nNous vérifions vos informations puis revenons vers vous.`, R_CANDIDAT);
}

export function demandeDocuments(a: Row, docs: Row[], relance = false): Mail {
  const s = relance ? 'Rappel : documents à nous envoyer' : 'Les documents pour finaliser votre dossier';
  const body = row(h1(esc(relance ? 'Il nous manque encore quelques documents' : 'Finalisons votre dossier')), '8px 40px 12px')
    + row(p(`Bonjour ${esc(a.contact_nom)}, pour activer ${esc(a.raison_sociale)} sur Moveocompare, merci de répondre à cet e-mail avec les pièces ci-dessous (PDF ou photo lisible).`))
    + row(h2('Votre dossier') + table(dossier(docs)))
    + row(small(`Une question : ${PHONE} · ${CONTACT}`));
  return mail(a.email, s, 'Répondez à cet e-mail avec les pièces demandées.', body, `${s}\n${textRows(dossier(docs))}`, R_CANDIDAT);
}

export function refusCandidature(a: Row): Mail {
  const s = 'Votre candidature Moveocompare';
  const body = row(h1(esc('Merci pour votre candidature')), '8px 40px 12px')
    + row(p(`Bonjour ${esc(a.contact_nom)}, merci de l'intérêt que vous portez à Moveocompare. Nous ne pouvons pas donner suite à votre candidature pour le moment : notre réseau couvre déjà votre zone, ou certains éléments de votre dossier ne correspondent pas à nos critères.`))
    + row(p('Nous garderons vos coordonnées si nos besoins évoluent. Nous vous souhaitons une belle continuation.'));
  return mail(a.email, s, 'Merci de l\'intérêt que vous portez à Moveocompare.', body, `${s}\nNous ne pouvons pas donner suite pour le moment.`, R_CANDIDAT);
}

/* ── E-mail libre (texte saisi dans le back-office, mise en forme Moveocompare) ── */
export function libre(to: string, subject: string, message: string, reason = 'Message de l\'équipe Moveocompare.'): Mail {
  const paras = message.trim().split(/\n{2,}/).map((x) => row(p(esc(x).replace(/\n/g, '<br>')))).join('');
  return mail(to, subject, message.slice(0, 90), row('', '8px 40px 0') + paras + row(divider()) + row(small(`${PHONE} · ${CONTACT}`)), message, reason);
}

/* ── Aperçus (page E-mails) : données d'exemple, jamais envoyées à un client ── */
export const SAMPLE_LEAD: Row = {
  id: '00000000-0000-4000-8000-000000000000', token: '00000000-0000-4000-8000-000000000000', prenom: 'Camille', telephone: '0612345678', email: 'camille@example.com', moment_appel: 'soir',
  dep_label: '12 rue de la Paix, 75002 Paris', dep_ville: 'Paris', arr_label: '8 quai Saint-Antoine, 69002 Lyon', arr_ville: 'Lyon',
  etage_dep: '3-4', asc_dep: 'non', etage_arr: '1-2', asc_arr: 'oui', logement: 't2', volume: 20, options: ['emballage'], date_demenagement: '2027-03-15', flexibilite: 'semaine',
};
export const SAMPLE_PARTNER: Row = { id: 'p1', raison_sociale: 'Déménagements Exemple SARL', nom_commercial: 'Exemple Déménagement', contact_nom: 'M. Martin', email: 'partenaire@example.com', telephone: '0102030405', registre_numero: '2023/11/0001234' };
export const SAMPLE_APP: Row = { id: '00000000-0000-4000-8000-000000000000', raison_sociale: 'Transports Exemple', siren: '123456789', registre_numero: '2024/75/0005678', contact_nom: 'Mme Durand', telephone: '0611223344', email: 'candidat@example.com', dep_depart: ['75', '92'], dep_arrivee: ['*'], volume_max: 60, message: 'Nous couvrons l\'Île-de-France.' };

export const TEMPLATES: { id: string; nom: string; quand: string; build: (o: { conditions: string; googleUrl: string; adminEmail: string }) => Mail }[] = [
  { id: 'mise_en_relation', nom: 'Mise en relation (au partenaire)', quand: 'Bouton « Envoyer la mise en relation » d\'une fiche lead', build: (o) => miseEnRelation(SAMPLE_LEAD, SAMPLE_PARTNER, o.conditions) },
  { id: 'informer_client', nom: 'Informer le client', quand: 'Bouton « Informer le client » d\'une fiche lead', build: () => informerClient(SAMPLE_LEAD, [SAMPLE_PARTNER]) },
  { id: 'relance_contact', nom: 'Relance J+2 : avez-vous été contacté ?', quand: '2 jours après la transmission (si activée)', build: () => relanceContact(SAMPLE_LEAD) },
  { id: 'relance_apres', nom: 'Relance : avec qui avez-vous déménagé ?', quand: 'Le lendemain de la date de déménagement (si activée)', build: () => relanceApres(SAMPLE_LEAD, [SAMPLE_PARTNER]) },
  { id: 'relance_avis', nom: 'Demande d\'avis Google', quand: '7 jours après le déménagement (si activée)', build: (o) => relanceAvis(SAMPLE_LEAD, o.googleUrl) },
  { id: 'candidature_notif', nom: 'Nouvelle candidature (à vous)', quand: 'À chaque candidature reçue', build: (o) => candidatureNotif(SAMPLE_APP, o.adminEmail) },
  { id: 'confirmation_candidat', nom: 'Confirmation au candidat', quand: 'À chaque candidature reçue', build: () => candidatureConfirmation(SAMPLE_APP) },
  { id: 'demande_documents', nom: 'Demande de documents', quand: 'Bouton « Demander les documents » d\'une candidature', build: () => demandeDocuments(SAMPLE_APP, [{ type: 'kbis', recu: true, valide_jusqu: '2027-06-30' }]) },
  { id: 'relance_documents', nom: 'Relance documents', quand: 'Bouton « Relancer » d\'une candidature', build: () => demandeDocuments(SAMPLE_APP, [{ type: 'kbis', recu: true }], true) },
  { id: 'refus', nom: 'Refus courtois', quand: 'Bouton « Refuser » d\'une candidature (optionnel)', build: () => refusCandidature(SAMPLE_APP) },
  { id: 'libre', nom: 'E-mail libre', quand: 'Bouton « Écrire un e-mail » d\'une fiche', build: (o) => libre(o.adminEmail, 'Votre déménagement', 'Bonjour Camille,\n\nVoici un exemple de message libre, mis en forme aux couleurs de Moveocompare.\n\nBonne journée,\nL\'équipe Moveocompare') },
];
