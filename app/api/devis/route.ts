// POST /api/devis : reçoit une demande de devis, la vérifie, l'enregistre en base (si DATABASE_URL) et envoie les 2 e-mails.
// Réponses : 200 { ok: true } · 400 champs invalides · 429 trop de demandes · 502 envoi impossible.
// En cas d'échec, le formulaire affiche un message avec le numéro de téléphone (pas de page /merci).
import { NextResponse } from 'next/server';
import { validateLead } from '@/lib/lead/validate';
import { computeSource } from '@/lib/lead/source';
import { internalEmail, clientEmail, leadEstimate, leadVolume } from '@/lib/lead/emails';
import { saveLead } from '@/lib/admin/data';
import { sendMail } from '@/lib/lead/send';
import { allow } from '@/lib/lead/rate-limit';

const fail = (status: number, message: string, extra = {}) => NextResponse.json({ ok: false, message, ...extra }, { status });
// Le formulaire ajoute toujours le numéro de téléphone après ce message
const ERREUR = 'L\'envoi n\'a pas abouti.';

export async function POST(req: Request) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) return fail(415, 'Format non pris en charge.');
  const raw = await req.text();
  if (raw.length > 20000) return fail(413, 'Demande trop longue.');
  let body: Record<string, unknown>;
  try { body = JSON.parse(raw); } catch { return fail(400, 'Demande illisible.'); }

  // Piège à robots : un champ caché que seuls les robots remplissent. On répond « reçu » sans rien envoyer.
  if (typeof body.website === 'string' && body.website.trim()) return NextResponse.json({ ok: true });

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'inconnue';
  if (!allow(ip)) return fail(429, 'Vous avez déjà envoyé plusieurs demandes en peu de temps.');

  const v = validateLead(body);
  if (!v.ok) return fail(400, 'Certains champs sont incomplets. Vérifiez votre saisie puis réessayez.', { errors: v.errors });
  const lead = v.lead;
  const est = leadEstimate(lead);
  const source = computeSource(lead.attribution);
  const simulateFailure = process.env.RESEND_TEST_MODE === '1' && lead.email.startsWith('echec@');

  // 1. la demande, à Moveocompare (e-mail) et en base (back-office), en parallèle.
  //    La base ne bloque jamais : 4 s au plus, et si elle est indisponible l'e-mail suffit.
  //    Échec seulement si l'e-mail ET la base échouent (la demande serait perdue).
  const [mailOk, leadId] = await Promise.all([sendMail(internalEmail(lead, est, source), { simulateFailure }), saveLead(lead, est, source, leadVolume(lead))]);
  if (!mailOk && !leadId) return fail(502, ERREUR);
  // 2. le récapitulatif, au client : un échec ici ne fait pas perdre la demande
  await sendMail(clientEmail(lead, est));
  return NextResponse.json({ ok: true });
}
