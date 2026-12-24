// Back-office : toute page /admin (sauf la connexion) exige une session. Le jeton d'accès
// est renouvelé ici quand il expire (les pages ne peuvent pas écrire de cookie).
// La vérification complète (Supabase + table admins) est faite par chaque page et action.
import { NextResponse, type NextRequest } from 'next/server';
import { AT, RT, decode, refresh, cookieOpts } from '@/lib/admin/auth';

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const open = pathname === '/admin/connexion' || pathname.startsWith('/admin/connexion/');
  const at = req.cookies.get(AT)?.value, rt = req.cookies.get(RT)?.value;
  const exp = at ? decode(at).exp || 0 : 0;
  const fresh = at && exp * 1000 > Date.now() + 60_000;

  let res: NextResponse;
  if (fresh || open) res = NextResponse.next();
  else if (rt) {
    try {
      const r = await refresh(rt);
      if (r.ok && r.data.access_token) {
        req.cookies.set(AT, r.data.access_token);
        req.cookies.set(RT, r.data.refresh_token);
        res = NextResponse.next({ request: { headers: req.headers } });
        res.cookies.set(AT, r.data.access_token, cookieOpts(r.data.expires_in || 3600));
        res.cookies.set(RT, r.data.refresh_token, cookieOpts(60 * 60 * 24 * 30));
      } else res = NextResponse.redirect(new URL('/admin/connexion', req.url));
    } catch { res = NextResponse.redirect(new URL('/admin/connexion', req.url)); }
  } else res = NextResponse.redirect(new URL('/admin/connexion', req.url));

  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'no-store');
  res.headers.set('Referrer-Policy', 'same-origin');
  res.headers.set('X-Frame-Options', 'DENY');
  return res;
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
