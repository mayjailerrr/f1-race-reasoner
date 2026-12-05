import { Loader2, Radio, RefreshCw, WifiOff } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'
import { cn } from '@/shared/lib/utils'
import { formatSessionDate, formatSessionRange } from './format'
import type { LiveConnectionState, LiveSession } from './useLiveStream'

const CONNECTION_META: Record<
  LiveConnectionState,
  {
    label: string
    Icon: typeof Radio
    className: string
    iconClassName?: string
  }
> = {
  connecting: {
    label: 'Connecting',
    Icon: Loader2,
    className: 'bg-sky-500/10 text-sky-700 ring-sky-600/20 dark:text-sky-300 dark:ring-sky-400/25',
    iconClassName: 'animate-spin',
  },
  live: {
    label: 'Live',
    Icon: Radio,
    className:
      'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300 dark:ring-emerald-400/25',
  },
  reconnecting: {
    label: 'Reconnecting',
    Icon: RefreshCw,
    className:
      'bg-amber-500/10 text-amber-700 ring-amber-600/25 dark:text-amber-300 dark:ring-amber-400/25',
    iconClassName: 'animate-spin',
  },
  offline: {
    label: 'Offline',
    Icon: WifiOff,
    className: 'bg-muted text-muted-foreground ring-border',
  },
}

export function ConnectionBadge({ connection }: { connection: LiveConnectionState }) {
  const meta = CONNECTION_META[connection]
  const Icon = meta.Icon

  return (
    <span
      role="status"
      aria-label={`Live timing connection: ${meta.label}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1',
        meta.className,
      )}
    >
      <Icon className={cn('size-3.5', meta.iconClassName)} aria-hidden />
      {meta.label}
    </span>
  )
}

function SessionFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 truncate font-medium">{value}</dd>
    </div>
  )
}

export function SessionHeader({
  session,
  connection,
  error,
  onReconnect,
}: {
  session: LiveSession | null
  connection: LiveConnectionState
  error: string | null
  onReconnect: () => void
}) {
  const canReconnect = connection === 'reconnecting' || connection === 'offline'
  const circuit = session?.circuitShortName ?? session?.location ?? null
  const title = session?.sessionName ?? session?.sessionType ?? 'Waiting for session'

  return (
    <section
      aria-labelledby="session-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
      aria-busy={connection === 'connecting'}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">Current session</p>
          <h2 id="session-heading" className="mt-1 text-2xl font-semibold tracking-tight">
            {title}
          </h2>
          {circuit || session?.countryName ? (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {circuit ? <span>{circuit}</span> : null}
              {circuit && session?.countryName ? (
                <span className="h-3 w-px bg-border" aria-hidden />
              ) : null}
              {session?.countryName ? <span>{session.countryName}</span> : null}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <ConnectionBadge connection={connection} />
          {canReconnect ? (
            <Button type="button" variant="outline" size="sm" onClick={onReconnect}>
              <RefreshCw aria-hidden />
              Reconnect now
            </Button>
          ) : null}
        </div>
      </div>

      {session ? (
        <dl className="mt-5 grid gap-4 border-t pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <SessionFact label="Session" value={session.sessionType ?? '—'} />
          <SessionFact label="Year" value={session.year ? String(session.year) : '—'} />
          <SessionFact label="Started" value={formatSessionDate(session.dateStart)} />
          <SessionFact
            label="Window"
            value={formatSessionRange(session.dateStart, session.dateEnd)}
          />
        </dl>
      ) : (
        <p className="mt-5 border-t pt-5 text-sm text-muted-foreground">
          {connection === 'connecting'
            ? 'Waiting for the first session snapshot.'
            : (error ?? 'No live session is available.')}
        </p>
      )}

      {session && error && connection !== 'live' ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {error}
        </p>
      ) : null}
    </section>
  )
}
