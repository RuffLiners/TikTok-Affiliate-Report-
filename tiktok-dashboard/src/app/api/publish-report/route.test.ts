// The token publish route after the move to committed builds: report and scorecard publishing are retired (410, nothing
// written); the snapshot and period-cache stores still work. Supabase replaced by an in-memory fake.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const writes: Array<{ table: string; row: any }> = []
function fakeSupabase() {
  const chain = (table: string): any => {
    const q: any = {
      select: () => q, eq: () => q, lt: () => q, order: () => q, limit: () => q,
      single: async () => ({ data: null, error: null }), maybeSingle: async () => ({ data: null, error: null }),
      upsert: async (row: any) => { writes.push({ table, row }); return { error: null } },
      insert: async (row: any) => { writes.push({ table, row }); return { error: null } },
      then: (res: any) => res({ data: [], error: null }),
    }
    return q
  }
  return { from: (t: string) => chain(t) }
}
vi.mock('@/lib/supabase', () => ({ supabaseAdmin: () => fakeSupabase() }))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
vi.mock('@/lib/scorecardStore', () => ({ loadManualEntries: async () => [] }))

const { POST } = await import('./route')
const TOKEN = 'test-token-123'
const golden = () => JSON.parse(readFileSync(join(process.cwd(), 'reports/2026-08-24/manual-report-2026-08-24.json'), 'utf8'))
const req = (body: unknown, auth: string | null = `Bearer ${TOKEN}`) =>
  new Request('http://x/api/publish-report', { method: 'POST', headers: { 'content-type': 'application/json', ...(auth ? { authorization: auth } : {}) }, body: JSON.stringify(body) }) as any

describe('POST /api/publish-report', () => {
  beforeEach(() => { writes.length = 0; process.env.REPORT_PUBLISH_TOKEN = TOKEN })

  it('rejects a bad token', async () => {
    expect((await POST(req({ snapshotOnly: true }, 'Bearer nope'))).status).toBe(401)
  })
  it('report publishing is retired: 410 and nothing written', async () => {
    const res = await POST(req({ ...golden(), reportOnly: true, audit: { status: 'PASS' } }))
    expect(res.status).toBe(410)
    expect(writes).toEqual([])
  })
  it('scorecard publishing is retired: 410 and nothing written', async () => {
    const res = await POST(req({ ...golden(), audit: { status: 'PASS' }, scorecardRaw: {} }))
    expect(res.status).toBe(410)
    expect(writes).toEqual([])
  })
  it('daily snapshots are still stored', async () => {
    const res = await POST(req({ snapshotOnly: true, snapshot: { date: '2026-11-30', values: { usageRightsCreators: 12 } } }))
    expect(res.status).toBe(200)
    expect(writes.map(w => w.table)).toEqual(['scorecard_snapshots'])
  })
})
