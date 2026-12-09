import type { ReactNode } from 'react'

import { countryFlag } from '@/shared/f1/countries'
import { useSeasonRoster } from '@/shared/f1/use-season-roster'
import { cn } from '@/shared/lib/utils'

type DriverCardProps = {
  driver: string | null | undefined
  team?: string | null
  number?: number | null
  season?: number | null
  variant?: 'card' | 'inline'
  trailing?: ReactNode
  className?: string
}

export function DriverCard({
  driver,
  team,
  number,
  season,
  variant = 'card',
  trailing,
  className,
}: DriverCardProps) {
  const roster = useSeasonRoster(season)
  const profile = roster.driverProfile(driver)
  const teamTheme = roster.teamTheme(profile?.team ?? team)
  const displayName =
    variant === 'inline' ? roster.driverShortName(driver) : roster.driverFullName(driver)
  const displayNumber = number ?? profile?.number ?? null
  const flag = countryFlag(profile?.countryCode)
  const isInline = variant === 'inline'

  return (
    <div
      data-team={teamTheme.id}
      className={cn(
        'relative flex min-w-0 items-center gap-3 overflow-hidden',
        isInline ? 'py-1 pl-2.5' : 'rounded-xl border bg-card py-3 pr-3 pl-4',
        className,
      )}
    >
      <span
        data-testid="driver-team-stripe"
        data-team-color={teamTheme.primary}
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: teamTheme.primary }}
        aria-hidden
      />
      <span
        className={cn(
          'relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-muted',
          isInline ? 'size-8' : 'size-11',
        )}
      >
        <span className="text-sm font-semibold">{displayName.charAt(0)}</span>
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('truncate font-medium', isInline ? 'text-sm' : 'text-base')}>
            {displayName}
          </span>
          {flag ? (
            <span
              role="img"
              aria-label={profile?.country ?? undefined}
              className="text-sm leading-none"
            >
              {flag}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{teamTheme.shortName}</span>
          {profile ? (
            <span className="font-mono text-[0.65rem] tracking-wide">{profile.code}</span>
          ) : null}
        </div>
      </div>

      {trailing ? <div className="shrink-0">{trailing}</div> : null}

      {displayNumber !== null ? (
        <span
          className={cn(
            'grid shrink-0 place-items-center rounded-md font-mono font-bold tabular-nums',
            isInline ? 'h-7 min-w-7 px-1 text-xs' : 'h-9 min-w-9 px-1.5 text-sm',
          )}
          style={{ backgroundColor: teamTheme.primary, color: teamTheme.onPrimary }}
        >
          {displayNumber}
        </span>
      ) : null}
    </div>
  )
}
