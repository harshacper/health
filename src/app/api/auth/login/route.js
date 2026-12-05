import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import { signToken } from '@/lib/auth';

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  if (safe.role === 'pharmacy') {
    safe.pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(safe.id) || null;
  }
  if (safe.role === 'driver') {
    safe.driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(safe.id) || null;
  }
  return safe;
}

export async function POST(request) {
  try {
    initSchema();
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }
    if (!user.is_active) {
      return NextResponse.json({ error: 'Your account has been deactivated. Contact support.' }, { status: 403 });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = signToken(user);
    return NextResponse.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 });
  }
}
