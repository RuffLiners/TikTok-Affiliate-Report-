'use client'
import { useState } from 'react'
import { Cell, LINES, LineDef, LineKey, Scorecard, MonthPeriod, WeekPeriod, pctChange } from '@/lib/scorecard'

type Tab = 'all' | 'weekly' | 'monthly'

function fmtVal(def: LineDef, v: number): string {
  if (def.kind === 'money') return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 })
  if (def.kind === 'ratio') return v.toFixed(2) + 'x'
  return v.toLocaleString('en-US')
}
const Chip = ({ children, tone = 'gray' }: { children: React.ReactNode; tone?: 'gray' | 'amber' | 'blue' }) => (
  <span className={`ml-1.5 align-middle text-[10px] leading-none px-1.5 py-0.5 rounded-full font-medium ${
    tone === 'amber' ? 'bg-amber-50 text-amber-700 border border-amber-200' : tone === 'blue' ? 'bg-blue-50 text-blue-700 border border-blue-100' : 'bg-gray-100 text-gray-500'}`}>{children}</span>
)

function CellView({ def, cell, value }: { def: LineDef; cell: Cell; value?: number | null }) {
  const v = value === undefined ? cell.value : value
  if (v == null) {
    return <span className="text-gray-300">no data{def.sellerCenter && !cell.confirmed && <Chip tone="amber">not yet confirmed</Chip>}</span>
  }
  return (
    <span className="text-gray-900 tabular-nums">
      {fmtVal(def, v)}
      {def.sellerCenter && !cell.confirmed && <Chip tone="amber">not yet confirmed</Chip>}
      {cell.source === 'manual' || cell.source === 'seller_center' ? <Chip tone="blue">{cell.source === 'manual' ? 'manual' : 'Seller Center'}</Chip> : null}
    </span>
  )
}
const Pct = ({ v }: { v: number | null }) => v == null ? <span className="text-gray-300">n/a</span>
  : <span className={v > 0 ? 'text-green-600' : v < 0 ? 'text-red-600' : 'text-gray-500'}>{v > 0 ? '+' : ''}{v}%</span>

const th = 'text-left text-[11px] font-semibold text-gray-400 uppercase tracking-wider px-3 py-2 whitespace-nowrap'
const td = 'px-3 py-2 text-sm whitespace-nowrap'
const RoiSub = ({ v }: { v: number | null }) => <div className="text-[10px] text-gray-400">ROI vs shop GMV {v == null ? 'n/a' : v.toFixed(2) + 'x'}</div>

function LabelCol({ def }: { def: LineDef }) {
  return <td className={`${td} text-gray-700 sticky left-0 bg-white`}><span className="text-gray-300 mr-2 tabular-nums">{def.n}</span>{def.label}</td>
}

/** Contest affiliates is a monthly count: weekly and all-time views leave it out. */
const NOT_MONTHLY_ONLY = LINES.filter(l => l.key !== 'contestAffiliates')

function AllTime({ sc }: { sc: Scorecard }) {
  const p = sc.allTime
  return (
    <table className="w-full"><thead><tr><th className={th}>Line</th><th className={th}>All time since launch (Oct 2025 to {sc.dataThrough})</th></tr></thead>
      <tbody>{NOT_MONTHLY_ONLY.map(def => (
        <tr key={def.key} className="border-t border-gray-50"><LabelCol def={def} />
          <td className={td}><CellView def={def} cell={p.lines[def.key]} />{p.lines[def.key].note && p.lines[def.key].value != null && <span className="ml-2 text-[10px] text-gray-400">{p.lines[def.key].note}</span>}
            {def.key === 'gmvMaxRoi' && <RoiSub v={p.roiVsShopGmv} />}</td></tr>))}</tbody></table>
  )
}

