import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'

import { useSeasonCalendar, type RaceSummary } from '@/shared/api/catalogue'
import {
  DEFAULT_SCENARIO,
  SCENARIO_STORAGE_KEY,
  isScenario,
  type Scenario,
} from '@/shared/scenario'

export const RACE_STORAGE_KEY = 'f1rr.race'

export type RaceContextValue = {
  season: number | null
  round: number | null
  race: RaceSummary | null
  scenario: Scenario
  setSeason: (year: number) => void
  setRace: (year: number, round: number) => void
  setScenario: (scenario: Scenario) => void
  clear: () => void
}

type RaceSelection = {
  season: number | null
  round: number | null
  scenario: Scenario
}

const storedRaceSchema = z.object({
  season: z.number().int().positive().nullable().optional(),
  round: z.number().int().positive().nullable().optional(),
  scenario: z.string().optional(),
})

type StoredRace = z.infer<typeof storedRaceSchema>

const RaceContext = createContext<RaceContextValue | null>(null)

function parsePositiveInt(value: string | null): number | null {
  if (!value) {
    return null
  }

  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}

function readStoredRace(): StoredRace {
  try {
    if (typeof window === 'undefined') {
      return {}
    }

    const raw = window.localStorage.getItem(RACE_STORAGE_KEY)
    const parsed = raw ? storedRaceSchema.safeParse(JSON.parse(raw)) : null
    const stored = parsed?.success ? parsed.data : {}
    const legacyScenario = window.localStorage.getItem(SCENARIO_STORAGE_KEY)

    if (!isScenario(stored.scenario) && isScenario(legacyScenario)) {
      return { ...stored, scenario: legacyScenario }
    }

    return stored
  } catch {
    return {}
  }
}

function initialSelection(searchParams: URLSearchParams): RaceSelection {
  const stored = readStoredRace()
  const urlScenario = searchParams.get('scenario')
  const scenario = isScenario(urlScenario)
    ? urlScenario
    : isScenario(stored.scenario)
      ? stored.scenario
      : DEFAULT_SCENARIO
  const urlSeason = parsePositiveInt(searchParams.get('season'))
  const urlRound = parsePositiveInt(searchParams.get('round'))

  if (urlSeason !== null) {
    return { season: urlSeason, round: urlRound, scenario }
  }

  if (stored.season != null) {
    return {
      season: stored.season,
      round: stored.round ?? null,
      scenario,
    }
  }

  return { season: null, round: null, scenario }
}

function persistSelection(selection: RaceSelection) {
  try {
    if (typeof window === 'undefined') {
      return
    }

    const hasRace = selection.season !== null || selection.round !== null
    const hasCustomScenario = selection.scenario !== DEFAULT_SCENARIO

    if (!hasRace && !hasCustomScenario) {
      window.localStorage.removeItem(RACE_STORAGE_KEY)
    } else {
      window.localStorage.setItem(
        RACE_STORAGE_KEY,
        JSON.stringify({
          ...(selection.season !== null ? { season: selection.season } : {}),
          ...(selection.round !== null ? { round: selection.round } : {}),
          ...(hasCustomScenario ? { scenario: selection.scenario } : {}),
        }),
      )
    }

    window.localStorage.removeItem(SCENARIO_STORAGE_KEY)
  } catch {
    return
  }
}

export function RaceProvider({ children }: PropsWithChildren) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [selection, setSelection] = useState<RaceSelection>(() => initialSelection(searchParams))

  const { data: calendar } = useSeasonCalendar(selection.season)

  const race = useMemo(() => {
    if (selection.round === null) {
      return null
    }

    return calendar?.races.find((entry) => entry.round === selection.round) ?? null
  }, [calendar, selection.round])

  useEffect(() => {
    const urlSeason = parsePositiveInt(searchParams.get('season'))
    const urlRound = parsePositiveInt(searchParams.get('round'))

    if (urlSeason === null) {
      return
    }

    setSelection((current) => {
      if (current.season === urlSeason && current.round === urlRound) {
        return current
      }

      return { ...current, season: urlSeason, round: urlRound }
    })
  }, [searchParams])

  useEffect(() => {
    const urlScenario = searchParams.get('scenario')

    if (!isScenario(urlScenario)) {
      return
    }

    setSelection((current) =>
      current.scenario === urlScenario ? current : { ...current, scenario: urlScenario },
    )
  }, [searchParams])

  useEffect(() => {
    const urlSeason = parsePositiveInt(searchParams.get('season'))
    const urlRound = parsePositiveInt(searchParams.get('round'))

    if (
      urlSeason === selection.season &&
      urlRound === selection.round &&
      searchParams.get('scenario') ===
        (selection.scenario === DEFAULT_SCENARIO ? null : selection.scenario)
    ) {
      return
    }

    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current)

        if (selection.season === null) {
          next.delete('season')
        } else {
          next.set('season', String(selection.season))
        }

        if (selection.round === null) {
          next.delete('round')
        } else {
          next.set('round', String(selection.round))
        }

        if (selection.scenario === DEFAULT_SCENARIO) {
          next.delete('scenario')
        } else {
          next.set('scenario', selection.scenario)
        }

        return next
      },
      { replace: true },
    )
  }, [searchParams, selection.round, selection.scenario, selection.season, setSearchParams])

  useEffect(() => {
    persistSelection(selection)
  }, [selection])

  const setSeason = useCallback((year: number) => {
    setSelection((current) => ({ ...current, season: year, round: null }))
  }, [])

  const setRace = useCallback((year: number, round: number) => {
    setSelection((current) => ({ ...current, season: year, round }))
  }, [])

  const setScenario = useCallback((scenario: Scenario) => {
    setSelection((current) => ({ ...current, scenario }))
  }, [])

  const clear = useCallback(() => {
    setSelection((current) => ({ ...current, season: null, round: null }))
  }, [])

  const value = useMemo(
    () => ({
      season: selection.season,
      round: selection.round,
      race,
      scenario: selection.scenario,
      setSeason,
      setRace,
      setScenario,
      clear,
    }),
    [
      clear,
      race,
      selection.scenario,
      selection.season,
      selection.round,
      setRace,
      setScenario,
      setSeason,
    ],
  )

  return <RaceContext.Provider value={value}>{children}</RaceContext.Provider>
}

export function useRaceOrNull() {
  return useContext(RaceContext)
}

export function useRaceSearchParams() {
  const { season, round } = useRace()

  return useMemo(() => {
    const params = new URLSearchParams()

    if (season !== null) {
      params.set('season', String(season))
    }

    if (round !== null) {
      params.set('round', String(round))
    }

    return params
  }, [round, season])
}

export function useRace() {
  const context = useRaceOrNull()

  if (!context) {
    throw new Error('useRace must be used within RaceProvider')
  }

  return context
}
