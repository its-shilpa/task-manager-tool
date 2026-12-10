
import {
  verifyAccessToken,
  findUserById,
} from '../modules/auth/auth.service.js';

export async function authenticate(req, res, next) {
  try {
    const token = req.cookies?.taskflow_access_token;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    const decoded = verifyAccessToken(token);

    const user = await findUserById(decoded.sub);

    if (!user || !user.is_active) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or inactive account.',
      });
    }
    

    // Use current database values, not potentially outdated
    // role or company information from the JWT.
    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.company_id,
      position: user.position,
    };

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }
}
