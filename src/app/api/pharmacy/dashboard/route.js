import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { hydrateOrder } from '@/lib/ordersHelper';

export async function GET(request) {
  const { user, error } = requireAuth(request, ['pharmacy']);
  if (error) return error;

  const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(user.id);
  if (!pharmacy) return NextResponse.json({ error: 'Pharmacy profile not found.' }, { status: 404 });

  const orderRows = db.prepare('SELECT id FROM orders WHERE pharmacy_id = ? ORDER BY id DESC').all(pharmacy.id);
  const orders = orderRows.map((r) => hydrateOrder(r.id));
  const inventory = db.prepare('SELECT * FROM medicines WHERE pharmacy_id = ? ORDER BY id DESC').all(pharmacy.id);
  const availableDrivers = db
    .prepare(`
      SELECT d.id, d.vehicle_type, d.vehicle_number, d.is_available, d.total_deliveries, u.name, u.phone
      FROM drivers d
      JOIN users u ON d.user_id = u.id
      WHERE d.is_verified = 1 AND u.is_active = 1
      ORDER BY d.is_available DESC, d.total_deliveries ASC
    `)
    .all();

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthStr = todayStr.slice(0, 7);
  const nonCancelled = orders.filter((o) => o.status !== 'Cancelled');
  const dailyOrders = nonCancelled.filter((o) => (o.created_at || '').startsWith(todayStr));
  const monthlyOrders = nonCancelled.filter((o) => (o.created_at || '').startsWith(monthStr));

  const dailyRevenue = dailyOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const monthlyRevenue = monthlyOrders.reduce((sum, o) => sum + o.total_amount, 0);
  const totalRevenue = nonCancelled.reduce((sum, o) => sum + o.total_amount, 0);

  const salesByDate = {};
  for (const o of nonCancelled) {
    const d = (o.created_at || '').slice(0, 10);
    if (!d) continue;
    if (!salesByDate[d]) salesByDate[d] = { date: d, orders: 0, revenue: 0 };
    salesByDate[d].orders += 1;
    salesByDate[d].revenue = Number((salesByDate[d].revenue + o.total_amount).toFixed(2));
  }

  return NextResponse.json({
    pharmacy,
    orders,
    inventory,
    availableDrivers,
    stats: {
      pendingOrders: orders.filter((o) => ['Order Placed', 'Pharmacy Notified'].includes(o.status)).length,
      activeOrders: orders.filter((o) => ['Order Accepted', 'Preparing Order', 'Driver Assigned', 'Picked Up', 'Out for Delivery'].includes(o.status)).length,
      dailyOrdersCount: dailyOrders.length,
      monthlyOrdersCount: monthlyOrders.length,
      dailyRevenue: Number(dailyRevenue.toFixed(2)),
      monthlyRevenue: Number(monthlyRevenue.toFixed(2)),
      totalRevenue: Number(totalRevenue.toFixed(2)),
      lowStockCount: inventory.filter((m) => m.stock <= 10).length
    },
    salesChart: Object.values(salesByDate).slice(-7)
  });
}
