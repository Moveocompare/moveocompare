// Fonction planifiée Netlify : chaque nuit, supprime les leads de plus de 3 ans (RGPD).
import { purge } from '../../lib/admin/jobs';

export default async () => {
  if (!process.env.DATABASE_URL) return new Response('DATABASE_URL absente', { status: 200 });
  const n = await purge();
  console.log(`[purge-rgpd] ${n} lead(s) supprimé(s)`);
  return new Response('ok');
};

export const config = { schedule: '30 3 * * *' };
