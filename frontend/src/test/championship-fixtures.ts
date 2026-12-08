import type { ConstructorStanding, DriverStanding } from '@/features/standings'

const raceNames = [
  'Bahrain Grand Prix',
  'Saudi Arabian Grand Prix',
  'Australian Grand Prix',
  'Japanese Grand Prix',
  'Chinese Grand Prix',
  'Miami Grand Prix',
  'Emilia-Romagna Grand Prix',
  'Monaco Grand Prix',
  'Canadian Grand Prix',
  'Spanish Grand Prix',
  'Austrian Grand Prix',
  'British Grand Prix',
  'Hungarian Grand Prix',
  'Belgian Grand Prix',
  'Dutch Grand Prix',
  'Italian Grand Prix',
  'Azerbaijan Grand Prix',
  'Singapore Grand Prix',
  'United States Grand Prix',
  'Mexico City Grand Prix',
  'São Paulo Grand Prix',
  'Las Vegas Grand Prix',
  'Qatar Grand Prix',
  'Abu Dhabi Grand Prix',
]

const countries = [
  'Bahrain',
  'Saudi Arabia',
  'Australia',
  'Japan',
  'China',
  'United States',
  'Italy',
  'Monaco',
  'Canada',
  'Spain',
  'Austria',
  'United Kingdom',
  'Hungary',
  'Belgium',
  'Netherlands',
  'Italy',
  'Azerbaijan',
  'Singapore',
  'United States',
  'Mexico',
  'Brazil',
  'United States',
  'Qatar',
  'United Arab Emirates',
]

const circuits = [
  'Sakhir',
  'Jeddah',
  'Melbourne',
  'Suzuka',
  'Shanghai',
  'Miami',
  'Imola',
  'Monaco',
  'Montreal',
  'Barcelona',
  'Spielberg',
  'Silverstone',
  'Hungaroring',
  'Spa-Francorchamps',
  'Zandvoort',
  'Monza',
  'Baku',
  'Marina Bay',
  'Austin',
  'Mexico City',
  'Interlagos',
  'Las Vegas',
  'Lusail',
  'Yas Marina',
]

export const calendarResponse = {
  season: 2024,
  races: raceNames.map((name, index) => {
    const dateStart = new Date(Date.UTC(2024, 2, 1 + index * 7, 15, 0, 0))
    const dateEnd = new Date(dateStart.getTime() + 2 * 60 * 60 * 1000)

    return {
      round: index + 1,
      sessionKey: 9000 + index,
      meetingKey: 5000 + index,
      year: 2024,
      sessionName: name,
      countryName: countries[index] ?? null,
      location: name.replace(/ Grand Prix$/, ''),
      circuitShortName: circuits[index] ?? null,
      dateStart: dateStart.toISOString(),
      dateEnd: dateEnd.toISOString(),
      isCancelled: index === 20,
    }
  }),
}

const drivers = [
  ['verstappen', 'red_bull', 1],
  ['norris', 'mclaren', 4],
  ['leclerc', 'ferrari', 16],
  ['piastri', 'mclaren', 81],
  ['sainz', 'ferrari', 55],
  ['hamilton', 'mercedes', 44],
  ['russell', 'mercedes', 63],
  ['perez', 'red_bull', 11],
  ['alonso', 'aston_martin', 14],
  ['gasly', 'alpine', 10],
  ['hulkenberg', 'haas', 27],
  ['tsunoda', 'rb', 22],
  ['stroll', 'aston_martin', 18],
  ['ricciardo', 'rb', 3],
  ['bearman', 'ferrari', 38],
  ['colapinto', 'williams', 43],
  ['albon', 'williams', 23],
  ['magnussen', 'haas', 20],
  ['ocon', 'alpine', 31],
  ['bottas', 'sauber', 77],
] as const

export const driverStandings: DriverStanding[] = drivers.map(
  ([driver, team, driverNumber], index) => ({
    position: index + 1,
    driver,
    driverNumber,
    team,
    points: 300 - index * 12,
    wins: index < 3 ? 4 - index : 0,
    podiums: [10, 10, 8, 5, 5, 4, 4, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0][index] ?? 0,
  }),
)

export const constructorStandings: ConstructorStanding[] = [
  ['red_bull', 420],
  ['mclaren', 380],
  ['ferrari', 360],
  ['mercedes', 280],
  ['aston_martin', 180],
  ['alpine', 120],
  ['haas', 90],
  ['rb', 80],
  ['williams', 50],
  ['sauber', 30],
].map(([team, points], index) => ({
  position: index + 1,
  team: String(team),
  points: Number(points),
  wins: index === 0 ? 8 : 0,
  podiums: [14, 15, 13, 6, 1, 0, 0, 0, 0, 0][index] ?? 0,
}))

export const driverStandingsResponse = {
  season: 2024,
  round: 16,
  type: 'driver' as const,
  standings: driverStandings,
}

export const constructorStandingsResponse = {
  season: 2024,
  round: 16,
  type: 'constructor' as const,
  standings: constructorStandings,
}
