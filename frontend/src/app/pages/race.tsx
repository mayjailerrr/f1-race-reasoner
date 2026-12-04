import { Flag } from 'lucide-react'

import { FeaturePlaceholder } from '@/shared/components/feature-placeholder'

export function RacePage() {
  return (
    <FeaturePlaceholder
      icon={Flag}
      path="/"
      title="Race"
      description="Review the race state, driver positions, and lap context before evaluating a decision."
    />
  )
}
