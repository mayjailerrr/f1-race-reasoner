import { CalendarDays, MapPin, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { RaceSummary } from '@/shared/api/catalogue'
import { Card, CardContent, CardHeader } from '@/shared/components/ui/card'
import { countryFlagForName, formatRaceDate } from './format'

type RaceCardProps = {
  race: RaceSummary
  season: number
}

export function RaceCard({ race, season }: RaceCardProps) {
  const flag = countryFlagForName(race.country)
  const titleId = `race-${season}-${race.round}`

  return (
    <li>
      <Link
        to={`/race?season=${season}&round=${race.round}`}
        className="block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <article aria-labelledby={titleId} className="h-full">
          <Card className="h-full transition-colors hover:bg-muted/30">
            <CardHeader>
              <div className="flex items-center justify-between gap-3">
                <span className="font-mono text-xs font-semibold text-muted-foreground">
                  Round {race.round}
                </span>
                {race.isSprint ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20 dark:text-amber-300 dark:ring-amber-400/25">
                    <Zap className="size-3" aria-hidden />
                    Sprint
                  </span>
                ) : null}
              </div>
              <h2 id={titleId} className="text-base leading-snug font-semibold text-balance">
                {race.raceName}
              </h2>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
              <p className="flex items-center gap-2">
                <MapPin className="size-4 shrink-0" aria-hidden />
                <span className="truncate">{race.circuit}</span>
              </p>
              <p className="flex items-center gap-2">
                <CalendarDays className="size-4 shrink-0" aria-hidden />
                <time dateTime={race.date}>{formatRaceDate(race.date)}</time>
              </p>
              <p className="flex items-center gap-2">
                {flag ? (
                  <span
                    role="img"
                    aria-label={`${race.country} flag`}
                    className="text-base leading-none"
                  >
                    {flag}
                  </span>
                ) : null}
                <span className="text-xs font-medium tracking-wide text-foreground/70 uppercase">
                  {race.country}
                </span>
              </p>
            </CardContent>
          </Card>
        </article>
      </Link>
    </li>
  )
}
