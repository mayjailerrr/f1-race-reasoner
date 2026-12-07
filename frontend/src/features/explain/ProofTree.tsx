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
import {
  isProofNodeV2,
  proofNodeBindings,
  proofNodeBoundGoal,
  proofNodeChildren,
  proofNodeCutApplied,
  proofNodeFindallData,
  proofNodeKind,
  proofNodeNegationReason,
  proofNodeOriginalGoal,
  type NegationReason,
  type ProofKind,
  type ProofTreeNode,
} from './proofNode'

const KIND_STYLES: Record<ProofKind, string> = {
  fact: 'bg-emerald-600/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-400 dark:ring-emerald-500/25',
  builtin: 'bg-sky-600/10 text-sky-700 ring-sky-600/20 dark:text-sky-400 dark:ring-sky-500/25',
  rule: 'bg-violet-600/10 text-violet-700 ring-violet-600/20 dark:text-violet-400 dark:ring-violet-500/25',
  conjunction:
    'bg-amber-500/10 text-amber-700 ring-amber-500/25 dark:text-amber-400 dark:ring-amber-500/30',
  negation:
    'bg-rose-600/10 text-rose-700 ring-rose-600/20 dark:text-rose-400 dark:ring-rose-500/25',
  findall: 'bg-teal-600/10 text-teal-700 ring-teal-600/20 dark:text-teal-400 dark:ring-teal-500/25',
}

const NEGATION_REASON_STYLES: Record<NegationReason, string> = {
  no_clause:
    'bg-slate-500/10 text-slate-700 ring-slate-500/20 dark:text-slate-300 dark:ring-slate-400/25',
  all_failed:
    'bg-zinc-500/10 text-zinc-700 ring-zinc-500/20 dark:text-zinc-300 dark:ring-zinc-400/25',
  depth_exceeded:
    'bg-stone-500/10 text-stone-700 ring-stone-500/20 dark:text-stone-300 dark:ring-stone-400/25',
}

const NEGATION_REASON_LABELS: Record<NegationReason, string> = {
  no_clause: 'no clause',
  all_failed: 'all clauses failed',
  depth_exceeded: 'depth exceeded',
}

const CUT_BADGE_STYLE =
  'bg-slate-500/10 text-slate-700 ring-slate-500/20 dark:text-slate-300 dark:ring-slate-400/25'

const FINDALL_BADGE_STYLE =
  'bg-teal-600/10 text-teal-700 ring-teal-600/20 dark:text-teal-400 dark:ring-teal-500/25'

