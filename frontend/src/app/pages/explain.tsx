import { GitBranch } from 'lucide-react'

import { FeaturePlaceholder } from '@/shared/components/feature-placeholder'

export function ExplainPage() {
  return (
    <FeaturePlaceholder
      icon={GitBranch}
      path="/explain"
      title="Explain"
      description="Inspect the SLD proof tree behind a legality or strategy conclusion, step by step."
    />
  )
}
