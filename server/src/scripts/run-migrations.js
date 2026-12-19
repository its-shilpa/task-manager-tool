
import 'dotenv/config'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pool from '../config/db.js'

const currentFile = fileURLToPath(import.meta.url)
const currentDirectory = path.dirname(currentFile)

async function runMigrations() {
  const client = await pool.connect()

  try {
    await client.query('BEGIN')

    // Only one migration run at a time, even if two deploys overlap.
    await client.query('SELECT pg_advisory_xact_lock(727001)')

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `)

    const migrationDirectory = path.resolve(
      currentDirectory,
      '../../migrations'
    )

    const files = (await fs.readdir(migrationDirectory))
      .filter((file) => file.endsWith('.sql'))
      .sort()

    for (const file of files) {
      const existing = await client.query(
        'SELECT id FROM schema_migrations WHERE filename = $1',
        [file]
      )

      if (existing.rowCount > 0) {
        console.log(`Already applied: ${file}`)
        continue
      }

      const sql = await fs.readFile(
        path.join(migrationDirectory, file),
        'utf8'
      )

      console.log(`Running: ${file}`)

      await client.query(sql)

      await client.query(
        'INSERT INTO schema_migrations (filename) VALUES ($1)',
        [file]
      )
    }

    await client.query('COMMIT')
    console.log('All migrations completed successfully.')
  } catch (error) {
    await client.query('ROLLBACK')
    console.error('Migration failed:', error.message)
    process.exitCode = 1
  } finally {
    client.release()
    await pool.end()
  }
}

runMigrations()
