import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { hydrateOrder } from '@/lib/ordersHelper';

export async function GET(request) {
  const { user, error } = requireAuth(request, ['driver']);
  if (error) return error;

  const driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(user.id);
  if (!driver) return NextResponse.json({ error: 'Driver profile not found.' }, { status: 404 });

  const orderRows = db
    .prepare('SELECT id FROM orders WHERE driver_id = ? AND pharmacy_confirmed_at IS NOT NULL ORDER BY id DESC')
    .all(driver.id);

  const deliveries = orderRows.map((r) => hydrateOrder(r.id));
  const activeDeliveries = deliveries.filter((o) => ['Driver Assigned', 'Picked Up', 'Out for Delivery'].includes(o.status));
  const completedDeliveries = deliveries.filter((o) => o.status === 'Delivered');

  return NextResponse.json({
    driver,
    activeDeliveries,
    completedDeliveries,
    stats: {
      totalDeliveries: driver.total_deliveries,
      totalEarnings: Number((driver.total_earnings || 0).toFixed(2)),
      activeCount: activeDeliveries.length,
      completedCount: completedDeliveries.length
    }
  });
}
