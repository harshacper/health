import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { hydrateOrder } from '@/lib/ordersHelper';

export async function GET(request, { params }) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  let authorized = user.role === 'admin' || (user.role === 'patient' && order.patient_id === user.id);
  if (!authorized && user.role === 'pharmacy') {
    const ph = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(user.id);
    authorized = Boolean(ph && ph.id === order.pharmacy_id);
  }
  if (!authorized && user.role === 'driver') {
    const dr = db.prepare('SELECT id FROM drivers WHERE user_id = ?').get(user.id);
    authorized = Boolean(dr && dr.id === order.driver_id && order.pharmacy_confirmed_at);
  }

  if (!authorized) return NextResponse.json({ error: 'You are not authorized to access this order.' }, { status: 403 });
  return NextResponse.json({ order });
}
