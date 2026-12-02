// The weekly run, and the ONLY writer of the published report: Euka pull -> report JSON -> scorecard -> validation gate
// -> write tiktok-dashboard/data/ + logs/ -> (workflow commits, Vercel deploys) -> Slack + email.
// Gate fail: the published build is left untouched, data/status.json says "stale since <date>: <reason>", alerts go out.
// Env: REPORT_DATE (optional, YYYY-MM-DD; default today Pacific), DATA_DIR, LOG_DIR, plus the Euka, Slack and Resend secrets.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { laToday } from './dates.js'
import { buildWeeklyReport } from './weekly-report.js'
import { buildScorecardRun } from './run.js'
import { readState } from './publish.js'
import { runGate, GateConfig, Check } from './gate.js'
import { notifyAll } from './notify.js'

const REPO = resolve(process.cwd(), '..')
const DATA = process.env.DATA_DIR || join(REPO, 'tiktok-dashboard', 'data')
const LOGS = process.env.LOG_DIR || join(REPO, 'logs')
const readJson = (p: string) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null)
const writeJson = (p: string, x: unknown) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, JSON.stringify(x, null, 1) + '\n') }
const csvRows = (p?: string) => { try { return p && existsSync(p) ? Math.max(0, readFileSync(p, 'utf8').trimEnd().split('\n').length - 1) : null } catch { return null } }
const money = (n: unknown) => (typeof n === 'number' ? '$' + Math.round(n).toLocaleString('en-US') : 'no data')

