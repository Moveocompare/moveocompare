// Fonction planifiée Netlify : toutes les heures, envoie les relances dues (si activées dans Réglages).
import { runRelances } from '../../lib/admin/jobs';

export default async () => {
  if (!process.env.DATABASE_URL) return new Response('DATABASE_URL absente', { status: 200 });
  const r = await runRelances();
  console.log(`[relances] ${r.sent} envoyée(s), ${r.skipped} ignorée(s), ${r.errors.length} erreur(s)`, r.errors.slice(0, 5));
  return new Response('ok');
};

export const config = { schedule: '@hourly' };
