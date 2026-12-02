// Validation gate: every check must pass or nothing is published. Pure (no I/O) so the tests cover it fully.
// Checks (pipeline/config/gate.json holds the settings):
//   1. window       30-day window ends within windowMaxLagDays of the run date
//   2. levels       per-level sums equal the totals (d30 and the newest week), plus Euka source cross-checks
//   3. zeroDrop     no metric falls to 0 from above 0 week over week unless flagged for this report date
//   4. scorecard    the newest complete scorecard week has a value on every enabled line
//   5. sellerCenter Gross Revenue, GMV and GMV Max spend within the tolerance of the Seller Center entry for that week

export interface GateConfig {
  windowMaxLagDays: number
  sellerCenterTolerancePct: number
  sellerCenterLines: string[]
  enabledLines: string[]
  zeroDropFlags: Record<string, string[]>
}
export interface Check { name: string; pass: boolean; detail: string }
export interface GateInput {
  runDate: string                          // YYYY-MM-DD, the report date
  report: any                              // the weekly report JSON
  controls: any                            // build_report.py controls (totals counted without levels)
  scorecard: any                           // built Scorecard
  sources: { activeCreators?: number | null; samplesShipped?: number | null } // Euka overview for the same 30 days
  previous: { report?: any; scorecard?: any } | null // last published (good) build
  sellerCenter: Record<string, number>     // line -> value entered for the newest scorecard week
  config: GateConfig
}
export interface GateResult { pass: boolean; checks: Check[]; failures: string[] }

const DAY = 86_400_000
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY)
const L = [1, 2, 3, 4, 5, 6, 7]
const fmt = (n: unknown) => (typeof n === 'number' ? (Number.isInteger(n) ? String(n) : n.toFixed(2)) : String(n))

