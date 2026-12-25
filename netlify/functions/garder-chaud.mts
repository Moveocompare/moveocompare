// Fonction planifiée Netlify : toutes les 5 minutes, une requête légère vers la page de connexion du
// back-office garde le serveur Next.js « chaud » (sinon le premier écran peut attendre ~5 s au démarrage).
// Aucune donnée lue ni écrite.
export default async () => {
  const site = (process.env.SITE_URL || 'https://moveocompare.fr').replace(/\/$/, '');
  try {
    const r = await fetch(site + '/admin/connexion', { headers: { 'User-Agent': 'moveocompare-garder-chaud' }, signal: AbortSignal.timeout(10000) });
    return new Response(String(r.status));
  } catch (e) {
    return new Response('injoignable : ' + (e as Error).message, { status: 200 });
  }
};

export const config = { schedule: '*/5 * * * *' };
