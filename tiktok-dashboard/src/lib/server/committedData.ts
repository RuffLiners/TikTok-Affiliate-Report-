// The published report, as committed by the GitHub "Weekly report" workflow (the only writer).
// data/latest.json      newest build that passed the validation gate
// data/status.json      ok, or stale since <date>: <reason> (drives the banner)
// data/reports/<d>.json every passed build, including backfills
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Scorecard } from '@/lib/scorecard'
import type { WeeklyReport } from '@/lib/types'

const DIR = join(process.cwd(), 'data')
const read = (f: string) => { try { const p = join(DIR, f); return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null } catch { return null } }

export interface Build { reportDate: string; publishedAt: string; runId: string; runUrl: string | null; report: any; scorecard: Scorecard; gate: { pass: boolean; checks: Array<{ name: string; pass: boolean; detail: string }> } }
export interface BuildStatus { state: 'ok' | 'stale'; lastGood: string | null; lastGoodAt?: string | null; staleSince?: string; reason?: string; runId?: string; runUrl?: string | null; checkedAt?: string }

export const loadLatestBuild = (): Build | null => read('latest.json')
export const loadBuildStatus = (): BuildStatus | null => read('status.json')
export const loadBuild = (reportDate: string): Build | null => (/^\d{4}-\d{2}-\d{2}$/.test(reportDate) ? read(`reports/${reportDate}.json`) : null)
export const listBuilds = (): string[] => read('reports/index.json') ?? []

/** The weekly report in the page's row shape (same mapping the old Supabase save used). */
export function asWeeklyReport(b: Build): WeeklyReport {
  const r = b.report
  return {
    id: b.reportDate, report_date: r.meta.reportDate, label: r.meta.label, data_window: r.meta.dataWindow, created_at: b.publishedAt,
    d30: r.d30, weekly_charts: r.weeklyCharts, monthly_charts: r.monthlyCharts, tables: r.tables, agents: r.agents ?? [], analysis: r.analysis,
  } as WeeklyReport
}
