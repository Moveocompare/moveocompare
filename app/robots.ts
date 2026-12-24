// /robots.txt : tout est ouvert aux moteurs de recherche, sauf le back-office et les pages de réponse
// aux e-mails ; lien vers le plan du site
import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/relance', '/desinscription'] },
    sitemap: 'https://moveocompare.fr/sitemap.xml',
  };
}
