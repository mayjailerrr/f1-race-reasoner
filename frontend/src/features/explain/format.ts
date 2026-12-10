const COMPOUND_LABELS: Record<string, string> = {
  soft: 'Soft',
  medium: 'Medium',
  hard: 'Hard',
  intermediate: 'Intermediate',
  wet: 'Wet',
}

const PENALTY_LABELS: Record<string, string> = {
  five_second_penalty: 'Five-second penalty',
  drive_through: 'Drive-through penalty',
  ten_second_penalty: 'Ten-second penalty',
}

export function driverName(driver: string): string {
  return driver
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function penaltyLabel(penalty: string): string {
  return PENALTY_LABELS[penalty] ?? driverName(penalty)
}

export function penaltyCodeFromGoal(goal: string): string | null {
  const match = /^penalty\([^,]+,\s*\d+\s*,\s*([^,()]+)\)$/.exec(goal.trim())
  return match?.[1] ?? null
}

export function compoundLabel(compound: string): string {
  return COMPOUND_LABELS[compound] ?? driverName(compound)
}

export function strategyLabel(strategy: string[]): string {
  return strategy.map(compoundLabel).join(' → ')
}
