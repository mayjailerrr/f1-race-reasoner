import {
  proofNodeBindings,
  proofNodeBoundGoal,
  proofNodeChildren,
  proofNodeKind,
  proofNodeNegationReason,
  proofNodeOriginalGoal,
  type ProofTreeNode,
} from './proofNode'

export function proofTreeToMarkdown(tree: ProofTreeNode, title = 'SLD proof tree'): string {
  const lines = [
    `# ${title}`,
    '',
    `- Root goal: \`${proofNodeBoundGoal(tree)}\``,
    `- Root kind: \`${proofNodeKind(tree)}\``,
    '',
    '## Proof tree',
    '',
  ]

  function walk(node: ProofTreeNode, depth: number) {
    const indent = '  '.repeat(depth)
    const originalGoal = proofNodeOriginalGoal(node)
    const boundGoal = proofNodeBoundGoal(node)
    const bindings = proofNodeBindings(node)
    const reason = proofNodeNegationReason(node)

    lines.push(`${indent}- \`${proofNodeKind(node)}\` — ${originalGoal}`)
    if (boundGoal !== originalGoal) {
      lines.push(`${indent}  - Bound goal: \`${boundGoal}\``)
    }
    if (bindings.length > 0) {
      const renderedBindings = bindings.map(([name, value]) => `${name} = ${String(value)}`)
      lines.push(`${indent}  - Bindings: ${renderedBindings.join(', ')}`)
    }
    if (reason) {
      lines.push(`${indent}  - Negation reason: \`${reason}\``)
    }
    proofNodeChildren(node).forEach((child) => walk(child, depth + 1))
  }

  walk(tree, 0)

  return `${lines.join('\n')}\n`
}

export function downloadMarkdown(markdown: string, filename: string) {
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = filename
  link.style.display = 'none'
  link.rel = 'noopener'
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
