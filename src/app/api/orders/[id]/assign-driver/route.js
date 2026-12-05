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
    return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
  }
  if (!order.pharmacy_confirmed_at || !['Order Accepted', 'Preparing Order'].includes(order.status)) {
    return NextResponse.json({ error: 'Confirm order availability before assigning a delivery driver.' }, { status: 400 });
  }

  const body = await request.json().catch(() => ({}));
  let driver;
  if (body.driver_id) {
    driver = db.prepare(`
      SELECT d.*, u.name, u.phone FROM drivers d JOIN users u ON d.user_id = u.id
      WHERE d.id = ? AND d.is_verified = 1
    `).get(body.driver_id);
  } else {
    driver = db.prepare(`
      SELECT d.*, u.name, u.phone FROM drivers d JOIN users u ON d.user_id = u.id
      WHERE d.is_available = 1 AND d.is_verified = 1
      ORDER BY d.total_deliveries ASC LIMIT 1
    `).get();
  }

  if (!driver) return NextResponse.json({ error: 'No verified delivery driver available.' }, { status: 404 });

  db.prepare(`
    UPDATE orders SET driver_id = ?, status = 'Driver Assigned', driver_assigned_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(driver.id, order.id);

  addOrderHistory(
    order.id,
    'Driver Assigned',
    `Driver ${driver.name} (${driver.vehicle_type} ${driver.vehicle_number}) assigned for pickup.`,
    'pharmacy'
  );

  const updated = hydrateOrder(order.id);
  createNotification({
    userId: driver.user_id,
    title: `New Delivery Assigned: ${order.order_number}`,
    message: `Pickup: ${pharmacy.store_name} (${pharmacy.address}) → Drop: ${order.delivery_address}`,
    type: 'driver_assigned',
    relatedOrderId: order.id
  });
  createNotification({
    userId: order.patient_id,
    title: `Driver Assigned (${order.order_number})`,
    message: `${driver.name} has been assigned to pick up and deliver your order.`,
    type: 'order_status',
    relatedOrderId: order.id
  });

  emitOrderUpdate(updated);
  return NextResponse.json({ order: updated });
}
