import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import {
  ensureLocalUserFromSupabase,
  isSupabaseConfigured,
  sanitizeUser,
  signToken,
  syncSupabaseProfile
} from '@/lib/auth';
import { createNotification } from '@/lib/socket';
import { normalizePhone } from '@/lib/smsAgent';
import { createClient } from '@/utils/supabase/server';

export async function POST(request) {
  try {
    initSchema();
    const body = await request.json();
    const {
      name,
      email,
      password,
      role = 'patient',
      phone = '',
      address = '',
      age = null,
      height_cm = null,
      weight_kg = null,
      blood_group = '',
      dietary_preference = 'both',
      allergies = '',
      health_preferences = '',
      emergency_contact_name = '',
      emergency_contact_phone = '',
      emergency_contact_relation = '',
      notification_consent = true,
      store_name = '',
      license_number = '',
      city = 'Bengaluru',
      vehicle_type = 'Scooter',
      vehicle_number = ''
    } = body;

    if (!name || !email || !password) {
      return NextResponse.json({ error: 'Name, email, and password are required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 });
    }
    if (!['patient', 'pharmacy', 'driver'].includes(role)) {
      return NextResponse.json({ error: 'Invalid role selection for self-registration.' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = normalizePhone(phone);

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
    }

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      const metadata = {
        name: name.trim(),
        role,
        phone: normalizedPhone,
        address,
        age: age ? Number(age) : null,
        height_cm: height_cm ? Number(height_cm) : null,
        weight_kg: weight_kg ? Number(weight_kg) : null,
        blood_group,
        dietary_preference,
        allergies,
        health_preferences,
        emergency_contact_name,
        emergency_contact_phone,
        emergency_contact_relation,
        notification_consent: Boolean(notification_consent),
        store_name,
        license_number,
        city,
        vehicle_type,
        vehicle_number
      };

      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: { data: metadata }
      });

      if (authError) {
        const msg = authError.message || '';
        const isDuplicate = /already registered|already exists/i.test(msg);
        if (isDuplicate) {
          return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
        }
        const isRateLimit = authError.status === 429 || /rate limit|too many requests/i.test(msg);
        if (!isRateLimit) {
          return NextResponse.json({ error: msg }, { status: 400 });
        }
        console.warn('Supabase signup rate-limited; falling back to local VitalCare registration.');
      } else {
        if (authData?.user && Array.isArray(authData.user.identities) && authData.user.identities.length === 0) {
          return NextResponse.json(
            { error: 'An account with this email already exists.' },
            { status: 409 }
          );
        }

        if (authData?.session && authData?.user) {
          const profile = await syncSupabaseProfile(supabase, authData.user, metadata);
          const localUser = ensureLocalUserFromSupabase(authData.user, profile);
          const token = signToken(localUser);
          return NextResponse.json({ token, user: sanitizeUser(localUser) }, { status: 201 });
        }
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const info = db
      .prepare(`
        INSERT INTO users (
          name, email, password_hash, role, phone, address,
          age, height_cm, weight_kg, blood_group, dietary_preference,
          allergies, health_preferences, emergency_contact_name,
          emergency_contact_phone, emergency_contact_relation, notification_consent
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        normalizedEmail,
        passwordHash,
        role,
        normalizedPhone,
        address,
        age ? Number(age) : null,
        height_cm ? Number(height_cm) : null,
        weight_kg ? Number(weight_kg) : null,
        blood_group,
        dietary_preference,
        allergies,
        health_preferences,
        emergency_contact_name,
        emergency_contact_phone,
        emergency_contact_relation,
        notification_consent ? 1 : 0
      );

    const userId = Number(info.lastInsertRowid);

    if (role === 'patient') {
      db.prepare('INSERT INTO daily_routines (user_id, medicine_reminders_json) VALUES (?, ?)').run(
        userId,
        JSON.stringify([
          { id: 'rem-1', name: 'Multivitamin Daily', dosage: '1 tablet after breakfast', time: '08:30', takenToday: false }
        ])
      );
      createNotification({
        userId,
        title: 'Welcome to VitalCare!',
        message: 'Good morning! Start your day with a glass of water and customize your daily health routine.',
        type: 'health'
      });
    }

    if (role === 'pharmacy') {
      db.prepare(`
        INSERT INTO pharmacies (owner_id, store_name, license_number, address, city, phone, is_verified, is_open)
        VALUES (?, ?, ?, ?, ?, ?, 0, 1)
      `).run(
        userId,
        store_name || `${name.trim()}'s Pharmacy`,
        license_number || `PH-LIC-${Date.now().toString().slice(-6)}`,
        address || '12 Health Avenue',
        city || 'Bengaluru',
        phone || '9000000000'
      );
    }

    if (role === 'driver') {
      db.prepare(`
        INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, is_available, is_verified)
        VALUES (?, ?, ?, ?, 1, 1)
      `).run(
        userId,
        vehicle_type || 'Scooter',
        vehicle_number || 'KA-01-VC-1001',
        license_number || `DL-${Date.now().toString().slice(-6)}`
      );
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const token = signToken(user);

    return NextResponse.json({ token, user: sanitizeUser(user) }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Registration failed. Please try again.' }, { status: 500 });
  }
}
