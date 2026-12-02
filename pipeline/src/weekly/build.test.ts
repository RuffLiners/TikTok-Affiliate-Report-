// build_report.py on a small fixture: level bucketing, level sums vs totals, active flag, engagement, no clicks column.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeWindows } from './windows.js'

const VCOLS = ['Creator', 'Video Revenue', 'Items Sold', 'Creator 30-Day GMV', 'Date', 'Views Count', 'Likes Count', 'Comments Count', 'Product', 'Video ID', 'GMV Tier']
const CWCOLS = ['Creator', 'Video Revenue', 'Items Sold', 'Product', 'Video ID']
const csv = (cols: string[], rows: Record<string, string | number>[]) =>
  [cols.join(','), ...rows.map(r => cols.map(c => String(r[c] ?? '')).join(','))].join('\n') + '\n'

export function buildFixture() {
  const w = computeWindows('2026-11-30') // week Nov 22-28, 30 days Oct 30 - Nov 28
  const dir = mkdtempSync(join(tmpdir(), 'build-'))
  let id = 7500000000000000000n
  const v = (h: string, date: string, tier: string, views: number, likes = 0, cmt = 0) =>
    ({ Creator: h, 'Video Revenue': 0, 'Items Sold': 0, 'Creator 30-Day GMV': 1000, Date: `${date}T18:00:00Z`, 'Views Count': views,
       'Likes Count': likes, 'Comments Count': cmt, Product: 'Hard Bottom Backseat Extenders', 'Video ID': String(id++), 'GMV Tier': tier })
  const videos = [
    v('zero_tier', '2026-11-25', 'L0', 100, 5, 5),     // L0 -> L1
    v('blank_tier', '2026-11-24', '', 200),              // blank -> L1
    v('odd_tier', '2026-11-10', 'Level 9', 300),         // unmatched value -> L1
    v('big', '2026-11-26', 'L6', 1000, 40, 10),
    v('big', '2026-08-01', 'L6', 50),                    // old post: big is not a new creator
    v('mover', '2026-11-27', 'L3', 400),                 // newest row decides the level: L3
    v('mover', '2026-11-05', 'L2', 600),
    v('gmv_only', '2026-07-01', 'L2', 10),               // no post in the 30 days, but GMV in it
  ]
  const cw = [
    { Creator: 'big', 'Video Revenue': 500, 'Items Sold': 5, Product: 'Seat Cover', 'Video ID': videos[3]['Video ID'] },
    { Creator: 'gmv_only', 'Video Revenue': 80, 'Items Sold': 2, Product: 'Seat Cover', 'Video ID': videos[7]['Video ID'] },
  ]
  const f = (n: string, t: string) => { const p = join(dir, n); writeFileSync(p, t); return p }
  const zero = Array.from({ length: 7 }, () => [0, 0, 0, 0, 0, 0])
  const lvl = Array.from({ length: 7 }, (_, i) => [1, 1, 100 * (i + 1), 10, 2, 1])
  const inputs = {
    report_date: w.report_date,
    windows: { cur: w.cur, prior: w.prior, week: w.week, week_starts: w.week_starts, months: w.months },
    levels: { cur: lvl, prior: lvl, weeks: w.week_starts.map(() => lvl), months: w.months.map(() => zero) },
    overview: { shopGmv: 1, shopGmvPct: 0, affiliateGmv: 1, affiliateGmvPct: 0, monthly_shop: [0, 0, 0, 0, 0, 0], monthly_aff: [0, 0, 0, 0, 0, 0],
      guardrail: { gmvFiltered: false, filteredGmvUnavailable: false, shopGmvError: null } },
    retention: { cur: 10, prior: 10 }, gmvmax: { spend: 0, revenue: 0 },
    files: { videos: f('v.csv', csv(VCOLS, videos)), cw_cur: f('c.csv', csv(CWCOLS, cw)), cw_prior: f('p.csv', csv(CWCOLS, [])), cw_week: f('w.csv', csv(CWCOLS, cw)) },
    creator_info: {},
  }
  const ip = f('inputs.json', JSON.stringify(inputs))
  const r = spawnSync('python3', ['-I', join(process.cwd(), 'py', 'build_report.py'), ip, dir], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return { draft: JSON.parse(readFileSync(join(dir, 'draft.json'), 'utf8')), controls: JSON.parse(readFileSync(join(dir, 'controls.json'), 'utf8')) }
}

test('unmatched, blank and L0 tiers all land in L1 for every video metric', () => {
  const { draft } = buildFixture()
  const t = draft.d30.tiers
  assert.equal(t.l1.creators, 3, 'zero_tier, blank_tier, odd_tier')
  assert.equal(t.l1.videos, 3)
  assert.equal(t.l1.views, 600)
  assert.equal(t.l1.newCreators, 3)
  assert.equal(t.l2.creators, 0, 'mover sits on its newest level only')
  assert.equal(t.l3.creators, 1); assert.equal(t.l3.videos, 2); assert.equal(t.l3.views, 1000)
  assert.equal(t.l6.creators, 1); assert.equal(t.l6.newCreators, 0); assert.equal(t.l6.views, 1000)
})

test('d30 level sums equal the totals counted without levels', () => {
  const { draft } = buildFixture()
  const d = draft.d30
  for (const [k, tot] of [['creators', 5], ['videos', 6], ['views', 2600], ['newCreators', 4]] as const) {
    const s = Object.values(d.tiers as Record<string, any>).reduce((a, x) => a + x[k], 0)
    assert.equal(s, d[k], k); assert.equal(d[k], tot, k)
  }
  const W = draft.weeklyCharts, last = W.labels.length - 1
  const sum = (p: string) => Array.from({ length: 7 }, (_, n) => W[`${p}${n + 1}`][last]).reduce((a: number, x: number) => a + x, 0)
  assert.equal(sum('vwl'), W.views[last]); assert.equal(sum('vl'), W.vid[last])
})

test('creator is active if they posted or had GMV in the 30 days; engagement from the export; no clicks field', () => {
  const { draft } = buildFixture()
  const by = Object.fromEntries(draft.tables.topCreators.map((x: any) => [x.h, x]))
  assert.equal(by.gmv_only.v30, 0); assert.equal(by.gmv_only.active, true)
  assert.equal(by.big.eng, 5) // (40 + 10) / 1000
  for (const r of [...draft.tables.topVideos, ...draft.tables.weeklyTopVideos]) assert.ok(!('clicks' in r))
})
