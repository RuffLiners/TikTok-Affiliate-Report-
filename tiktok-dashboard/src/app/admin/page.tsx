'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ManageTab } from './ManageTab'

const WORKFLOW_URL = 'https://github.com/RuffLiners/TikTok-Affiliate-Report-/actions/workflows/weekly-report.yml'
const LINE_LABEL: Record<string, string> = { grossRevenue: 'Gross Revenue', gmv: 'GMV', gmvMaxSpend: 'GMV Max spend' }

interface BuildInfo {
  latest: { reportDate: string; publishedAt: string } | null
  status: { state: 'ok' | 'stale'; lastGood: string | null; staleSince?: string; reason?: string; runUrl?: string | null } | null
  sellerCenter: { week: string; weekEnd: string; missing: string[] } | null
}

function RunStatus() {
  const [info, setInfo] = useState<BuildInfo | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    fetch('/api/build-info', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setInfo).catch(e => setErr(String(e?.message ?? e)))
  }, [])

  const stale = info?.status?.state === 'stale'
  const missing = info?.sellerCenter?.missing ?? []
  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">Weekly report run</h2>
          <p className="text-xs text-gray-500 mt-1">
            Runs automatically every Monday 14:00 UTC (8 AM Central in winter) from GitHub Actions. It publishes only if every
            validation check passes. To backfill or re-run, open the workflow, click Run workflow and set report_date
            (the Sunday after the Sun to Sat week).
          </p>
        </div>
        <a href={WORKFLOW_URL} target="_blank" rel="noreferrer"
           className="shrink-0 text-sm font-medium bg-gray-900 text-white px-4 py-2 rounded-xl hover:bg-gray-700">
          Open workflow
        </a>
      </div>

      {err && <p className="text-xs text-red-600">Could not read run status: {err}</p>}
      {info && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`rounded-xl px-4 py-3 ${stale ? 'bg-amber-50' : 'bg-green-50'}`}>
            <p className={`text-xs font-semibold ${stale ? 'text-amber-800' : 'text-green-800'}`}>
              {stale ? `Stale since ${info.status?.staleSince ?? 'unknown'}` : `Live: ${info.latest?.reportDate ?? 'unknown'}`}
            </p>
            <p className="text-xs text-gray-600 mt-1 break-words">
              {stale ? info.status?.reason : `Published ${info.latest?.publishedAt?.slice(0, 16).replace('T', ' ')} UTC`}
            </p>
            {info.status?.runUrl && <a href={info.status.runUrl} target="_blank" rel="noreferrer" className="text-xs underline text-gray-500">last run</a>}
          </div>
          <div className={`rounded-xl px-4 py-3 ${missing.length ? 'bg-amber-50' : 'bg-green-50'}`}>
            <p className={`text-xs font-semibold ${missing.length ? 'text-amber-800' : 'text-green-800'}`}>
              Seller Center check, week {info.sellerCenter?.week} to {info.sellerCenter?.weekEnd}
            </p>
            <p className="text-xs text-gray-600 mt-1">
              {missing.length
                ? `Missing: ${missing.map(m => LINE_LABEL[m] ?? m).join(', ')}. Enter below under Weekly Seller Center check or the run blocks.`
                : 'All three values entered.'}
            </p>
          </div>
        </div>
      )}
    </section>
  )
}

export default function AdminPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-100 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-base font-semibold text-gray-900">Weekly Report Admin</h1>
            <p className="text-xs text-gray-400 mt-0.5">Ruff Liners · TikTok Shop</p>
          </div>
          <Link href="/dashboard" className="text-xs text-gray-400 hover:text-gray-600">← Dashboard</Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-6 py-8 space-y-6">
        <RunStatus />
        <ManageTab />
      </main>
    </div>
  )
}
