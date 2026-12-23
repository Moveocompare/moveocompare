// Gabarit racine : <html lang="fr"> et <body>. Le contenu de chaque page vient du moteur de pages.
import type { Viewport } from 'next';
import type { ReactNode } from 'react';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
