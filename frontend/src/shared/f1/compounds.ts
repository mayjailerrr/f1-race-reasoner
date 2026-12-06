export type CompoundId = 'soft' | 'medium' | 'hard' | 'intermediate' | 'wet'

export type CompoundTheme = {
  id: CompoundId
  name: string
  letter: string
  bg: string
  text: string
  ring: string
}

export const COMPOUNDS = {
  soft: {
    id: 'soft',
    name: 'Soft',
    letter: 'S',
    bg: 'bg-red-600',
    text: 'text-white',
    ring: 'ring-red-700/50',
  },
  medium: {
    id: 'medium',
    name: 'Medium',
    letter: 'M',
    bg: 'bg-amber-400',
    text: 'text-zinc-950',
    ring: 'ring-amber-500/60',
  },
  hard: {
    id: 'hard',
    name: 'Hard',
    letter: 'H',
    bg: 'bg-zinc-200',
    text: 'text-zinc-950',
    ring: 'ring-zinc-400/70',
  },
  intermediate: {
    id: 'intermediate',
    name: 'Intermediate',
    letter: 'I',
    bg: 'bg-emerald-500',
    text: 'text-zinc-950',
    ring: 'ring-emerald-600/60',
  },
  wet: {
    id: 'wet',
    name: 'Wet',
    letter: 'W',
    bg: 'bg-blue-600',
    text: 'text-white',
    ring: 'ring-blue-700/60',
  },
} satisfies Record<CompoundId, CompoundTheme>

export function getCompound(compound: string | null | undefined): CompoundTheme | null {
  if (!compound) {
    return null
  }

  return COMPOUNDS[compound as CompoundId] ?? null
}

export function compoundName(compound: string | null | undefined): string {
  if (!compound) {
    return 'Unknown compound'
  }

  return getCompound(compound)?.name ?? compound
}

export function compoundLetter(compound: string | null | undefined): string {
  return getCompound(compound)?.letter ?? '?'
}
