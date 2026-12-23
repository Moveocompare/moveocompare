// Composants d'e-mail partagés (demandes de devis aujourd'hui, back-office demain).
// HTML en tableaux, styles en ligne : Gmail (web, iPhone, Android), Apple Mail, Outlook.
// Mode sombre : Apple Mail et iOS (prefers-color-scheme), Outlook.com ([data-ogsc]) ;
// Gmail applique sa propre inversion : les logos ont un fond opaque pour rester lisibles.
// Chaque composant a sa version HTML ; les helpers text* produisent la version texte brut.

export const SITE = 'https://moveocompare.fr';
export const PHONE = '01 89 62 92 42';
export const PHONE_INTL = '+33189629242';
export const CONTACT = 'contact@moveocompare.fr';

/** Couleurs du site. L'orange est réservé au bouton d'action. */
export const C = {
  navy: '#0b1b3a', blue: '#2563eb', blueDark: '#1d4ed8', blue50: '#edf2fe', orange: '#ea580c',
  text: '#3a475c', muted: '#5a6679', line: '#e3e7ee', bg: '#f3f5f9', card: '#ffffff',
  warnBg: '#fff7ed', warnLine: '#fdba74', warnText: '#7c2d12',
  // mode sombre
  dBg: '#0f1420', dCard: '#182033', dLine: '#2b3550', dText: '#d5dce8', dHead: '#ffffff', dMuted: '#a9b4c6',
  dLink: '#8db8ff', dSoft: '#1f2b47', dWarnBg: '#2a1d12', dWarnLine: '#9a4a12', dWarnText: '#fed7aa',
};
export const FONT = `Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif`;

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
/** Lien téléphone : 06 12 34 56 78 → tel:+33612345678 */
export const telHref = (v: string) => 'tel:' + String(v || '').replace(/[\s.\-()]/g, '').replace(/^0033/, '+33').replace(/^0(?=\d{9}$)/, '+33');

/* ─────────────────────────── Gabarit ─────────────────────────── */

export interface LayoutOptions {
  title: string;
  preheader: string;
  body: string;
  /** Dernière ligne du pied de page (pourquoi la personne reçoit cet e-mail). */
  reason: string;
  /** Racine des images (par défaut le site ; les aperçus locaux la remplacent). */
  assets?: string;
}

const CSS = `
  body { margin:0 !important; padding:0 !important; width:100% !important; -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
  table, td { mso-table-lspace:0pt; mso-table-rspace:0pt; border-collapse:collapse; }
  img { border:0; outline:none; text-decoration:none; -ms-interpolation-mode:bicubic; }
  a { text-decoration:underline; }
  a[x-apple-data-detectors] { color:inherit !important; text-decoration:none !important; }
  u + #body a { color:inherit; text-decoration:none; }
  @media (max-width:620px) {
    .em-pad { padding-left:20px !important; padding-right:20px !important; }
    .em-outer { padding:12px 8px !important; }
    .em-h1 { font-size:24px !important; line-height:30px !important; }
    .em-big { font-size:30px !important; line-height:36px !important; }
    .em-k, .em-v { display:block !important; width:100% !important; }
    .em-k { padding:10px 0 0 !important; border-top:1px solid ${C.line} !important; }
    .em-v { padding:2px 0 10px !important; border-top:0 !important; }
    .em-first { border-top:0 !important; padding-top:0 !important; }
    .em-btn a { display:block !important; }
  }
  @media (prefers-color-scheme: dark) {
    .em-bg { background:${C.dBg} !important; }
    .em-card { background:${C.dCard} !important; border-color:${C.dLine} !important; }
    .em-h { color:${C.dHead} !important; }
    .em-t { color:${C.dText} !important; }
    .em-m { color:${C.dMuted} !important; }
    .em-a { color:${C.dLink} !important; }
    .em-soft { background:${C.dSoft} !important; border-color:${C.dLine} !important; }
    .em-line, .em-k, .em-v { border-color:${C.dLine} !important; }
    .em-warn { background:${C.dWarnBg} !important; border-color:${C.dWarnLine} !important; }
    .em-warn-t { color:${C.dWarnText} !important; }
    .em-num { background:${C.dLink} !important; color:${C.dCard} !important; }
    .em-logo-l { display:none !important; }
    .em-logo-d { display:block !important; max-height:none !important; overflow:visible !important; }
  }
  [data-ogsc] .em-h { color:${C.dHead} !important; }
  [data-ogsc] .em-t { color:${C.dText} !important; }
  [data-ogsc] .em-m { color:${C.dMuted} !important; }
  [data-ogsc] .em-a { color:${C.dLink} !important; }
  [data-ogsc] .em-warn-t { color:${C.dWarnText} !important; }
  [data-ogsb] .em-bg { background:${C.dBg} !important; }
  [data-ogsb] .em-card { background:${C.dCard} !important; }
  [data-ogsb] .em-soft { background:${C.dSoft} !important; }
  [data-ogsb] .em-warn { background:${C.dWarnBg} !important; }
`;

