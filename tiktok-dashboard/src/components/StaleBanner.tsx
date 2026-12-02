import type { BuildStatus } from '@/lib/server/committedData'

/** Shown whenever the newest weekly run did not publish. The numbers below are the last build that passed every check. */
export default function StaleBanner({ status }: { status: BuildStatus | null }) {
  if (!status || status.state !== 'stale') return null
  return (
    <div role="alert" className="mb-6 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
      <p className="text-sm font-semibold text-red-800">
        Stale since {status.staleSince ?? status.lastGood ?? 'unknown'}: {status.reason ?? 'the latest weekly run did not publish'}
      </p>
      <p className="mt-1 text-xs text-red-700">
        Showing the last build that passed every check ({status.lastGood ?? 'none yet'}).
        {status.runUrl && <> <a className="underline" href={status.runUrl} target="_blank" rel="noopener noreferrer">Failed run</a></>}
      </p>
    </div>
  )
}
