
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import cookieParser from 'cookie-parser';
import authRoutes from './modules/auth/auth.routes.js';
import pool from './config/db.js'

const app = express()

// Allow requests from the React frontend.
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true,
}));

// Middleware to read JSON request bodies
app.use(express.json())

// Read cookies from incoming requests.
app.use(cookieParser());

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

// Authentication routes.
app.use('/api/auth', authRoutes);

// Handle unknown routes.
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.',
  });
});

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
