import jwt from 'jsonwebtoken';
import db, { initSchema } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'vitalcare_dev_secret_key_2026';

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export function getAuthUser(request) {
  initSchema();
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return null;

  try {
    const decoded = verifyToken(token);
    const user = db
      .prepare('SELECT id, name, email, role, is_active, notification_consent FROM users WHERE id = ?')
      .get(decoded.id);
    if (!user || !user.is_active) return null;
    return user;
  } catch {
    return null;
  }
}

export function requireAuth(request, allowedRoles = null) {
  const user = getAuthUser(request);
  if (!user) {
    return { error: Response.json({ error: 'Authentication required' }, { status: 401 }) };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { error: Response.json({ error: 'Access denied for your role' }, { status: 403 }) };
  }
  return { user };
}
