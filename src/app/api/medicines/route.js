import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const rx = searchParams.get('rx') || '';
  const pharmacyId = searchParams.get('pharmacyId') || '';
  const sort = searchParams.get('sort') || 'name';

  let query = `
    SELECT m.*, p.store_name AS pharmacy_name, p.city AS pharmacy_city, p.is_verified AS pharmacy_verified, p.is_open AS pharmacy_open
    FROM medicines m
    JOIN pharmacies p ON m.pharmacy_id = p.id
    WHERE 1=1
  `;
  const params = [];

  if (search.trim()) {
    query += ' AND (LOWER(m.name) LIKE ? OR LOWER(m.generic_name) LIKE ? OR LOWER(m.description) LIKE ?)';
    const term = `%${search.trim().toLowerCase()}%`;
    params.push(term, term, term);
  }
  if (category && category !== 'All') {
    query += ' AND m.category = ?';
    params.push(category);
  }
  if (rx === 'otc') {
    query += ' AND m.requires_prescription = 0 AND m.is_restricted = 0';
  } else if (rx === 'rx') {
    query += ' AND m.requires_prescription = 1';
  }
  if (pharmacyId) {
    query += ' AND m.pharmacy_id = ?';
    params.push(Number(pharmacyId));
  }

  if (sort === 'price_asc') query += ' ORDER BY m.price * (1 - m.discount_percent / 100.0) ASC';
  else if (sort === 'price_desc') query += ' ORDER BY m.price * (1 - m.discount_percent / 100.0) DESC';
  else if (sort === 'discount') query += ' ORDER BY m.discount_percent DESC';
  else query += ' ORDER BY m.id ASC';

  const medicines = db.prepare(query).all(...params);
  const categories = db.prepare('SELECT DISTINCT category FROM medicines ORDER BY category ASC').all().map((r) => r.category);

  return NextResponse.json({ medicines, categories });
}

export async function POST(request) {
  const { user, error } = requireAuth(request, ['pharmacy', 'admin']);
  if (error) return error;

  try {
    const body = await request.json();
    const {
      name,
      generic_name = '',
      category,
      description,
      dosage_info = '',
      manufacturer = '',
      price,
      discount_percent = 0,
      stock = 0,
      requires_prescription = false,
      is_restricted = false,
      image_url = '',
      pharmacy_id
    } = body;

    if (!name || !category || !description || price === undefined) {
      return NextResponse.json({ error: 'Name, category, description, and price are required.' }, { status: 400 });
    }

    let targetPharmacyId = pharmacy_id;
    if (user.role === 'pharmacy') {
      const pharmacy = db.prepare('SELECT id FROM pharmacies WHERE owner_id = ?').get(user.id);
      if (!pharmacy) return NextResponse.json({ error: 'Pharmacy profile not found.' }, { status: 404 });
      targetPharmacyId = pharmacy.id;
    } else if (!targetPharmacyId) {
      targetPharmacyId = db.prepare('SELECT id FROM pharmacies ORDER BY id ASC LIMIT 1').get()?.id;
    }

    const result = db
      .prepare(`
        INSERT INTO medicines (
          pharmacy_id, name, generic_name, category, description, dosage_info,
          manufacturer, price, discount_percent, stock, requires_prescription, is_restricted, image_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        targetPharmacyId,
        name.trim(),
        generic_name,
        category,
        description,
        dosage_info,
        manufacturer,
        Number(price),
        Number(discount_percent || 0),
        Number(stock || 0),
        requires_prescription ? 1 : 0,
        is_restricted ? 1 : 0,
        image_url
      );

    const medicine = db.prepare('SELECT * FROM medicines WHERE id = ?').get(result.lastInsertRowid);
    return NextResponse.json({ medicine, message: 'Medicine added successfully.' }, { status: 201 });
  } catch (err) {
    console.error('Add medicine error:', err);
    return NextResponse.json({ error: 'Failed to add medicine.' }, { status: 500 });
  }
}
