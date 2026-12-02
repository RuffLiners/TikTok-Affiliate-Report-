// Daily watchdog: catches the Monday run never firing, or the page serving a build older than a week.
// Reads the deployed page's build info, so it checks what people actually see.
import { laToday } from './dates.js'
import { alert } from './notify.js'
import { addDays } from '../../tiktok-dashboard/src/lib/scorecard/index'

async function main() {
  const today = laToday()
  const base = (process.env.DASHBOARD_URL || '').replace(/\/$/, '')
  if (!base) throw new Error('DASHBOARD_URL is not set')
  const res = await fetch(`${base}/api/build-info`, { signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new Error(`build-info HTTP ${res.status}`)
  const info: any = await res.json()
  const lastGood: string | null = info?.status?.lastGood ?? info?.latest?.reportDate ?? null
  if (!lastGood) throw new Error('the deployed page has no published report')
  const maxAgeDays = 8
  if (lastGood < addDays(today, -maxAgeDays)) {
    await alert('DRIFT', `The page shows the report for ${lastGood}, more than ${maxAgeDays} days before today (${today}). The Monday run did not publish.${info?.status?.reason ? ` Last failure: ${info.status.reason}` : ''}`)
    process.exit(1)
  }
  if (info?.status?.state === 'stale') console.warn(`page is stale since ${info.status.staleSince}: ${info.status.reason}`)
  console.log(`ok: page shows ${lastGood}`)
}
main().catch(async (err: Error) => { console.error(err); await alert('STUCK', `Watchdog could not verify the deployed report: ${String(err.message).slice(0, 400)}`); process.exit(1) })
