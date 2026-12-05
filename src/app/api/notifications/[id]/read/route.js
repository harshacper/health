import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(params.id, user.id);
  return NextResponse.json({ ok: true });
}