/** Texte d'aperçu caché, suivi d'espaces invisibles pour que le début de l'e-mail ne s'y ajoute pas. */
const preheaderHtml = (t: string) => `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${esc(t)}${'&#8199;&#65279;&#847; '.repeat(60)}</div>`;

export function header(assets = SITE): string {
  const img = (file: string, cls: string, hidden: boolean) =>
    `<img class="${cls}" src="${assets}/brand/${file}" width="160" height="28" alt="Moveocompare" style="display:${hidden ? 'none' : 'block'};width:160px;height:28px;border:0;${hidden ? 'max-height:0;overflow:hidden;mso-hide:all;' : ''}font-family:${FONT};font-size:18px;font-weight:700;color:${C.navy}">`;
  return `<tr><td class="em-pad" style="padding:28px 40px 4px"><a href="${SITE}/" style="text-decoration:none">${img('logo-email@2x.png', 'em-logo-l', false)}<!--[if !mso]><!-->${img('logo-email-sombre@2x.png', 'em-logo-d', true)}<!--<![endif]--></a></td></tr>`;
}

export function footer(reason: string): string {
  const s = `font-family:${FONT};font-size:13px;line-height:20px;color:${C.muted}`;
  return `<tr><td class="em-pad" style="padding:24px 40px 8px;${s}">
<p class="em-m" style="margin:0 0 6px;${s}"><strong class="em-h" style="color:${C.navy}">Moveocompare</strong> · <a class="em-a" href="${telHref(PHONE)}" style="color:${C.blueDark};white-space:nowrap">${PHONE}</a> · <a class="em-a" href="mailto:${CONTACT}" style="color:${C.blueDark}">${CONTACT}</a> · <a class="em-a" href="${SITE}/" style="color:${C.blueDark}">moveocompare.fr</a></p>
<p class="em-m" style="margin:0;${s}">${frenchSpaces(esc(reason))}</p>
</td></tr>`;
}

/** Typographie française : espace insécable avant « : ; ? ! » (jamais de deux-points seul en début de ligne). */
const frenchSpaces = (html: string) => html.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : part.replace(/ ([:;?!])/g, '\u00a0$1'))).join('');

export function layout(o: LayoutOptions): string {
  return `<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting"><meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
<title>${esc(o.title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><style>td,p,a,span,h1,h2,strong{font-family:Arial,Helvetica,sans-serif !important}</style><![endif]-->
<style>${CSS}</style>
</head>
<body id="body" class="em-bg" style="margin:0;padding:0;background:${C.bg};word-spacing:normal">
${preheaderHtml(o.preheader)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="em-bg" style="background:${C.bg}"><tr><td align="center" class="em-outer" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto">
<tr><td class="em-card" style="background:${C.card};border:1px solid ${C.line};border-radius:16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${header(o.assets)}
${frenchSpaces(o.body)}
<tr><td style="height:16px;font-size:0;line-height:0">&nbsp;</td></tr>
</table></td></tr>
${footer(o.reason)}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>`;
}

/* ─────────────────────────── Blocs ─────────────────────────── */

/** Une rangée de contenu dans la carte. */
export const row = (inner: string, pad = '0 40px 24px') => `<tr><td class="em-pad" style="padding:${pad}">${inner}</td></tr>`;

export const h1 = (t: string) => `<h1 class="em-h em-h1" style="margin:0;font-family:${FONT};font-size:28px;line-height:34px;font-weight:800;letter-spacing:-.01em;color:${C.navy}">${t}</h1>`;
export const h2 = (t: string) => `<h2 class="em-h" style="margin:0 0 12px;font-family:${FONT};font-size:18px;line-height:24px;font-weight:700;color:${C.navy}">${t}</h2>`;
export const p = (html: string, extra = '') => `<p class="em-t" style="margin:0;font-family:${FONT};font-size:16px;line-height:24px;color:${C.text};${extra}">${html}</p>`;
export const small = (html: string, extra = '') => `<p class="em-m" style="margin:0;font-family:${FONT};font-size:13px;line-height:19px;color:${C.muted};${extra}">${html}</p>`;
export const link = (href: string, label: string, extra = '') => `<a class="em-a" href="${esc(href)}" style="color:${C.blueDark};${extra}">${label}</a>`;

