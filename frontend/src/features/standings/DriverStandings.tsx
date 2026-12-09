import { DriverCard } from '@/shared/components/f1'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/shared/components/ui/table'
import { cn } from '@/shared/lib/utils'
import type { DriverStanding } from './hooks'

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

export function DriverStandings({
  season,
  standings,
}: {
  season: number | null
  standings: DriverStanding[]
}) {
  return (
    <Table aria-label="Driver standings">
      <TableHeader>
        <TableRow>
          <TableHead scope="col" className="w-14">
            Pos
          </TableHead>
          <TableHead scope="col">Driver</TableHead>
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
        {standings.map((standing) => (
          <TableRow key={`${standing.driver ?? 'unknown'}-${standing.position}`}>
            <TableCell>
              <PositionBadge position={standing.position} />
            </TableCell>
            <TableCell>
              <DriverCard
                driver={standing.driver}
                team={standing.team}
                number={standing.driverNumber}
                season={season}
                variant="inline"
                className="min-w-48"
              />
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
        ))}
      </TableBody>
      <caption className="caption-bottom pt-3 text-xs text-muted-foreground">
        {season ? `${season} Formula 1 drivers' championship` : "Drivers' championship"}
      </caption>
    </Table>
  )
}
