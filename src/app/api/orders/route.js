import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { addOrderHistory, hydrateOrder } from '@/lib/ordersHelper';
import { createNotification, emitOrderUpdate } from '@/lib/socket';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

export async function POST(request) {
  const { user, error } = requireAuth(request, ['patient']);
  if (error) return error;

  try {
    const formData = await request.formData();
    const rawItems = formData.get('items');
    const items = typeof rawItems === 'string' ? JSON.parse(rawItems) : [];

    const delivery_address = String(formData.get('delivery_address') || '');
    const delivery_lat = Number(formData.get('delivery_lat') || 12.968);
    const delivery_lng = Number(formData.get('delivery_lng') || 77.602);
    const payment_method = String(formData.get('payment_method') || 'online');
    const payment_reference = String(formData.get('payment_reference') || '');
    const doctor_authorization_code = String(formData.get('doctor_authorization_code') || '');
    const prescription_notes = String(formData.get('prescription_notes') || '');
    const prescriptionFileObj = formData.get('prescription');

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'Order must include at least one medicine.' }, { status: 400 });
    }
    if (!delivery_address.trim()) {
      return NextResponse.json({ error: 'Delivery address is required.' }, { status: 400 });
    }
    if (!['online', 'cod'].includes(payment_method)) {
      return NextResponse.json({ error: 'Invalid payment method.' }, { status: 400 });
    }

    const resolvedItems = [];
    let pharmacyId = null;
    let requiresRx = false;
    let hasRestricted = false;
    let subtotal = 0;
    let discountTotal = 0;

    for (const item of items) {
      const qty = Math.max(1, Number(item.quantity || 1));
      const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(item.medicine_id);
      if (!med) return NextResponse.json({ error: `Medicine ID ${item.medicine_id} not found.` }, { status: 404 });
      if (med.stock < qty) {
        return NextResponse.json({ error: `Insufficient stock for ${med.name}. Available: ${med.stock}.` }, { status: 400 });
      }
      if (pharmacyId === null) pharmacyId = med.pharmacy_id;
      else if (pharmacyId !== med.pharmacy_id) {
        return NextResponse.json({ error: 'All items in a single order must be from the same pharmacy.' }, { status: 400 });
      }

      if (med.requires_prescription) requiresRx = true;
      if (med.is_restricted) hasRestricted = true;

      const lineOriginal = med.price * qty;
      const lineDiscount = lineOriginal * ((med.discount_percent || 0) / 100);
      subtotal += lineOriginal;
      discountTotal += lineDiscount;

      resolvedItems.push({
        medicine_id: med.id,
        medicine_name: med.name,
        quantity: qty,
        unit_price: med.price,
        discount_percent: med.discount_percent || 0,
        requires_prescription: med.requires_prescription
      });
    }

    const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(pharmacyId);
    if (!pharmacy || !pharmacy.is_verified) {
      return NextResponse.json({ error: 'Selected pharmacy is not verified for orders.' }, { status: 400 });
    }
    if (!pharmacy.is_open) {
      return NextResponse.json({ error: `${pharmacy.store_name} is currently closed.` }, { status: 400 });
    }

    const hasFile = prescriptionFileObj && typeof prescriptionFileObj === 'object' && prescriptionFileObj.size > 0;

    if (hasRestricted && (!hasFile || !doctor_authorization_code.trim())) {
      return NextResponse.json(
        {
          error:
            'Restricted medicines require both a valid uploaded prescription and a medical authorization code.'
        },
        { status: 403 }
      );
    }

    if (requiresRx && !hasFile) {
      return NextResponse.json(
        { error: 'One or more medicines in your cart require a valid prescription upload (PDF, PNG, or JPG).' },
        { status: 400 }
      );
    }

    let prescriptionFilePath = '';
    if (hasFile) {
      if (prescriptionFileObj.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: 'Prescription file size must be 5MB or less.' }, { status: 400 });
      }
      const ext = path.extname(prescriptionFileObj.name || '.png').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          { error: 'Invalid prescription file format. Allowed: PDF, PNG, JPG, JPEG, WEBP.' },
          { status: 400 }
        );
      }
      const dir = path.resolve(process.cwd(), 'uploads/prescriptions');
      fs.mkdirSync(dir, { recursive: true });
      const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      const buf = Buffer.from(await prescriptionFileObj.arrayBuffer());
      fs.writeFileSync(path.join(dir, filename), buf);
      prescriptionFilePath = `/api/uploads/prescriptions/${filename}`;
    }

    const deliveryFee = subtotal - discountTotal >= 40 ? 0 : 3.5;
    const totalAmount = Number((subtotal - discountTotal + deliveryFee).toFixed(2));
    const orderNumber = `VC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const prescriptionStatus = requiresRx ? 'pending_verification' : 'not_required';
    const paymentStatus = payment_method === 'online' ? 'paid' : 'pending';
    const finalPaymentRef =
      payment_method === 'online'
        ? payment_reference || `PAY-${Date.now().toString(36).toUpperCase()}`
        : 'COD-ON-DELIVERY';

    const insertResult = db
      .prepare(`
        INSERT INTO orders (
          order_number, patient_id, pharmacy_id, status,
          subtotal, discount_total, delivery_fee, total_amount,
          payment_method, payment_status, payment_reference,
          delivery_address, delivery_lat, delivery_lng,
          requires_prescription, prescription_file, prescription_status, prescription_notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        orderNumber,
        user.id,
        pharmacyId,
        'Pharmacy Notified',
        Number(subtotal.toFixed(2)),
        Number(discountTotal.toFixed(2)),
        deliveryFee,
        totalAmount,
        payment_method,
        paymentStatus,
        finalPaymentRef,
        delivery_address.trim(),
        delivery_lat,
        delivery_lng,
        requiresRx ? 1 : 0,
        prescriptionFilePath,
        prescriptionStatus,
        [prescription_notes, doctor_authorization_code ? `Auth Code: ${doctor_authorization_code}` : '']
          .filter(Boolean)
          .join(' | ')
      );

    const orderId = Number(insertResult.lastInsertRowid);
    const insertItem = db.prepare(`
      INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of resolvedItems) {
      insertItem.run(
        orderId,
        item.medicine_id,
        item.medicine_name,
        item.quantity,
        item.unit_price,
        item.discount_percent,
        item.requires_prescription
      );
    }

    addOrderHistory(orderId, 'Order Placed', `Order ${orderNumber} placed by customer.`, 'patient');
    addOrderHistory(
      orderId,
      'Pharmacy Notified',
      `Instant alert sent to ${pharmacy.store_name}. Awaiting pharmacy confirmation.`,
      'system'
    );

    const fullOrder = hydrateOrder(orderId);

    createNotification({
      userId: pharmacy.owner_id,
      title: `New Medicine Order ${orderNumber}`,
      message: `${fullOrder.items.length} item(s) • Total ₹${totalAmount.toFixed(2)}${
        requiresRx ? ' • Prescription Verification Required' : ''
      }`,
      type: 'order_new',
      relatedOrderId: orderId
    });

    createNotification({
      userId: user.id,
      title: `Order ${orderNumber} Placed`,
      message: `Your order has been sent to ${pharmacy.store_name} for confirmation.`,
      type: 'order_status',
      relatedOrderId: orderId
    });

    emitOrderUpdate(fullOrder, 'order:new');

    return NextResponse.json({ order: fullOrder, message: 'Order placed and pharmacy notified!' }, { status: 201 });
  } catch (err) {
    console.error('Place order error:', err);
    return NextResponse.json({ error: err.message || 'Failed to place order.' }, { status: 500 });
  }
}
