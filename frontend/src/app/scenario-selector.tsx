import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select'
import { SCENARIO_LABELS, SCENARIO_OPTIONS, isScenario } from '@/shared/scenario'
import { useScenario } from './use-scenario'

export function ScenarioSelector() {
  const { scenario, setScenario } = useScenario()

  return (
    <div className="flex items-center gap-2">
      <span className="hidden text-xs font-medium text-muted-foreground sm:inline">Scenario</span>
      <Select
        items={SCENARIO_OPTIONS}
        value={scenario}
        onValueChange={(value) => {
          if (isScenario(value)) {
            setScenario(value)
          }
        }}
      >
        <SelectTrigger
          size="sm"
          aria-label={`Race scenario: ${SCENARIO_LABELS[scenario]}`}
          className="min-w-[5.5rem] bg-background/60"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SCENARIO_OPTIONS.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
