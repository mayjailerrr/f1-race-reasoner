import { GitBranch, Scale } from 'lucide-react'
import { Link } from 'react-router-dom'

import { buttonVariants } from '@/shared/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { PenaltyExplainer } from './PenaltyExplainer'

function LegalityPlaceholder() {
  return (
    <div className="flex min-h-56 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-8 text-center">
      <Scale className="size-8 text-muted-foreground" aria-hidden />
      <div>
        <h2 className="font-medium">Legality explanations are coming next</h2>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Use the Legality console to check whether a lap is legal while this proof view is being
          wired.
        </p>
      </div>
      <Link to="/legality" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        Open Legality
      </Link>
    </div>
  )
}

export function ExplainPage() {
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <GitBranch className="size-4" aria-hidden />
          <code className="font-mono">/explain</code>
        </div>
        <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">Explain</h1>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Inspect the SLD proof tree behind a penalty decision. Every node shows the goal, its rule
          kind, and the resolution steps that led to the conclusion.
        </p>
      </header>

      <Tabs defaultValue="penalty" className="gap-5">
        <TabsList aria-label="Explanation type">
          <TabsTrigger value="penalty">Penalty</TabsTrigger>
          <TabsTrigger value="legality">Legality</TabsTrigger>
        </TabsList>

        <TabsContent value="penalty">
          <PenaltyExplainer />
        </TabsContent>
        <TabsContent value="legality">
          <LegalityPlaceholder />
        </TabsContent>
      </Tabs>
    </section>
  )
}
