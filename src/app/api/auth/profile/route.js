import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { isSupabaseConfigured, requireAuth } from '@/lib/auth';
import { normalizePhone } from '@/lib/smsAgent';
import { createClient } from '@/utils/supabase/server';

export async function PUT(request) {
  try {
    const { user, error } = requireAuth(request);
    if (error) return error;

    const body = await request.json();
    const current = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);

    const nextValues = {
      name: body.name ?? current.name,
      phone: body.phone !== undefined ? normalizePhone(body.phone) : current.phone,
      address: body.address ?? current.address,
      age: body.age !== undefined && body.age !== '' ? Number(body.age) : current.age,
      height_cm: body.height_cm !== undefined && body.height_cm !== '' ? Number(body.height_cm) : current.height_cm,
      weight_kg: body.weight_kg !== undefined && body.weight_kg !== '' ? Number(body.weight_kg) : current.weight_kg,
      blood_group: body.blood_group ?? current.blood_group,
      dietary_preference: body.dietary_preference ?? current.dietary_preference,
      allergies: body.allergies ?? current.allergies,
      health_preferences: body.health_preferences ?? current.health_preferences,
      emergency_contact_name: body.emergency_contact_name ?? current.emergency_contact_name,
      emergency_contact_phone: body.emergency_contact_phone ?? current.emergency_contact_phone,
      emergency_contact_relation: body.emergency_contact_relation ?? current.emergency_contact_relation,
      notification_consent:
        body.notification_consent !== undefined ? (body.notification_consent ? 1 : 0) : current.notification_consent
    };

    db.prepare(`
      UPDATE users SET
        name = ?, phone = ?, address = ?, age = ?, height_cm = ?, weight_kg = ?,
        blood_group = ?, dietary_preference = ?, allergies = ?, health_preferences = ?,
        emergency_contact_name = ?, emergency_contact_phone = ?,
        emergency_contact_relation = ?, notification_consent = ?
      WHERE id = ?
    `).run(
      nextValues.name,
      nextValues.phone,
      nextValues.address,
      nextValues.age,
      nextValues.height_cm,
      nextValues.weight_kg,
      nextValues.blood_group,
      nextValues.dietary_preference,
      nextValues.allergies,
      nextValues.health_preferences,
      nextValues.emergency_contact_name,
      nextValues.emergency_contact_phone,
      nextValues.emergency_contact_relation,
      nextValues.notification_consent,
      user.id
    );

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      const { data: authUser } = await supabase.auth.getUser();
      if (authUser?.user) {
        await supabase
          .from('profiles')
          .update({
            ...nextValues,
            notification_consent: Boolean(nextValues.notification_consent)
          })
          .eq('id', authUser.user.id);
      }
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    const { password_hash, ...safe } = updated;
    return NextResponse.json({ user: safe, message: 'Profile updated successfully' });
  } catch (err) {
    console.error('Profile update error:', err);
    return NextResponse.json({ error: 'Failed to update profile.' }, { status: 500 });
  }
}
