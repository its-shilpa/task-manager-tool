
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import pool from './config/db.js'

const app = express()

// Middleware to read JSON request bodies
app.use(express.json())

// Allow our React frontend to communicate with Express
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
)

// First API endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'TaskFlow API is running',
  })
})

app.get('/api/welcome', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to TaskFlow SaaS!',
    version: '1.0.0'
  })
})

// Test PostgreSQL connection
app.get('/api/db-check', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        NOW() AS current_time,
        current_database() AS database_name,
        version() AS postgres_version
    `)

    res.status(200).json({
      success: true,
      message: 'PostgreSQL connected successfully!',
      database: result.rows[0]
    })

  } catch (error) {
    console.error('Database connection failed:', error.message)

    res.status(500).json({
      success: false,
      message: 'Database connection failed'
    })
  }
})

export default app
