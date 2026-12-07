import { CalendarDays, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Card, CardContent, CardHeader } from '@/shared/components/ui/card'
import { cn } from '@/shared/lib/utils'
import { formatRaceDate, formatRaceTitle, raceStatus, raceStatusLabel } from './format'
import type { CalendarRace } from './hooks'

const STATUS_STYLES = {
  completed: 'bg-muted text-muted-foreground ring-border',
  upcoming:
    'bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-300 dark:ring-emerald-400/25',
  cancelled: 'bg-red-600/10 text-red-700 ring-red-600/20 dark:text-red-400 dark:ring-red-400/25',
} as const

export function RaceCard({ race, season }: { race: CalendarRace; season: number | null }) {
  const status = raceStatus(race)
  const title = formatRaceTitle(race)
  const titleId = `race-${race.sessionKey}`
  const circuit = race.circuitShortName ?? race.location ?? 'Unknown circuit'
  const card = (
    <article aria-labelledby={titleId} className="h-full">
      <Card className="h-full">
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono text-xs font-semibold text-muted-foreground">
              Round {race.round}
            </span>
            <span
              className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1',
                STATUS_STYLES[status],
              )}
            >
              {raceStatusLabel(status)}
            </span>
          </div>
          <h2 id={titleId} className="text-base leading-snug font-semibold text-balance">
            {title}
          </h2>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
          <p className="flex items-center gap-2">
            <MapPin className="size-4 shrink-0" aria-hidden />
            <span className="truncate">{circuit}</span>
          </p>
          <p className="flex items-center gap-2">
            <CalendarDays className="size-4 shrink-0" aria-hidden />
            <time dateTime={race.dateStart ?? undefined}>{formatRaceDate(race.dateStart)}</time>
          </p>
          {race.countryName ? (
            <p className="text-xs font-medium tracking-wide text-foreground/70 uppercase">
              {race.countryName}
            </p>
          ) : null}
        </CardContent>
      </Card>
    </article>
  )

  return (
    <li>
      {season !== null ? (
        <Link
          to={`/race?season=${season}&round=${race.round}`}
          className="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          {card}
        </Link>
      ) : (
        card
      )}
    </li>
  )
}
