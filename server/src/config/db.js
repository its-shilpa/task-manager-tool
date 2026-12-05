
import pg from 'pg'

const { Pool } = pg

// Create a connection pool
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Connection pool settings
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
})

// Handle unexpected database connection errors
pool.on('error', (error) => {
  console.error('Unexpected database error:', error.message)
})

export default pool


