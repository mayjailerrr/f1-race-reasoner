import { CloudDrizzle, CloudRain, Sun } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { WEATHER_DESCRIPTIONS, WEATHER_LABELS, type WeatherCondition } from './weather'

const WEATHER_META = {
  dry: {
    Icon: Sun,
    badge: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    icon: 'text-amber-600 dark:text-amber-400',
  },
  intermediate: {
    Icon: CloudDrizzle,
    badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300',
    icon: 'text-emerald-600 dark:text-emerald-400',
  },
  wet: {
    Icon: CloudRain,
    badge: 'border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300',
    icon: 'text-sky-600 dark:text-sky-400',
  },
} satisfies Record<WeatherCondition, { Icon: typeof Sun; badge: string; icon: string }>

type WeatherBadgeProps = {
  condition: WeatherCondition
  size?: 'sm' | 'md'
  showLabel?: boolean
  className?: string
}

export function WeatherBadge({
  condition,
  size = 'md',
  showLabel = true,
  className,
}: WeatherBadgeProps) {
  const meta = WEATHER_META[condition]
  const label = WEATHER_LABELS[condition]
  const Icon = meta.Icon

  return (
    <span
      data-condition={condition}
      data-testid="weather-badge"
      title={WEATHER_DESCRIPTIONS[condition]}
      role={showLabel ? undefined : 'img'}
      aria-label={showLabel ? undefined : `Weather: ${label}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-[0.6875rem]' : 'px-2.5 py-1 text-xs',
        meta.badge,
        className,
      )}
    >
      <Icon className={cn(size === 'sm' ? 'size-3.5' : 'size-4', meta.icon)} aria-hidden />
      {showLabel ? <span>{label}</span> : null}
    </span>
  )
}
