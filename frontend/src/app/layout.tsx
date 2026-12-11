import { CalendarDays, Flag } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'

import { cn } from '@/shared/lib/utils'
import { navigationItems } from './navigation'
import { useRace, useRaceSearchParams } from './race-context'
import { ScenarioSelector } from './scenario-selector'
import { ThemeToggle } from './theme-toggle'

function useRaceQuerySuffix() {
  const raceParams = useRaceSearchParams()
  const query = raceParams.toString()
  return query ? `?${query}` : ''
}

function NavigationLinks({ mobile = false }: { mobile?: boolean }) {
  const suffix = useRaceQuerySuffix()

  return (
    <>
      {navigationItems.map((item) => (
        <NavLink
          key={item.to}
          to={`${item.to}${suffix}`}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-red-600/10 text-red-700 dark:bg-red-500/15 dark:text-red-400'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              mobile && 'whitespace-nowrap',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </>
  )
}

export function AppLayout() {
  const { scenario, season, round, race } = useRace()
  const suffix = useRaceQuerySuffix()
  const currentRace = race?.circuit ?? race?.raceName ?? (round === null ? null : `Round ${round}`)
  const currentRaceLabel =
    season === null || currentRace === null ? null : `${season} · ${currentRace}`

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[60] focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b bg-background/95 backdrop-blur">
        <div className="h-0.5 bg-red-600" />
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
          <Link to={`/${suffix}`} className="group flex shrink-0 items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-md bg-red-600 text-white shadow-sm transition-transform group-hover:-rotate-3">
              <Flag className="size-5" strokeWidth={2.5} aria-hidden />
            </span>
            <span className="flex flex-col leading-tight whitespace-nowrap">
              <span className="text-sm font-semibold tracking-tight sm:text-base">
                F1 Race Reasoner
              </span>
              <span className="text-[0.7rem] font-medium text-muted-foreground">
                Race decisions, explained
              </span>
            </span>
          </Link>

          <nav aria-label="Primary" className="ml-auto hidden xl:block">
            <div className="flex items-center gap-1">
              <NavigationLinks />
            </div>
          </nav>

          <div className="ml-auto flex items-center gap-1 xl:ml-0">
            {currentRaceLabel ? (
              <Link
                to="/calendar"
                aria-label={`Currently viewing ${currentRaceLabel}. Change race`}
                className="mr-1 hidden max-w-[13rem] shrink-0 items-center gap-2 overflow-hidden rounded-full border bg-muted/40 px-3 py-1.5 text-xs font-medium whitespace-nowrap text-muted-foreground transition-colors hover:border-red-600/40 hover:text-foreground sm:flex"
              >
                <CalendarDays className="size-3.5 shrink-0 text-red-600" aria-hidden />
                <span className="hidden 2xl:inline">Currently viewing</span>
                <span className="truncate font-mono text-foreground" title={currentRaceLabel}>
                  {currentRaceLabel}
                </span>
              </Link>
            ) : null}
            <ScenarioSelector />
            <ThemeToggle />
          </div>
        </div>

        <nav aria-label="Primary mobile" className="border-t xl:hidden">
          <div className="mx-auto flex w-full max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
            <NavigationLinks mobile />
          </div>
        </nav>
      </header>

      <main id="main" className="flex-1">
        <Outlet key={scenario} />
      </main>

      <footer className="border-t bg-muted/30">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <Flag className="size-4 text-red-600" aria-hidden />
            <span>F1 Race Reasoner</span>
          </div>
          <p>Declarative race strategy and legality, explained with Prolog.</p>
          <p>&copy; {new Date().getFullYear()} F1 Race Reasoner</p>
        </div>
      </footer>
    </div>
  )
}
