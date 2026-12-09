import { cn } from '@/shared/lib/utils'

import type { CircuitDefinition, CircuitSvgProps } from './geometry'

export type CircuitSvgViewProps = CircuitSvgProps & {
  definition: CircuitDefinition
}

export function CircuitSvgView({ definition, className, children, ...props }: CircuitSvgViewProps) {
  return (
    <svg
      viewBox={definition.viewBox}
      data-testid={`circuit-svg-${definition.id}`}
      data-circuit={definition.id}
      data-fallback={definition.id === 'generic' ? 'true' : undefined}
      className={cn('h-auto w-full overflow-visible', className)}
      {...props}
    >
      <path
        d={definition.path}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.16}
        strokeWidth={24}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={definition.path}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.55}
        strokeWidth={2}
        strokeDasharray="5 7"
        strokeLinecap="round"
      />
      {children}
    </svg>
  )
}