async function main() {
  const t0 = Date.now(), startedAt = new Date().toISOString()
  const today = laToday()
  const reportDate = (process.env.REPORT_DATE || '').trim() || today
  const runId = process.env.GITHUB_RUN_ID || `local-${Date.now()}`
  const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null
  const dash = (process.env.DASHBOARD_URL || '').replace(/\/$/, '')
  const config: GateConfig = JSON.parse(readFileSync(join(process.cwd(), 'config', 'gate.json'), 'utf8'))
  const prevLatest = readJson(join(DATA, 'latest.json'))
  const prevStatus = readJson(join(DATA, 'status.json'))

  let step = 'start'
  const onStep = (s: string) => { step = s; console.log(`== ${s}`) }
  let checks: Check[] = [], rowCounts: Record<string, number | null> = {}, outcome: 'PUBLISHED' | 'BLOCKED' | 'FAILED' = 'FAILED', reason = ''
  let summary = ''

  try {
    // The scorecard's "as of" is the report date, so its newest complete week is the report's week
    process.env.ASOF = reportDate
    const rep = await buildWeeklyReport(reportDate, today, onStep)
    onStep('scorecard')
    const sc = await buildScorecardRun(reportDate)
    onStep('seller center values')
    const w0 = sc.sc.weekly[0]
    const manual = (await readState(undefined, false, true)).manual ?? []
    // Weekly Seller Center checks are month_check rows keyed by the week's Sunday (YYYY-MM-DD); monthly ones use YYYY-MM
    const sellerCenter = Object.fromEntries(manual.filter(m => m.period_type === 'month_check' && m.period_key === w0.key).map(m => [m.line, Number(m.value)]))

    onStep('validation gate')
    const gate = runGate({
      runDate: reportDate, report: rep.report, controls: rep.controls, scorecard: sc.sc, sources: rep.sources,
      previous: prevLatest ? { report: prevLatest.report, scorecard: prevLatest.scorecard } : null, sellerCenter, config,
    })
    checks = gate.checks
    rowCounts = {
      videosExport: csvRows(rep.files.videos), commerce30d: csvRows(rep.files.cw_cur), commercePrior30d: csvRows(rep.files.cw_prior),
      commerceWeek: csvRows(rep.files.cw_week), gmvMaxCreatives: csvRows(rep.files.gmvmax_creatives), agents: rep.agentCount,
      topCreators: rep.report.tables.topCreators.length, topVideos: rep.report.tables.topVideos.length,
      scorecardWeeks: sc.sc.weekly.length, scorecardMonths: sc.sc.monthly.length, scorecardPeriodsPulled: sc.pulledCount, scorecardPeriodsReused: sc.reusedCount,
    }
    const L = (k: string) => (w0.lines as any)[k]?.value
    summary = [
      `Week ${w0.start} to ${w0.end}: Gross Revenue ${money(L('grossRevenue'))}, GMV ${money(L('gmv'))}, GMV Max spend ${money(L('gmvMaxSpend'))}, ROI ${L('gmvMaxRoi') ?? 'no data'}`,
      `30 days ${rep.windows.cur[0]} to ${rep.windows.cur[1]}: creator GMV ${money(rep.report.d30.gmv)}, ${rep.report.d30.creators} creators posted, ${rep.report.d30.videos} posts`,
      sc.restatement,
    ].join('\n')

    if (!gate.pass) {
      outcome = 'BLOCKED'; reason = gate.failures.join(' | ')
    } else {
      onStep('write build')
      const build = { reportDate, publishedAt: new Date().toISOString(), runId, runUrl, report: rep.report, scorecard: sc.sc, gate: { pass: true, checks } }
      writeJson(join(DATA, 'reports', `${reportDate}.json`), build)
      // A backfill of an older week is kept in reports/ but never replaces a newer live build
      if (!prevLatest || prevLatest.reportDate <= reportDate) writeJson(join(DATA, 'latest.json'), build)
      const idx = new Set<string>(readJson(join(DATA, 'reports', 'index.json')) ?? []); idx.add(reportDate)
      writeJson(join(DATA, 'reports', 'index.json'), [...idx].sort().reverse())
      onStep('save scorecard period cache')
      await sc.saveStore() // only audited, gated pulls become permanent
      outcome = 'PUBLISHED'
    }
  } catch (e) {
    outcome = 'FAILED'; reason = `${step}: ${String((e as Error)?.message ?? e).slice(0, 800)}`
    console.error(e)
  }

  // status.json drives the banner. Only a PUBLISHED latest build clears it.
  const latestNow = readJson(join(DATA, 'latest.json'))
  const lastGood = latestNow?.reportDate ?? null
  const isLive = outcome === 'PUBLISHED' && lastGood === reportDate
  const status = isLive
    ? { state: 'ok', lastGood, lastGoodAt: latestNow.publishedAt, runId, runUrl, checkedAt: new Date().toISOString() }
    : outcome === 'PUBLISHED'
      ? { ...(prevStatus ?? { state: 'ok', lastGood }), runId, runUrl, backfilled: reportDate, checkedAt: new Date().toISOString() }
      : { state: 'stale', lastGood, lastGoodAt: latestNow?.publishedAt ?? null, staleSince: prevStatus?.state === 'stale' ? prevStatus.staleSince : (lastGood ?? 'never'),
          reportDate, reason, runId, runUrl, checkedAt: new Date().toISOString() }
  writeJson(join(DATA, 'status.json'), status)

  const log = {
    timestamp: startedAt, finishedAt: new Date().toISOString(), durationSec: Math.round((Date.now() - t0) / 1000),
    reportDate, runId, runUrl, outcome, failedStep: outcome === 'FAILED' ? step : null, reason: reason || null,
    checks: checks.map(c => ({ ...c, result: c.pass ? 'PASS' : 'FAIL' })), rowCounts,
  }
  const logPath = join(LOGS, `${reportDate}_${startedAt.replace(/[:.]/g, '-')}.json`)
  writeJson(logPath, log)

  const passN = checks.filter(c => c.pass).length
  const subject = `Weekly TikTok report: ${outcome} ${reportDate}`
  const body = [
    outcome === 'PUBLISHED' ? `Published. All ${checks.length} checks passed.` : outcome === 'BLOCKED'
      ? `NOT published: ${checks.length - passN} of ${checks.length} checks failed. The page keeps the ${lastGood ?? 'previous'} build with a stale banner.`
      : `Run FAILED at "${step}". Nothing was published. The page keeps the ${lastGood ?? 'previous'} build with a stale banner.`,
    reason ? `Reason: ${reason}` : '',
    summary,
    checks.filter(c => !c.pass).map(c => `FAIL ${c.name}: ${c.detail}`).join('\n'),
    `Page: ${dash ? `${dash}/dashboard` : '(DASHBOARD_URL not set)'}`,
    runUrl ? `Run: ${runUrl}` : '',
  ].filter(Boolean).join('\n')
  console.log(`\n${subject}\n${body}\nlog: ${logPath}`)
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `outcome=${outcome}\nsubject=${subject}\n`, { flag: 'a' })
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${subject}\n\n\`\`\`\n${body}\n\`\`\`\n`, { flag: 'a' })
  // Success is announced after the deploy is verified (workflow step); a block or failure is announced now
  if (outcome !== 'PUBLISHED') await notifyAll(subject, body)
  else { mkdirSync(join(process.cwd(), '.cache'), { recursive: true }); writeFileSync(join(process.cwd(), '.cache', 'last-summary.txt'), `${subject}\n${body}\n`) }
  if (outcome !== 'PUBLISHED') process.exitCode = 1
}

main().catch(async e => { console.error(e); await notifyAll('Weekly TikTok report: FAILED (crash)', String(e?.stack ?? e).slice(0, 1500)); process.exit(1) })
