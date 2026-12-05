import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request) {
  const { user, error } = requireAuth(request, ['driver']);
  if (error) return error;

  const driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(user.id);
  if (!driver) return NextResponse.json({ error: 'Driver not found.' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const nextAvailable = body.is_available !== undefined ? (body.is_available ? 1 : 0) : driver.is_available ? 0 : 1;
  db.prepare('UPDATE drivers SET is_available = ? WHERE id = ?').run(nextAvailable, driver.id);
  const updated = db.prepare('SELECT * FROM drivers WHERE id = ?').get(driver.id);
  return NextResponse.json({ driver: updated });
}
