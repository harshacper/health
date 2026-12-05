import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const fullUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  const { password_hash, ...safe } = fullUser;
  if (safe.role === 'pharmacy') {
    safe.pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(safe.id) || null;
  }
  if (safe.role === 'driver') {
    safe.driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(safe.id) || null;
  }

  return NextResponse.json({ user: safe });
}
