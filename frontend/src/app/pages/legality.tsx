import { Scale } from 'lucide-react'

import { FeaturePlaceholder } from '@/shared/components/feature-placeholder'

export function LegalityPage() {
  return (
    <FeaturePlaceholder
      icon={Scale}
      path="/legality"
      title="Legality"
      description="Evaluate an on-track action against the race regulations and inspect the resulting penalty."
    />
  )
}
