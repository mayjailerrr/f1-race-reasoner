import { Compass } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Input } from '@/shared/components/ui/input'
import { Label } from '@/shared/components/ui/label'
import {
  CompoundPicker,
  WEATHER_LABELS,
  WeatherBadge,
  WeatherTimeline,
  compoundOffFamilyLoss,
  conditionAtLap,
  type WeatherTimelineEntry,
} from '@/shared/f1'
import type { CompoundId } from '@/shared/f1/compounds'
import { cn } from '@/shared/lib/utils'
import { CompoundChips } from './CompoundChips'

const DEFAULT_STINTS: Array<CompoundId | ''> = ['soft', 'hard', '']

export function StrategyBuilder({
  timeline,
  totalLaps,
  isLoading,
}: {
  timeline: WeatherTimelineEntry[]
  totalLaps: number
  isLoading: boolean
}) {
  const [lap, setLap] = useState(1)
  const [stints, setStints] = useState<Array<CompoundId | ''>>(DEFAULT_STINTS)
  const condition = conditionAtLap(timeline, lap)
  const conditionLabel = WEATHER_LABELS[condition].toLowerCase()

  useEffect(() => {
    setLap((current) => Math.min(Math.max(current, 1), Math.max(totalLaps, 1)))
  }, [totalLaps])

  const chosen = stints.filter((compound): compound is CompoundId => Boolean(compound))
  const uniqueCompounds = new Set(chosen).size
  const offFamily = chosen.filter((compound) => compoundOffFamilyLoss(compound, condition) !== null)
  const isValid = chosen.length >= 2 && uniqueCompounds >= 2

  function handleLapChange(value: string) {
    const parsed = Number(value)

    if (!Number.isInteger(parsed) || parsed < 1) {
      setLap(1)
      return
    }

    setLap(Math.min(parsed, Math.max(totalLaps, 1)))
  }

  function handleStintChange(index: number, compound: CompoundId | '') {
    setStints((current) =>
      current.map((value, position) => (position === index ? compound : value)),
    )
  }

  return (
    <section
      aria-labelledby="strategy-builder-heading"
      className="rounded-xl border bg-card p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-600/10 text-red-700 dark:text-red-400">
          <Compass className="size-4" aria-hidden />
        </span>
        <div>
          <h2 id="strategy-builder-heading" className="font-semibold tracking-tight">
            Build a strategy
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pick the compound for each stint. Every compound is legal; compounds that do not suit
            the track condition at the selected lap are marked as slow.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="mt-5 flex flex-col gap-3" aria-busy="true">
          <div className="h-9 w-40 rounded-lg bg-muted" />
          <div className="h-16 rounded-lg bg-muted" />
          <p className="text-sm text-muted-foreground">Loading weather…</p>
        </div>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <div className="flex w-28 flex-col gap-2">
              <Label htmlFor="strategy-builder-lap">Conditions at lap</Label>
              <Input
                id="strategy-builder-lap"
                type="number"
                inputMode="numeric"
                min={1}
                max={Math.max(totalLaps, 1)}
                step={1}
                value={String(lap)}
                onChange={(event) => handleLapChange(event.target.value)}
              />
            </div>
            <WeatherBadge condition={condition} />
            <p className="text-xs text-muted-foreground">
              Off-family compounds lose time but are never illegal.
            </p>
          </div>

          <WeatherTimeline
            entries={timeline}
            totalLaps={totalLaps}
            activeLap={lap}
            onSelectLap={setLap}
            className="mt-4"
          />

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {stints.map((value, index) => (
              <CompoundPicker
                key={index}
                id={`strategy-builder-stint-${index + 1}`}
                label={`Stint ${index + 1}${index === 2 ? ' (optional)' : ''}`}
                value={value}
                condition={condition}
                onChange={(compound) => handleStintChange(index, compound)}
                allowEmpty={index === 2}
              />
            ))}
          </div>

          <div
            role="status"
            className={cn(
              'mt-5 rounded-lg border p-3 text-sm',
              isValid
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-amber-500/30 bg-amber-500/10',
            )}
          >
            {chosen.length > 0 ? <CompoundChips strategy={chosen} className="mb-2" /> : null}
            {chosen.length < 2 ? (
              <p className="text-muted-foreground">Choose at least two stints.</p>
            ) : uniqueCompounds < 2 ? (
              <p className="text-muted-foreground">Choose at least two different compounds.</p>
            ) : offFamily.length > 0 ? (
              <p className="text-muted-foreground">
                Legal at lap {lap}, but {offFamily.join(', ')} will be slow on a {conditionLabel}{' '}
                track and lose significant race time.
              </p>
            ) : (
              <p className="text-muted-foreground">
                Legal and well suited to lap {lap} on a {conditionLabel} track.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  )
}
