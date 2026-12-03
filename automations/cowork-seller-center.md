# Cowork task: Seller Center numbers for the weekly TikTok report

Set up once in the Claude desktop app (Cowork), as a scheduled task:
- Name: Seller Center numbers (weekly TikTok report)
- Schedule: every Monday, 7:00 AM Central
- Needs: this computer awake, Chrome signed in to TikTok Seller Center, TikTok Ads Manager (if GMV Max lives there),
  the dashboard admin (tik-tok-weekly-dashboard.vercel.app) and GitHub. Connectors: Gmail and Slack (for alerts).
- First time: click "Run now" once with the FIRST RUN block, then let it run weekly with the WEEKLY block.

Backstops already running in the cloud: 7:45 AM "Seller Center entry check" (alerts if values are missing) and
10:41 AM "Weekly report watcher" (alerts if the report did not publish). Both send push + email.

---

## Prompt (paste everything below into the task)

Weekly Seller Center numbers for the Ruff Liners TikTok report. Unattended: do not ask questions. Never use em dashes.
Never type a number you did not read on screen in Seller Center or Ads Manager in this run. Never use Euka numbers:
the whole point is an independent check against Euka. Change nothing in Seller Center or Ads Manager; read only.

WEEK. Sun to Sat. For the weekly run, WEEK = the Sunday 8 days before today's Monday through the Saturday 2 days
before it (example: on Mon 2026-12-07 the week is 2026-11-29 to 2026-12-05). Confirm by opening
https://tik-tok-weekly-dashboard.vercel.app/api/build-info : sellerCenter.week and sellerCenter.weekEnd must match.
If they differ, use build-info's dates and say so.

FIRST RUN (only when told "first run"): do the steps below for WEEK 2026-11-15 to 2026-11-21, then for 2026-11-22
to 2026-11-28, then go to step 5 and run the workflow twice, report_date 2026-11-22 first, wait for it to finish,
then 2026-11-29.

1. GMV. In Seller Center (seller-us.tiktok.com), open Analytics (Data Compass) > Business overview / Shop overview.
   Set a custom date range exactly WEEK (start Sunday, end Saturday). Read "GMV". Note the time zone shown on the page.
   Take a screenshot.
2. GMV Max spend and Gross Revenue. Open the GMV Max dashboard (Seller Center > Marketing > GMV Max, or TikTok Ads
   Manager > GMV Max). Same custom date range, all GMV Max campaigns (product and LIVE). Read "Cost" (this is
   GMV Max spend) and "Gross revenue" (this is Gross Revenue). Note the time zone. Screenshot.
3. Sanity check before entering: all three are positive numbers, Gross Revenue >= GMV Max spend, and none is more than
   5x or less than 0.2x the same line for the previous week if a previous entry is visible. If a check fails, do not
   enter anything; go to FAILURE.
4. Enter. Open https://tik-tok-weekly-dashboard.vercel.app/admin (sign in if asked). In Manage > Scorecard entries,
   choose period type "Weekly Seller Center check (required before the Monday run)", choose the week starting WEEK's
   Sunday, fill Gross Revenue, GMV and GMV Max spend (dollars and cents, no $ or commas), Save. Confirm the save
   message. For the newest week, reload /api/build-info and confirm sellerCenter.missing is [].
5. Re-run only if needed. If it is after 9:30 AM Central and /api/build-info shows status.state "stale" or
   latest.reportDate is not today, open
   https://github.com/RuffLiners/TikTok-Affiliate-Report-/actions/workflows/weekly-report.yml , click Run workflow,
   branch claude/friendly-gauss-AGnJ3, leave report_date empty (or the FIRST RUN date), Run. Wait for it to finish
   (up to 75 min) and read the result: PUBLISHED, BLOCKED (read which check failed) or FAILED.
   Before 9:30 AM do nothing here: the 8 AM scheduled run picks the numbers up.

FAILURE, STUCK OR DRIFT (cannot sign in, page layout not recognized, a number not found, sanity check failed, save
failed, build-info still shows missing, or a run you started is BLOCKED or FAILED). Do all of these; one failing never
stops the others:
a) Slack DM to Brandon (U05JY5S5XDX) starting "WARNING: Seller Center numbers" with the week, the step, what you saw,
   what was and was not entered, and the screenshots if possible.
b) Email brandon@ruffliners.com with Gmail, subject "ALERT: Seller Center numbers not entered (<week>)", same facts.
c) Put the alert at the top of your final reply.

FINAL REPLY. Three lines: the week and the three numbers entered (with the time zone each page used), whether
build-info shows nothing missing, and whether a workflow run was started and its result.
