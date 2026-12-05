import { Download } from 'lucide-react'

import { Button } from '@/shared/components/ui/button'
import type { ProofTreeNode } from './proofNode'
import { downloadMarkdown, proofTreeToMarkdown } from './markdown'

export function ExportMarkdownButton({
  tree,
  filename,
  title,
}: {
  tree: ProofTreeNode
  filename: string
  title: string
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => downloadMarkdown(proofTreeToMarkdown(tree, title), filename)}
    >
      <Download aria-hidden />
      Export as Markdown
    </Button>
  )
}
