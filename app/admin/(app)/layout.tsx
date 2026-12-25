// Gabarit des pages du back-office : session vérifiée, menu (barre du haut sur iPhone, colonne sur ordinateur).
import type { ReactNode } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { requireSession, adminTx } from '@/lib/admin/session';
import { NavLinks, InstantNav } from '@/components/admin/ui';
import { logout } from '../auth-actions';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const a = await requireSession();
  const c = await adminTx(a.claims, async (tx) => (await tx`select
      (select count(*)::int from public.leads where statut = 'nouveau') as leads,
      (select count(*)::int from public.applications where statut = 'a_verifier') as apps`)[0]).catch((e) => { unstable_rethrow(e); return { leads: 0, apps: 0 }; }); // base indisponible : compteurs à 0 ; non admin : connexion
  const items = [
    { href: '/admin', label: 'Tableau de bord' },
    { href: '/admin/leads', label: 'Leads', count: c.leads as number },
    { href: '/admin/partenaires', label: 'Partenaires' },
    { href: '/admin/candidatures', label: 'Candidatures', count: c.apps as number },
    { href: '/admin/avis', label: 'Avis' },
    { href: '/admin/emails', label: 'E-mails' },
    { href: '/admin/reglages', label: 'Réglages' },
  ];
  return (
    <div className="adm">
      <header className="adm-top">
        <a href="/admin" className="adm-top__logo"><img src="/brand/logo.svg" alt="Moveocompare" width="156" height="26" /></a>
        <nav className="adm-side" aria-label="Menu du back-office">
          <ul className="adm-nav__list">
            <NavLinks items={items} />
            <li><form action={logout}><button type="submit">Déconnexion</button></form></li>
          </ul>
        </nav>
        <details className="adm-nav">
          <summary aria-label="Menu">Menu</summary>
          <ul className="adm-nav__list">
            <NavLinks items={items} />
            <li><form action={logout}><button type="submit">Déconnexion</button></form></li>
          </ul>
        </details>
      </header>
      <main className="adm-main" id="contenu">{children}</main>
      <InstantNav />
    </div>
  );
}
