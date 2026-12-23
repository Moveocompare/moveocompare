// Plan du site (/sitemap.xml), généré à la construction : mêmes adresses que l'ancien sitemap.xml
import type { MetadataRoute } from 'next';
import { sitemapEntries } from '@/lib/site/engine.mjs';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  return sitemapEntries() as MetadataRoute.Sitemap;
}
