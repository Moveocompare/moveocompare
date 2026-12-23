// Envoi des e-mails par Resend (https://resend.com).
// La clé vient uniquement de la variable d'environnement RESEND_API_KEY : jamais écrite dans le code.
// Mode test (RESEND_TEST_MODE=1) : aucun envoi réel ; chaque e-mail est écrit dans .resend-outbox/
// (les tests le lisent). En mode test, une adresse client « echec@… » simule une panne de Resend.
import fs from 'node:fs';
import path from 'node:path';
import type { Mail } from './emails';

export const FROM = 'Moveocompare <bonjour@mail.moveocompare.fr>';
const OUTBOX = path.join(process.cwd(), '.resend-outbox');

export async function sendMail(mail: Mail, opts: { simulateFailure?: boolean } = {}): Promise<boolean> {
  const payload = { from: FROM, to: [mail.to], reply_to: mail.replyTo, subject: mail.subject, html: mail.html, text: mail.text };
  if (process.env.RESEND_TEST_MODE === '1') {
    if (opts.simulateFailure) return false;
    fs.mkdirSync(OUTBOX, { recursive: true });
    fs.writeFileSync(path.join(OUTBOX, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`), JSON.stringify(payload, null, 2));
    return true;
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) { console.error('[devis] RESEND_API_KEY absente : e-mail non envoyé'); return false; }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error('[devis] Resend a refusé l\'envoi :', res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (err) {
    console.error('[devis] Resend injoignable :', (err as Error).message);
    return false;
  }
}
