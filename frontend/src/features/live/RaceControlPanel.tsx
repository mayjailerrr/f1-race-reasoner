import { AlertCircle, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'

import { ProofTree } from '@/features/explain/ProofTree'
import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import { formatSessionDate, penaltyLabel, titleCase } from './format'
import { useLivePenaltyExplanation } from './hooks'
import { groupRaceControlEvents, liveEventKey } from './raceControl'
import type { LiveEvent, LivePenalty } from './useLiveStream'

type PenaltyExplanation = ReturnType<typeof useLivePenaltyExplanation>

function PenaltyProof({ explanation }: { explanation: PenaltyExplanation }) {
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

function PenaltyCard({
  penalty,
  total,
  hasProofTree,
}: {
  penalty: LivePenalty
  total: number
  hasProofTree: boolean
}) {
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
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-semibold tracking-tight">
              {penaltyLabel(penalty.penalty)}
            </h3>
            {hasProofTree ? (
              <span
                data-testid="penalty-proof-badge"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-600/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400"
              >
                <ShieldCheck className="size-3" aria-hidden />
                Proof tree
              </span>
            ) : null}
          </div>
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

function RaceControlEventItem({ event }: { event: LiveEvent }) {
  return (
    <li className="rounded-lg border bg-background/60 p-3">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium break-words">
          {event.message ?? 'Race control message'}
        </p>
        {event.flag ? (
          <span className="shrink-0 rounded bg-amber-500/10 px-1.5 py-0.5 text-[0.65rem] font-semibold text-amber-800 ring-1 ring-amber-500/25 dark:text-amber-300">
            {titleCase(event.flag)}
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {event.driver ? <span>{titleCase(event.driver)}</span> : null}
        {event.lap !== null ? <span>Lap {event.lap}</span> : null}
        {event.date ? <span>{formatSessionDate(event.date)}</span> : null}
      </div>
    </li>
  )
}

function RaceControlFeed({ events, heading }: { events: LiveEvent[]; heading: string }) {
  const groups = useMemo(() => groupRaceControlEvents(events), [events])

  if (groups.length === 0) {
    return null
  }

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-sm font-semibold tracking-tight">{heading}</h3>
      {groups.map((group) => (
        <div key={group.id} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {group.label}
            </h4>
            <span className="text-xs text-muted-foreground">{group.events.length}</span>
          </div>
          <ul className="flex flex-col gap-2" aria-label={`${group.label} events`}>
            {group.events.map((event) => (
              <RaceControlEventItem key={liveEventKey(event)} event={event} />
            ))}
          </ul>
        </div>
      ))}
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
  const penaltyEventKeys = useMemo(
    () => new Set(penalties.map((penalty) => liveEventKey(penalty.event))),
    [penalties],
  )
  const feedEvents = useMemo(
    () => events.filter((event) => !penaltyEventKeys.has(liveEventKey(event))),
    [events, penaltyEventKeys],
  )
  const explanation = useLivePenaltyExplanation(latestPenalty, season, round)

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
        {feedEvents.length > 0 ? (
          <RaceControlFeed
            events={feedEvents}
            heading={
              latestEvent && !latestEventIsPenalty ? 'Latest race control' : 'Race control feed'
            }
          />
        ) : null}

        <div className="rounded-xl border bg-card p-5">
          {latestPenalty ? (
            <>
              <PenaltyCard
                penalty={latestPenalty}
                total={penalties.length}
                hasProofTree={Boolean(explanation.data?.proofTree)}
              />
              <PenaltyProof explanation={explanation} />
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
