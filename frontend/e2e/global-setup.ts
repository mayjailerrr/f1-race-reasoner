import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { baseURL } from './env'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + 60_000

  while (Date.now() < deadline) {
    let ready = false
    try {
      ready = (await fetch(url)).ok
    } catch {
      ready = false
    }

    if (ready) {
      return
    }

    await new Promise((resolve) => setTimeout(resolve, 500))
  }

  throw new Error(`Timed out waiting for the frontend at ${url}`)
}

export default async function globalSetup(): Promise<void> {
  execFileSync('docker', ['compose', 'up', '--build', '-d', '--wait'], {
    cwd: repoRoot,
    env: process.env,
    stdio: 'inherit',
    timeout: 300_000,
  })

  await waitForServer(baseURL)
}
