import { NextResponse } from 'next/server'
import { loadBuildStatus, loadLatestBuild } from '@/lib/server/committedData'
import { supabaseAdmin } from '@/lib/supabase'
import { weekRanges } from '@/lib/scorecard'

export const dynamic = 'force-dynamic'

const GATE_LINES = ['grossRevenue', 'gmv', 'gmvMaxSpend'] as const
const laToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

/**
 * Public, no report numbers. Which committed build this deployment serves (the workflow polls it to verify the deploy;
 * the daily watchdog reads it), and whether the Seller Center values the next gate needs are entered (yes/no per line).
 */
export async function GET() {
  const b = loadLatestBuild()
  const week = weekRanges(laToday(), 1)[0]
  let sellerCenter: { week: string; weekEnd: string; entered: Record<string, boolean>; missing: string[]; error?: string }
  try {
    const { data, error } = await supabaseAdmin().from('scorecard_manual').select('line')
      .eq('period_type', 'month_check').eq('period_key', week.key).in('line', [...GATE_LINES])
    if (error) throw new Error(error.message)
    const have = new Set((data ?? []).map(r => r.line))
    const entered = Object.fromEntries(GATE_LINES.map(l => [l, have.has(l)]))
    sellerCenter = { week: week.key, weekEnd: week.end, entered, missing: GATE_LINES.filter(l => !have.has(l)) }
  } catch (e) {
    sellerCenter = { week: week.key, weekEnd: week.end, entered: {}, missing: [...GATE_LINES], error: String((e as Error).message).slice(0, 200) }
  }
  return NextResponse.json({
    latest: b ? { reportDate: b.reportDate, publishedAt: b.publishedAt, runId: b.runId } : null,
    status: loadBuildStatus(),
    sellerCenter,
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  })
}