function Weekly({ sc, all }: { sc: Scorecard; all: boolean }) {
  const w = all && sc.weeklyAll ? sc.weeklyAll : sc.weekly
  return (
    <div className="overflow-x-auto"><table className="w-full"><thead><tr>
      <th className={`${th} sticky left-0 bg-white`}>Line</th>
      <th className={th}>% change vs prior week</th><th className={th}>Week of {w[0].start}</th>
      {w.slice(1).map((x: WeekPeriod) => <th key={x.key} className={th}>{x.start.slice(5)}</th>)}
    </tr></thead><tbody>{NOT_MONTHLY_ONLY.map(def => (
      <tr key={def.key} className="border-t border-gray-50"><LabelCol def={def} />
        <td className={td}><Pct v={w[0].changes[def.key]} /></td>
        <td className={`${td} bg-gray-50/50`}><CellView def={def} cell={w[0].lines[def.key]} />{def.key === 'gmvMaxRoi' && <RoiSub v={w[0].roiVsShopGmv} />}</td>
        {w.slice(1).map(x => <td key={x.key} className={`${td} text-gray-600`}><CellView def={def} cell={x.lines[def.key]} />{def.key === 'gmvMaxRoi' && <RoiSub v={x.roiVsShopGmv} />}</td>)}
      </tr>))}</tbody></table>
      <p className="text-[11px] text-gray-400 mt-2 px-3">Sunday to Saturday weeks, most recent complete week first. Percent change compares the newest week with the week in the next column. ROI = Gross Revenue / GMV Max spend; the revenue is on TikTok's co-funded basis, so it can exceed shop GMV. ROI vs shop GMV = shop GMV / spend.</p></div>
  )
}

function Monthly({ sc }: { sc: Scorecard }) {
  const cur: MonthPeriod = sc.monthly[0]
  const hist = sc.monthly.slice(1)
  const prev: MonthPeriod | undefined = hist[0]
  // A part month against a full month would always look like a drop, so a month in progress compares its month-end
  // estimate with the prior month. Counts of distinct people have no estimate, so they show n/a until the month ends.
  const change = (k: LineKey): number | null => !prev ? null : pctChange(cur.partial ? cur.projected?.[k] ?? null : cur.lines[k].value, prev.lines[k].value)
  // One table: the current month, its month-end estimate, then every earlier month on the same row
  return (
    <div className="overflow-x-auto">
      <table className="w-full"><thead><tr>
        <th className={`${th} sticky left-0 bg-white`}>Line</th>
        <th className={th}>% change vs {prev ? prev.key : 'prior month'}{cur.partial && <Chip>from estimate</Chip>}</th>
        <th className={th}>{cur.key}{cur.partial ? ` to date (${cur.daysElapsed} of ${cur.daysInMonth} days)` : ''}</th>
        {cur.partial && <th className={th}>{cur.key} month-end <Chip>estimate</Chip></th>}
        {hist.map(m => <th key={m.key} className={th}>{m.key}</th>)}
      </tr></thead><tbody>{LINES.map(def => (
        <tr key={def.key} className="border-t border-gray-50"><LabelCol def={def} />
          <td className={td}><Pct v={change(def.key)} /></td>
          <td className={`${td} bg-gray-50/50`}><CellView def={def} cell={cur.lines[def.key]} />{cur.through?.[def.key] && cur.lines[def.key].value != null && <div className="text-[10px] text-amber-600">through {cur.through[def.key]!.slice(5)}</div>}{def.key === 'gmvMaxRoi' && <RoiSub v={cur.roiVsShopGmv} />}</td>
          {cur.partial && <td className={`${td} bg-gray-50/50`}>
            {def.distinct ? <span className="text-gray-400 text-xs">to date only</span>
              : cur.projected && cur.projected[def.key as LineKey] != null ? <span className="tabular-nums text-gray-900">{fmtVal(def, cur.projected[def.key]!)}</span>
              : <span className="text-gray-300">no data</span>}
            {def.key === 'gmvMaxRoi' && <RoiSub v={cur.projectedRoiVsShopGmv} />}
          </td>}
          {hist.map(m => <td key={m.key} className={`${td} text-gray-600`}><CellView def={def} cell={m.lines[def.key]} />{def.key === 'gmvMaxRoi' && <RoiSub v={m.roiVsShopGmv} />}</td>)}
        </tr>))}</tbody></table>
      {cur.partial && <p className="text-[11px] text-gray-400 mt-2 px-3">Newest month first. A line marked "through" has data only to that day (the source lags) and its estimate uses its own days. While the month is in progress, percent change compares the month-end estimate with the prior full month. Estimate = (month to date / days elapsed) x days in month, recomputed on every report. ROI is projected revenue divided by projected spend. Counts of distinct people are not projected.</p>}
    </div>
  )
}