function collectPaths(node: ProofTreeNode, path = '0', paths: string[] = []): string[] {
  paths.push(path)
  proofNodeChildren(node).forEach((child, index) => collectPaths(child, `${path}.${index}`, paths))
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
  node: ProofTreeNode
  path: string
  level: number
  expanded: Set<string>
  focusedPath: string
  onFocusPath: (path: string) => void
  onClick: (event: MouseEvent, node: ProofTreeNode, path: string) => void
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
  const children = proofNodeChildren(node)
  const hasChildren = children.length > 0
  const isExpanded = expanded.has(path)
  const kind = proofNodeKind(node)
  const originalGoal = proofNodeOriginalGoal(node)
  const boundGoal = proofNodeBoundGoal(node)
  const bindings = proofNodeBindings(node)
  const reason = proofNodeNegationReason(node)
  const cutApplied = proofNodeCutApplied(node)
  const findallData = proofNodeFindallData(node)
  const isV2 = isProofNodeV2(node)
  const [showSubstitution, setShowSubstitution] = useState(true)
  const [showFindallList, setShowFindallList] = useState(false)
  const bindingsId = useId()
  const findallId = useId()
  const hiddenFindallItems = findallData
    ? Math.max(0, findallData.count - findallData.list.length)
    : 0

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
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'shrink-0 rounded px-1.5 py-0.5 font-mono text-[0.65rem] font-medium ring-1',
                KIND_STYLES[kind],
              )}
            >
              {kind}
            </span>
            <code className="min-w-0 break-all font-mono text-xs leading-5 text-foreground sm:text-sm">
              {originalGoal}
            </code>
            {isV2 && boundGoal !== originalGoal ? (
              <span className="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
                <span aria-hidden>→</span>
                <span className="sr-only">Bound goal:</span>
                <code className="break-all font-mono">{boundGoal}</code>
              </span>
            ) : null}
            {reason ? (
              <span
                className={cn(
                  'shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-medium ring-1',
                  NEGATION_REASON_STYLES[reason],
                )}
                data-reason={reason}
                title={`Negation reason: ${NEGATION_REASON_LABELS[reason]}`}
              >
                {NEGATION_REASON_LABELS[reason]}
              </span>
            ) : null}
            {cutApplied ? (
              <span
                className={cn(
                  'shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-medium ring-1',
                  CUT_BADGE_STYLE,
                )}
                data-cut-applied="true"
                title="Cut applied: sibling clauses were pruned"
              >
                cut
              </span>
            ) : null}
            {findallData ? (
              <span
                className={cn(
                  'shrink-0 rounded px-1.5 py-0.5 text-[0.65rem] font-medium ring-1',
                  FINDALL_BADGE_STYLE,
                )}
                data-findall-count={findallData.count}
                title={`${findallData.count} enumerated solutions`}
              >
                {findallData.count} {findallData.count === 1 ? 'item' : 'items'}
              </span>
            ) : null}
          </div>

          {bindings.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[0.65rem] font-medium tracking-wide text-muted-foreground uppercase">
                bindings
              </span>
              <button
                type="button"
                className="rounded px-1 py-0.5 text-[0.65rem] font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
                aria-expanded={showSubstitution}
                aria-controls={bindingsId}
                onClick={(event) => {
                  event.stopPropagation()
                  setShowSubstitution((current) => !current)
                }}
              >
                Show substitution
              </button>
              <ul
                id={bindingsId}
                hidden={!showSubstitution}
                aria-label="Substitution bindings"
                className="flex flex-wrap gap-1.5"
              >
                {bindings.map(([name, value]) => (
                  <li
                    key={name}
                    className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[0.65rem] ring-1 ring-border"
                  >
                    <span className="font-semibold">{name}</span>
                    <span aria-hidden>=</span>
                    <span className="sr-only">equals</span>
                    <span className="break-all">{String(value)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      {findallData && findallData.list.length > 0 ? (
        <div className="ml-8 flex flex-col gap-1 pb-1">
          <button
            type="button"
            className="w-fit rounded px-1 py-0.5 text-[0.65rem] font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
            aria-expanded={showFindallList}
            aria-controls={findallId}
            onClick={(event) => {
              event.stopPropagation()
              setShowFindallList((current) => !current)
            }}
          >
            {showFindallList ? 'Hide solutions' : 'Show solutions'}
          </button>
          <ul
            id={findallId}
            hidden={!showFindallList}
            aria-label="Enumerated solutions"
            className="flex flex-col gap-1 rounded-md border bg-muted/30 p-2 font-mono text-[0.7rem]"
          >
            {findallData.list.map((item, index) => (
              <li key={`${index}-${item}`} className="break-all text-foreground">
                <span className="mr-2 text-muted-foreground select-none">{index + 1}.</span>
                {item}
              </li>
            ))}
            {hiddenFindallItems > 0 ? (
              <li className="text-muted-foreground">... {hiddenFindallItems} more not shown</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {hasChildren && isExpanded ? (
        <ul role="group" className="ml-4 flex flex-col gap-0.5 border-l border-border pl-3">
          {children.map((child, index) => (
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

export function ProofTree({ tree, label = 'Proof tree' }: { tree: ProofTreeNode; label?: string }) {
  const containerRef = useRef<HTMLUListElement>(null)
  const instructionsId = useId()
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(collectPaths(tree)))
  const [focusedPath, setFocusedPath] = useState('0')
  const [announcement, setAnnouncement] = useState('')

  const nodeMap = useMemo(() => {
    const map = new Map<string, ProofTreeNode>()
    function walk(node: ProofTreeNode, path: string) {
      map.set(path, node)
      proofNodeChildren(node).forEach((child, index) => walk(child, `${path}.${index}`))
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
      const childCount = proofNodeChildren(node).length
      const childLabel = childCount === 1 ? 'child' : 'children'
      setAnnouncement(
        `${proofNodeOriginalGoal(node)} ${isExpanded ? 'collapsed' : 'expanded'}, ${childCount} ${childLabel}`,
      )
    }
  }

  function handleClick(event: MouseEvent, node: ProofTreeNode, path: string) {
    event.stopPropagation()
    focusPath(path)
    if (proofNodeChildren(node).length > 0) {
      toggle(path)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (!(event.target instanceof HTMLElement)) {
      return
    }

    if (event.target.closest('button, a, input, select, textarea')) {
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
    const hasChildren = proofNodeChildren(node).length > 0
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
