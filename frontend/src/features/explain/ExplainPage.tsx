import { GitBranch } from 'lucide-react'

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { LegalityExplainer } from './LegalityExplainer'
import { PenaltyExplainer } from './PenaltyExplainer'
import { StrategyExplainer } from './StrategyExplainer'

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
          Inspect the SLD proof tree behind legality checks, penalty decisions, and legal pit stop
          strategies. Every node shows the goal, its rule kind, and the resolution steps that led to
          the conclusion.
        </p>
      </header>

      <Tabs defaultValue="legality" className="gap-5">
        <TabsList aria-label="Explanation type">
          <TabsTrigger value="legality">Legality</TabsTrigger>
          <TabsTrigger value="penalty">Penalty</TabsTrigger>
          <TabsTrigger value="strategy">Strategy</TabsTrigger>
        </TabsList>

        <TabsContent value="legality">
          <LegalityExplainer />
        </TabsContent>
        <TabsContent value="penalty">
          <PenaltyExplainer />
        </TabsContent>
        <TabsContent value="strategy">
          <StrategyExplainer />
        </TabsContent>
      </Tabs>
    </section>
  )
}
