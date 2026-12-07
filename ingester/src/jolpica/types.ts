export interface JolpicaLocation {
  lat?: string;
  long?: string;
  locality?: string;
  country?: string;
}

export interface JolpicaCircuit {
  circuitId: string;
  url?: string;
  circuitName: string;
  Location: JolpicaLocation;
}

export interface JolpicaDriver {
  driverId: string;
  permanentNumber?: string;
  code?: string;
  url?: string;
  givenName?: string;
  familyName?: string;
  dateOfBirth?: string;
  nationality?: string;
}

export interface JolpicaConstructor {
  constructorId: string;
  url?: string;
  name?: string;
  nationality?: string;
}

export interface JolpicaResult {
  number?: string;
  position?: string;
  positionText?: string;
  points?: string;
  Driver: JolpicaDriver;
  Constructor?: JolpicaConstructor;
  grid?: string;
  laps?: string;
  status?: string;
}

export interface JolpicaLapTiming {
  driverId: string;
  position?: string;
  time?: string;
}

export interface JolpicaLap {
  number: string;
  Timings: JolpicaLapTiming[];
}

export interface JolpicaPitStop {
  driverId: string;
  lap: string;
  stop: string;
  time?: string;
  duration?: string;
}

export interface JolpicaRace {
  season: string;
  round: string;
  url?: string;
  raceName: string;
  Circuit: JolpicaCircuit;
  date: string;
  time?: string;
  Results?: JolpicaResult[];
  Laps?: JolpicaLap[];
  PitStops?: JolpicaPitStop[];
}

export interface JolpicaRaceTable {
  season: string;
  round?: string;
  Races: JolpicaRace[];
}

export interface JolpicaDriverTable {
  season: string;
  Drivers: JolpicaDriver[];
}

export interface JolpicaMrData {
  xmlns?: string;
  series?: string;
  url?: string;
  limit?: string;
  offset?: string;
  total?: string;
  RaceTable?: JolpicaRaceTable;
  DriverTable?: JolpicaDriverTable;
}

export interface JolpicaResponse {
  MRData?: JolpicaMrData;
}

export interface MappedRace {
  sessionKey: number;
  session: Record<string, unknown>;
  drivers: Record<string, unknown>[];
  laps: Record<string, unknown>[];
  positions: Record<string, unknown>[];
  stints: Record<string, unknown>[];
  events: Record<string, unknown>[];
}
