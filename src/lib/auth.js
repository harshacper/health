import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import db, { initSchema } from './db.js';
import { createNotification } from './socket.js';

const JWT_SECRET = process.env.JWT_SECRET || 'vitalcare_dev_secret_key_2026';

export function isSupabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  );
}

export function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export function sanitizeUser(user) {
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

export async function syncSupabaseProfile(supabase, supabaseUser, extraMeta = {}) {
  const { data: existingProfile, error: selectErr } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', supabaseUser.id)
    .maybeSingle();

  if (selectErr) {
    throw selectErr;
  }
  if (existingProfile) {
    return existingProfile;
  }

  const meta = { ...(supabaseUser.user_metadata || {}), ...extraMeta };
  const requestedRole = ['patient', 'pharmacy', 'driver'].includes(meta.role)
    ? meta.role
    : 'patient';
  const name = (meta.name || supabaseUser.email?.split('@')[0] || 'VitalCare User').trim();

  const newProfile = {
    id: supabaseUser.id,
    name,
    email: (supabaseUser.email || '').trim().toLowerCase(),
    role: requestedRole,
    phone: meta.phone || '',
    address: meta.address || '',
    age: meta.age ? Number(meta.age) : null,
    height_cm: meta.height_cm ? Number(meta.height_cm) : null,
    weight_kg: meta.weight_kg ? Number(meta.weight_kg) : null,
    blood_group: meta.blood_group || '',
    dietary_preference: meta.dietary_preference || 'both',
    allergies: meta.allergies || '',
    health_preferences: meta.health_preferences || '',
    emergency_contact_name: meta.emergency_contact_name || '',
    emergency_contact_phone: meta.emergency_contact_phone || '',
    emergency_contact_relation: meta.emergency_contact_relation || '',
    notification_consent: meta.notification_consent !== false
  };

  const { data: inserted, error: insertErr } = await supabase
    .from('profiles')
    .insert(newProfile)
    .select('*')
    .single();

  if (insertErr) {
    throw insertErr;
  }

  if (requestedRole === 'patient') {
    await supabase.from('daily_routines').upsert(
      {
        user_id: supabaseUser.id,
        medicine_reminders_json: [
          {
            id: 'rem-1',
            name: 'Multivitamin Daily',
            dosage: '1 tablet after breakfast',
            time: '08:30',
            takenToday: false
          }
        ]
      },
      { onConflict: 'user_id' }
    );
  } else if (requestedRole === 'pharmacy') {
    await supabase.from('pharmacies').upsert(
      {
        owner_id: supabaseUser.id,
        store_name: meta.store_name || `${name}'s Pharmacy`,
        license_number: meta.license_number || `PH-LIC-${Date.now().toString().slice(-6)}`,
        address: meta.address || '12 Health Avenue',
        city: meta.city || 'Bengaluru',
        phone: meta.phone || '9000000000',
        is_verified: false,
        is_open: true
      },
      { onConflict: 'owner_id' }
    );
  } else if (requestedRole === 'driver') {
    await supabase.from('drivers').upsert(
      {
        user_id: supabaseUser.id,
        vehicle_type: meta.vehicle_type || 'Scooter',
        vehicle_number: meta.vehicle_number || 'KA-01-VC-1001',
        license_number: meta.license_number || `DL-${Date.now().toString().slice(-6)}`,
        is_available: true,
        is_verified: true
      },
      { onConflict: 'user_id' }
    );
  }

  return inserted;
}

export function ensureLocalUserFromSupabase(supabaseUser, profile) {
  initSchema();
  const email = (profile?.email || supabaseUser.email || '').trim().toLowerCase();
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) {
    db.prepare(`
      UPDATE users SET
        name = ?, phone = ?, address = ?, age = ?, height_cm = ?, weight_kg = ?,
        blood_group = ?, dietary_preference = ?, allergies = ?, health_preferences = ?,
        emergency_contact_name = ?, emergency_contact_phone = ?,
        emergency_contact_relation = ?, notification_consent = ?, is_active = ?
      WHERE id = ?
    `).run(
      profile?.name ?? existing.name,
      profile?.phone ?? existing.phone,
      profile?.address ?? existing.address,
      profile?.age ?? existing.age,
      profile?.height_cm ?? existing.height_cm,
      profile?.weight_kg ?? existing.weight_kg,
      profile?.blood_group ?? existing.blood_group,
      profile?.dietary_preference ?? existing.dietary_preference,
      profile?.allergies ?? existing.allergies,
      profile?.health_preferences ?? existing.health_preferences,
      profile?.emergency_contact_name ?? existing.emergency_contact_name,
      profile?.emergency_contact_phone ?? existing.emergency_contact_phone,
      profile?.emergency_contact_relation ?? existing.emergency_contact_relation,
      profile?.notification_consent === false ? 0 : 1,
      profile?.is_active === false ? 0 : 1,
      existing.id
    );
    return db.prepare('SELECT * FROM users WHERE id = ?').get(existing.id);
  }

  const meta = supabaseUser.user_metadata || {};
  const role = ['patient', 'pharmacy', 'driver', 'admin'].includes(profile?.role)
    ? profile.role
    : 'patient';
  const name = (profile?.name || meta.name || email.split('@')[0] || 'VitalCare User').trim();
  const placeholderHash = `supabase:${crypto.randomBytes(16).toString('hex')}`;

  const info = db
    .prepare(`
      INSERT INTO users (
        name, email, password_hash, role, phone, address,
        age, height_cm, weight_kg, blood_group, dietary_preference,
        allergies, health_preferences, emergency_contact_name,
        emergency_contact_phone, emergency_contact_relation, notification_consent, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      name,
      email,
      placeholderHash,
      role,
      profile?.phone || '',
      profile?.address || '',
      profile?.age ?? null,
      profile?.height_cm ?? null,
      profile?.weight_kg ?? null,
      profile?.blood_group || '',
      profile?.dietary_preference || 'both',
      profile?.allergies || '',
      profile?.health_preferences || '',
      profile?.emergency_contact_name || '',
      profile?.emergency_contact_phone || '',
      profile?.emergency_contact_relation || '',
      profile?.notification_consent === false ? 0 : 1,
      profile?.is_active === false ? 0 : 1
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
  } else if (role === 'pharmacy') {
    db.prepare(`
      INSERT INTO pharmacies (owner_id, store_name, license_number, address, city, phone, is_verified, is_open)
      VALUES (?, ?, ?, ?, ?, ?, 0, 1)
    `).run(
      userId,
      meta.store_name || `${name}'s Pharmacy`,
      meta.license_number || `PH-LIC-${Date.now().toString().slice(-6)}`,
      profile?.address || '12 Health Avenue',
      meta.city || 'Bengaluru',
      profile?.phone || '9000000000'
    );
  } else if (role === 'driver') {
    db.prepare(`
      INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, is_available, is_verified)
      VALUES (?, ?, ?, ?, 1, 1)
    `).run(
      userId,
      meta.vehicle_type || 'Scooter',
      meta.vehicle_number || 'KA-01-VC-1001',
      meta.license_number || `DL-${Date.now().toString().slice(-6)}`
    );
  }

  return db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
}

