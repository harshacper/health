import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request, { params }) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const user = db.prepare('SELECT id, role, is_active FROM users WHERE id = ?').get(params.id);
  if (!user) return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  if (user.role === 'admin') return NextResponse.json({ error: 'Cannot deactivate admin account.' }, { status: 400 });

  const next = user.is_active ? 0 : 1;
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(next, user.id);
  return NextResponse.json({ id: user.id, is_active: next });
}
