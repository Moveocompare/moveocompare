// Blocs communs aux fiches (lead, partenaire, candidature) : historique, note, journal des e-mails, e-mail libre.
import { frDateTime } from '@/lib/admin/model';
import type { Row } from '@/lib/admin/data';
import { Badge } from './bits';
import { Submit } from './ui';
import { addNote, sendFree } from '@/app/admin/actions';

const TYPE: Record<string, string> = {
  mise_en_relation: 'Mise en relation', informer_client: 'Informer le client', relance_contact: 'Relance J+2', relance_apres: 'Relance après déménagement',
  relance_avis: 'Demande d\'avis', candidature_notif: 'Notification candidature', confirmation_candidat: 'Confirmation candidature',
  demande_documents: 'Demande de documents', relance_documents: 'Relance documents', refus: 'Refus', libre: 'E-mail libre', test: 'Test (à vous)',
};
const STAT: Record<string, [string, string]> = {
  envoye: ['ok', 'Envoyé'], sent: ['ok', 'Envoyé'], delivered: ['ok', 'Distribué'], opened: ['ok', 'Ouvert'], clicked: ['ok', 'Cliqué'], test: ['warn', 'Test (non envoyé)'],
  en_cours: ['warn', 'En cours'], echec: ['alerte', 'Échec'], bounced: ['alerte', 'Rejeté'], complained: ['alerte', 'Signalé spam'], delivery_delayed: ['warn', 'Retardé'],
};
export const emailType = (t: string) => TYPE[t] || t;
export const EmailStatus = ({ s }: { s: string }) => { const [k, lab] = STAT[s] || ['', s]; return <Badge k={k}>{lab}</Badge>; };

export function EmailLog({ rows, withRef = false }: { rows: Row[]; withRef?: boolean }) {
  if (!rows.length) return <p className="adm-note">Aucun e-mail envoyé.</p>;
  return (
    <table className="adm-table">
      <thead><tr><th>Type</th><th>Destinataire</th>{withRef && <th>Fiche</th>}<th>Date</th><th>Statut</th></tr></thead>
      <tbody>{rows.map((e) => (
        <tr key={e.id}>
          <td data-label=""><strong>{emailType(e.type)}</strong><br /><span className="adm-note">{e.sujet}</span></td>
          <td data-label="À" className="adm-mono">{e.destinataire}</td>
          {withRef && <td data-label="Fiche">{e.lead_id ? <a href={`/admin/leads/${e.lead_id}`}>Lead</a> : e.partner_id ? <a href={`/admin/partenaires/${e.partner_id}`}>Partenaire</a> : e.application_id ? <a href={`/admin/candidatures/${e.application_id}`}>Candidature</a> : '—'}</td>}
          <td data-label="Le">{frDateTime(e.at)}</td>
          <td data-label=""><EmailStatus s={e.statut} />{e.erreur ? <><br /><span className="adm-note">{String(e.erreur).slice(0, 140)}</span></> : null}</td>
        </tr>
      ))}</tbody>
    </table>
  );
}

export function Timeline({ events }: { events: Row[] }) {
  if (!events.length) return <p className="adm-note">Aucun événement.</p>;
  return (
    <ul className="adm-timeline">{events.map((e) => (
      <li key={e.id}><time>{frDateTime(e.at)} · {e.auteur}</time>{e.type === 'note' ? <strong>Note : </strong> : null}<span style={{ whiteSpace: 'pre-wrap' }}>{e.message}</span></li>
    ))}</ul>
  );
}

export function NoteForm({ kind, id }: { kind: 'lead' | 'partner' | 'app'; id: string }) {
  return (
    <form action={addNote} className="adm-form" style={{ marginBottom: 16 }}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <div className="adm-field"><label htmlFor="note">Note interne</label><textarea id="note" name="note" className="input" rows={3} required placeholder="Visible seulement dans le back-office" /></div>
      <div className="adm-actions"><Submit>Ajouter la note</Submit></div>
    </form>
  );
}

export function FreeMail({ kind, id, to, subject = '', greeting = '' }: { kind: 'lead' | 'partner' | 'app'; id: string; to: string; subject?: string; greeting?: string }) {
  const nonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return (
    <details style={{ marginTop: 16 }}>
      <summary className="btn btn--ghost" style={{ listStyle: 'none', display: 'inline-flex' }}>Écrire un e-mail</summary>
      <form action={sendFree} className="adm-form" style={{ marginTop: 12 }}>
        <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} /><input type="hidden" name="nonce" value={nonce} />
        <div className="adm-field"><label htmlFor="fm-to">À</label><input id="fm-to" className="input" name="to" type="email" defaultValue={to} required /></div>
        <div className="adm-field"><label htmlFor="fm-subject">Objet</label><input id="fm-subject" className="input" name="subject" defaultValue={subject} required /></div>
        <div className="adm-field"><label htmlFor="fm-message">Message</label><textarea id="fm-message" className="input" name="message" rows={8} defaultValue={`${greeting}\n\nBien cordialement,\nL'équipe Moveocompare`} required /></div>
        <p className="adm-hint">Mis en forme aux couleurs de Moveocompare (logo, pied de page légal). Envoyez-vous d&apos;abord un test pour voir le rendu.</p>
        <div className="adm-actions">
          <Submit name="mode" value="test">M&apos;envoyer un test</Submit>
          <Submit className="btn btn--primary" name="mode" value="envoi" confirm={`Envoyer cet e-mail à ${to} ?`} pendingText="Envoi…">Envoyer</Submit>
        </div>
      </form>
    </details>
  );
}
