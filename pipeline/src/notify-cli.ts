// Workflow helper: `npm run notify-success -- <subject-file>` sends the saved run summary, or
// `ALERT_SUBJECT=... ALERT_BODY=... npm run notify-success` sends a given alert (used when the deploy check fails).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { notifyAll } from './notify.js'

const f = join(process.cwd(), '.cache', 'last-summary.txt')
let subject = process.env.ALERT_SUBJECT || '', body = process.env.ALERT_BODY || ''
if (!subject && existsSync(f)) { const [s, ...b] = readFileSync(f, 'utf8').split('\n'); subject = s; body = b.join('\n') }
if (!subject) { subject = 'Weekly TikTok report: status unknown'; body = 'The run finished without a summary. Check the run log.' }
const r = await notifyAll(subject, body + (process.env.RUN_URL ? `\nRun: ${process.env.RUN_URL}` : ''))
// A channel that is not configured is skipped (the Claude watcher task is the required alert path); a configured one that fails is an error
const want = { slack: !!process.env.SLACK_WEBHOOK_URL, email: !!(process.env.RESEND_API_KEY && process.env.RESEND_FROM && process.env.ALERT_EMAIL) }
if ((want.slack && !r.slack) || (want.email && !r.email)) { console.error(`delivery failed: slack=${r.slack} email=${r.email}`); process.exitCode = 1 }
