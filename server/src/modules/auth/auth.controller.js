
import {
  findUserByEmail,
  findUserById,
  verifyPassword,
  generateAccessToken,
} from './auth.service.js';

const isProduction = process.env.NODE_ENV === 'production';

const cookieOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/',
};


const ACCESS_TOKEN_MAX_AGE = 15 * 60 * 1000;

// Safe user information to send to React.
function formatUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.company_id,
    position: user.position,
  };
}

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body || {};

  if (
    typeof email !== 'string' ||
    typeof password !== 'string' ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      success: false,
      message: 'Email and password are required.',
    });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();

    const user = await findUserByEmail(normalizedEmail);

    // Use the same response for unknown, inactive and wrong-password
    // accounts to avoid revealing which emails are registered.
    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const passwordMatches = await verifyPassword(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    const accessToken = generateAccessToken(user);

    res.cookie('taskflow_access_token', accessToken, {
      ...cookieOptions,
      maxAge: ACCESS_TOKEN_MAX_AGE,
    });

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      user: formatUser(user),
    });
  } catch (error) {
    console.error('Login error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to log in. Please try again.',
    });
  }
}

// POST /api/auth/logout
export function logout(req, res) {
  res.clearCookie('taskflow_access_token', cookieOptions);

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
}

// GET /api/auth/me
export async function getCurrentUser(req, res) {
  try {
    const user = await findUserById(req.user.id);

    if (!user || !user.is_active) {
      res.clearCookie('taskflow_access_token', cookieOptions);

      return res.status(401).json({
        success: false,
        message: 'Your session is no longer valid.',
      });
    }

    return res.status(200).json({
      success: true,
      user: formatUser(user),
    });
  } catch (error) {
    console.error('Current user error:', error.message);

    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve user information.',
    });
  }
}
