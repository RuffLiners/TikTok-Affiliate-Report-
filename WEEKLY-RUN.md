# Weekly TikTok report run

One GitHub Actions workflow (`.github/workflows/weekly-report.yml`) is the only writer of the published report.
Monday 14:00 UTC: Euka pull -> report JSON -> scorecard -> validation gate -> commit `tiktok-dashboard/data/` and `logs/`
-> Vercel deploys the commit -> the workflow checks the live page serves this run -> alerts (Claude watcher, plus Slack + email if configured).

## If the gate fails
Nothing new is published. The page keeps the last good build and shows "Stale since <date>: <reason>". The 10:41 watcher sends push + email (and Slack + email from the run if configured).
Every check and row count is in `logs/`.

## Gate (settings: `pipeline/config/gate.json`)
1. 30-day window ends within 3 days of the run date.
2. Level sums equal totals: creators, new creators, posts, views, GMV, outreach, samples (30 days and newest week),
   plus creators within 2% of Euka active creators and samples equal to Euka samples shipped.
3. No metric falls to 0 from above 0 week over week, unless listed in `zeroDropFlags` for that report date.
4. Newest complete scorecard week has a value on every line in `enabledLines`.
5. Gross Revenue, GMV and GMV Max spend within 2% of the Seller Center values entered for that week.

## Monday automation (Central time)
| Time | What | Where |
|---|---|---|
| 7:00 | Reads the three Seller Center numbers and enters them (Gross Revenue = GMV Max gross revenue, GMV = Shop analytics GMV, GMV Max spend = GMV Max cost, Sun to Sat) | Cowork on Brandon's computer, prompt in `automations/cowork-seller-center.md` |
| 7:45 | "Seller Center entry check": push + email STUCK if any number is still missing | Claude scheduled task (cloud) |
| 8:00 (9:00 in summer) | This workflow: pull, build, gate, publish | GitHub Actions |
| 10:41 | "Weekly report watcher": push + email PUBLISHED, BLOCKED, STUCK or DRIFT | Claude scheduled task (cloud) |
Manual fallback: Dashboard admin -> Manage -> Scorecard entries -> "Weekly Seller Center check" -> the week, then re-run.

## Backfill or re-run
Actions -> Weekly report -> Run workflow -> `report_date` (YYYY-MM-DD). The week is the last complete Sun to Sat before it.
A backfill of an older week goes to `data/reports/` and never replaces a newer live build.

## Secrets and variables the run needs
Required secrets: `EUKA_BEARER_TOKEN`, `EUKA_STORE_ID`, `DASHBOARD_URL`, `REPORT_PUBLISH_TOKEN`, `ANTHROPIC_API_KEY` (plus optional `EUKA_MCP_URL`,
`VERCEL_DEPLOY_HOOK_URL`). The run fails at "Check secrets" if one is missing, and the 10:41 watcher alerts.
Optional extra alert channels: secrets `SLACK_WEBHOOK_URL`, `RESEND_API_KEY`; variables `RESEND_FROM`, `ALERT_EMAIL`.
Without them the run still works; the Claude watcher task is the alert path.
