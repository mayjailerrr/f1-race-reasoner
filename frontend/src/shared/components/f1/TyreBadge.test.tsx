import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TyreBadge } from './TyreBadge'

const compounds = [
  { compound: 'soft', letter: 'S', name: 'Soft' },
  { compound: 'medium', letter: 'M', name: 'Medium' },
  { compound: 'hard', letter: 'H', name: 'Hard' },
  { compound: 'intermediate', letter: 'I', name: 'Intermediate' },
  { compound: 'wet', letter: 'W', name: 'Wet' },
] as const

describe('TyreBadge', () => {
  it.each(compounds)('renders $letter for $compound', ({ compound, letter, name }) => {
    render(<TyreBadge compound={compound} showName />)

    expect(screen.getByTestId('tyre-badge')).toHaveTextContent(letter)
    expect(screen.getByText(name)).toBeInTheDocument()
  })

  it('renders the stint age with a readable accessible label', () => {
    render(<TyreBadge compound="soft" age={5} />)

    expect(screen.getByLabelText('Soft, 5 laps')).toBeInTheDocument()
    expect(screen.getByText('5 laps')).toBeInTheDocument()
  })

  it('renders a dash for an unknown compound', () => {
    render(<TyreBadge compound="unknown" />)

    expect(screen.getByText('—')).toBeInTheDocument()
  })
})
