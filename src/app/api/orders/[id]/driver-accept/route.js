import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

export async function POST(request, { params }) {
  const { user, error } = requireAuth(request, ['driver']);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(user.id);
  if (!driver || driver.id !== order.driver_id) {
    return NextResponse.json({ error: 'This delivery is not assigned to you.' }, { status: 403 });
  }

  db.prepare("UPDATE orders SET driver_accepted_at = datetime('now'), updated_at = datetime('now') WHERE id = ?").run(order.id);
  addOrderHistory(order.id, order.status, `Driver ${user.name} accepted the delivery assignment.`, 'driver');

  const updated = hydrateOrder(order.id);
  createNotification({
    userId: order.pharmacy_owner_id,
    title: `Driver Accepted ${order.order_number}`,
    message: `${user.name} is heading to your store for pickup.`,
    type: 'order_status',
    relatedOrderId: order.id
  });
  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
