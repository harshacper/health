import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

export async function PATCH(request, { params }) {
  const { user, error } = requireAuth(request, ['driver']);
  if (error) return error;

  const order = hydrateOrder(params.id);
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(user.id);
  if (!driver || driver.id !== order.driver_id) {
    return NextResponse.json({ error: 'This delivery is not assigned to you.' }, { status: 403 });
  }

  const { status } = await request.json();
  const allowedTransitions = {
    'Driver Assigned': ['Picked Up'],
    'Picked Up': ['Out for Delivery'],
    'Out for Delivery': ['Delivered']
  };
  const validNext = allowedTransitions[order.status] || [];
  if (!validNext.includes(status)) {
    return NextResponse.json(
      { error: `Cannot transition from "${order.status}" to "${status}". Expected: ${validNext.join(', ') || 'none'}.` },
      { status: 400 }
    );
  }

  if (status === 'Picked Up') {
    db.prepare(`
      UPDATE orders SET status = 'Picked Up', picked_up_at = datetime('now'),
      driver_accepted_at = COALESCE(driver_accepted_at, datetime('now')), updated_at = datetime('now') WHERE id = ?
    `).run(order.id);
    addOrderHistory(order.id, 'Picked Up', `Medicines picked up from ${order.pharmacy_name}.`, 'driver');
    createNotification({
      userId: order.patient_id,
      title: `Order Picked Up (${order.order_number})`,
      message: `${user.name} has picked up your medicines from ${order.pharmacy_name}.`,
      type: 'order_pickup',
      relatedOrderId: order.id
    });
    createNotification({
      userId: order.pharmacy_owner_id,
      title: `Order ${order.order_number} Picked Up`,
      message: `Driver ${user.name} confirmed pickup.`,
      type: 'order_pickup',
      relatedOrderId: order.id
    });
  } else if (status === 'Out for Delivery') {
    db.prepare("UPDATE orders SET status = 'Out for Delivery', updated_at = datetime('now') WHERE id = ?").run(order.id);
    addOrderHistory(order.id, 'Out for Delivery', `Driver ${user.name} is en route to your delivery address.`, 'driver');
    createNotification({
      userId: order.patient_id,
      title: `Out for Delivery (${order.order_number})`,
      message: 'Your medicines are on the way! Track live progress in Order Tracking.',
      type: 'order_status',
      relatedOrderId: order.id
    });
  } else if (status === 'Delivered') {
    db.prepare(`
      UPDATE orders
      SET status = 'Delivered',
          delivered_at = datetime('now'),
          payment_status = CASE WHEN payment_method = 'cod' THEN 'paid' ELSE payment_status END,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(order.id);

    db.prepare(`
      UPDATE drivers SET total_deliveries = total_deliveries + 1, total_earnings = ROUND(total_earnings + ?, 2) WHERE id = ?
    `).run(order.driver_earning || 4.5, driver.id);

    addOrderHistory(order.id, 'Delivered', `Order delivered safely to ${order.delivery_address}.`, 'driver');
    createNotification({
      userId: order.patient_id,
      title: `Order Delivered (${order.order_number})`,
      message: 'Your medicine order has been delivered! Remember to follow your prescribed dosage.',
      type: 'order_delivered',
      relatedOrderId: order.id
    });
    createNotification({
      userId: order.pharmacy_owner_id,
      title: `Order ${order.order_number} Delivered`,
      message: `Delivered successfully by ${user.name}.`,
      type: 'order_delivered',
      relatedOrderId: order.id
    });
  }

  const updated = hydrateOrder(order.id);
  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
