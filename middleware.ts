import { NextResponse, type NextRequest } from 'next/server';

// crm.madvertlabs.com serves only the Madvert Labs Patches CRM: the bare domain opens /patches and the
// funnel pages are not shown there. Other hosts (the Billys funnel domain) pass through untouched.
const CRM_HOSTS = (process.env.CRM_HOSTS || 'crm.madvertlabs.com').split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);

function crmPath(path: string): boolean {
  return (
    path === '/patches' ||
    path.startsWith('/patches/') ||
    path.startsWith('/api/crm/') ||
    path.startsWith('/api/admin/') ||
    path === '/crm-sw.js' ||
    path.startsWith('/crm/') ||
    path.startsWith('/assets/') ||
    path.startsWith('/a/')
  );
}

export function middleware(req: NextRequest) {
  const host = (req.headers.get('host') || '').toLowerCase().split(':')[0];
  const path = req.nextUrl.pathname;
  // The CRM pages always open on the Madvert domain, so notifications, installed apps and links show
  // crm.madvertlabs.com and never a client's funnel domain. APIs stay reachable on both hosts.
  if (!CRM_HOSTS.includes(host)) {
    const crmHost = CRM_HOSTS[0];
    if (crmHost && host && host !== 'localhost' && !host.endsWith('.vercel.app') && (path === '/patches' || path.startsWith('/patches/') || path.startsWith('/admin'))) {
      const to = new URL(path.replace(/^\/admin/, '/patches') + req.nextUrl.search, `https://${crmHost}`);
      return NextResponse.redirect(to, 308);
    }
    return NextResponse.next();
  }
  if (crmPath(path)) return NextResponse.next();
  const url = req.nextUrl.clone();
  const old = req.nextUrl.pathname.startsWith('/admin');
  url.pathname = old ? req.nextUrl.pathname.replace(/^\/admin/, '/patches') : '/patches';
  if (!old) url.search = '';
  return NextResponse.redirect(url, 307);
}

export const config = { matcher: ['/((?!_next/|favicon.ico|robots.txt).*)'] };
