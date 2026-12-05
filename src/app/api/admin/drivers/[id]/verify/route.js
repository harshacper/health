import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const driver = db.prepare('SELECT * FROM drivers WHERE id = ?').get(params.id);
  if (!driver) return NextResponse.json({ error: 'Driver not found.' }, { status: 404 });

  const nextVerified = driver.is_verified ? 0 : 1;
  db.prepare('UPDATE drivers SET is_verified = ? WHERE id = ?').run(nextVerified, driver.id);
  return NextResponse.json({ id: driver.id, is_verified: nextVerified });
}
