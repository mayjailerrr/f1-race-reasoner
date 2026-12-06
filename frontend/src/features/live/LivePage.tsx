import { Radio } from 'lucide-react'

import { RaceControlPanel } from './RaceControlPanel'
import { SessionHeader } from './SessionHeader'
import { TimingBoard } from './TimingBoard'
import { useLiveStream } from './useLiveStream'

export function LivePage() {
  const { connection, session, timing, events, penalties, error, reconnect } = useLiveStream()

  return (
    <section
      aria-labelledby="live-heading"
      className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16"
    >
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <Radio className="size-4" aria-hidden />
          <code className="font-mono">/live</code>
        </div>
        <h1
          id="live-heading"
          className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          Live timing
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Follow the latest cached session as the timing board updates. Race-control penalties
          arrive with the proof tree behind each decision.
        </p>
      </header>

      <SessionHeader
        session={session}
        connection={connection}
        error={error}
        onReconnect={reconnect}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)] lg:items-start">
        <TimingBoard
          session={session}
          rows={timing}
          connection={connection}
          error={error}
          onReconnect={reconnect}
        />
        <RaceControlPanel penalties={penalties} events={events} />
      </div>
    </section>
  )
}
