import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { hydrateOrder } from '@/lib/ordersHelper';

export async function GET(request) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const users = db.prepare('SELECT id, name, email, role, phone, address, is_active, created_at FROM users ORDER BY id DESC').all();
  const pharmacies = db.prepare(`
    SELECT p.*, u.name AS owner_name, u.email AS owner_email
    FROM pharmacies p JOIN users u ON p.owner_id = u.id ORDER BY p.id DESC
  `).all();
  const drivers = db.prepare(`
    SELECT d.*, u.name, u.email, u.phone, u.is_active
    FROM drivers d JOIN users u ON d.user_id = u.id ORDER BY d.id DESC
  `).all();
  const medicines = db.prepare(`
    SELECT m.*, p.store_name AS pharmacy_name
    FROM medicines m JOIN pharmacies p ON m.pharmacy_id = p.id ORDER BY m.id DESC
  `).all();
  const orderIds = db.prepare('SELECT id FROM orders ORDER BY id DESC LIMIT 100').all();
  const orders = orderIds.map((r) => hydrateOrder(r.id));
  const tickets = db.prepare('SELECT * FROM support_tickets ORDER BY id DESC').all();
  const smsLogs = db.prepare(`
    SELECT id, user_id, recipient_phone, subject, trigger_type, status, created_at
    FROM sms_logs ORDER BY id DESC LIMIT 50
  `).all();

  const totalRevenue = orders.filter((o) => o.status !== 'Cancelled').reduce((acc, o) => acc + o.total_amount, 0);

  return NextResponse.json({
    stats: {
      totalUsers: users.length,
      patientsCount: users.filter((u) => u.role === 'patient').length,
      pharmaciesCount: pharmacies.length,
      verifiedPharmacies: pharmacies.filter((p) => p.is_verified).length,
      driversCount: drivers.length,
      medicinesCount: medicines.length,
      ordersCount: orders.length,
      deliveredCount: orders.filter((o) => o.status === 'Delivered').length,
      openTickets: tickets.filter((t) => t.status !== 'resolved').length,
      totalRevenue: Number(totalRevenue.toFixed(2)),
      smsSubmitted: db.prepare("SELECT COUNT(*) AS count FROM sms_logs WHERE status = 'submitted'").get().count
    },
    users,
    pharmacies,
    drivers,
    medicines,
    orders,
    tickets,
    smsLogs
  });
}
