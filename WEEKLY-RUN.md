# Weekly TikTok report run

One GitHub Actions workflow (`.github/workflows/weekly-report.yml`) is the only writer of the published report.
Monday 14:00 UTC: Euka pull -> report JSON -> scorecard -> validation gate -> commit `tiktok-dashboard/data/` and `logs/`
-> Vercel deploys the commit -> the workflow checks the live page serves this run -> Slack + email.

## If the gate fails
Nothing new is published. The page keeps the last good build and shows "Stale since <date>: <reason>". Slack and email go out.
Every check and row count is in `logs/`.

## Gate (settings: `pipeline/config/gate.json`)
1. 30-day window ends within 3 days of the run date.
2. Level sums equal totals: creators, new creators, posts, views, GMV, outreach, samples (30 days and newest week),
   plus creators within 2% of Euka active creators and samples equal to Euka samples shipped.
3. No metric falls to 0 from above 0 week over week, unless listed in `zeroDropFlags` for that report date.
4. Newest complete scorecard week has a value on every line in `enabledLines`.
5. Gross Revenue, GMV and GMV Max spend within 2% of the Seller Center values entered for that week.

## Every Monday before 8 AM Central (required, or the run blocks)
Dashboard -> Manage -> Scorecard entries -> period type "Weekly Seller Center check" -> the Sun to Sat week that just ended:
Gross Revenue (Ads dashboard, GMV Max gross revenue), GMV (Shop analytics), GMV Max spend (Ads dashboard cost).

## Backfill or re-run
Actions -> Weekly report -> Run workflow -> `report_date` (YYYY-MM-DD). The week is the last complete Sun to Sat before it.
A backfill of an older week goes to `data/reports/` and never replaces a newer live build.

## Secrets and variables the run needs
Secrets: `EUKA_BEARER_TOKEN`, `EUKA_MCP_URL` (optional), `EUKA_STORE_ID`, `DASHBOARD_URL`, `REPORT_PUBLISH_TOKEN`, `ANTHROPIC_API_KEY`,
`SLACK_WEBHOOK_URL`, `RESEND_API_KEY`, optional `VERCEL_DEPLOY_HOOK_URL`.
Variables: `RESEND_FROM` (a sender on a domain verified in Resend), `ALERT_EMAIL` (comma list).
The run fails at "Check secrets" and alerts if any are missing.
