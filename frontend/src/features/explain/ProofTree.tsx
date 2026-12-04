import { ChevronRight } from 'lucide-react'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'

import { cn } from '@/shared/lib/utils'
import type { ProofKind, ProofNode } from './hooks'

const KIND_STYLES: Record<ProofKind, string> = {
  fact: 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-400 dark:ring-emerald-500/25',
  builtin: 'bg-sky-600/10 text-sky-700 ring-sky-600/20 dark:text-sky-400 dark:ring-sky-500/25',
  rule: 'bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:text-violet-400 dark:ring-violet-500/25',
  conjunction:
    'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400 dark:ring-amber-500/30',
  negation:
    'bg-rose-600/10 text-rose-700 ring-rose-600/20 dark:text-rose-400 dark:ring-rose-500/25',
}

function collectPaths(node: ProofNode, path = '0', paths: string[] = []): string[] {
  paths.push(path)
  node.children.forEach((child, index) => collectPaths(child, `${path}.${index}`, paths))
  return paths
}

function parentPath(path: string): string | null {
  const separator = path.lastIndexOf('.')
  return separator === -1 ? null : path.slice(0, separator)
}

function togglePath(paths: Set<string>, path: string): Set<string> {
  const next = new Set(paths)
  if (next.has(path)) {
    next.delete(path)
  } else {
    next.add(path)
  }
  return next
}

type ProofNodeItemProps = {
  node: ProofNode
  path: string
  level: number
  expanded: Set<string>
  focusedPath: string
  onFocusPath: (path: string) => void
  onClick: (event: MouseEvent, node: ProofNode, path: string) => void
}

