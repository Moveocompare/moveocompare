// Date de dernière modification réelle de chaque page du plan du site (<lastmod>, dateModified).
// content/data/lastmod.json garde, pour chaque page, l'empreinte de son contenu et la date où ce contenu a changé
// pour la dernière fois. Le contenu pris en compte :
//  - articles : le titre (H1), le chapô et le corps de l'article (content/blog/*.mdx), sans le gabarit autour ;
//  - autres pages : le texte visible du <main> (sans balises ; espaces insécables et typographie ramenés à des espaces).
// Après un changement de contenu, lancez « npm run lastmod » : la date des pages modifiées passe à aujourd'hui.
// Le test tests/seo.test.mjs échoue si une empreinte ne correspond plus (date oubliée).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const LASTMOD_FILE = 'content/data/lastmod.json';
const dec = (s) => s.replace(/&nbsp;|&#160;|&#xa0;|&#8239;|&#x202f;/gi, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
export const visibleText = (html) => dec(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' '))
  .replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/\s+/g, ' ').trim();
export const mainText = (html) => visibleText((html.match(/<main[^>]*>([\s\S]*?)<\/main>/) || [, ''])[1]);
/* Article : H1, chapô et corps du fichier .mdx (les champs titre, description, date et modif n'en font pas partie) */
export function articleText(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return visibleText(src);
  const field = (k) => ((m[1].match(new RegExp(`^${k}:\\s*(.*)$`, 'm')) || [])[1] || '').replace(/^"|"$/g, '');
  return visibleText(`${field('h1')} ${field('chapo')} ${m[2]}`);
}
export const hash = (t) => crypto.createHash('sha256').update(t).digest('hex').slice(0, 16);
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }); // AAAA-MM-JJ, heure de Paris
export function readLastmod(root = process.cwd()) {
  try { return JSON.parse(fs.readFileSync(path.join(root, LASTMOD_FILE), 'utf8')).pages || {}; } catch { return {}; }
}
