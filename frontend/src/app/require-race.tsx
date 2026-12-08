import { CalendarDays } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'

import { useRaceOrNull } from './race-context'
import { buttonVariants } from '@/shared/components/ui/button'
import { EmptyState } from '@/shared/ui/EmptyState'

export function RequireRace() {
  const race = useRaceOrNull()
  const location = useLocation()

  if (!race || race.season === null || race.round === null) {
    return (
      <EmptyState
        illustration={<CalendarDays className="size-7" aria-hidden />}
        title="Pick a race in the calendar"
        description={`No race is selected for ${location.pathname}. Choose a season and round to load this page's data and explanations.`}
        action={
          <Link to="/calendar" className={buttonVariants({ variant: 'default', size: 'sm' })}>
            Go to calendar
          </Link>
        }
      />
    )
  }

  return <Outlet />
}
