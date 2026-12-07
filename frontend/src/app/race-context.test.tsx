import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useSearchParams } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'

import { SCENARIO_STORAGE_KEY } from '@/shared/scenario'
import { createTestQueryClient } from '@/test/utils'
import { RACE_STORAGE_KEY, RaceProvider, useRace } from './race-context'

function RaceProbe() {
  const { season, round, race, scenario, setRace, clear } = useRace()
  const [searchParams] = useSearchParams()

  return (
    <div>
      <span data-testid="season">{season ?? 'none'}</span>
      <span data-testid="round">{round ?? 'none'}</span>
      <span data-testid="race">{race?.raceName ?? 'none'}</span>
      <span data-testid="scenario">{scenario}</span>
      <span data-testid="url">{searchParams.toString()}</span>
      <Link to="/race?season=2024&round=16">Link to Monza</Link>
      <button type="button" onClick={() => setRace(2024, 16)}>
        Set Monza
      </button>
      <button type="button" onClick={clear}>
        Clear race
      </button>
    </div>
  )
}

function renderRaceProvider(initialEntry = '/') {
  const queryClient = createTestQueryClient()

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter
        initialEntries={[initialEntry]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <RaceProvider>
          <RaceProbe />
        </RaceProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('RaceProvider', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  it('hydrates the selection from the URL and resolves the race summary', async () => {
    renderRaceProvider('/race?season=2024&round=16')

    expect(screen.getByTestId('season')).toHaveTextContent('2024')
    expect(screen.getByTestId('round')).toHaveTextContent('16')
    expect(await screen.findByText('Italian Grand Prix')).toBeInTheDocument()
  })

  it('prefers URL selection over the stored selection', async () => {
    window.localStorage.setItem(
      RACE_STORAGE_KEY,
      JSON.stringify({ season: 2023, round: 1, scenario: 'wet' }),
    )

    renderRaceProvider('/race?season=2024&round=16')

    expect(screen.getByTestId('season')).toHaveTextContent('2024')
    expect(screen.getByTestId('round')).toHaveTextContent('16')
    expect(screen.getByTestId('scenario')).toHaveTextContent('wet')
    expect(await screen.findByText('Italian Grand Prix')).toBeInTheDocument()
  })

  it('restores the stored selection on reload and writes it back to the URL', async () => {
    window.localStorage.setItem(
      RACE_STORAGE_KEY,
      JSON.stringify({ season: 2024, round: 16, scenario: 'dry' }),
    )

    const firstRender = renderRaceProvider('/')

    expect(screen.getByTestId('season')).toHaveTextContent('2024')
    expect(screen.getByTestId('round')).toHaveTextContent('16')
    expect(await screen.findByText('Italian Grand Prix')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('season=2024'))
    expect(screen.getByTestId('url')).toHaveTextContent('round=16')

    firstRender.unmount()
    renderRaceProvider('/')

    expect(screen.getByTestId('season')).toHaveTextContent('2024')
    expect(await screen.findByText('Italian Grand Prix')).toBeInTheDocument()
  })

  it('updates the selection when the URL changes', async () => {
    const user = userEvent.setup()

    renderRaceProvider('/')

    expect(screen.getByTestId('season')).toHaveTextContent('none')

    await user.click(screen.getByRole('link', { name: 'Link to Monza' }))

    await waitFor(() => expect(screen.getByTestId('season')).toHaveTextContent('2024'))
    expect(screen.getByTestId('round')).toHaveTextContent('16')
    expect(await screen.findByText('Italian Grand Prix')).toBeInTheDocument()
  })

  it('persists selection changes and clears both the URL and storage', async () => {
    const user = userEvent.setup()

    renderRaceProvider('/')

    await user.click(screen.getByRole('button', { name: 'Set Monza' }))

    await waitFor(() => expect(screen.getByTestId('season')).toHaveTextContent('2024'))
    expect(screen.getByTestId('url')).toHaveTextContent('season=2024')
    expect(screen.getByTestId('url')).toHaveTextContent('round=16')
    await waitFor(() => expect(window.localStorage.getItem(RACE_STORAGE_KEY)).toContain('2024'))

    await user.click(screen.getByRole('button', { name: 'Clear race' }))

    expect(screen.getByTestId('season')).toHaveTextContent('none')
    expect(screen.getByTestId('round')).toHaveTextContent('none')
    await waitFor(() => expect(screen.getByTestId('url')).not.toHaveTextContent('season=2024'))
    await waitFor(() => expect(window.localStorage.getItem(RACE_STORAGE_KEY)).toBeNull())
  })

  it('migrates the legacy scenario storage into the race selection', async () => {
    window.localStorage.setItem(SCENARIO_STORAGE_KEY, 'sprint')

    renderRaceProvider('/')

    expect(screen.getByTestId('scenario')).toHaveTextContent('sprint')
    await waitFor(() => {
      expect(window.localStorage.getItem(SCENARIO_STORAGE_KEY)).toBeNull()
      expect(window.localStorage.getItem(RACE_STORAGE_KEY)).toContain('sprint')
    })
  })
})
