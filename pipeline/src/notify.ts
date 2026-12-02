import { slack } from './slack.js'

/**
 * Slack webhook + Resend email. Both are attempted every time; a missing secret is logged loudly, never silent.
 * Env: SLACK_WEBHOOK_URL, RESEND_API_KEY, RESEND_FROM (a verified Resend sender), ALERT_EMAIL (comma list).
 */
export async function email(subject: string, text: string): Promise<boolean> {
  const key = (process.env.RESEND_API_KEY || '').trim(), to = (process.env.ALERT_EMAIL || '').split(',').map(s => s.trim()).filter(Boolean)
  const from = (process.env.RESEND_FROM || '').trim()
  if (!key || !to.length || !from) {
    console.error(`EMAIL NOT SENT: RESEND_API_KEY, RESEND_FROM or ALERT_EMAIL is not set.\nSubject: ${subject}\n${text}`)
    return false
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to, subject, text }), signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) { console.error(`Resend email failed: ${res.status} ${(await res.text()).slice(0, 300)}`); return false }
    return true
  } catch (e) { console.error('Resend email failed:', (e as Error).message); return false }
}

export async function notifyAll(subject: string, text: string): Promise<{ slack: boolean; email: boolean }> {
  const s = await slack(`*${subject}*\n${text}`).then(() => !!process.env.SLACK_WEBHOOK_URL).catch(() => false)
  const e = await email(subject, text)
  return { slack: s, email: e }
}

/** Failure, stuck or drift alert (snapshot and watchdog jobs). */
export async function alert(kind: 'FAILED' | 'STUCK' | 'DRIFT', text: string): Promise<void> {
  const url = process.env.DASHBOARD_URL ? `\n${process.env.DASHBOARD_URL.replace(/\/$/, '')}/dashboard` : ''
  await notifyAll(`Weekly TikTok report ${kind}`, `${text}\nNothing new was published.${url}`)
}
