import { NextResponse } from 'next/server'

/**
 * The GitHub "Weekly report" workflow is the only writer of the published report: it commits tiktok-dashboard/data/
 * after the validation gate passes and Vercel deploys that commit. Every other path that used to write a report or a
 * scorecard (pasted reports, in-app generation, Vercel crons, the scorecard backfill) now answers 410.
 */
export function retired(what: string): NextResponse {
  return NextResponse.json({
    error: `${what} is retired. The GitHub "Weekly report" workflow is the only writer of the published report (run it from Actions with a report_date to backfill).`,
  }, { status: 410 })
}
