import { z } from 'zod'

export const proofKindSchema = z.enum([
  'fact',
  'builtin',
  'rule',
  'conjunction',
  'negation',
  'findall',
])
export const explainReasonSchema = z.enum(['no_proof', 'not_explainable'])
export const negationReasonSchema = z.enum(['no_clause', 'all_failed', 'depth_exceeded'])
export const proofNodeV2KindSchema = z.enum(['fact', 'builtin', 'rule', 'conj', 'neg'])

export type ProofKind = z.infer<typeof proofKindSchema>
export type ExplainReason = z.infer<typeof explainReasonSchema>
export type NegationReason = z.infer<typeof negationReasonSchema>
export type ProofNodeV2Kind = z.infer<typeof proofNodeV2KindSchema>

export type ProofNode = {
  goal: string
  kind: ProofKind
  children: ProofNode[]
  reason?: NegationReason
  cutApplied?: boolean
  count?: number
  list?: string[]
}

export type FindallData = {
  count: number
  list: string[]
}

export type ProofNodeV2 = {
  originalGoal: string
  boundGoal: string
  bindings: Record<string, string | number>
  kind: ProofNodeV2Kind
  children: ProofNodeV2[]
  reason?: NegationReason
}

export type ProofTreeNode = ProofNode | ProofNodeV2
export type ProofVersion = 'v1' | 'v2'

export const proofNodeSchema: z.ZodType<ProofNode> = z.lazy(() =>
  z.object({
    goal: z.string(),
    kind: proofKindSchema,
    children: z.array(proofNodeSchema),
    reason: negationReasonSchema.optional(),
    cutApplied: z.boolean().optional(),
    count: z.number().int().nonnegative().optional(),
    list: z.array(z.string()).optional(),
  }),
)

export const proofNodeV2Schema: z.ZodType<ProofNodeV2> = z.lazy(() =>
  z.object({
    originalGoal: z.string(),
    boundGoal: z.string(),
    bindings: z.record(z.string(), z.union([z.string(), z.number()])),
    kind: proofNodeV2KindSchema,
    children: z.array(proofNodeV2Schema),
    reason: negationReasonSchema.optional(),
  }),
)

export function isProofNodeV2(node: ProofTreeNode): node is ProofNodeV2 {
  return 'originalGoal' in node
}

export function proofNodeOriginalGoal(node: ProofTreeNode): string {
  return isProofNodeV2(node) ? node.originalGoal : node.goal
}

export function proofNodeBoundGoal(node: ProofTreeNode): string {
  return isProofNodeV2(node) ? node.boundGoal : node.goal
}

export function proofNodeChildren(node: ProofTreeNode): ProofTreeNode[] {
  return node.children
}

export function proofNodeKind(node: ProofTreeNode): ProofKind {
  if (!isProofNodeV2(node)) {
    return node.kind
  }

  switch (node.kind) {
    case 'conj':
      return 'conjunction'
    case 'neg':
      return 'negation'
    default:
      return node.kind
  }
}

export function proofNodeBindings(node: ProofTreeNode): Array<[string, string | number]> {
  return isProofNodeV2(node) ? Object.entries(node.bindings) : []
}

export function proofNodeNegationReason(node: ProofTreeNode): NegationReason | undefined {
  if (isProofNodeV2(node)) {
    return node.kind === 'neg' ? node.reason : undefined
  }

  return node.kind === 'negation' ? node.reason : undefined
}

export function proofNodeCutApplied(node: ProofTreeNode): boolean {
  return !isProofNodeV2(node) && node.kind === 'rule' && node.cutApplied === true
}

export function proofNodeFindallData(node: ProofTreeNode): FindallData | undefined {
  if (isProofNodeV2(node) || node.kind !== 'findall') {
    return undefined
  }

  return {
    count: node.count ?? node.list?.length ?? 0,
    list: node.list ?? [],
  }
}
