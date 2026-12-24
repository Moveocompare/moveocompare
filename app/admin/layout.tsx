// Back-office : feuille du site (jetons du design system) + feuille du back-office. Jamais indexé.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: { default: 'Back-office · Moveocompare', template: '%s · Back-office Moveocompare' },
  robots: { index: false, follow: false, nocache: true },
  icons: { icon: '/brand/favicon.svg' },
};
export const dynamic = 'force-dynamic';

export default function AdminRoot({ children }: { children: ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/css/site.min.css" precedence="default" />
      <link rel="stylesheet" href="/css/admin.css" precedence="high" />
      {children}
    </>
  );
}
