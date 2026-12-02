import { NextResponse } from 'next/server'
import { loadBuildStatus, loadLatestBuild } from '@/lib/server/committedData'

export const dynamic = 'force-dynamic'

/** Which committed build this deployment serves. The workflow polls it to verify the deploy; the daily watchdog reads it. No report numbers. */
export async function GET() {
  const b = loadLatestBuild()
  return NextResponse.json({
    latest: b ? { reportDate: b.reportDate, publishedAt: b.publishedAt, runId: b.runId } : null,
    status: loadBuildStatus(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  })
}
