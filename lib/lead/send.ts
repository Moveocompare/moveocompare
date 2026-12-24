// Envoi des e-mails par Resend (https://resend.com).
// La clé vient uniquement de la variable d'environnement RESEND_API_KEY : jamais écrite dans le code.
// Mode test (RESEND_TEST_MODE=1) : aucun envoi réel ; chaque e-mail est écrit dans .resend-outbox/
// (les tests le lisent). En mode test, une adresse client « echec@… » simule une panne de Resend.
import fs from 'node:fs';
import path from 'node:path';
import type { Mail } from './emails';

export const FROM = 'Moveocompare <bonjour@mail.moveocompare.fr>';
const OUTBOX = path.join(process.cwd(), '.resend-outbox');

export interface SendResult { ok: boolean; id?: string; error?: string; test?: boolean }

/** Envoi avec le détail du résultat (identifiant Resend ou erreur) : utilisé par le back-office pour son journal. */
export async function sendMailResult(mail: Mail, opts: { simulateFailure?: boolean } = {}): Promise<SendResult> {
  const payload = { from: FROM, to: [mail.to], reply_to: mail.replyTo, subject: mail.subject, html: mail.html, text: mail.text, ...(mail.headers ? { headers: mail.headers } : {}) };
  if (process.env.RESEND_TEST_MODE === '1') {
    if (opts.simulateFailure) return { ok: false, error: 'échec simulé (mode test)', test: true };
    fs.mkdirSync(OUTBOX, { recursive: true });
    const id = `test-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    fs.writeFileSync(path.join(OUTBOX, `${id}.json`), JSON.stringify(payload, null, 2));
    return { ok: true, id, test: true };
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('[e-mail] RESEND_API_KEY absente : e-mail non envoyé'); return { ok: false, error: 'RESEND_API_KEY absente' }; }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    const body = await res.text();
    if (!res.ok) { console.error('[e-mail] Resend a refusé l\'envoi :', res.status, body.slice(0, 300)); return { ok: false, error: `Resend ${res.status} : ${body.slice(0, 200)}` }; }
    let id = ''; try { id = JSON.parse(body).id || ''; } catch { /* */ }
    return { ok: true, id };
  } catch (err) {
    console.error('[e-mail] Resend injoignable :', (err as Error).message);
    return { ok: false, error: 'Resend injoignable : ' + (err as Error).message };
  }
}

export async function sendMail(mail: Mail, opts: { simulateFailure?: boolean } = {}): Promise<boolean> {
  return (await sendMailResult(mail, opts)).ok;
}
