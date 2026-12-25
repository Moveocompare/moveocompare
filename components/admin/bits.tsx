// Éléments d'affichage partagés par les pages du back-office (rendus côté serveur).
import type { ReactNode } from 'react';
import { STATUT_LABEL, COMMISSION_LABEL, APP_STATUT_LABEL } from '@/lib/admin/model';

export type SP = Promise<Record<string, string | string[] | undefined>>;
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || '';

export function Flash({ sp }: { sp: Record<string, string | string[] | undefined> }) {
  const ok = one(sp.ok), err = one(sp.err);
  const n = one(sp._);
  if (err) return <p key={n} data-n={n} className="adm-flash adm-flash--err" role="alert">{err}</p>;
  if (ok) return <p key={n} data-n={n} className="adm-flash" role="status">{ok}</p>;
  return null;
}

/** Contenu d'une page : remonté à chaque action (les champs reprennent les valeurs enregistrées). */
export const Page = ({ sp, children }: { sp: Record<string, string | string[] | undefined>; children: ReactNode }) => <div key={one(sp._) || 'page'}>{children}</div>;

export const Badge = ({ k, children }: { k: string; children: ReactNode }) => <span className={`adm-badge adm-badge--${k}`}>{children}</span>;
export const StatutBadge = ({ s }: { s: string }) => <Badge k={s}>{STATUT_LABEL[s as never] || s}</Badge>;
export const ComBadge = ({ s }: { s: string }) => <Badge k={s}>{COMMISSION_LABEL[s] || s}</Badge>;
export const AppBadge = ({ s }: { s: string }) => <Badge k={s}>{APP_STATUT_LABEL[s] || s}</Badge>;
export const HZ = () => <Badge k="hz">HORS ZONE</Badge>;

export function Head({ title, sub, back, children }: { title: string; sub?: ReactNode; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <>
      {back && <a className="adm-back" href={back.href}>← {back.label}</a>}
      <div className="adm-head">
        <h1>{title}</h1>
        {children}
        {sub && <p className="adm-head__sub">{sub}</p>}
      </div>
    </>
  );
}

/** Le site public garde la base de données hors de portée du navigateur : message clair si elle manque. */
export function NoDb() {
  return <div className="adm-card"><h2>Base de données non configurée</h2><p className="adm-note">La variable DATABASE_URL est absente sur ce serveur.</p></div>;
}

/** Pagination des listes : 50 lignes par page. href(n) donne l'adresse de la page n. */
export const PER_PAGE = 50;
export const pageOf = (sp: Record<string, string | string[] | undefined>) => Math.max(1, Number(one(sp.page)) || 1);
export function Pager({ page, total, href }: { page: number; total: number; href: (n: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  if (pages <= 1) return null;
  return (
    <nav className="adm-actions" style={{ marginTop: 16 }} aria-label="Pages">
      {page > 1 && <a className="btn btn--ghost" href={href(page - 1)}>← Précédents</a>}
      <span className="adm-note">Page {page} sur {pages}</span>
      {page < pages && <a className="btn btn--ghost" href={href(page + 1)}>Suivants →</a>}
    </nav>
  );
}