function ProofNodeItem({
  node,
  path,
  level,
  expanded,
  focusedPath,
  onFocusPath,
  onClick,
}: ProofNodeItemProps) {
  const hasChildren = node.children.length > 0
  const isExpanded = expanded.has(path)

  return (
    <li
      role="treeitem"
      aria-level={level}
      aria-expanded={hasChildren ? isExpanded : undefined}
      data-tree-path={path}
      tabIndex={focusedPath === path ? 0 : -1}
      className="list-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      onFocus={(event) => {
        if (event.target === event.currentTarget) {
          onFocusPath(path)
        }
      }}
    >
      <div
        className={cn(
          'flex items-start gap-2 rounded-md px-2 py-1.5',
          hasChildren && 'cursor-pointer hover:bg-muted/60',
          focusedPath === path && 'bg-muted/50',
        )}
        onClick={(event) => onClick(event, node, path)}
      >
        {hasChildren ? (
          <ChevronRight
            className={cn(
              'mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform',
              isExpanded && 'rotate-90',
            )}
            aria-hidden
          />
        ) : (
          <span className="size-4 shrink-0" aria-hidden />
        )}
        <span
          className={cn(
            'shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.65rem] font-medium ring-1',
            KIND_STYLES[node.kind],
          )}
        >
          {node.kind}
        </span>
        <code className="min-w-0 break-all font-mono text-xs leading-5 text-foreground sm:text-sm">
          {node.goal}
        </code>
      </div>

      {hasChildren && isExpanded ? (
        <ul role="group" className="ml-4 flex flex-col gap-0.5 border-l border-border pl-3">
          {node.children.map((child, index) => (
            <ProofNodeItem
              key={`${path}.${index}`}
              node={child}
              path={`${path}.${index}`}
              level={level + 1}
              expanded={expanded}
              focusedPath={focusedPath}
              onFocusPath={onFocusPath}
              onClick={onClick}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export function ProofTree({ tree, label = 'Proof tree' }: { tree: ProofNode; label?: string }) {
  const containerRef = useRef<HTMLUListElement>(null)
  const instructionsId = useId()
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(collectPaths(tree)))
  const [focusedPath, setFocusedPath] = useState('0')
  const [announcement, setAnnouncement] = useState('')

  const nodeMap = useMemo(() => {
    const map = new Map<string, ProofNode>()
    function walk(node: ProofNode, path: string) {
      map.set(path, node)
      node.children.forEach((child, index) => walk(child, `${path}.${index}`))
    }
    walk(tree, '0')
    return map
  }, [tree])

  useEffect(() => {
    setExpanded(new Set(collectPaths(tree)))
    setFocusedPath('0')
    setAnnouncement('')
  }, [tree])

  function focusPath(path: string) {
    setFocusedPath(path)
    containerRef.current?.querySelector<HTMLElement>(`[data-tree-path="${path}"]`)?.focus()
  }

  function toggle(path: string) {
    const node = nodeMap.get(path)
    const isExpanded = expanded.has(path)

    setExpanded((current) => togglePath(current, path))

    if (node) {
      const childCount = node.children.length
      const childLabel = childCount === 1 ? 'child' : 'children'
      setAnnouncement(
        `${node.goal} ${isExpanded ? 'collapsed' : 'expanded'}, ${childCount} ${childLabel}`,
      )
    }
  }

  function handleClick(event: MouseEvent, node: ProofNode, path: string) {
    event.stopPropagation()
    focusPath(path)
    if (node.children.length > 0) {
      toggle(path)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (!(event.target instanceof HTMLElement)) {
      return
    }

    const item = event.target.closest<HTMLElement>('[role="treeitem"]')
    const path = item?.dataset.treePath
    if (!item || !path) {
      return
    }

    const node = nodeMap.get(path)
    if (!node) {
      return
    }

    const visibleItems = Array.from(
      containerRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [],
    )
    const currentIndex = visibleItems.indexOf(item)
    const hasChildren = node.children.length > 0
    const isExpanded = expanded.has(path)

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        if (currentIndex >= 0 && currentIndex < visibleItems.length - 1) {
          focusPath(visibleItems[currentIndex + 1]!.dataset.treePath!)
        }
        break
      case 'ArrowUp':
        event.preventDefault()
        if (currentIndex > 0) {
          focusPath(visibleItems[currentIndex - 1]!.dataset.treePath!)
        }
        break
      case 'Home':
        event.preventDefault()
        if (visibleItems[0]?.dataset.treePath) {
          focusPath(visibleItems[0].dataset.treePath)
        }
        break
      case 'End': {
        event.preventDefault()
        const last = visibleItems[visibleItems.length - 1]
        if (last?.dataset.treePath) {
          focusPath(last.dataset.treePath)
        }
        break
      }
      case 'ArrowRight':
        event.preventDefault()
        if (hasChildren && !isExpanded) {
          toggle(path)
        } else if (hasChildren) {
          focusPath(`${path}.0`)
        }
        break
      case 'ArrowLeft': {
        event.preventDefault()
        if (hasChildren && isExpanded) {
          toggle(path)
        } else {
          const parent = parentPath(path)
          if (parent) {
            focusPath(parent)
          }
        }
        break
      }
      case 'Enter':
      case ' ':
        event.preventDefault()
        if (hasChildren) {
          toggle(path)
        }
        break
      case '*':
        event.preventDefault()
        setExpanded(new Set(collectPaths(tree)))
        setAnnouncement('All proof tree nodes expanded')
        break
      default:
        break
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <p id={instructionsId} className="sr-only">
        Use the arrow keys to move through the proof tree. Right arrow expands a node, left arrow
        collapses it, and Enter or Space toggles it.
      </p>
      <ul
        ref={containerRef}
        role="tree"
        aria-label={label}
        aria-describedby={instructionsId}
        className="flex max-h-[32rem] flex-col gap-0.5 overflow-auto rounded-xl border bg-card p-2"
        onKeyDown={handleKeyDown}
      >
        <ProofNodeItem
          node={tree}
          path="0"
          level={1}
          expanded={expanded}
          focusedPath={focusedPath}
          onFocusPath={setFocusedPath}
          onClick={handleClick}
        />
      </ul>
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
