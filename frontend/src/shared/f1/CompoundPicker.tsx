import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'

import { TyreBadge } from '@/shared/components/f1'
import { cn } from '@/shared/lib/utils'
import { compoundName, type CompoundId } from './compounds'
import {
  ALL_COMPOUNDS,
  WEATHER_LABELS,
  compoundOffFamilyLoss,
  compoundWeatherWarning,
  type WeatherCondition,
} from './weather'

type CompoundPickerProps = {
  id: string
  label: string
  value: CompoundId | ''
  condition: WeatherCondition
  onChange: (compound: CompoundId | '') => void
  allowEmpty?: boolean
  className?: string
}

export function CompoundPicker({
  id,
  label,
  value,
  condition,
  onChange,
  allowEmpty = false,
  className,
}: CompoundPickerProps) {
  const [tooltipCompound, setTooltipCompound] = useState<CompoundId | null>(null)
  const labelId = `${id}-label`
  const tooltipId = `${id}-tooltip`
  const summaryId = `${id}-availability`
  const offFamily = ALL_COMPOUNDS.filter(
    (compound) => compoundOffFamilyLoss(compound, condition) !== null,
  )
  const activeWarning = tooltipCompound ? compoundWeatherWarning(tooltipCompound, condition) : null
  const conditionLabel = WEATHER_LABELS[condition].toLowerCase()

  return (
    <div className={cn('flex min-w-0 flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span id={labelId} className="text-sm font-medium">
          {label}
        </span>
        {allowEmpty && value ? (
          <button
            type="button"
            className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
            onClick={() => onChange('')}
          >
            Clear
          </button>
        ) : null}
      </div>

      <div
        role="group"
        aria-labelledby={labelId}
        aria-describedby={summaryId}
        className="flex flex-wrap gap-1.5"
      >
        {ALL_COMPOUNDS.map((compound) => {
          const warning = compoundWeatherWarning(compound, condition)
          const isOffFamily = warning !== null
          const isSelected = value === compound

          return (
            <button
              key={compound}
              type="button"
              aria-pressed={isSelected}
              aria-label={compoundName(compound)}
              title={warning ? `${compoundName(compound)}: ${warning}` : undefined}
              aria-describedby={tooltipCompound === compound ? tooltipId : undefined}
              onClick={() => onChange(compound)}
              onMouseEnter={() => {
                if (isOffFamily) {
                  setTooltipCompound(compound)
                }
              }}
              onMouseLeave={() =>
                setTooltipCompound((current) => (current === compound ? null : current))
              }
              onFocus={() => {
                if (isOffFamily) {
                  setTooltipCompound(compound)
                }
              }}
              onBlur={() =>
                setTooltipCompound((current) => (current === compound ? null : current))
              }
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs transition-colors',
                isSelected
                  ? 'border-foreground/40 bg-foreground/10 text-foreground'
                  : 'border-border bg-background/60 text-foreground hover:bg-muted',
                isOffFamily &&
                  !isSelected &&
                  'border-dashed border-amber-500/50 bg-amber-500/5 hover:bg-amber-500/10',
              )}
            >
              <TyreBadge compound={compound} />
              <span>{compoundName(compound)}</span>
              {isOffFamily ? (
                <TriangleAlert
                  className="size-3.5 text-amber-600 dark:text-amber-400"
                  aria-hidden
                />
              ) : null}
            </button>
          )
        })}
      </div>

      {activeWarning ? (
        <p
          id={tooltipId}
          role="tooltip"
          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-xs text-amber-900 dark:text-amber-200"
        >
          {compoundName(tooltipCompound!)} is {activeWarning}. It is legal, but you will lose race
          time.
        </p>
      ) : null}

      <p id={summaryId} className="text-xs text-muted-foreground">
        {offFamily.length === 0
          ? `All compounds suit a ${conditionLabel} track.`
          : `Off the pace on a ${conditionLabel} track: ${offFamily
              .map((compound) => {
                const loss = compoundOffFamilyLoss(compound, condition)
                return `${compoundName(compound)} (~${loss} s/lap)`
              })
              .join(', ')}. They are legal and selectable.`}
      </p>
    </div>
  )
}
