import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts'

import { formatRaceTime, strategyLabel } from './format'
import type { ResponseCompound } from './hooks'

export type ComparisonStrategy = {
  strategy: ResponseCompound[]
  totalTime: number
  pitStops: number
}

export function StrategyComparisonChart({ items }: { items: ComparisonStrategy[] }) {
  const data = items.map((item) => ({
    name: strategyLabel(item.strategy),
    totalTime: item.totalTime,
    pitStops: item.pitStops,
  }))

  return (
    <figure
      role="img"
      aria-label="Strategy comparison chart"
      className="rounded-xl border bg-card p-4"
    >
      <figcaption className="sr-only">
        Bar chart comparing total race time for {items.length} strategies.
      </figcaption>
      <div className="overflow-x-auto">
        <BarChart
          width={640}
          height={320}
          data={data}
          margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
          accessibilityLayer
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} className="stroke-border" />
          <XAxis
            dataKey="name"
            interval={0}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            width={64}
            tickFormatter={(value) => formatRaceTime(Number(value))}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            domain={['auto', 'auto']}
          />
          <Tooltip
            formatter={(value) => [formatRaceTime(Number(value)), 'Race time']}
            labelStyle={{ color: 'var(--foreground)' }}
            contentStyle={{
              background: 'var(--card)',
              border: '1px solid var(--border)',
              borderRadius: '0.5rem',
              color: 'var(--foreground)',
            }}
          />
          <Bar
            dataKey="totalTime"
            name="Race time"
            fill="#dc2626"
            radius={[4, 4, 0, 0]}
            maxBarSize={72}
            isAnimationActive={false}
          />
        </BarChart>
      </div>
    </figure>
  )
}
