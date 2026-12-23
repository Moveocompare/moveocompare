// Articles du blog : MDX (en-tête YAML + Markdown + quelques balises JSX) → HTML.
// Rendu entièrement côté serveur, à la construction : aucun JavaScript envoyé au navigateur.
// Balises JSX acceptées : celles du HTML (className devient class) et <Milieu />,
// qui marque l'endroit du 2e encart « Et pour votre déménagement ? ».
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMdx from 'remark-mdx';
import { toHast } from 'mdast-util-to-hast';
import { toHtml } from 'hast-util-to-html';
import YAML from 'yaml';
import { h } from 'hastscript';

export const MILIEU = '<!-- milieu -->';

const ATTR = { className: 'class', htmlFor: 'for' };

/* Convertit un nœud JSX (et ses enfants) en élément HTML */
function jsxToHast(node) {
  if (node.name === 'Milieu') return { type: 'comment', value: ' milieu ' };
  if (!node.name || !/^[a-z][a-z0-9]*$/.test(node.name)) throw new Error(`Composant MDX inconnu : <${node.name}>`);
  const properties = {};
  for (const a of node.attributes || []) {
    if (a.type !== 'mdxJsxAttribute') throw new Error('Attribut MDX non pris en charge');
    if (a.value != null && typeof a.value !== 'string') throw new Error(`Attribut ${a.name} : seules les valeurs texte sont acceptées`);
    properties[ATTR[a.name] || a.name] = a.value == null ? '' : a.value;
  }
  return h(node.name, properties, convertChildren(node.children || []));
}

function convertChildren(children) {
  const out = [];
  const BLOCK = /^(h[1-6]|div|p|table|thead|tbody|tfoot|tr|td|th|ul|ol|li|aside|figure|section|details|summary)$/;
  // Des balises JSX seules sur leurs lignes (<h2 …>…</h2>, lignes d'un tableau) sont lues comme un paragraphe : on les en sort
  children = children.flatMap((c) => {
    if (c.type !== 'paragraph') return [c];
    const only = c.children.filter((x) => !(x.type === 'text' && !x.value.trim()));
    return only.length && only.every((x) => x.type === 'mdxJsxTextElement' && BLOCK.test(x.name)) ? only : [c];
  });
  for (const c of children) {
    if (c.type === 'mdxJsxFlowElement' || c.type === 'mdxJsxTextElement') out.push(jsxToHast(c));
    else if (c.type === 'mdxFlowExpression' || c.type === 'mdxTextExpression') { if (c.value.trim() && !/^\/\*[\s\S]*\*\/$/.test(c.value.trim())) throw new Error('Expression MDX non prise en charge'); }
    else if (c.type === 'mdxjsEsm') throw new Error('import/export non pris en charge dans les articles');
    else {
      const h = toHast({ type: 'root', children: [c] }, { passThrough: ['mdxJsxFlowElement', 'mdxJsxTextElement', 'mdxFlowExpression', 'mdxTextExpression'] });
      out.push(...fixPassThrough(h.children));
    }
  }
  return out;
}

/* Les nœuds JSX imbriqués dans du Markdown (ex. paragraphe) sont passés tels quels : on les convertit ici */
function fixPassThrough(nodes) {
  return nodes.flatMap((n) => {
    if (n.type === 'mdxJsxFlowElement' || n.type === 'mdxJsxTextElement') return [jsxToHast(n)];
    if (n.type === 'mdxFlowExpression' || n.type === 'mdxTextExpression') return [];
    if (n.children) n.children = fixPassThrough(n.children);
    return [n];
  });
}

/* Bloc par bloc, une ligne par bloc (comme les anciennes sources HTML) */
export function mdxToHtml(source) {
  const m = source.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error('En-tête YAML manquant');
  const meta = YAML.parse(m[1]);
  for (const k of ['date', 'modif']) meta[k] = String(meta[k]);
  const tree = unified().use(remarkParse).use(remarkMdx).parse(source.slice(m[0].length));
  const html = tree.children.map((block) => toHtml({ type: 'root', children: convertChildren([block]) }, { characterReferences: { useNamedReferences: true } })).join('\n');
  return { meta, html };
}
