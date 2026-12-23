// Origine d'une demande : d'où venait le visiteur (publicité Google, moteur de recherche, assistant IA…).
// Ordre des règles : google_ads, puis ia, puis seo, puis direct, sinon autre.
export type Source = 'google_ads' | 'seo' | 'ia' | 'direct' | 'autre';

const IA = ['chatgpt.com', 'chat.openai.com', 'perplexity.ai', 'gemini.google.com', 'claude.ai', 'copilot.microsoft.com'];
const SEARCH = [/(^|\.)google\.[a-z.]+$/, /(^|\.)bing\.com$/, /(^|\.)duckduckgo\.com$/, /(^|\.)qwant\.com$/, /(^|\.)ecosia\.org$/, /(^|\.)yahoo\.[a-z.]+$/, /(^|\.)search\.brave\.com$/, /(^|\.)startpage\.com$/, /(^|\.)lilo\.org$/];

const host = (url: string): string => {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
};
const isIa = (h: string) => IA.some((d) => h === d || h.endsWith('.' + d));

export function computeSource(a: { gclid?: string; utm_source?: string; utm_medium?: string; referrer?: string }): Source {
  const src = (a.utm_source || '').toLowerCase().trim();
  const med = (a.utm_medium || '').toLowerCase().trim();
  if (a.gclid || (src === 'google' && /^(cpc|ppc|paid|paidsearch|sem)$/.test(med))) return 'google_ads';
  const ref = host(a.referrer || '');
  if (isIa(ref) || isIa(src.replace(/^www\./, ''))) return 'ia';
  if (ref && SEARCH.some((r) => r.test(ref))) return 'seo';
  if (!ref && !src) return 'direct';
  return 'autre';
}

export const SOURCE_LABEL: Record<Source, string> = {
  google_ads: 'Google Ads', seo: 'Recherche naturelle (SEO)', ia: 'Assistant IA', direct: 'Accès direct', autre: 'Autre site',
};
