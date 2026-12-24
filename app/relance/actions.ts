'use server';
import { redirect } from 'next/navigation';
import { recordAnswer, unsubscribe } from '@/lib/admin/jobs';

export async function answer(fd: FormData) {
  const t = String(fd.get('t') || ''), q = String(fd.get('q') || ''), r = String(fd.get('r') || '');
  let res;
  try { res = await recordAnswer(t, q, r); } catch { res = { ok: false, message: 'Le service est momentanément indisponible. Réessayez plus tard.' }; }
  redirect(`/relance?fait=${res.ok ? '1' : '0'}&m=${encodeURIComponent(res.message)}`);
}

export async function unsub(fd: FormData) {
  let ok = false;
  try { ok = await unsubscribe(String(fd.get('t') || '')); } catch { /* */ }
  redirect(`/desinscription?fait=${ok ? '1' : '0'}`);
}
