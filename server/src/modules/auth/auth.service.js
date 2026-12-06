
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import pool from '../../config/db.js';

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters.');
}

// Find a user by email.
export async function findUserByEmail(email) {
  const result = await pool.query(
    `SELECT
      id,
      company_id,
      name,
      email,
      password_hash,
      role,
      position,
      is_active
     FROM users
     WHERE email = $1
     LIMIT 1`,
    [email]
  );

  return result.rows[0] || null;
}

// Verify the submitted password.
export async function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}

// Create a signed JWT.
export function generateAccessToken(user) {
  return jwt.sign(
    {
      role: user.role,
      companyId: user.company_id,
    },
    JWT_SECRET,
    {
      subject: user.id,
      expiresIn: JWT_EXPIRES_IN,
      issuer: 'taskflow-api',
      audience: 'taskflow-client',
    }
  );
}

// Verify an existing JWT.
export function verifyAccessToken(token) {
  return jwt.verify(token, JWT_SECRET, {
    issuer: 'taskflow-api',
    audience: 'taskflow-client',
  });
}

// Retrieve the latest user information from PostgreSQL.
export async function findUserById(userId) {
  const result = await pool.query(
    `SELECT
      id,
      company_id,
      name,
      email,
      role,
      position,
      is_active
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [userId]
  );

  return result.rows[0] || null;
}