export function runGate(g: GateInput): GateResult {
  const checks: Check[] = []
  const add = (name: string, pass: boolean, detail: string) => checks.push({ name, pass, detail })
  const r = g.report, d = r?.d30 ?? {}

  // 1. window
  const end = r?.meta?.d30Window?.end
  if (!end) add('window', false, 'report has no meta.d30Window.end')
  else {
    const lag = days(end, g.runDate)
    add('window', lag >= 0 && lag <= g.config.windowMaxLagDays, `30-day window ${r.meta.d30Window.start} to ${end} ends ${lag} day(s) before the run date ${g.runDate} (limit ${g.config.windowMaxLagDays})`)
  }

  // 2. level sums equal totals
  const metrics: Array<[string, number]> = [['creators', 0], ['newCreators', 0], ['videos', 0], ['views', 0], ['gmv', 0.5], ['msgs', 0], ['samples', 0]]
  for (const [k, tol] of metrics) {
    const vals = L.map(n => d.tiers?.[`l${n}`]?.[k])
    if (vals.some(v => typeof v !== 'number') || typeof d[k] !== 'number') { add(`levels.d30.${k}`, false, `missing level or total value for ${k}`); continue }
    const s = vals.reduce((a, b) => a + b, 0)
    add(`levels.d30.${k}`, Math.abs(s - d[k]) <= tol, `L1..L7 sum ${fmt(s)} vs total ${fmt(d[k])}`)
  }
  const W = r?.weeklyCharts, last = (W?.labels?.length ?? 0) - 1
  const cw = g.controls?.weekly ?? {}
  const wk: Array<[string, number[] | undefined, number]> = [['crl', cw.creators, 0], ['ncl', cw.new_creators, 0], ['vl', W?.vid, 0], ['vwl', W?.views, 0],
    ['gl', W?.gmv, 0.5], ['ml', cw.msgs, 0], ['sl', cw.samples, 0]]
  if (last < 0) add('levels.week', false, 'report has no weekly series')
  else for (const [p, tk, tol] of wk) {
    const s = L.reduce((a, n) => a + Number(W[`${p}${n}`]?.[last] ?? NaN), 0)
    const tot = tk?.[last]
    if (typeof tot !== 'number') { add(`levels.week.${p}`, false, `no total for ${p} in the newest week`); continue }
    add(`levels.week.${p}`, Number.isFinite(s) && Math.abs(s - tot) <= tol, `newest week ${W.labels[last]}: L1..L7 sum ${fmt(s)} vs total ${fmt(tot)}`)
  }
  // Euka overview for the same 30 days (independent of the level split)
  if (g.sources.samplesShipped != null) add('levels.source.samples', d.samples === g.sources.samplesShipped, `samples ${d.samples} vs Euka samples shipped ${g.sources.samplesShipped}`)
  if (g.sources.activeCreators) {
    const pct = Math.abs(d.creators - g.sources.activeCreators) / g.sources.activeCreators * 100
    add('levels.source.creators', pct <= 2, `creators who posted ${d.creators} vs Euka active creators ${g.sources.activeCreators} (${pct.toFixed(1)}% apart, limit 2%)`)
  }

  // 3. zero drops week over week
  const flags = new Set(g.config.zeroDropFlags[g.runDate] ?? [])
  const drops: string[] = []
  const cmp = (name: string, cur: unknown, prev: unknown) => {
    if (typeof prev === 'number' && prev > 0 && (cur === 0 || cur === null || cur === undefined) && !flags.has(name)) drops.push(`${name} ${fmt(prev)} -> ${cur ?? 'no data'}`)
  }
  const pr = g.previous?.report
  if (pr?.d30) {
    for (const k of ['gmv', 'shopGmv', 'affiliateGmv', 'orders', 'videos', 'views', 'creators', 'newCreators', 'msgs', 'samples']) cmp(`d30.${k}`, d[k], pr.d30[k])
    for (const n of L) for (const k of ['creators', 'videos', 'views', 'gmv', 'msgs', 'samples']) cmp(`d30.l${n}.${k}`, d.tiers?.[`l${n}`]?.[k], pr.d30.tiers?.[`l${n}`]?.[k])
  }
  if (last >= 1) for (const k of ['gmv', 'views', 'vid']) cmp(`week.${k}`, W[k][last], W[k][last - 1])
  const sw = g.scorecard?.weekly
  if (sw?.length >= 2) for (const k of g.config.enabledLines) cmp(`scorecard.${k}`, sw[0].lines?.[k]?.value, sw[1].lines?.[k]?.value)
  add('zeroDrop', drops.length === 0, drops.length ? `fell to 0 without a flag (add to zeroDropFlags["${g.runDate}"] in pipeline/config/gate.json if real): ${drops.join('; ')}` : `no metric fell to 0${pr ? '' : ' (no previous build to compare the 30-day panel with)'}`)

  // 4. scorecard newest week populated
  const w0 = sw?.[0]
  if (!w0) add('scorecard', false, 'scorecard has no complete week')
  else {
    const empty = g.config.enabledLines.filter(k => w0.lines?.[k]?.value == null)
    add('scorecard', empty.length === 0, empty.length ? `week of ${w0.start}: no value for ${empty.join(', ')}` : `week of ${w0.start}: all ${g.config.enabledLines.length} enabled lines have a value`)
  }

  // 5. Seller Center within tolerance
  if (w0) for (const k of g.config.sellerCenterLines) {
    const euka = w0.lines?.[k]?.value as number | null, sc = g.sellerCenter[k]
    if (sc == null) { add(`sellerCenter.${k}`, false, `week of ${w0.start}: no Seller Center value entered (Manage tab, Seller Center check, week ${w0.key})`); continue }
    if (euka == null) { add(`sellerCenter.${k}`, false, `week of ${w0.start}: Euka has no value to compare with Seller Center ${fmt(sc)}`); continue }
    const pct = sc === 0 ? (euka === 0 ? 0 : Infinity) : Math.abs(euka - sc) / Math.abs(sc) * 100
    add(`sellerCenter.${k}`, pct <= g.config.sellerCenterTolerancePct, `week of ${w0.start}: Euka ${fmt(euka)} vs Seller Center ${fmt(sc)} (${pct.toFixed(2)}% apart, limit ${g.config.sellerCenterTolerancePct}%)`)
  }

  const failures = checks.filter(c => !c.pass).map(c => `${c.name}: ${c.detail}`)
  return { pass: failures.length === 0, checks, failures }
}
