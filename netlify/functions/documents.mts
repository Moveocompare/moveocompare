// Fonction planifiée Netlify : toutes les heures, met en pause les partenaires dont un document vérifié a expiré.
import { verifierDocuments } from '../../lib/admin/jobs';

export default async () => {
  if (!process.env.DATABASE_URL) return new Response('DATABASE_URL absente', { status: 200 });
  const n = await verifierDocuments();
  console.log(`[documents] ${n} partenaire(s) mis en pause (document expiré)`);
  return new Response('ok');
};

export const config = { schedule: '5 * * * *' };
