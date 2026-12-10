import { GitBranch, Radio } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'

import { useRace } from '@/app/race-context'
import { useScenario } from '@/app/use-scenario'
import { useLiveSession } from '@/features/live/hooks'
import { ScenarioBadge } from '@/shared/components/scenario-badge'
import { Button } from '@/shared/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/components/ui/tabs'
import { LegalityExplainer } from './LegalityExplainer'
import { PenaltyExplainer } from './PenaltyExplainer'
import { StrategyExplainer } from './StrategyExplainer'
import type { ProofVersion } from './proofNode'

function versionFromSearchParams(searchParams: URLSearchParams): ProofVersion {
  const value = searchParams.get('version') ?? searchParams.get('v')
  return value === 'v2' || value === '2' ? 'v2' : 'v1'
}

function ExplainPageContent({ season, round }: { season: number; round: number }) {
  const [searchParams, setSearchParams] = useSearchParams()
  const { scenario } = useScenario()
  const liveSession = useLiveSession(season, round)
  const live = liveSession.isLive
  const liveLap = live ? liveSession.currentLap : null
  const version = versionFromSearchParams(searchParams)

  function setVersion(nextVersion: ProofVersion) {
    const nextParams = new URLSearchParams(searchParams)
    if (nextVersion === 'v2') {
      nextParams.set('version', 'v2')
    } else {
      nextParams.delete('version')
    }
    nextParams.delete('v')
    setSearchParams(nextParams, { replace: true })
  }

  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16">
      <header className="flex max-w-3xl flex-col gap-5 border-l-2 border-red-600 pl-5 sm:pl-7">
        <div className="flex items-center gap-2 text-sm font-medium text-red-700 dark:text-red-400">
          <GitBranch className="size-4" aria-hidden />
          <code className="font-mono">/explain</code>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
            Explain
          </h1>
          {live ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-600/30 bg-red-600/10 px-2.5 py-1 text-xs font-medium text-red-700 dark:text-red-400">
              <Radio className="size-3.5" aria-hidden />
              LIVE · Lap {liveLap ?? '—'}
            </span>
          ) : (
            <ScenarioBadge scenario={scenario} />
          )}
        </div>
        <p className="max-w-2xl text-lg leading-relaxed text-muted-foreground">
          Inspect the SLD proof tree behind legality checks, penalty decisions, and legal pit stop
          strategies. Every node shows the goal, its rule kind, and the resolution steps that led to
          the conclusion.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <span id="proof-version-label" className="text-sm font-medium text-muted-foreground">
            Proof tree version
          </span>
          <div
            role="group"
            aria-labelledby="proof-version-label"
            className="inline-flex rounded-lg border p-0.5"
          >
            <Button
              type="button"
              variant={version === 'v1' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={version === 'v1'}
              onClick={() => setVersion('v1')}
            >
              v1
            </Button>
            <Button
              type="button"
              variant={version === 'v2' ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={version === 'v2'}
              onClick={() => setVersion('v2')}
            >
              v2
            </Button>
          </div>
          <span className="text-sm text-muted-foreground">
            {version === 'v2'
              ? 'Original goals, substitutions, and negation reasons.'
              : 'Compact goal-only proof trees.'}
          </span>
        </div>
      </header>

      <Tabs defaultValue="legality" className="gap-5">
        <TabsList aria-label="Explanation type">
          <TabsTrigger value="legality">Legality</TabsTrigger>
          <TabsTrigger value="penalty">Penalty</TabsTrigger>
          <TabsTrigger value="strategy">Strategy</TabsTrigger>
        </TabsList>

        <TabsContent value="legality">
          <LegalityExplainer
            version={version}
            season={season}
            round={round}
            live={live}
            liveLap={liveLap}
          />
        </TabsContent>
        <TabsContent value="penalty">
          <PenaltyExplainer
            version={version}
            season={season}
            round={round}
            live={live}
            liveLap={liveLap}
          />
        </TabsContent>
        <TabsContent value="strategy">
          <StrategyExplainer version={version} season={season} round={round} />
        </TabsContent>
      </Tabs>
    </section>
  )
}

export function ExplainPage() {
  const { season, round } = useRace()

  if (season === null || round === null) {
    return null
  }

  return <ExplainPageContent season={season} round={round} />
}
