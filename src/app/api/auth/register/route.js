import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import { signToken } from '@/lib/auth';
import { createNotification } from '@/lib/socket';

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, ...safe } = user;
  if (safe.role === 'pharmacy') {
    safe.pharmacy = db.prepare('SELECT * FROM pharmacies WHERE owner_id = ?').get(safe.id) || null;
  }
  if (safe.role === 'driver') {
    safe.driver = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(safe.id) || null;
  }
  return safe;
}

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

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (existing) {
      return NextResponse.json({ error: 'An account with this email already exists.' }, { status: 409 });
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
        email.trim().toLowerCase(),
        passwordHash,
        role,
        phone,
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
