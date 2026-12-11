#!/usr/bin/env node
/**
 * Fetch a Jolpica-F1 season snapshot for offline demos.
 *
 * The API can serve its season catalogue from a fixture directory
 * (`JOLPICA_FIXTURE_DIR`). This script materialises the exact files that
 * `api/jolpica_client.pl` looks up, including the offset-suffixed pages
 * used for podium counts.
 *
 * Usage:
 *   node scripts/fetch_jolpica_snapshot.mjs 2025
 *   node scripts/fetch_jolpica_snapshot.mjs 2025 --out api/fixtures/jolpica
 *   node scripts/fetch_jolpica_snapshot.mjs 2025 --force
 *
 * Requests are paced and retried so the script stays a good Jolpica
 * citizen. Existing files are skipped unless --force is passed, which
 * makes an interrupted run resumable.
 */

import { mkdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const DEFAULT_BASE_URL = 'https://api.jolpi.ca'
const DEFAULT_OUT = 'api/fixtures/jolpica'
const DEFAULT_INTERVAL_MS = 1200
const MAX_ATTEMPTS = 6
const MAX_RETRY_DELAY_MS = 30_000
const RESULT_PAGE_SIZE = 100
const RESULT_PAGES = 6

function parseArgs(argv) {
  const options = {
    baseUrl: DEFAULT_BASE_URL,
    outDir: DEFAULT_OUT,
    force: false,
    intervalMs: DEFAULT_INTERVAL_MS,
    year: null,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--out') {
      options.outDir = argv[++index]
    } else if (arg === '--base-url') {
      options.baseUrl = argv[++index]
    } else if (arg === '--interval-ms') {
      options.intervalMs = Number(argv[++index])
    } else if (arg === '--force') {
      options.force = true
    } else if (arg === '--help' || arg === '-h') {
      printUsage()
      process.exit(0)
    } else if (/^\d{4}$/.test(arg)) {
      options.year = Number(arg)
    } else {
      throw new Error(`Unknown argument: ${arg}`)
    }
  }

  if (!Number.isInteger(options.year)) {
    throw new Error('A four-digit season year is required.')
  }
  if (!Number.isFinite(options.intervalMs) || options.intervalMs < 0) {
    throw new Error('--interval-ms must be a non-negative number.')
  }

  return options
}

function printUsage() {
  console.log(`Usage: node scripts/fetch_jolpica_snapshot.mjs <year> [options]

Options:
  --out <dir>         Fixture directory (default: ${DEFAULT_OUT})
  --base-url <url>    Jolpica base URL (default: ${DEFAULT_BASE_URL})
  --interval-ms <ms>  Minimum gap between requests (default: ${DEFAULT_INTERVAL_MS})
  --force             Overwrite files that already exist
  -h, --help          Show this help
`)
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function retryDelayMs(attempt, retryAfter) {
  const seconds = Number(retryAfter)
  if (Number.isFinite(seconds) && seconds > 0) {
    // Jolpica asks for roughly six seconds when a burst trips its limiter,
    // so honour the header instead of undercutting it with a shorter cap.
    return Math.min(seconds * 1000, MAX_RETRY_DELAY_MS)
  }
  return Math.min(1000 * 2 ** (attempt - 1), MAX_RETRY_DELAY_MS)
}

async function fetchJson(url, attempt = 1) {
  const response = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'F1-RaceReasoner-snapshot/0.1',
    },
    signal: AbortSignal.timeout(20_000),
  })

  if (response.status === 429 || response.status >= 500) {
    if (attempt >= MAX_ATTEMPTS) {
      throw new Error(`${url} failed with HTTP ${response.status} after ${attempt} attempts`)
    }
    const delay = retryDelayMs(attempt, response.headers.get('retry-after'))
    console.warn(`  ${response.status} from ${url}; retrying in ${delay} ms`)
    await sleep(delay)
    return fetchJson(url, attempt + 1)
  }

  if (!response.ok) {
    throw new Error(`${url} failed with HTTP ${response.status}`)
  }

  return response.json()
}

