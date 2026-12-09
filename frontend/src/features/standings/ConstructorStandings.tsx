import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table'
import { cn } from '@/shared/lib/utils'
import type { ConstructorStanding } from './hooks'

function PositionBadge({ position }: { position: number }) {
  return (
    <span
      className={cn(
        'inline-flex size-7 items-center justify-center rounded-md font-mono text-xs font-semibold tabular-nums',
        position === 1 ? 'bg-red-600 text-white' : 'bg-muted text-foreground',
      )}
    >
      {position}
    </span>
  )
}

export function ConstructorStandings({
  season,
  standings,
}: {
  season: number | null
  standings: ConstructorStanding[]
}) {
  const roster = useSeasonRoster(season)

  return (
    <Table aria-label="Constructor standings">
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="w-14">
            Pos
          </TableHead>
          <TableHead scope="col">Constructor</TableHead>
          <TableHead scope="col" className="text-right">
            Points
          </TableHead>
          <TableHead scope="col" className="text-right">
            Wins
          </TableHead>
          <TableHead scope="col" className="text-right">
            Podiums
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {standings.map((standing) => {
          const team = roster.teamTheme(standing.team)

          return (
            <TableRow key={`${standing.team ?? 'unknown'}-${standing.position}`}>
              <TableCell>
                <PositionBadge position={standing.position} />
              </TableCell>
              <TableCell>
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className="h-9 w-1 shrink-0 rounded-full"
                    style={{ backgroundColor: team.primary }}
                    aria-hidden
                  />
                  <span className="truncate font-medium">{team.name}</span>
                </div>
              </TableCell>
              <TableCell className="text-right font-mono text-sm font-semibold tabular-nums">
                {standing.points}
              </TableCell>
              <TableCell className="text-right font-mono text-sm tabular-nums text-muted-foreground">
                {standing.wins}
              </TableCell>
              <TableCell className="text-right font-mono text-sm tabular-nums text-muted-foreground">
                {standing.podiums ?? '—'}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
      <caption className="caption-bottom pt-3 text-xs text-muted-foreground">
        {season ? `${season} Formula 1 constructors' championship` : "Constructors' championship"}
      </caption>
    </Table>
  )
}
