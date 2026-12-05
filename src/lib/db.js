import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { seedDatabase } from './seedCore.js';

function resolveWritableDbPath() {
  const preferred = process.env.DB_PATH
    ? path.resolve(process.cwd(), process.env.DB_PATH)
    : path.resolve(process.cwd(), 'data/vitalcare.db');

  try {
    const dir = path.dirname(preferred);
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    if (fs.existsSync(preferred)) {
      fs.accessSync(preferred, fs.constants.W_OK);
    }
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'vitalcare.db');
    fs.mkdirSync(path.dirname(fallback), { recursive: true });
    return fallback;
  }
}

const dbPath = resolveWritableDbPath();

if (!globalThis.__vitalcareDb) {
  const instance = new DatabaseSync(dbPath);
  instance.exec('PRAGMA busy_timeout = 5000;');
  instance.exec('PRAGMA foreign_keys = ON;');
  try {
    instance.exec('PRAGMA journal_mode = WAL;');
  } catch {
    // Ignore transient lock during parallel build workers
  }
  globalThis.__vitalcareDb = instance;
}

const db = globalThis.__vitalcareDb;

export function initSchema() {
  if (globalThis.__vitalcareSchemaReady) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('patient', 'pharmacy', 'driver', 'admin')),
      phone TEXT DEFAULT '',
      address TEXT DEFAULT '',
      age INTEGER,
      height_cm REAL,
      weight_kg REAL,
      blood_group TEXT DEFAULT '',
      dietary_preference TEXT DEFAULT 'both',
      allergies TEXT DEFAULT '',
      health_preferences TEXT DEFAULT '',
      emergency_contact_name TEXT DEFAULT '',
      emergency_contact_phone TEXT DEFAULT '',
      emergency_contact_relation TEXT DEFAULT '',
      notification_consent INTEGER DEFAULT 1,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS hormoneher_records (
      register_key TEXT NOT NULL,
      patient_id TEXT NOT NULL,
      revision INTEGER NOT NULL CHECK (revision > 0),
      record_json TEXT NOT NULL,
      PRIMARY KEY (register_key, patient_id)
    );

    CREATE TABLE IF NOT EXISTS pharmacies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      store_name TEXT NOT NULL,
      license_number TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      phone TEXT NOT NULL,
      latitude REAL DEFAULT 12.9716,
      longitude REAL DEFAULT 77.5946,
      is_verified INTEGER DEFAULT 0,
      is_open INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      vehicle_type TEXT DEFAULT 'Scooter',
      vehicle_number TEXT DEFAULT '',
      license_number TEXT DEFAULT '',
      is_available INTEGER DEFAULT 1,
      is_verified INTEGER DEFAULT 1,
      current_lat REAL DEFAULT 12.9750,
      current_lng REAL DEFAULT 77.5980,
      total_earnings REAL DEFAULT 0,
      total_deliveries INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      generic_name TEXT DEFAULT '',
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      dosage_info TEXT DEFAULT '',
      manufacturer TEXT DEFAULT '',
      price REAL NOT NULL,
      discount_percent REAL DEFAULT 0,
      stock INTEGER DEFAULT 0,
      requires_prescription INTEGER DEFAULT 0,
      is_restricted INTEGER DEFAULT 0,
      image_url TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT UNIQUE NOT NULL,
      patient_id INTEGER NOT NULL REFERENCES users(id),
      pharmacy_id INTEGER NOT NULL REFERENCES pharmacies(id),
      driver_id INTEGER REFERENCES drivers(id),
      status TEXT NOT NULL DEFAULT 'Order Placed',
      subtotal REAL NOT NULL,
      discount_total REAL DEFAULT 0,
      delivery_fee REAL DEFAULT 3.50,
      total_amount REAL NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('online', 'cod')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'paid', 'refunded', 'failed')),
      payment_reference TEXT DEFAULT '',
      delivery_address TEXT NOT NULL,
      delivery_lat REAL DEFAULT 12.9680,
      delivery_lng REAL DEFAULT 77.6020,
      requires_prescription INTEGER DEFAULT 0,
      prescription_file TEXT DEFAULT '',
      prescription_status TEXT DEFAULT 'not_required' CHECK(prescription_status IN ('not_required', 'pending_verification', 'verified', 'rejected')),
      prescription_notes TEXT DEFAULT '',
      pharmacy_confirmed_at TEXT,
      driver_assigned_at TEXT,
      driver_accepted_at TEXT,
      picked_up_at TEXT,
      delivered_at TEXT,
      cancellation_reason TEXT DEFAULT '',
      driver_earning REAL DEFAULT 4.50,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      medicine_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      discount_percent REAL DEFAULT 0,
      requires_prescription INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS order_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      note TEXT DEFAULT '',
      updated_by_role TEXT DEFAULT 'system',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_routines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      water_goal_glasses INTEGER DEFAULT 8,
      water_consumed INTEGER DEFAULT 0,
      walk_goal_minutes INTEGER DEFAULT 30,
      walk_completed_minutes INTEGER DEFAULT 0,
      sleep_goal_hours REAL DEFAULT 8.0,
      sleep_logged_hours REAL DEFAULT 0,
      morning_reminder_time TEXT DEFAULT '07:00',
      water_reminder_interval_mins INTEGER DEFAULT 120,
      exercise_reminder_time TEXT DEFAULT '17:30',
      sleep_reminder_time TEXT DEFAULT '22:00',
      medicine_reminders_json TEXT DEFAULT '[]',
      reminders_enabled INTEGER DEFAULT 1,
      email_digest_enabled INTEGER DEFAULT 1,
      email_digest_time TEXT DEFAULT '08:00',
      last_email_sent_date TEXT DEFAULT '',
      log_date TEXT DEFAULT (date('now'))
    );

    CREATE TABLE IF NOT EXISTS sms_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_phone TEXT NOT NULL, subject TEXT NOT NULL, text_summary TEXT NOT NULL,
      trigger_type TEXT NOT NULL, provider_id TEXT, status TEXT NOT NULL, error_message TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS email_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_email TEXT NOT NULL,
      subject TEXT NOT NULL,
      html_body TEXT NOT NULL,
      text_summary TEXT NOT NULL,
      trigger_type TEXT DEFAULT 'manual',
      delivery_mode TEXT DEFAULT 'preview',
      preview_url TEXT DEFAULT '',
      status TEXT DEFAULT 'sent',
      error_message TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_health_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      water_glasses INTEGER DEFAULT 0,
      walk_minutes INTEGER DEFAULT 0,
      sleep_hours REAL DEFAULT 0,
      medicines_taken INTEGER DEFAULT 0,
      medicines_total INTEGER DEFAULT 0,
      calories_logged INTEGER DEFAULT 0,
      UNIQUE(user_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT DEFAULT 'info',
      related_order_id INTEGER,
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT DEFAULT 'open' CHECK(status IN ('open', 'in_progress', 'resolved')),
      admin_reply TEXT DEFAULT '',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const routineCols = db.prepare('PRAGMA table_info(daily_routines)').all().map((c) => c.name);
  if (!routineCols.includes('sms_digest_enabled')) {
    db.exec('ALTER TABLE daily_routines ADD COLUMN sms_digest_enabled INTEGER DEFAULT 0');
  }
  if (!routineCols.includes('last_sms_sent_date')) {
    db.exec("ALTER TABLE daily_routines ADD COLUMN last_sms_sent_date TEXT DEFAULT ''");
  }
  if (!routineCols.includes('email_digest_enabled')) {
    db.exec('ALTER TABLE daily_routines ADD COLUMN email_digest_enabled INTEGER DEFAULT 1;');
  }
  if (!routineCols.includes('email_digest_time')) {
    db.exec("ALTER TABLE daily_routines ADD COLUMN email_digest_time TEXT DEFAULT '08:00';");
  }
  if (!routineCols.includes('last_email_sent_date')) {
    db.exec("ALTER TABLE daily_routines ADD COLUMN last_email_sent_date TEXT DEFAULT '';");
  }

  globalThis.__vitalcareSchemaReady = true;
  seedDatabase(db);
}

initSchema();

export default db;
