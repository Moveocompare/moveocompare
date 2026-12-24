// Envoi d'un e-mail du back-office, avec journal (table emails) et protection contre le double envoi :
// une clé unique (ex. « relation:<lead>:<partenaire> ») est réservée AVANT l'envoi ; un second clic,
// une seconde exécution de la tâche planifiée ou un double envoi du formulaire ne renvoie rien.
import type { Q } from './db';
import type { Mail } from '../lead/emails';
import { sendMailResult } from '../lead/send';

type Tx = Q;
/** Exécute une requête courte : connexion du serveur (tâches planifiées) ou transaction admin (RLS). */
export type Exec = <T>(fn: (db: Tx) => Promise<T>) => Promise<T>;
export interface LogRefs { lead_id?: string | null; partner_id?: string | null; application_id?: string | null }
export type SendOutcome = { ok: true; id: string } | { ok: false; duplicate?: boolean; error: string };

/**
 * cle : null pour un envoi test ou libre (jamais bloqué).
 * Si l'envoi échoue, la clé est libérée (on peut réessayer).
 * La réservation et la mise à jour sont validées chacune de leur côté : l'appel à Resend n'est
 * jamais fait au milieu d'une transaction (une erreur ensuite n'effacerait pas la trace de l'envoi).
 */
export async function sendLogged(exec: Exec, type: string, m: Mail, refs: LogRefs = {}, cle: string | null = null): Promise<SendOutcome> {
  const rows = await exec((db) => db`
    insert into public.emails (type, destinataire, sujet, lead_id, partner_id, application_id, cle, statut)
    values (${type}, ${m.to}, ${m.subject}, ${refs.lead_id ?? null}, ${refs.partner_id ?? null}, ${refs.application_id ?? null}, ${cle}, 'en_cours')
    on conflict (cle) do nothing returning id`);
  if (!rows.length) return { ok: false, duplicate: true, error: 'Déjà envoyé : rien n\'a été renvoyé.' };
  const id = rows[0].id as string;
  const r = await sendMailResult(m);
  if (r.ok) {
    await exec((db) => db`update public.emails set statut = ${r.test ? 'test' : 'envoye'}, resend_id = ${r.id || null} where id = ${id}`);
    return { ok: true, id };
  }
  await exec((db) => db`update public.emails set statut = 'echec', erreur = ${r.error || 'échec'}, cle = null where id = ${id}`);
  return { ok: false, error: r.error || 'L\'envoi a échoué.' };
}

/** Statut d'un e-mail chez Resend (dernier événement : delivered, bounced, opened…). */
export async function resendStatus(resendId: string): Promise<string | null> {
  const key = process.env.RESEND_API_KEY;
  if (!key || !resendId || resendId.startsWith('test-')) return null;
  try {
    const res = await fetch(`https://api.resend.com/emails/${resendId}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    return ((await res.json()) as { last_event?: string }).last_event || null;
  } catch { return null; }
}
