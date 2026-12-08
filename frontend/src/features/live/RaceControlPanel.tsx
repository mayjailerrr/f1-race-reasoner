import { AlertCircle, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'

import { ProofTree } from '@/features/explain/ProofTree'
import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { formatSessionDate, penaltyLabel, titleCase } from './format'
import { useLivePenaltyExplanation } from './hooks'
import type { LiveEvent, LivePenalty } from './useLiveStream'

function PenaltyProof({
  penalty,
  season,
  round,
}: {
  penalty: LivePenalty
  season: number
  round: number
}) {
  const explanation = useLivePenaltyExplanation(penalty, season, round)

  if (explanation.isPending) {
    return (
      <div className="mt-5 flex flex-col gap-2" aria-busy="true">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-11/12" />
        <p className="text-sm text-muted-foreground">Building the penalty proof tree…</p>
      </div>
    )
  }

  if (explanation.isError) {
    return (
      <div
        role="alert"
        className="mt-5 rounded-lg border border-destructive/20 bg-destructive/5 p-4"
      >
        <div className="flex items-start gap-2">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-medium">Penalty proof could not be loaded</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {explanation.error instanceof Error
                ? explanation.error.message
                : 'The explanation request failed.'}
            </p>
          </div>
        </div>
        <Button
          className="mt-3"
          variant="outline"
          size="sm"
          onClick={() => void explanation.refetch()}
        >
          <RefreshCw aria-hidden />
          Try again
        </Button>
      </div>
    )
  }

  if (explanation.data?.proofTree) {
    return (
      <div className="mt-5 rounded-lg border bg-background/60 p-3">
        <ProofTree tree={explanation.data.proofTree} label="Penalty proof tree" />
      </div>
    )
  }

  return (
    <div className="mt-5 rounded-lg border border-amber-600/30 bg-amber-500/5 p-4">
      <p className="font-medium">No proof tree produced</p>
      <p className="mt-1 text-sm text-muted-foreground">
        The engine did not return an explainable proof for this penalty event.
      </p>
      {explanation.data?.reason ? (
        <code className="mt-3 inline-block rounded bg-background/70 px-2 py-1 font-mono text-xs text-muted-foreground ring-1 ring-border">
          reason: {explanation.data.reason}
        </code>
      ) : null}
    </div>
  )
}

function PenaltyCard({ penalty, total }: { penalty: LivePenalty; total: number }) {
  return (
    <div className="rounded-lg border bg-background/60 p-4">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <ShieldAlert className="size-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">
            {total > 1 ? `Latest of ${total} penalties` : 'Penalty event'}
          </p>
          <h3 className="mt-1 text-xl font-semibold tracking-tight">
            {penaltyLabel(penalty.penalty)}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {titleCase(penalty.driver)}, lap {penalty.lap}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-1 border-t pt-4 text-sm">
        <p className="font-medium">{penalty.event.message ?? 'Race control message'}</p>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>{formatSessionDate(penalty.event.date)}</span>
          {penalty.event.category ? (
            <>
              <span className="h-2.5 w-px bg-border" aria-hidden />
              <span>{penalty.event.category}</span>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function LatestEventCard({ event }: { event: LiveEvent }) {
  return (
    <div className="rounded-lg border bg-background/60 p-4">
      <p className="text-xs font-medium text-muted-foreground">Latest race control</p>
      <p className="mt-1 font-medium">{event.message ?? 'Race control message'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {event.category ? <span>{event.category}</span> : null}
        {event.lap !== null ? (
          <>
            <span className="h-2.5 w-px bg-border" aria-hidden />
            <span>Lap {event.lap}</span>
          </>
        ) : null}
        {event.date ? (
          <>
            <span className="h-2.5 w-px bg-border" aria-hidden />
            <span>{formatSessionDate(event.date)}</span>
          </>
        ) : null}
      </div>
    </div>
  )
}

export function RaceControlPanel({
  penalties,
  events = [],
  season,
  round,
}: {
  penalties: LivePenalty[]
  events?: LiveEvent[]
  season: number
  round: number
}) {
  const latestPenalty = penalties[0] ?? null
  const latestEvent = events[0] ?? null
  const latestEventIsPenalty =
    latestEvent !== null &&
    latestPenalty !== null &&
    (latestEvent.eventKey === latestPenalty.event.eventKey ||
      latestEvent.cursor === latestPenalty.event.cursor)

  return (
    <section aria-labelledby="race-control-heading" className="flex min-w-0 flex-col gap-4">
      <div>
        <h2 id="race-control-heading" className="text-lg font-semibold tracking-tight">
          Race control
        </h2>
        <p className="text-sm text-muted-foreground">
          New penalties arrive with the proof tree behind each decision.
        </p>
      </div>

      <p className="sr-only" role="status">
        {latestPenalty
          ? `Penalty received: ${penaltyLabel(latestPenalty.penalty)} for ${titleCase(
              latestPenalty.driver,
            )} on lap ${latestPenalty.lap}.`
          : ''}
      </p>

      <div className="flex flex-col gap-4">
        {latestEvent && !latestEventIsPenalty ? <LatestEventCard event={latestEvent} /> : null}

        <div className="rounded-xl border bg-card p-5">
          {latestPenalty ? (
            <>
              <PenaltyCard penalty={latestPenalty} total={penalties.length} />
              <PenaltyProof penalty={latestPenalty} season={season} round={round} />
            </>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center gap-3 p-4 text-center">
              <ShieldCheck className="size-8 text-muted-foreground" aria-hidden />
              <div>
                <h3 className="font-medium">No penalties on the board</h3>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                  When race control reports a penalty, the decision and its proof tree appear here.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
