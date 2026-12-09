import { cn } from '@/shared/lib/utils'
import { useSeasonRoster } from './use-season-roster'

const AVATAR_SIZES = {
  sm: 'size-6 text-[0.625rem]',
  md: 'size-10 text-xs',
  lg: 'size-16 text-lg',
} as const

export type DriverAvatarSize = keyof typeof AVATAR_SIZES

export type DriverAvatarProps = {
  driver: string | null | undefined
  team?: string | null
  season?: number | null
  size?: DriverAvatarSize
  className?: string
}

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)

  if (parts.length === 0) {
    return '?'
  }

  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase()
  }

  return `${parts[0]!.charAt(0)}${parts[parts.length - 1]!.charAt(0)}`.toUpperCase()
}

export function DriverAvatar({ driver, team, season, size = 'md', className }: DriverAvatarProps) {
  const roster = useSeasonRoster(season)
  const profile = roster.driverProfile(driver)
  const teamTheme = roster.teamTheme(profile?.team ?? team)
  const fullName = roster.driverFullName(driver)
  const initials = driver ? initialsFromName(fullName) : '?'

  return (
    <span
      role="img"
      aria-label={fullName}
      data-testid="driver-avatar"
      data-size={size}
      data-team-color={teamTheme.primary}
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold tracking-wide ring-1 ring-black/10 ring-inset',
        AVATAR_SIZES[size],
        className,
      )}
      style={{ backgroundColor: teamTheme.primary, color: teamTheme.onPrimary }}
    >
      <span aria-hidden>{initials}</span>
    </span>
  )
}
