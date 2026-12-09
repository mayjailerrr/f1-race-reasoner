export type CircuitCatalogEntry = {
  id: string
  name: string
  location: string
  aliases: readonly string[]
  sourceLayout: string
}

export const CIRCUIT_CATALOG = [
  {
    id: 'bahrain',
    name: 'Bahrain International Circuit',
    location: 'Sakhir',
    aliases: ['Bahrain', 'Sakhir'],
    sourceLayout: 'bahrain-1',
  },
  {
    id: 'jeddah',
    name: 'Jeddah Corniche Circuit',
    location: 'Jeddah',
    aliases: ['Saudi Arabia', 'Saudi Arabian', 'Jeddah'],
    sourceLayout: 'jeddah-1',
  },
  {
    id: 'albert_park',
    name: 'Albert Park Circuit',
    location: 'Melbourne',
    aliases: ['Australia', 'Australian', 'Melbourne', 'Albert Park'],
    sourceLayout: 'melbourne-2',
  },
  {
    id: 'suzuka',
    name: 'Suzuka International Racing Course',
    location: 'Suzuka',
    aliases: ['Japan', 'Japanese', 'Suzuka'],
    sourceLayout: 'suzuka-2',
  },
  {
    id: 'shanghai',
    name: 'Shanghai International Circuit',
    location: 'Shanghai',
    aliases: ['China', 'Chinese', 'Shanghai'],
    sourceLayout: 'shanghai-1',
  },
  {
    id: 'miami',
    name: 'Miami International Autodrome',
    location: 'Miami',
    aliases: ['Miami', 'Miami Gardens'],
    sourceLayout: 'miami-1',
  },
  {
    id: 'imola',
    name: 'Autodromo Enzo e Dino Ferrari',
    location: 'Imola',
    aliases: ['Emilia Romagna', 'Emilia-Romagna', 'Imola'],
    sourceLayout: 'imola-3',
  },
  {
    id: 'monaco',
    name: 'Circuit de Monaco',
    location: 'Monte Carlo',
    aliases: ['Monaco', 'Monte Carlo', 'Monte-Carlo'],
    sourceLayout: 'monaco-6',
  },
  {
    id: 'villeneuve',
    name: 'Circuit Gilles Villeneuve',
    location: 'Montreal',
    aliases: ['Canada', 'Canadian', 'Montreal', 'Gilles Villeneuve'],
    sourceLayout: 'montreal-6',
  },
  {
    id: 'catalunya',
    name: 'Circuit de Barcelona-Catalunya',
    location: 'Barcelona',
    aliases: ['Spain', 'Spanish', 'Barcelona', 'Catalunya', 'Montmelo', 'Montmeló'],
    sourceLayout: 'catalunya-6',
  },
  {
    id: 'red_bull_ring',
    name: 'Red Bull Ring',
    location: 'Spielberg',
    aliases: ['Austria', 'Austrian', 'Spielberg', 'Red Bull Ring'],
    sourceLayout: 'spielberg-3',
  },
  {
    id: 'silverstone',
    name: 'Silverstone Circuit',
    location: 'Silverstone',
    aliases: ['Great Britain', 'British', 'Silverstone', 'UK'],
    sourceLayout: 'silverstone-8',
  },
  {
    id: 'hungaroring',
    name: 'Hungaroring',
    location: 'Budapest',
    aliases: ['Hungary', 'Hungarian', 'Budapest', 'Hungaroring'],
    sourceLayout: 'hungaroring-3',
  },
  {
    id: 'spa',
    name: 'Circuit de Spa-Francorchamps',
    location: 'Spa',
    aliases: ['Belgium', 'Belgian', 'Spa', 'Spa-Francorchamps', 'Francorchamps'],
    sourceLayout: 'spa-francorchamps-4',
  },
  {
    id: 'zandvoort',
    name: 'Circuit Zandvoort',
    location: 'Zandvoort',
    aliases: ['Netherlands', 'Dutch', 'Zandvoort'],
    sourceLayout: 'zandvoort-5',
  },
  {
    id: 'monza',
    name: 'Autodromo Nazionale Monza',
    location: 'Monza',
    aliases: [
      'Italy',
      'Italian',
      'Monza',
      'Monza Circuit',
      'Autodromo Nazionale Monza',
      'Autodromo Nazionale di Monza',
    ],
    sourceLayout: 'monza-7',
  },
  {
    id: 'baku',
    name: 'Baku City Circuit',
    location: 'Baku',
    aliases: ['Azerbaijan', 'Azerbaijani', 'Baku'],
    sourceLayout: 'baku-1',
  },
  {
    id: 'marina_bay',
    name: 'Marina Bay Street Circuit',
    location: 'Singapore',
    aliases: ['Singapore', 'Singaporean', 'Marina Bay'],
    sourceLayout: 'marina-bay-4',
  },
  {
    id: 'americas',
    name: 'Circuit of the Americas',
    location: 'Austin',
    aliases: ['United States', 'USA', 'US', 'Austin', 'COTA', 'Circuit of the Americas'],
    sourceLayout: 'austin-1',
  },
  {
    id: 'rodriguez',
    name: 'Autódromo Hermanos Rodríguez',
    location: 'Mexico City',
    aliases: ['Mexico', 'Mexican', 'Mexico City', 'Rodriguez', 'Hermanos Rodriguez'],
    sourceLayout: 'mexico-city-3',
  },
  {
    id: 'interlagos',
    name: 'Autódromo José Carlos Pace',
    location: 'São Paulo',
    aliases: ['Brazil', 'Brazilian', 'Sao Paulo', 'São Paulo', 'Interlagos', 'José Carlos Pace'],
    sourceLayout: 'interlagos-2',
  },
  {
    id: 'vegas',
    name: 'Las Vegas Street Circuit',
    location: 'Las Vegas',
    aliases: ['Las Vegas', 'Vegas'],
    sourceLayout: 'las-vegas-1',
  },
  {
    id: 'losail',
    name: 'Lusail International Circuit',
    location: 'Lusail',
    aliases: ['Qatar', 'Qatari', 'Lusail', 'Losail'],
    sourceLayout: 'lusail-1',
  },
  {
    id: 'yas_marina',
    name: 'Yas Marina Circuit',
    location: 'Abu Dhabi',
    aliases: ['Abu Dhabi', 'UAE', 'Yas Marina'],
    sourceLayout: 'yas-marina-2',
  },
] as const satisfies readonly CircuitCatalogEntry[]

export type CircuitId = (typeof CIRCUIT_CATALOG)[number]['id'] | 'generic'
