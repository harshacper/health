import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

export async function POST(request, { params }) {
  const { user, error } = requireAuth(request, ['pharmacy']);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(user.id);
  if (!pharmacy || pharmacy.id !== order.pharmacy_id) {
    return NextResponse.json({ error: 'Access denied for this pharmacy.' }, { status: 403 });
  }

  const { action, reason = '' } = await request.json();
  if (!['accept', 'reject'].includes(action)) {
    return NextResponse.json({ error: 'Action must be "accept" or "reject".' }, { status: 400 });
  }
  if (!['Order Placed', 'Pharmacy Notified'].includes(order.status)) {
    return NextResponse.json({ error: `Order is already in "${order.status}" state.` }, { status: 400 });
  }

  if (action === 'reject') {
    db.prepare(`
      UPDATE orders
      SET status = 'Cancelled',
          cancellation_reason = ?,
          payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(reason || 'Rejected by pharmacy (item unavailable)', order.id);

    addOrderHistory(order.id, 'Cancelled', reason || 'Order rejected by pharmacy.', 'pharmacy');
    const updated = hydrateOrder(order.id);
    createNotification({
      userId: order.patient_id,
      title: `Order ${order.order_number} Declined`,
      message: reason || 'The pharmacy could not fulfill this order. Any online payment has been refunded.',
      type: 'order_cancelled',
      relatedOrderId: order.id
    });
    emitOrderUpdate(updated);
    return NextResponse.json({ order: updated });
  }

  if (order.requires_prescription && order.prescription_status !== 'verified') {
    return NextResponse.json({ error: 'Please verify the uploaded prescription before accepting this order.' }, { status: 400 });
  }

  for (const item of order.items) {
    const med = db.prepare('SELECT stock FROM medicines WHERE id = ?').get(item.medicine_id);
    if (!med || med.stock < item.quantity) {
      return NextResponse.json({ error: `Insufficient stock for ${item.medicine_name}.` }, { status: 400 });
    }
  }
  for (const item of order.items) {
    db.prepare('UPDATE medicines SET stock = stock - ? WHERE id = ?').run(item.quantity, item.medicine_id);
  }

  db.prepare(`
    UPDATE orders SET status = 'Order Accepted', pharmacy_confirmed_at = datetime('now'), updated_at = datetime('now') WHERE id = ?
  `).run(order.id);
  addOrderHistory(order.id, 'Order Accepted', `${pharmacy.store_name} confirmed medicine availability and accepted the order.`, 'pharmacy');

  const updated = hydrateOrder(order.id);
  createNotification({
    userId: order.patient_id,
    title: `Order ${order.order_number} Accepted`,
    message: `${pharmacy.store_name} confirmed medicine availability and is preparing your order.`,
    type: 'order_status',
    relatedOrderId: order.id
  });
  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
