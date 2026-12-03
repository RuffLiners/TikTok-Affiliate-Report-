'use client'

import Link from 'next/link'
import { WeeklyReport, Goals } from '@/lib/types'
import { D30Content } from './D30Content'
import { ScorecardCard } from './ScorecardCard'
import type { Scorecard } from '@/lib/scorecard'

interface Props {
  report: WeeklyReport | null
  goals: Goals | null
  scorecard?: Scorecard | null
  scorecardMeta?: { publishedAt: string | null; audit: string; health?: { status: 'PASS' | 'WARN' | 'FAIL'; problems: Array<{ level: 'FAIL' | 'WARN'; text: string }> } | null } | null
}

// Read-only. The GitHub "Weekly report" workflow is the only writer of this data (see WEEKLY-RUN.md).
export default function LiveDashboard({ report, scorecard = null, scorecardMeta = null }: Props) {
  return (
    <div className="space-y-6">
      <ScorecardCard scorecard={scorecard} meta={scorecardMeta} />
      <div>
        <h2 className="text-base font-semibold text-gray-900">Last 30 Days</h2>
        <p className="text-xs text-gray-400 mt-0.5">
          {report ? `${report.data_window} · report from ${report.label}` : 'No published build yet'}
          {' · '}<Link href="/admin" className="underline hover:text-gray-600">run status</Link>
        </p>
      </div>
      {report && <D30Content report={report} />}
    </div>
  )
}