/** Bouton d'action (orange, texte blanc 19 px gras : contraste AA « texte large »). Outlook : rectangle VML. */
export function button(href: string, label: string, width = 300): string {
  const h = esc(href), l = esc(label);
  return `<div class="em-btn"><!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${h}" style="height:54px;v-text-anchor:middle;width:${width}px" arcsize="22%" stroke="f" fillcolor="${C.orange}"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:19px;font-weight:bold">${l}</center></v:roundrect><![endif]--><!--[if !mso]><!--><a href="${h}" style="display:inline-block;background:${C.orange};color:#ffffff;font-family:${FONT};font-size:19px;line-height:24px;font-weight:700;text-decoration:none;text-align:center;padding:15px 28px;border-radius:12px;mso-hide:all">${l}</a><!--<![endif]--></div>`;
}

/** Bloc de prix : libellé, montant en grand, ligne de contexte, mention. */
export function priceBlock(o: { label: string; amount: string; context?: string; note?: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-soft" style="background:${C.blue50};border:1px solid #d6e2fc;border-radius:14px;padding:22px 24px">
${small(esc(o.label), 'font-weight:600;text-transform:uppercase;letter-spacing:.06em;font-size:12px')}
<p class="em-h em-big" style="margin:6px 0 0;font-family:${FONT};font-size:34px;line-height:40px;font-weight:800;letter-spacing:-.02em;color:${C.navy}">${o.amount}</p>
${o.context ? p(esc(o.context), 'margin-top:6px;font-weight:600') : ''}
${o.note ? small(esc(o.note), 'margin-top:10px') : ''}
</td></tr></table>`;
}

/** Tableau récapitulatif : libellé à gauche, valeur à droite (empilés sur mobile). Valeur en HTML déjà échappé. */
export function summaryTable(rows: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(([k, v], i) => {
    const top = i ? `border-top:1px solid ${C.line};` : '';
    return `<tr><td class="em-k em-m${i ? '' : ' em-first'}" width="38%" valign="top" style="${top}padding:10px 12px 10px 0;font-family:${FONT};font-size:14px;line-height:20px;color:${C.muted}">${esc(k)}</td><td class="em-v em-t" valign="top" style="${top}padding:10px 0;font-family:${FONT};font-size:15px;line-height:21px;font-weight:600;color:${C.navy}">${v}</td></tr>`;
  }).join('')}</table>`;
}

/** Encadré mis en avant (avertissement doux). */
export function callout(html: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-warn" style="background:${C.warnBg};border:1px solid ${C.warnLine};border-left:4px solid ${C.orange};border-radius:12px;padding:16px 18px">
<p class="em-warn-t" style="margin:0;font-family:${FONT};font-size:16px;line-height:24px;color:${C.warnText}">${html}</p></td></tr></table>`;
}

/** Étapes numérotées. */
export function steps(items: { when: string; text: string }[]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items.map((s, i) => `<tr>
<td width="44" valign="top" style="padding:${i ? '14px' : '0'} 0 0"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-num" width="30" height="30" align="center" valign="middle" style="width:30px;height:30px;border-radius:15px;background:${C.blue};color:#ffffff;font-family:${FONT};font-size:15px;font-weight:700;line-height:30px">${i + 1}</td></tr></table></td>
<td valign="top" style="padding:${i ? '14px' : '0'} 0 0">${p(`<strong class="em-h" style="color:${C.navy}">${esc(s.when)}</strong><br>${s.text}`)}</td></tr>`).join('')}</table>`;
}

/** Bloc de texte à copier (conserve les retours à la ligne). */
export function copyBlock(text: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-soft" style="background:${C.bg};border:1px dashed #c3ccd9;border-radius:12px;padding:16px 18px">
<p class="em-t" style="margin:0;font-family:${FONT};font-size:14px;line-height:21px;color:${C.text};white-space:pre-wrap">${esc(text).replace(/\n/g, '<br>')}</p></td></tr></table>`;
}

export const divider = () => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-line" style="border-top:1px solid ${C.line};font-size:0;line-height:0;height:1px">&nbsp;</td></tr></table>`;

/* ─────────────────────────── Texte brut ─────────────────────────── */

export const textTitle = (t: string) => `${t.toUpperCase()}\n${'-'.repeat(Math.min(t.length, 60))}`;
export const textRows = (fields: [string, string][]) => fields.map(([k, v]) => `${k} : ${v}`).join('\n');
export const textFooter = (reason: string) => `--\nMoveocompare · ${PHONE} · ${CONTACT} · ${SITE}/\n${reason}`;