type HealthView = { status: 'PASS' | 'WARN' | 'FAIL'; problems: Array<{ level: 'FAIL' | 'WARN'; text: string }> }
export function ScorecardCard({ scorecard, meta }: { scorecard: Scorecard | null; meta: { publishedAt: string | null; audit: string; health?: HealthView | null } | null }) {
  const [tab, setTab] = useState<Tab>('weekly')
  const [showAll, setShowAll] = useState(false)
  if (!scorecard) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-5 py-4">
        <h2 className="text-base font-semibold text-gray-900">Scorecard</h2>
        <p className="text-xs text-gray-400 mt-1">No scorecard published yet. The Monday run publishes it; until then there is nothing to show.</p>
      </div>
    )
  }
  const warns = scorecard.issues.filter(i => i.severity === 'warn')
  const infos = scorecard.issues.filter(i => i.severity === 'info')
  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Scorecard</h2>
          <p className="text-xs text-gray-400 mt-0.5">As of {scorecard.asOf}, data through {scorecard.dataThrough}{meta?.publishedAt ? ` · published ${meta.publishedAt.slice(0, 10)}` : ''} · rules {meta?.audit ?? 'n/a'}{meta?.health ? <> · data health <span className={meta.health.status === 'FAIL' ? 'text-red-600 font-semibold' : meta.health.status === 'WARN' ? 'text-amber-600 font-semibold' : 'text-green-600'}>{meta.health.status}</span></> : null}</p>
        </div>
        <div className="flex gap-1 bg-gray-100 rounded-lg p-0.5">
          {([['all', 'All time'], ['weekly', 'Weekly'], ['monthly', 'Monthly']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`text-xs font-medium px-3 py-1.5 rounded-md ${tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>{l}</button>
          ))}
        </div>
      </div>
      {meta?.health && meta.health.status !== 'PASS' && (
        <div role="alert" className={`mx-5 mt-3 rounded-lg px-4 py-3 border ${meta.health.status === 'FAIL' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200'}`}>
          <p className={`text-xs font-semibold mb-1 ${meta.health.status === 'FAIL' ? 'text-red-800' : 'text-amber-800'}`}>{meta.health.status === 'FAIL' ? 'Do not rely on this scorecard yet' : 'Scorecard notices'}</p>
          <ul className="list-disc pl-4 space-y-0.5">{meta.health.problems.map((p, i) => <li key={i} className={`text-xs ${p.level === 'FAIL' ? 'text-red-800' : 'text-amber-800'}`}>{p.text}</li>)}</ul>
        </div>
      )}
      <div className="px-2 py-3">
        {tab === 'all' && <AllTime sc={scorecard} />}
        {tab === 'weekly' && (
          <>
            {scorecard.weeklyAll && (
              <div className="px-3 pb-2"><button onClick={() => setShowAll(v => !v)} className="text-xs text-gray-500 underline">
                {showAll ? 'Show last 13 weeks' : `Show full year (${scorecard.weeklyAll.length} weeks)`}</button></div>
            )}
            <Weekly sc={scorecard} all={showAll} />
          </>
        )}
        {tab === 'monthly' && <Monthly sc={scorecard} />}
      </div>
      {scorecard.issues.length > 0 && (
        <div className="mx-5 mb-4 bg-amber-50 border border-amber-100 rounded-lg px-4 py-3">
          <p className="text-xs font-semibold text-amber-800 mb-1">Issues ({warns.length} to act on{infos.length ? `, ${infos.length} for information` : ''})</p>
          <ul className="list-disc pl-4 space-y-0.5">{[...warns, ...infos].map(i => <li key={i.id} className={`text-xs ${i.severity === 'warn' ? 'text-amber-800' : 'text-gray-500'}`}>{i.text}</li>)}</ul>
        </div>
      )}
    </div>
  )
}
