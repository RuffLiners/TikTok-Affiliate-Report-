import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'

const secret = new TextEncoder().encode(process.env.AUTH_SECRET!)
// /api/publish-report has no browser cookie: it checks its own bearer token (REPORT_PUBLISH_TOKEN)
// /api/cron/* is called by Vercel Cron and checks CRON_SECRET itself
// /api/scorecard-audit and /api/admin/euka-probe accept an admin cookie or a machine token and check both themselves
// /api/build-info is read by the workflow deploy check, the watchdog and the Monday Seller Center check: no numbers, entered yes/no only
const PUBLIC = ['/api/build-info', '/login', '/api/auth', '/api/publish-report', '/api/cron/', '/api/scorecard-audit', '/api/admin/euka-probe', '/api/admin/report-preview']

// Routes that require full admin auth — view-only users are redirected to dashboard
const ADMIN_ROUTES = ['/admin', '/api/admin', '/api/save-report']

export default async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname
  if (PUBLIC.some(p => path.startsWith(p))) return NextResponse.next()

  const authToken = req.cookies.get('rl-auth')?.value
  const viewToken = req.cookies.get('rl-view')?.value

  const isAdminRoute = ADMIN_ROUTES.some(p => path.startsWith(p))

  if (isAdminRoute) {
    if (!authToken) {
      return NextResponse.redirect(new URL(viewToken ? '/dashboard' : '/login', req.url))
    }
    try {
      await jwtVerify(authToken, secret)
      return NextResponse.next()
    } catch {
      return NextResponse.redirect(new URL('/login', req.url))
    }
  }

  // All other routes: allow view-only cookie OR valid admin JWT
  if (viewToken) return NextResponse.next()

  if (!authToken) return NextResponse.redirect(new URL('/login', req.url))
  try {
    await jwtVerify(authToken, secret)
    return NextResponse.next()
  } catch {
    return NextResponse.redirect(new URL('/login', req.url))
  }
}

export const config = { matcher: ['/((?!_next|favicon.ico).*)'] }
