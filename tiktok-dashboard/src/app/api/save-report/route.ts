import { retired } from '@/lib/server/retired'

export const dynamic = 'force-dynamic'

export async function POST() {
  return retired('Pasting a report')
}
