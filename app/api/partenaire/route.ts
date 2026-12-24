// POST /api/partenaire : candidature d'un déménageur (page /devenir-partenaire).
// Vérifie les champs, le consentement et l'anti-spam (champ piège, délai minimal, 5 envois par heure et par IP),
// enregistre la candidature (statut « À vérifier »), prévient Moveocompare et confirme au candidat.
// Si la base est indisponible, la candidature part quand même par e-mail.
import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { allow } from '@/lib/lead/rate-limit';
import { sendMail } from '@/lib/lead/send';
import { type Q, sql, withTimeout, dbConfigured } from '@/lib/admin/db';
import { getSettings, addEvent, type Row } from '@/lib/admin/data';
import { sendLogged, type Exec } from '@/lib/admin/mailer';
import { candidatureNotif, candidatureConfirmation } from '@/lib/admin/templates';
import { validateApplication } from '@/lib/admin/applications';

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

async function readBody(req: Request): Promise<{ body: Record<string, unknown>; json: boolean }> {
  const ct = req.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    const raw = await req.text();
    if (raw.length > 20000) throw new Error('trop long');
    return { body: JSON.parse(raw), json: true };
  }
  const fd = await req.formData();
  const body: Record<string, unknown> = {};
  for (const [k, v] of fd.entries()) { if (typeof v !== 'string') continue; if (k === 'formules' || k === 'options') ((body[k] as string[]) ||= []).push(v); else body[k] = v; }
  return { body, json: false };
}

export async function POST(req: Request) {
  let parsed;
  try { parsed = await readBody(req); } catch { return NextResponse.json({ ok: false, error: 'Demande illisible.' }, { status: 400 }); }
  const { body, json } = parsed;
  const reply = (ok: boolean, status = 200, error = '') => (json
    ? NextResponse.json(ok ? { ok: true } : { ok: false, error }, { status })
    : NextResponse.redirect(new URL(`/devenir-partenaire#${ok ? 'merci' : 'erreur'}`, req.url), 303));

  // Robots : champ caché rempli, ou formulaire envoyé moins de 3 s après l'ouverture. Réponse « reçu », rien n'est fait.
  const t = Number(body.t);
  if (str(body.site_web) || (t && Date.now() - t < 3000)) return reply(true);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'inconnue';
  if (!allow('partenaire:' + ip)) return reply(false, 429, 'Vous avez déjà envoyé plusieurs candidatures en peu de temps.');

  const v = validateApplication(body);
  if (!v.ok) return reply(false, 400, v.error);
  const app: Row = { ...v.app, consentement_at: new Date().toISOString(), ip_hash: createHash('sha256').update(ip + (process.env.SUPABASE_URL || '')).digest('hex').slice(0, 32) };

  // 1. Enregistrement (4 s au plus ; sans base, l'e-mail suffit)
  let adminEmail = 'contact@moveocompare.fr';
  let saved: Row | null = null;
  if (dbConfigured()) {
    try {
      saved = await withTimeout(sql().begin(async (tx) => {
    const db = tx as unknown as Q;
        adminEmail = (await getSettings(db)).email_admin;
        const [r] = await db`insert into public.applications ${db(app)} returning *`;
        await addEvent(db, { application_id: r.id, type: 'creation', message: 'Candidature reçue depuis le site' });
        return r;
      }), 4000);
    } catch (e) { console.error('[partenaire] enregistrement impossible (la candidature part par e-mail) :', (e as Error).message); }
  }
  // 2. E-mails : à Moveocompare, puis au candidat (journalisés si la base est là)
  const a = saved || app;
  const exec: Exec = (fn) => fn(sql());
  const send = async (type: string, m: ReturnType<typeof candidatureNotif>, cle: string | null) =>
    (saved ? (await sendLogged(exec, type, m, { application_id: saved.id }, cle)).ok : sendMail(m));
  const notified = await send('candidature_notif', candidatureNotif(a, adminEmail), saved ? `cand-notif:${saved.id}` : null);
  if (!notified && !saved) return reply(false, 502, 'L\'envoi n\'a pas abouti. Réessayez ou écrivez-nous à contact@moveocompare.fr.');
  await send('confirmation_candidat', candidatureConfirmation(a), saved ? `cand-confirm:${saved.id}` : null);
  return reply(true);
}
