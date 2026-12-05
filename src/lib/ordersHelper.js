import db from './db.js';

export function hydrateOrder(orderId) {
  const order = db.prepare(`
    SELECT o.*,
           u.name AS patient_name, u.phone AS patient_phone,
           p.store_name AS pharmacy_name, p.address AS pharmacy_address,
           p.city AS pharmacy_city, p.phone AS pharmacy_phone,
           p.latitude AS pharmacy_lat, p.longitude AS pharmacy_lng,
           p.owner_id AS pharmacy_owner_id,
           d.user_id AS driver_user_id, d.vehicle_type AS driver_vehicle_type,
           d.vehicle_number AS driver_vehicle_number, d.current_lat AS driver_lat,
           d.current_lng AS driver_lng,
           du.name AS driver_name, du.phone AS driver_phone
    FROM orders o
    JOIN users u ON o.patient_id = u.id
    JOIN pharmacies p ON o.pharmacy_id = p.id
    LEFT JOIN drivers d ON o.driver_id = d.id
    LEFT JOIN users du ON d.user_id = du.id
    WHERE o.id = ?
  `).get(orderId);

  if (!order) return null;

  order.items = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId);
  order.history = db
    .prepare('SELECT * FROM order_status_history WHERE order_id = ? ORDER BY id ASC')
    .all(orderId);

  return order;
}

export function addOrderHistory(orderId, status, note, role = 'system') {
  db.prepare(`
    INSERT INTO order_status_history (order_id, status, note, updated_by_role)
    VALUES (?, ?, ?, ?)
  `).run(orderId, status, note, role);
}
