import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PATCH(request) {
  const { user, error } = requireAuth(request, ['pharmacy']);
  if (error) return error;

  const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(user.id);
  if (!pharmacy) return NextResponse.json({ error: 'Pharmacy not found.' }, { status: 404 });

  const nextOpen = pharmacy.is_open ? 0 : 1;
  db.prepare('UPDATE pharmacies SET is_open = ? WHERE id = ?').run(nextOpen, pharmacy.id);
  const updated = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(pharmacy.id);
  return NextResponse.json({ pharmacy: updated });
}
