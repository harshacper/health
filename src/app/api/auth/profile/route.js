import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';

export async function PUT(request) {
  try {
    const { user, error } = requireAuth(request);
    if (error) return error;

    const body = await request.json();
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);

    db.prepare(`
      UPDATE users SET
        name = ?, phone = ?, address = ?, age = ?, height_cm = ?, weight_kg = ?,
        blood_group = ?, dietary_preference = ?, allergies = ?, health_preferences = ?,
        emergency_contact_name = ?, emergency_contact_phone = ?,
        emergency_contact_relation = ?, notification_consent = ?
      WHERE id = ?
    `).run(
      body.name ?? current.name,
      body.phone ?? current.phone,
      body.address ?? current.address,
      body.age !== undefined && body.age !== '' ? Number(body.age) : current.age,
      body.height_cm !== undefined && body.height_cm !== '' ? Number(body.height_cm) : current.height_cm,
      body.weight_kg !== undefined && body.weight_kg !== '' ? Number(body.weight_kg) : current.weight_kg,
      body.blood_group ?? current.blood_group,
      body.dietary_preference ?? current.dietary_preference,
      body.allergies ?? current.allergies,
      body.health_preferences ?? current.health_preferences,
      body.emergency_contact_name ?? current.emergency_contact_name,
      body.emergency_contact_phone ?? current.emergency_contact_phone,
      body.emergency_contact_relation ?? current.emergency_contact_relation,
      body.notification_consent !== undefined ? (body.notification_consent ? 1 : 0) : current.notification_consent,
      user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    const { password_hash, ...safe } = updated;
    return NextResponse.json({ user: safe, message: 'Profile updated successfully' });
  } catch (err) {
    console.error('Profile update error:', err);
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }
}
