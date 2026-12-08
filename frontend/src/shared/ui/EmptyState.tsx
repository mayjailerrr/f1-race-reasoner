import { useId, type ReactNode } from 'react'

import { cn } from '@/shared/lib/utils'

export type EmptyStateProps = {
  title: string
  description: string
  illustration?: ReactNode
  action?: ReactNode
  className?: string
}

export function EmptyState({
  title,
  description,
  illustration,
  action,
  className,
}: EmptyStateProps) {
  const headingId = useId()

  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        'mx-auto flex w-full max-w-6xl flex-col px-4 py-12 sm:px-6 sm:py-16',
        className,
      )}
    >
      <div className="flex max-w-3xl flex-col items-start gap-5 rounded-xl border bg-card p-6 sm:p-10">
        {illustration ? (
          <div
            className="grid size-14 place-items-center rounded-2xl bg-red-600/10 text-red-700 dark:text-red-400"
            aria-hidden
          >
            {illustration}
          </div>
        ) : null}
        <div className="flex flex-col gap-3">
          <h1
            id={headingId}
            className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl"
          >
            {title}
          </h1>
          <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">{description}</p>
        </div>
        {action ? <div className="flex flex-wrap items-center gap-3">{action}</div> : null}
      </div>
    </section>
  )
}
