import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(_request, { params }) {
  const medicine = db
    .prepare(`
      SELECT m.*, p.store_name AS pharmacy_name, p.address AS pharmacy_address,
             p.city AS pharmacy_city, p.phone AS pharmacy_phone,
             p.is_verified AS pharmacy_verified, p.is_open AS pharmacy_open
      FROM medicines m
      JOIN pharmacies p ON m.pharmacy_id = p.id
      WHERE m.id = ?
    `)
    .get(params.id);

  if (!medicine) return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });
  return NextResponse.json({ medicine });
}

export async function PUT(request, { params }) {
  const { user, error } = requireAuth(request, ['pharmacy', 'admin']);
  if (error) return error;

  const medicine = db.prepare('SELECT * FROM medicines WHERE id = ?').get(params.id);
  if (!medicine) return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });

  if (user.role === 'pharmacy') {
    const pharmacy = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(user.id);
    if (!pharmacy || pharmacy.id !== medicine.pharmacy_id) {
      return NextResponse.json({ error: 'You can only update your own pharmacy inventory.' }, { status: 403 });
    }
  }

  const body = await request.json();
  db.prepare(`
    UPDATE medicines SET
      name = ?, generic_name = ?, category = ?, description = ?, dosage_info = ?,
      manufacturer = ?, price = ?, discount_percent = ?, stock = ?,
      requires_prescription = ?, is_restricted = ?, image_url = ?
    WHERE id = ?
  `).run(
    body.name ?? medicine.name,
    body.generic_name ?? medicine.generic_name,
    body.category ?? medicine.category,
    body.description ?? medicine.description,
    body.dosage_info ?? medicine.dosage_info,
    body.manufacturer ?? medicine.manufacturer,
    body.price !== undefined ? Number(body.price) : medicine.price,
    body.discount_percent !== undefined ? Number(body.discount_percent) : medicine.discount_percent,
    body.stock !== undefined ? Number(body.stock) : medicine.stock,
    body.requires_prescription !== undefined ? (body.requires_prescription ? 1 : 0) : medicine.requires_prescription,
    body.is_restricted !== undefined ? (body.is_restricted ? 1 : 0) : medicine.is_restricted,
    body.image_url ?? medicine.image_url,
    medicine.id
  );

  const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(medicine.id);
  return NextResponse.json({ medicine: updated, message: 'Medicine updated successfully.' });
}

export async function DELETE(request, { params }) {
  const { user, error } = requireAuth(request, ['pharmacy', 'admin']);
  if (error) return error;

  const medicine = db.prepare('SELECT * FROM medicines WHERE id = ?').get(params.id);
  if (!medicine) return NextResponse.json({ error: 'Medicine not found.' }, { status: 404 });

  if (user.role === 'pharmacy') {
    const pharmacy = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(user.id);
    if (!pharmacy || pharmacy.id !== medicine.pharmacy_id) {
      return NextResponse.json({ error: 'You can only delete medicines in your inventory.' }, { status: 403 });
    }
  }

  db.prepare('DELETE FROM medicines WHERE id = ?').run(medicine.id);
  return NextResponse.json({ message: 'Medicine removed.' });
}
