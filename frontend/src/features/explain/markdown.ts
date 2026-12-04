import type { ProofNode } from './hooks'

export function proofTreeToMarkdown(tree: ProofNode, title = 'SLD proof tree'): string {
  const lines = [
    `# ${title}`,
    '',
    `- Root goal: \`${tree.goal}\``,
    `- Root kind: \`${tree.kind}\``,
    '',
    '## Proof tree',
    '',
  ]

  function walk(node: ProofNode, depth: number) {
    lines.push(`${'  '.repeat(depth)}- \`${node.kind}\` — ${node.goal}`)
    node.children.forEach((child) => walk(child, depth + 1))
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
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
