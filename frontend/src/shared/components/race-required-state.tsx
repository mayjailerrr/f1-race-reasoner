import { CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'

import { buttonVariants } from './ui/button'

export function RaceRequiredState({ path }: { path: string }) {
  return (
    <section
      aria-labelledby="race-required-heading"
      className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-12 sm:px-6 sm:py-16"
    >
      <div className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <CalendarDays className="size-4" aria-hidden />
          <code className="font-mono">{path}</code>
        </div>
        <h1
          id="race-required-heading"
          className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
        >
          Pick a race in the calendar
        </h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Choose a season and round first, then this page will load that race&apos;s data and
          explanations.
        </p>
        <Link to="/calendar" className={buttonVariants({ variant: 'default', size: 'sm' })}>
          Browse calendar
        </Link>
      </div>
    </section>
  )
}
