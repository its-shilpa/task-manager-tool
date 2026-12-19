// Starts a throwaway PostgreSQL on this computer and points the app at it.
// Import this BEFORE anything from src/, so the real DATABASE_URL in .env is
// never used (dotenv does not overwrite variables that are already set).
import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import EmbeddedPostgres from 'embedded-postgres'

const run = promisify(execFile)
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })

export async function startDatabase() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'taskflow-test-'))
  const port = await freePort()
  const postgres = new EmbeddedPostgres({
    databaseDir: path.join(directory, 'data'),
    user: 'postgres',
    password: 'test',
    port,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
    onError: () => {},
  })

  await postgres.initialise()
  await postgres.start()

  process.env.DATABASE_URL = `postgresql://postgres:test@127.0.0.1:${port}/postgres`
  process.env.JWT_SECRET = 'test-secret-that-is-longer-than-32-characters'
  process.env.JWT_EXPIRES_IN = '15m'
  process.env.NODE_ENV = 'test'

  return {
    run: (script, ...args) => run(process.execPath, [script, ...args], { cwd: serverRoot, env: process.env }),
    stop: async () => {
      await postgres.stop()
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    },
  }
}
