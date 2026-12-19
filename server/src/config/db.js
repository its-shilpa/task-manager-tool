import 'dotenv/config'
import pg from 'pg'

const { Pool, types } = pg

// Keep DATE columns as plain "YYYY-MM-DD" text. Converting them to a JS Date
// would move due dates by a day in some time zones.
types.setTypeParser(types.builtins.DATE, (value) => value)

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  // A sleeping free database needs a few seconds to wake up.
  connectionTimeoutMillis: 15000,
})

pool.on('error', (error) => {
  console.error('Unexpected database error:', error.message)
})

// Run several queries as one unit: all of them are saved, or none.
export async function transaction(work) {
  const client = await pool.connect()

  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}

export default pool
