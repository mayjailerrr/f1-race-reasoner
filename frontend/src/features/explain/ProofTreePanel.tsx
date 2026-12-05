import { ExportMarkdownButton } from './ExportMarkdownButton'
import { ProofTree } from './ProofTree'
import type { ProofTreeNode } from './proofNode'

export function ProofTreePanel({
  tree,
  label,
  filename,
  title = 'Proof tree',
}: {
  tree: ProofTreeNode
  label: string
  filename: string
  title?: string
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">{title}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Use the arrow keys to navigate, Enter or Space to expand, and Home or End to jump.
          </p>
        </div>
        <ExportMarkdownButton tree={tree} filename={filename} title={label} />
      </div>
      <ProofTree tree={tree} label={label} />
    </div>
  )
}
