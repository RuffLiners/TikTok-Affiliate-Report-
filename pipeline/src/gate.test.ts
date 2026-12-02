import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runGate, GateInput } from './gate.js'
import { buildFixture } from './weekly/build.test.js'

const config = JSON.parse(readFileSync(new URL('../config/gate.json', import.meta.url), 'utf8'))
const LINES = config.enabledLines as string[]
const week = (start: string, v: number) => ({ key: start, start, lines: Object.fromEntries(LINES.map(k => [k, { value: v }])) })

function input(over: Partial<GateInput> = {}): GateInput {
  const { draft, controls } = buildFixture()
  const report = { ...draft, meta: { ...draft.meta, d30Window: { start: '2026-10-30', end: '2026-11-28' } } }
  return {
    runDate: '2026-11-30', report, controls,
    scorecard: { weekly: [week('2026-11-22', 100), week('2026-11-15', 90)] },
    sources: { activeCreators: report.d30.creators, samplesShipped: report.d30.samples },
    previous: null,
    sellerCenter: { grossRevenue: 100, gmv: 101, gmvMaxSpend: 99 },
    config, ...over,
  }
}
const failed = (r: ReturnType<typeof runGate>) => r.checks.filter(c => !c.pass).map(c => c.name)

test('a clean build passes every check', () => {
  const r = runGate(input())
  assert.deepEqual(failed(r), [], r.failures.join('\n'))
  assert.equal(r.pass, true)
})
test('window ending more than 3 days before the run date fails', () => {
  assert.deepEqual(failed(runGate(input({ runDate: '2026-12-02' }))), ['window'])
})
test('a level sum that does not equal the total fails', () => {
  const i = input(); i.report.d30.tiers.l3.views += 5
  assert.deepEqual(failed(runGate(i)), ['levels.d30.views'])
})
test('creators more than 2% away from Euka active creators fails', () => {
  const i = input(); i.sources.activeCreators = 1000
  assert.deepEqual(failed(runGate(i)), ['levels.source.creators'])
})
test('a metric falling to 0 fails unless flagged for that report date', () => {
  const i = input(); i.scorecard.weekly[0].lines.emails.value = 0
  assert.deepEqual(failed(runGate(i)), ['zeroDrop'])
  const j = input({ config: { ...config, zeroDropFlags: { '2026-11-30': ['scorecard.emails'] } } }); j.scorecard.weekly[0].lines.emails.value = 0
  assert.equal(runGate(j).pass, true)
  const k = input({ previous: { report: { d30: { samples: 4, tiers: {} } } } }); k.report.d30.samples = 0
  assert.ok(failed(runGate(k)).includes('zeroDrop'))
})
test('an empty enabled scorecard line fails', () => {
  const i = input(); i.scorecard.weekly[0].lines.videos.value = null
  assert.ok(failed(runGate(i)).includes('scorecard'))
})
test('Seller Center: missing entry fails, over 2% fails, 2% passes', () => {
  assert.deepEqual(failed(runGate(input({ sellerCenter: { grossRevenue: 100, gmv: 100 } }))), ['sellerCenter.gmvMaxSpend'])
  assert.deepEqual(failed(runGate(input({ sellerCenter: { grossRevenue: 100, gmv: 100, gmvMaxSpend: 97.9 } }))), ['sellerCenter.gmvMaxSpend'])
  assert.equal(runGate(input({ sellerCenter: { grossRevenue: 102, gmv: 98.04, gmvMaxSpend: 100 } })).pass, true)
})
