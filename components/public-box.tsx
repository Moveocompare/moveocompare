// Gabarit des petites pages publiques (réponse à une relance, désinscription) : logo + carte centrée.
import type { ReactNode } from 'react';

export function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <link rel="stylesheet" href="/css/site.min.css" precedence="default" />
      <link rel="stylesheet" href="/css/admin.css" precedence="high" />
      <main className="pub-box"><div className="pub-box__card"><a href="/"><img src="/brand/logo.svg" alt="Moveocompare" width="190" height="32" /></a>{children}</div></main>
    </>
  );
}

