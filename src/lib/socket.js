import { Server } from 'socket.io';
import { verifyToken } from './auth.js';
import db, { initSchema } from './db.js';

export function initSocket(httpServer) {
  initSchema();
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
      credentials: true
    }
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error('Authentication error'));
    try {
      socket.user = verifyToken(token);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const { id: userId, role } = socket.user;
    socket.join(`user:${userId}`);
    socket.join(`role:${role}`);

    if (role === 'pharmacy') {
      const pharmacy = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(userId);
      if (pharmacy) socket.join(`pharmacy:${pharmacy.id}`);
    }

    if (role === 'driver') {
      const driver = db.prepare('SELECT id FROM drivers WHERE user_id = ?').get(userId);
      if (driver) socket.join(`driver:${driver.id}`);
    }

    socket.on('join_order', (orderId) => {
      if (!orderId) return;
      const order = db.prepare('SELECT id, patient_id, pharmacy_id, driver_id FROM orders WHERE id = ?').get(orderId);
      if (!order) return;

      let allowed = role === 'admin' || order.patient_id === userId;
      if (!allowed && role === 'pharmacy') {
        const ph = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(userId);
        allowed = ph && ph.id === order.pharmacy_id;
      }
      if (!allowed && role === 'driver') {
        const dr = db.prepare('SELECT id FROM drivers WHERE user_id = ?').get(userId);
        allowed = dr && dr.id === order.driver_id;
      }
      if (allowed) socket.join(`order:${orderId}`);
    });

    socket.on('leave_order', (orderId) => {
      if (orderId) socket.leave(`order:${orderId}`);
    });

    socket.on('driver_location_update', ({ orderId, lat, lng }) => {
      if (role !== 'driver') return;
      const driver = db.prepare('SELECT id FROM drivers WHERE user_id = ?').get(userId);
      if (!driver) return;

      db.prepare('UPDATE drivers SET current_lat = ?, current_lng = ? WHERE id = ?').run(lat, lng, driver.id);
      if (orderId) {
        const order = db.prepare('SELECT id, driver_id FROM orders WHERE id = ?').get(orderId);
        if (order && order.driver_id === driver.id) {
          io.to(`order:${orderId}`).emit('driver:location', { orderId, lat, lng, updatedAt: new Date().toISOString() });
        }
      }
    });
  });

  globalThis.__vitalcareIO = io;
  return io;
}

export function getIO() {
  return globalThis.__vitalcareIO || null;
}

export function createNotification({ userId, title, message, type = 'info', relatedOrderId = null }) {
  const user = db.prepare('SELECT id, notification_consent FROM users WHERE id = ?').get(userId);
  if (!user) return null;

  const isWellness = ['health', 'water', 'medicine_reminder', 'nutrition', 'sleep', 'exercise'].includes(type);
  if (isWellness && !user.notification_consent) {
    return null;
  }

  const result = db
    .prepare(`
      INSERT INTO notifications (user_id, title, message, type, related_order_id)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(userId, title, message, type, relatedOrderId);

  const notification = db.prepare('SELECT * FROM notifications WHERE id = ?').get(result.lastInsertRowid);
  const io = getIO();
  if (io) {
    io.to(`user:${userId}`).emit('notification:new', notification);
  }
  return notification;
}

export function emitOrderUpdate(order, eventName = 'order:updated') {
  const io = getIO();
  if (!io || !order) return;

  io.to(`order:${order.id}`).emit(eventName, order);
  io.to(`user:${order.patient_id}`).emit(eventName, order);
  io.to(`pharmacy:${order.pharmacy_id}`).emit(eventName, order);
  io.to('role:admin').emit(eventName, order);

  if (order.driver_id && order.pharmacy_confirmed_at) {
    io.to(`driver:${order.driver_id}`).emit(eventName, order);
  }
}
