import { AlertCircle, RefreshCw, ShieldQuestion } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/shared/components/ui/button'
import { Skeleton } from '@/shared/components/ui/skeleton'
import type { ExplainReason } from './hooks'

export function ExplanationEmpty({
  icon,
  title,
  description,
}: {
  icon: ReactNode
  title: string
  description: string
}) {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      {icon}
      <div>
        <h2 className="font-medium">{title}</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  )
}

export function ExplanationLoading({ message }: { message: string }) {
  return (
    <div className="rounded-xl border bg-card p-5 sm:p-6" aria-busy="true">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-lg" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
      <div className="mt-6 flex flex-col gap-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-4/5" />
      </div>
      <p className="mt-4 text-sm text-muted-foreground">{message}</p>
    </div>
  )
}

export function ExplanationError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 text-destructive" aria-hidden />
        <div>
          <h2 className="font-medium">Explanation failed</h2>
          <p className="mt-1 text-sm text-muted-foreground">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button className="mt-4" variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw aria-hidden />
          Try again
        </Button>
      ) : null}
    </div>
  )
}

export function ExplanationNoProof({
  reason,
  noProofDescription,
}: {
  reason: ExplainReason | null
  noProofDescription: string
}) {
  const isNotProvable = reason === 'no_proof'

  return (
    <div className="rounded-xl border border-amber-600/30 bg-amber-500/5 p-6">
      <div className="flex items-start gap-3">
        <ShieldQuestion className="mt-0.5 size-5 text-amber-700 dark:text-amber-400" aria-hidden />
        <div>
          <h2 className="font-medium">
            {isNotProvable ? 'No proof found: the goal is not provable' : 'Proof not explainable'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {isNotProvable
              ? noProofDescription
              : 'The goal is provable, but the proof tree could not be serialized for display.'}
          </p>
          <code className="mt-3 inline-block rounded bg-background/70 px-2 py-1 font-mono text-xs text-muted-foreground ring-1 ring-border">
            reason: {reason ?? 'unknown'}
          </code>
        </div>
      </div>
    </div>
  )
}
