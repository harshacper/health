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
    return NextResponse.json({ error: 'Only the assigned pharmacy staff can verify this prescription.' }, { status: 403 });
  }

  const { decision, notes = '' } = await request.json();
  if (!['verified', 'rejected'].includes(decision)) {
    return NextResponse.json({ error: 'Decision must be "verified" or "rejected".' }, { status: 400 });
  }

  db.prepare(`
    UPDATE orders SET prescription_status = ?, prescription_notes = ?, updated_at = datetime('now') WHERE id = ?
  `).run(decision, notes || order.prescription_notes, order.id);

  if (decision === 'rejected') {
    db.prepare(`
      UPDATE orders
      SET status = 'Cancelled',
          cancellation_reason = ?,
          payment_status = CASE WHEN payment_status = 'paid' THEN 'refunded' ELSE payment_status END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(notes || 'Prescription could not be verified by pharmacist.', order.id);
    addOrderHistory(order.id, 'Cancelled', `Prescription rejected: ${notes || 'Invalid prescription'}`, 'pharmacy');
  } else {
    addOrderHistory(order.id, order.status, 'Pharmacist verified prescription.', 'pharmacy');
  }

  const updated = hydrateOrder(order.id);
  createNotification({
    userId: order.patient_id,
    title: decision === 'verified' ? `Prescription Verified (${order.order_number})` : `Prescription Rejected (${order.order_number})`,
    message:
      decision === 'verified'
        ? 'Your prescription has been verified by the pharmacist.'
        : `Order cancelled: ${notes || 'Prescription could not be verified.'}`,
    type: decision === 'verified' ? 'order_status' : 'order_cancelled',
    relatedOrderId: order.id
  });

  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
