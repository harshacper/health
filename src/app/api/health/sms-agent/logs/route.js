import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const logs = db
    .prepare('SELECT * FROM sms_logs WHERE user_id = ? ORDER BY id DESC LIMIT 20')
    .all(user.id);
  return NextResponse.json({ logs });
}
