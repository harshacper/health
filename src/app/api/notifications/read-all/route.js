import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(user.id);
  return NextResponse.json({ ok: true });
}
