import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

export async function POST(request, { params }) {
  const { user, error } = requireAuth(request, ['patient', 'admin']);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  if (user.role === 'patient' && order.patient_id !== user.id) {
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  }
  if (['Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled'].includes(order.status)) {
    return NextResponse.json({ error: `Cannot cancel order in "${order.status}" status.` }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  const reason = body.reason || 'Cancelled by user';

  if (order.pharmacy_confirmed_at) {
    for (const item of order.items) {
      db.prepare('UPDATE medicines SET stock = stock + ? WHERE id = ?').run(item.quantity, item.medicine_id);
    }
  }

  db.prepare(`
    UPDATE orders
    SET status = 'Cancelled',
        cancellation_reason = ?,
        payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
        updated_at = datetime('now')
    WHERE id = ?
  `).run(reason, order.id);

  addOrderHistory(order.id, 'Cancelled', reason, user.role);
  const updated = hydrateOrder(order.id);

  createNotification({
    userId: order.pharmacy_owner_id,
    title: `Order ${order.order_number} Cancelled`,
    message: `Reason: ${reason}`,
    type: 'order_cancelled',
    relatedOrderId: order.id
  });
  if (order.driver_user_id && order.pharmacy_confirmed_at) {
    createNotification({
      userId: order.driver_user_id,
      title: `Delivery ${order.order_number} Cancelled`,
      message: `Order was cancelled (${reason}).`,
      type: 'order_cancelled',
      relatedOrderId: order.id
    });
  }

  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated, message: 'Order cancelled.' });
}
