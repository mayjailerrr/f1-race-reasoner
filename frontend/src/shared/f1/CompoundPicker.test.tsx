import axe from 'axe-core'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import type { CompoundId } from './compounds'
import { CompoundPicker } from './CompoundPicker'
import type { WeatherCondition } from './weather'

function PickerHarness({ condition }: { condition: WeatherCondition }) {
  const [value, setValue] = useState<CompoundId | ''>('')

  return (
    <CompoundPicker
      id="stint-1"
      label="Stint 1"
      value={value}
      condition={condition}
      onChange={setValue}
    />
  )
}

describe('CompoundPicker', () => {
  it('warns that dry compounds are slow on a wet track without disabling them', async () => {
    const user = userEvent.setup()
    render(<PickerHarness condition="wet" />)

    const soft = screen.getByRole('button', { name: 'Soft' })
    expect(soft).not.toHaveAttribute('aria-disabled')
    expect(screen.getByText(/Off the pace on a wet track: Soft \(~10 s\/lap\)/)).toBeInTheDocument()

    await user.hover(soft)

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Soft is about 10 s/lap slower on a wet track. It is legal, but you will lose race time.',
    )

    await user.click(soft)

    expect(soft).toHaveAttribute('aria-pressed', 'true')
  })

  it('warns that wet compounds are slow on a dry track without disabling them', async () => {
    const user = userEvent.setup()
    render(<PickerHarness condition="dry" />)

    const intermediate = screen.getByRole('button', { name: 'Intermediate' })
    expect(intermediate).not.toHaveAttribute('aria-disabled')

    await user.hover(intermediate)

    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Intermediate is about 5 s/lap slower on a dry track.',
    )

    await user.click(intermediate)

    expect(intermediate).toHaveAttribute('aria-pressed', 'true')
  })

  it('has no axe violations with the warning visible', async () => {
    const user = userEvent.setup()
    const { container } = render(<PickerHarness condition="wet" />)

    await user.hover(screen.getByRole('button', { name: 'Soft' }))
    await screen.findByRole('tooltip')

    const results = await axe.run(container, {
      rules: {
        'color-contrast': { enabled: false },
        'label-content-name-mismatch': { enabled: false },
      },
    })

    expect(results.violations).toEqual([])
  })
})
