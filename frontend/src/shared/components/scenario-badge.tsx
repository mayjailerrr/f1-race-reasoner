import { CloudRain, CloudSun, Sun, Zap } from 'lucide-react'

import { cn } from '@/shared/lib/utils'
import { SCENARIO_LABELS, type Scenario } from '@/shared/scenario'

const SCENARIO_META = {
  dry: {
    Icon: Sun,
    iconClassName: 'text-amber-600 dark:text-amber-400',
  },
  wet: {
    Icon: CloudRain,
    iconClassName: 'text-sky-600 dark:text-sky-400',
  },
  sprint: {
    Icon: Zap,
    iconClassName: 'text-fuchsia-600 dark:text-fuchsia-400',
  },
  mixed: {
    Icon: CloudSun,
    iconClassName: 'text-teal-600 dark:text-teal-400',
  },
} satisfies Record<Scenario, { Icon: typeof Sun; iconClassName: string }>

export function ScenarioBadge({ scenario, className }: { scenario: Scenario; className?: string }) {
  const { Icon, iconClassName } = SCENARIO_META[scenario]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border bg-muted/50 px-2 py-0.5 text-xs font-medium text-foreground',
        className,
      )}
    >
      <Icon className={cn('size-3.5', iconClassName)} aria-hidden />
      {SCENARIO_LABELS[scenario]} scenario
    </span>
  )
}
