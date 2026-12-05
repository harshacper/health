import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { hydrateOrder } from '@/lib/ordersHelper';

export async function GET(request) {
  const { user, error } = requireAuth(request, ['patient']);
  if (error) return error;

  const rows = db.prepare('SELECT id FROM orders WHERE patient_id = ? ORDER BY id DESC').all(user.id);
  const orders = rows.map((r) => hydrateOrder(r.id));
  return NextResponse.json({ orders });
}
