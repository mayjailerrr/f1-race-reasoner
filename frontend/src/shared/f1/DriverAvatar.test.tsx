import axe from 'axe-core'
import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { createTestWrapper } from '@/test/utils'
import { DriverAvatar, type DriverAvatarSize } from './DriverAvatar'

function renderAvatar(
  driver: string | null,
  {
    team,
    size,
  }: {
    team?: string
    size?: DriverAvatarSize
  } = {},
) {
  return render(<DriverAvatar driver={driver} team={team} size={size} />, {
    wrapper: createTestWrapper(['/?season=2024']),
  })
}

describe('DriverAvatar', () => {
  it('renders API initials, full name, and team colors', async () => {
    renderAvatar('leclerc')

    const avatar = await screen.findByRole('img', { name: 'Charles Leclerc' })

    expect(avatar).toHaveTextContent('CL')
    expect(avatar).toHaveAttribute('data-size', 'md')
    expect(avatar).toHaveAttribute('data-team-color', '#E8002D')
    expect(avatar).toHaveStyle({ backgroundColor: 'rgb(232, 0, 45)', color: 'rgb(255, 255, 255)' })
  })

  it.each([
    ['sm', 'size-6'],
    ['md', 'size-10'],
    ['lg', 'size-16'],
  ] as const)('renders the %s size', async (size, className) => {
    renderAvatar('leclerc', { size })

    const avatar = await screen.findByRole('img', { name: 'Charles Leclerc' })

    expect(avatar).toHaveAttribute('data-size', size)
    expect(avatar).toHaveClass(className)
  })

  it('uses the provided team for unknown drivers', async () => {
    renderAvatar('mystery_driver', { team: 'red_bull', size: 'lg' })

    const avatar = await screen.findByRole('img', { name: 'Mystery Driver' })

    expect(avatar).toHaveTextContent('MD')
    await waitFor(() => expect(avatar).toHaveAttribute('data-team-color', '#3671C6'))
  })

  it('renders a safe fallback when no driver is provided', () => {
    renderAvatar(null)

    const avatar = screen.getByRole('img', { name: 'Unknown driver' })

    expect(avatar).toHaveTextContent('?')
    expect(avatar).toHaveAttribute('data-team-color', '#71717a')
  })

  it('has no axe violations for any size', async () => {
    const { container } = render(
      <div>
        <DriverAvatar driver="leclerc" size="sm" />
        <DriverAvatar driver="leclerc" size="md" />
        <DriverAvatar driver="leclerc" size="lg" />
      </div>,
      { wrapper: createTestWrapper(['/?season=2024']) },
    )

    await screen.findAllByRole('img', { name: 'Charles Leclerc' })

    const results = await axe.run(container, {
      rules: { 'color-contrast': { enabled: false } },
    })

    expect(results.violations).toEqual([])
  })
})