async function fileExists(path) {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

function relativePath(path) {
  return path.replace(/^\/ergast\/f1\//, '')
}

function querySuffix(offset) {
  return `limit=${RESULT_PAGE_SIZE}&offset=${offset}`
}

function fileSuffix(offset) {
  return `limit=${RESULT_PAGE_SIZE}_offset=${offset}`
}

function pagePath(relative, offset) {
  const file = relativePath(relative)
  return file.replace(/\.json$/, `~${fileSuffix(offset)}.json`)
}

async function writeJson(outDir, relative, payload, force) {
  const target = join(outDir, relative)
  if (!force && (await fileExists(target))) {
    console.log(`  skip  ${relative}`)
    return
  }
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, `${JSON.stringify(payload)}\n`, 'utf8')
  console.log(`  write ${relative}`)
}

async function run() {
  const options = parseArgs(process.argv.slice(2))
  const { year, outDir, baseUrl, force, intervalMs } = options
  const root = baseUrl.replace(/\/+$/, '')
  let lastRequest = 0

  const paced = async (path) => {
    const wait = intervalMs - (Date.now() - lastRequest)
    if (wait > 0) {
      await sleep(wait)
    }
    const url = `${root}${path}`
    console.log(`  get   ${path}`)
    const payload = await fetchJson(url)
    lastRequest = Date.now()
    return payload
  }

  console.log(`Fetching the ${year} Jolpica snapshot into ${outDir}`)

  const seasonsPath = '/ergast/f1/seasons.json?limit=100&offset=0'
  await writeJson(outDir, 'seasons.json', await paced(seasonsPath), force)

  const calendarPath = `/ergast/f1/${year}.json`
  const calendar = await paced(calendarPath)
  await writeJson(outDir, `${year}.json`, calendar, force)

  const constructorsPath = `/ergast/f1/${year}/constructors.json?limit=100&offset=0`
  await writeJson(
    outDir,
    `${year}/constructors.json`,
    await paced(constructorsPath),
    force,
  )

  const rosterPath = `/ergast/f1/${year}/1/results.json?limit=100&offset=0`
  await writeJson(outDir, `${year}/1/results.json`, await paced(rosterPath), force)

  for (let page = 0; page < RESULT_PAGES; page += 1) {
    const offset = page * RESULT_PAGE_SIZE
    const path = `/ergast/f1/${year}/results.json?${querySuffix(offset)}`
    await writeJson(outDir, pagePath(`${year}/results.json`, offset), await paced(path), force)
  }

  const races = calendar?.MRData?.RaceTable?.Races ?? []
  if (races.length === 0) {
    throw new Error(`The ${year} calendar is empty; nothing to snapshot.`)
  }

  for (const race of races) {
    const round = Number(race.round)
    for (const [type, file] of [
      ['driverStandings', 'driverStandings.json'],
      ['constructorStandings', 'constructorStandings.json'],
    ]) {
      const path = `/ergast/f1/${year}/${round}/${type}.json`
      await writeJson(outDir, `${year}/${round}/${file}`, await paced(path), force)
    }
  }

  const summary = `# Jolpica-F1 snapshot: ${year}

Fetched from ${root} on ${new Date().toISOString().slice(0, 10)}.

Contents:

- \`seasons.json\` — \`/ergast/f1/seasons.json?limit=100&offset=0\`
- \`${year}.json\` — the season calendar
- \`${year}/constructors.json\` — the season roster
- \`${year}/1/results.json\` — opening-round results used for the driver roster
- \`${year}/results~limit=100_offset=*.json\` — paginated results used for podium counts
- \`${year}/<round>/driverStandings.json\` and \`constructorStandings.json\`

The API serves this directory when \`JOLPICA_FIXTURE_DIR\` points at it. In that
mode \`/api/v1/seasons\` only lists seasons that have a calendar file here.

Jolpica-F1 data is derived from the Ergast API and distributed under
CC BY-NC-SA 4.0. The snapshot is for non-commercial academic demos.
`
  await writeFile(join(outDir, 'README.md'), summary, 'utf8')
  console.log(`Done. ${races.length} rounds written to ${outDir}`)
}

run().catch((error) => {
  console.error(error.message)
  process.exit(1)
})
