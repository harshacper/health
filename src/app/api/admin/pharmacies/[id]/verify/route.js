import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { createNotification } from '@/lib/socket';

export async function PATCH(request, { params }) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const pharmacy = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(params.id);
  if (!pharmacy) return NextResponse.json({ error: 'Pharmacy not found.' }, { status: 404 });

  const body = await request.json().catch(() => ({}));
  const nextVerified = body.is_verified !== undefined ? (body.is_verified ? 1 : 0) : pharmacy.is_verified ? 0 : 1;
  db.prepare('UPDATE pharmacies SET is_verified = ? WHERE id = ?').run(nextVerified, pharmacy.id);

  createNotification({
    userId: pharmacy.owner_id,
    title: nextVerified ? 'Pharmacy Account Verified!' : 'Pharmacy Verification Revoked',
    message: nextVerified
      ? `${pharmacy.store_name} is now verified and can receive live medicine orders.`
      : `${pharmacy.store_name} verification was paused by an administrator.`,
    type: 'info'
  });

  const updated = db.prepare('SELECT * FROM pharmacies WHERE id = ?').get(pharmacy.id);
  return NextResponse.json({ pharmacy: updated });
}
