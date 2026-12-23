import type { NextConfig } from 'next';
import { redirectRules, rewriteRules } from './lib/site/routes.mjs';

const nextConfig: NextConfig = {
  // Pas de redirection automatique (308) pour le « / » final : nos propres règles répondent en 301
  skipTrailingSlashRedirect: true,
  poweredByHeader: false,
  async redirects() {
    return redirectRules();
  },
  async rewrites() {
    return { beforeFiles: rewriteRules(), afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      { source: '/assets/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/css/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, must-revalidate' }] },
      { source: '/js/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, must-revalidate' }] },
    ];
  },
};

export default nextConfig;
