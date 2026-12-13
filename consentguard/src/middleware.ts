import { NextResponse, type NextRequest } from 'next/server';

/**
 * Edge middleware for /api/v1:
 *  - CORS: only origins listed in CORS_ORIGINS (comma-separated) get cross-origin access.
 *  - Preflight (OPTIONS) is answered here without touching the database.
 * Same-origin requests from the UI are unaffected.
 */
const allowed = (process.env.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export function middleware(req: NextRequest) {
  const origin = req.headers.get('origin');
  const corsAllowed = !!origin && allowed.includes(origin);
  const cors = (res: NextResponse) => {
    if (corsAllowed && origin) {
      res.headers.set('Access-Control-Allow-Origin', origin);
      res.headers.set('Vary', 'Origin');
      res.headers.set('Access-Control-Allow-Credentials', 'true');
      res.headers.set('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
      res.headers.set('Access-Control-Max-Age', '600');
    }
    return res;
  };
  if (req.method === 'OPTIONS') return cors(new NextResponse(null, { status: 204 }));
  return cors(NextResponse.next());
}

export const config = { matcher: '/api/v1/:path*' };
