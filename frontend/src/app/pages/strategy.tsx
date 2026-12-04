import { Timer } from 'lucide-react'

import { FeaturePlaceholder } from '@/shared/components/feature-placeholder'

export function StrategyPage() {
  return (
    <FeaturePlaceholder
      icon={Timer}
      path="/strategy"
      title="Strategy"
      description="Compare pit stop strategies and rank the available options by their projected outcome."
    />
  )
}
