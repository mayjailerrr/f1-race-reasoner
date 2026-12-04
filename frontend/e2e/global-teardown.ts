import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../..', import.meta.url))

export default async function globalTeardown(): Promise<void> {
  execFileSync('docker', ['compose', 'down', '-v', '--remove-orphans'], {
    cwd: repoRoot,
    env: process.env,
    stdio: 'inherit',
    timeout: 120_000,
  })
}
