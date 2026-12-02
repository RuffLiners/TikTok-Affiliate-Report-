# Weekly run logs

One file per run of the GitHub "Weekly report" workflow: `<reportDate>_<startTimestamp>.json`, committed by the run itself.

Fields: `timestamp`, `finishedAt`, `durationSec`, `reportDate`, `runId`, `runUrl`, `outcome` (PUBLISHED, BLOCKED by the gate, FAILED),
`failedStep`, `reason`, `checks[]` (name, PASS/FAIL, detail), `rowCounts` (export rows, agents, table rows, scorecard periods).
