import { AlertTriangle, CheckCircle2 } from 'lucide-react'

import { driverName, violationLabel } from './format'
import type { LegalityViolation } from './hooks'

export function ViolationList({ violations }: { violations: LegalityViolation[] }) {
  if (violations.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-600/20 bg-emerald-600/5 px-3 py-2.5 text-sm text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden />
        No violations detected.
      </div>
    )
  }

  return (
    <ul className="flex flex-col gap-2" aria-label="Violations">
      {violations.map((violation, index) => (
        <li
          key={`${violation.type}-${violation.victim ?? index}`}
          className="flex items-start gap-3 rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2.5"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{violationLabel(violation.type)}</span>
              <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[0.7rem] text-muted-foreground ring-1 ring-border">
                {violation.type}
              </code>
            </div>
            {violation.victim ? (
              <p className="mt-0.5 text-sm text-muted-foreground">
                Affected driver: {driverName(violation.victim)}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  )
}
