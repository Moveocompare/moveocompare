// Transforme le document HTML produit par le moteur (lib/site/engine.mjs) en page Next.js :
//  - les balises du <head> deviennent des éléments React (React les place dans le <head>) ;
//  - le contenu du <body> est servi tel quel, sans hydratation (aucun JavaScript React à exécuter
//    sur ce contenu : les scripts du site, js/*.js, gardent la main sur la page).
import type { ReactElement } from 'react';

type Attrs = Record<string, string | boolean>;
const RENAME: Record<string, string> = {
  charset: 'charSet', crossorigin: 'crossOrigin', imagesrcset: 'imageSrcSet', imagesizes: 'imageSizes',
  fetchpriority: 'fetchPriority', 'http-equiv': 'httpEquiv', class: 'className', referrerpolicy: 'referrerPolicy',
};
const decode = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

function attrs(src: string): Attrs {
  const out: Attrs = {};
  for (const m of src.matchAll(/([a-zA-Z:-]+)(?:="([^"]*)")?/g)) out[RENAME[m[1]] || m[1]] = m[2] === undefined ? (m[1] === 'crossorigin' ? '' : true) : decode(m[2]);
  return out;
}

export function splitDocument(html: string): { head: string; body: string } {
  const h0 = html.indexOf('<head>') + 6, h1 = html.indexOf('</head>');
  const b0 = html.indexOf('>', html.indexOf('<body')) + 1, b1 = html.lastIndexOf('</body>');
  return { head: html.slice(h0, h1), body: html.slice(b0, b1 === -1 ? undefined : b1) };
}

/* Balises du <head> → éléments React (charset et viewport : posés par Next, voir app/layout.tsx) */
export function headElements(head: string): ReactElement[] {
  const els: ReactElement[] = [];
  const re = /<!--[\s\S]*?-->|<title>([\s\S]*?)<\/title>|<script([^>]*)>([\s\S]*?)<\/script>|<(meta|link)\b([^>]*?)\/?>/g;
  let i = 0;
  for (const m of head.matchAll(re)) {
    const key = `h${i++}`;
    if (m[1] !== undefined) els.push(<title key={key}>{decode(m[1])}</title>);
    else if (m[2] !== undefined) {
      const a = attrs(m[2]);
      els.push(a.src ? <script key={key} {...a} /> : <script key={key} {...a} dangerouslySetInnerHTML={{ __html: m[3] }} />);
    } else if (m[4] === 'meta') {
      const a = attrs(m[5]);
      if (a.charSet || a.name === 'viewport') continue;
      els.push(<meta key={key} {...a} />);
    } else if (m[4] === 'link') {
      const a = attrs(m[5]);
      // Feuille de style : « precedence » pour que React la place dans le <head>
      els.push(a.rel === 'stylesheet' ? <link key={key} {...a} precedence="site" /> : <link key={key} {...a} />);
    }
  }
  return els;
}

/* Contenu du <body> : servi tel quel. « display: contents » : l'enveloppe n'existe pas pour la mise en page. */
export function Body({ html }: { html: string }) {
  return <div id="page" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
