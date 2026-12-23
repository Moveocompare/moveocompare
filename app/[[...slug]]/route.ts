// Toutes les pages du site, générées en HTML statique à la construction (route handler statique) :
// le visiteur reçoit exactement le HTML du moteur de pages, sans JavaScript de Next.js ni de React.
// Seuls les scripts du site (public/js/*.js) s'exécutent, comme avant la migration.
// URL propres : /, /blog, /villes/demenagement-lyon… ; les adresses en .html (officielles, celles
// du plan du site) affichent la même page (réécritures dans next.config.ts).
import { renderPage } from '@/lib/site/engine.mjs';
import { allPages, clean } from '@/lib/site/routes.mjs';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return allPages().map((rel: string) => ({ slug: clean(rel).split('/').filter(Boolean) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params;
  const html = renderPage(slug.length ? `${slug.join('/')}.html` : 'index.html');
  if (!html) return new Response('Page introuvable', { status: 404 });
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
