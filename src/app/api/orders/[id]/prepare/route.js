import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

export async function PATCH(request, { params }) {
  const { user, error } = requireAuth(request, ['pharmacy']);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(user.id);
  if (!pharmacy || pharmacy.id !== order.pharmacy_id) {
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  }
  if (order.status !== 'Order Accepted') {
    return NextResponse.json({ error: 'Order must be in "Order Accepted" status first.' }, { status: 400 });
  }

  db.prepare("UPDATE orders SET status = 'Preparing Order', updated_at = datetime('now') WHERE id = ?").run(order.id);
  addOrderHistory(order.id, 'Preparing Order', 'Pharmacy is packing your medicines safely.', 'pharmacy');

  const updated = hydrateOrder(order.id);
  createNotification({
    userId: order.patient_id,
    title: `Preparing Order ${order.order_number}`,
    message: `${pharmacy.store_name} is packing your medicines.`,
    type: 'order_status',
    relatedOrderId: order.id
  });
  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
