import { retired } from '@/lib/server/retired'

export const dynamic = 'force-dynamic'

export async function GET() {
  return retired('The Vercel scorecard watchdog cron')
}