export function getAuthUser(request) {
  initSchema();
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return null;

  try {
    const decoded = verifyToken(token);
    let user = db
      .prepare('SELECT id, name, email, role, is_active, notification_consent FROM users WHERE id = ?')
      .get(decoded.id);
    if (!user && decoded.email) {
      user = db
        .prepare('SELECT id, name, email, role, is_active, notification_consent FROM users WHERE email = ?')
        .get(decoded.email.toLowerCase());
    }
    if (!user && decoded.email && decoded.role) {
      const synced = ensureLocalUserFromSupabase(
        { email: decoded.email, user_metadata: { name: decoded.name, role: decoded.role } },
        { email: decoded.email, name: decoded.name, role: decoded.role, is_active: true }
      );
      user = db
        .prepare('SELECT id, name, email, role, is_active, notification_consent FROM users WHERE id = ?')
        .get(synced.id);
    }
    if (!user || !user.is_active) return null;
    return user;
  } catch {
    return null;
  }
}

export function requireAuth(request, allowedRoles = null) {
  const user = getAuthUser(request);
  if (!user) {
    return { error: Response.json({ error: 'Authentication required' }, { status: 401 }) };
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return { error: Response.json({ error: 'Access denied for your role' }, { status: 403 }) };
  }
  return { user };
}
