// Vérification d'une candidature partenaire envoyée par le formulaire public.
import { parseDepts, OPTIONS, FORMULES } from './model';
import type { Row } from './data';

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const arr = (v: unknown, allowed: string[]) => (Array.isArray(v) ? v : v == null ? [] : [v]).map(String).filter((x) => allowed.includes(x));

export function validateApplication(b: Record<string, unknown>): { ok: true; app: Row } | { ok: false; error: string } {
  const siren = str(b.siren, 20).replace(/\s/g, '');
  const tel = str(b.telephone, 30), email = str(b.email, 160).toLowerCase();
  const app = {
    raison_sociale: str(b.raison_sociale, 160), siren, registre_numero: str(b.registre_numero, 60), contact_nom: str(b.contact_nom, 120),
    telephone: tel, whatsapp: str(b.whatsapp, 30) || null, email,
    dep_depart: parseDepts(str(b.dep_depart, 400)), dep_arrivee: parseDepts(str(b.dep_arrivee, 400)),
    formules: arr(b.formules, Object.keys(FORMULES)), options: arr(b.options, Object.keys(OPTIONS)),
    volume_max: /^\d+([.,]\d+)?$/.test(str(b.volume_max, 10)) ? Number(str(b.volume_max, 10).replace(',', '.')) : null,
    message: str(b.message, 2000) || null,
  };
  if (!app.raison_sociale || !app.contact_nom || !app.registre_numero) return { ok: false, error: 'Complétez la raison sociale, le contact et le numéro au registre.' };
  if (!/^\d{9}$/.test(siren)) return { ok: false, error: 'Le SIREN fait 9 chiffres.' };
  if (tel.replace(/\D/g, '').length < 9) return { ok: false, error: 'Numéro de téléphone invalide.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { ok: false, error: 'Adresse e-mail invalide.' };
  if (!app.dep_depart.length || !app.dep_arrivee.length) return { ok: false, error: 'Indiquez les départements couverts (ex. 75, 92 ou « toute la France »).' };
  if (b.consentement !== 'oui' && b.consentement !== true) return { ok: false, error: 'Cochez la case de consentement pour envoyer votre candidature.' };
  return { ok: true, app };
}

