// Anti-spam : 5 demandes par heure et par adresse IP.
// Compteur en mémoire du serveur : sur Netlify, chaque instance a le sien (suffisant contre un robot
// qui insiste ; pour une limite stricte partagée, brancher plus tard un stockage type Upstash Redis).
const WINDOW = 60 * 60 * 1000;
export const LIMIT = 5;
const hits = new Map<string, number[]>();

export function allow(ip: string, now = Date.now()): boolean {
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (list.length >= LIMIT) { hits.set(ip, list); return false; }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 10000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW)) hits.delete(k);
  return true;
}
