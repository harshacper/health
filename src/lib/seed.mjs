import bcrypt from 'bcryptjs';
import db, { initSchema } from './db.js';

function makeMedicineSvg(label, bg1, bg2, badge = 'OTC') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="220" rx="20" fill="url(#g)"/>
    <circle cx="270" cy="40" r="55" fill="rgba(255,255,255,0.18)"/>
    <circle cx="50" cy="190" r="45" fill="rgba(255,255,255,0.14)"/>
    <rect x="115" y="42" width="90" height="118" rx="16" fill="#ffffff" fill-opacity="0.95"/>
    <rect x="128" y="28" width="64" height="20" rx="6" fill="#e2e8f0"/>
    <rect x="152" y="72" width="16" height="44" rx="4" fill="${bg2}"/>
    <rect x="138" y="86" width="44" height="16" rx="4" fill="${bg2}"/>
    <rect x="128" y="130" width="64" height="10" rx="5" fill="#cbd5e1"/>
    <rect x="16" y="16" width="54" height="24" rx="12" fill="rgba(255,255,255,0.9)"/>
    <text x="43" y="32" font-family="Arial,sans-serif" font-size="11" font-weight="bold" fill="#0f172a" text-anchor="middle">${badge}</text>
    <text x="160" y="196" font-family="Arial,sans-serif" font-size="14" font-weight="bold" fill="#ffffff" text-anchor="middle">${label.replace(/&/g, '&amp;')}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export async function seedIfEmpty() {
  initSchema();
  const existingUsers = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (existingUsers > 0) return;

  console.log('Seeding VitalCare database with demo accounts, pharmacies, medicines, and routines...');
  const passwordHash = await bcrypt.hash('password123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (
      name, email, password_hash, role, phone, address,
      age, height_cm, weight_kg, blood_group, dietary_preference,
      allergies, health_preferences, emergency_contact_name,
      emergency_contact_phone, emergency_contact_relation, notification_consent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const patientId = Number(
    insertUser.run(
      'Aarav Sharma',
      'patient@vitalcare.com',
      passwordHash,
      'patient',
      '+91 98450 11223',
      '42 Indiranagar 100 Feet Rd, Bengaluru 560038',
      29,
      174,
      71,
      'O+',
      'both',
      'peanuts',
      'Daily 8k steps, 8 glasses hydration, low-sugar diet',
      'Priya Sharma',
      '+91 98450 99887',
      'Spouse',
      1
    ).lastInsertRowid
  );

  const pharmacyOwner1 = Number(
    insertUser.run(
      'Dr. Meera Nair',
      'pharmacy@vitalcare.com',
      passwordHash,
      'pharmacy',
      '+91 98801 44556',
      '18 MG Road, Bengaluru 560001',
      38,
      null,
      null,
      'A+',
      'veg',
      '',
      '',
      '',
      '',
      '',
      1
    ).lastInsertRowid
  );

  const pharmacyOwner2 = Number(
    insertUser.run(
      'Rohan Kulkarni',
      'pharmacy2@vitalcare.com',
      passwordHash,
      'pharmacy',
      '+91 98801 77889',
      '75 Koramangala 4th Block, Bengaluru 560034',
      41,
      null,
      null,
      'B+',
      'both',
      '',
      '',
      '',
      '',
      '',
      1
    ).lastInsertRowid
  );

  const driverUser1 = Number(
    insertUser.run(
      'Vikram Gowda',
      'driver@vitalcare.com',
      passwordHash,
      'driver',
      '+91 99002 33445',
      'Domlur Layout, Bengaluru',
      27,
      null,
      null,
      'O+',
      'both',
      '',
      '',
      '',
      '',
      '',
      1
    ).lastInsertRowid
  );

  const driverUser2 = Number(
    insertUser.run(
      'Kiran Kumar',
      'driver2@vitalcare.com',
      passwordHash,
      'driver',
      '+91 99002 66778',
      'HSR Layout, Bengaluru',
      31,
      null,
      null,
      'AB+',
      'both',
      '',
      '',
      '',
      '',
      '',
      1
    ).lastInsertRowid
  );

  const adminId = Number(
    insertUser.run(
      'Admin Coordinator',
      'admin@vitalcare.com',
      passwordHash,
      'admin',
      '+91 80 4123 0000',
      'VitalCare HQ, Bengaluru',
      35,
      null,
      null,
      'A+',
      'both',
      '',
      '',
      '',
      '',
      '',
      1
    ).lastInsertRowid
  );

  // Pharmacies
  const ph1 = Number(
    db
      .prepare(`
        INSERT INTO pharmacies (owner_id, store_name, license_number, address, city, phone, latitude, longitude, is_verified, is_open)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
      `)
      .run(
        pharmacyOwner1,
        'GreenCross Central Pharmacy',
        'KA-BLR-PH-2026-001',
        '18 MG Road, Near Trinity Circle',
        'Bengaluru',
        '+91 80 2558 1001',
        12.9742,
        77.6194
      ).lastInsertRowid
  );

  const ph2 = Number(
    db
      .prepare(`
        INSERT INTO pharmacies (owner_id, store_name, license_number, address, city, phone, latitude, longitude, is_verified, is_open)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1)
      `)
      .run(
        pharmacyOwner2,
        'MedPlus Wellness Hub',
        'KA-BLR-PH-2026-002',
        '75 Koramangala 4th Block, 80ft Road',
        'Bengaluru',
        '+91 80 4112 9090',
        12.9352,
        77.6245
      ).lastInsertRowid
  );

  // Drivers
  const driver1 = Number(
    db
      .prepare(`
        INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, is_available, is_verified, current_lat, current_lng, total_earnings, total_deliveries)
        VALUES (?, ?, ?, ?, 1, 1, 12.9716, 77.6100, 126.50, 28)
      `)
      .run(driverUser1, 'Electric Scooter', 'KA-01-EV-4521', 'DL-KA01-20210045').lastInsertRowid
  );

  db.prepare(`
    INSERT INTO drivers (user_id, vehicle_type, vehicle_number, license_number, is_available, is_verified, current_lat, current_lng, total_earnings, total_deliveries)
    VALUES (?, ?, ?, ?, 1, 1, 12.9420, 77.6210, 81.00, 18)
  `).run(driverUser2, 'Motorbike', 'KA-03-MC-8890', 'DL-KA03-20190088');

  // Medicines Catalog
  const meds = [
    {
      pharmacy_id: ph1,
      name: 'Paracetamol 650mg Relief',
      generic_name: 'Acetaminophen 650mg',
      category: 'Pain Relief',
      description: 'Fast-acting fever reducer and mild-to-moderate pain reliever for headaches, body aches, and seasonal fever.',
      dosage_info: '1 tablet every 6-8 hours after food. Max 4 tablets in 24 hours.',
      manufacturer: 'Cipla Health',
      price: 4.99,
      discount_percent: 10,
      stock: 120,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Paracetamol 650mg', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Vitamin D3 + K2 Daily',
      generic_name: 'Cholecalciferol 2000 IU',
      category: 'Vitamins & Supplements',
      description: 'Supports bone density, calcium absorption, and year-round immune resilience.',
      dosage_info: '1 softgel daily with breakfast or a meal containing healthy fats.',
      manufacturer: 'HealthVit',
      price: 14.5,
      discount_percent: 15,
      stock: 85,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Vitamin D3 + K2', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Omega-3 Triple Strength',
      generic_name: 'EPA 540mg / DHA 360mg',
      category: 'Vitamins & Supplements',
      description: 'Purified deep-sea fish oil softgels supporting heart, joint, and cognitive wellness.',
      dosage_info: '1 softgel daily with lunch.',
      manufacturer: 'NutraLife Labs',
      price: 22.0,
      discount_percent: 20,
      stock: 60,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Omega-3 Fish Oil', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Amoxicillin 500mg Capsules',
      generic_name: 'Amoxicillin Trihydrate',
      category: 'Antibiotics (Rx)',
      description: 'Broad-spectrum penicillin antibiotic prescribed for bacterial respiratory, ear, and urinary infections.',
      dosage_info: 'Take strictly as prescribed by a physician; complete full course.',
      manufacturer: 'Sun Pharma',
      price: 12.75,
      discount_percent: 5,
      stock: 48,
      requires_prescription: 1,
      is_restricted: 0,
      image_url: makeMedicineSvg('Amoxicillin 500mg', '#262626', '#000000', 'Rx')
    },
    {
      pharmacy_id: ph1,
      name: 'Metformin SR 500mg',
      generic_name: 'Metformin Hydrochloride',
      category: 'Diabetes Care',
      description: 'Sustained-release oral therapy prescribed for glycemic management in type 2 diabetes.',
      dosage_info: 'As directed by your endocrinologist, usually with evening meal.',
      manufacturer: 'USV Private Ltd',
      price: 9.8,
      discount_percent: 10,
      stock: 75,
      requires_prescription: 1,
      is_restricted: 0,
      image_url: makeMedicineSvg('Metformin SR 500', '#262626', '#000000', 'Rx')
    },
    {
      pharmacy_id: ph1,
      name: 'Atorvastatin 20mg Tablets',
      generic_name: 'Atorvastatin Calcium',
      category: 'Cardiac Care',
      description: 'Prescription lipid-lowering medication used to manage cholesterol levels and cardiovascular risk.',
      dosage_info: '1 tablet daily at bedtime or as prescribed by your cardiologist.',
      manufacturer: 'Dr. Reddy Labs',
      price: 16.4,
      discount_percent: 12,
      stock: 54,
      requires_prescription: 1,
      is_restricted: 0,
      image_url: makeMedicineSvg('Atorvastatin 20mg', '#262626', '#000000', 'Rx')
    },
    {
      pharmacy_id: ph1,
      name: 'Salbutamol Inhaler 100mcg',
      generic_name: 'Albuterol Sulfate HFA',
      category: 'Respiratory',
      description: 'Fast-acting bronchodilator inhaler for relief of acute bronchospasm and asthma symptoms.',
      dosage_info: '1-2 puffs as directed by your pulmonologist.',
      manufacturer: 'GSK Pharma',
      price: 18.9,
      discount_percent: 8,
      stock: 35,
      requires_prescription: 1,
      is_restricted: 0,
      image_url: makeMedicineSvg('Salbutamol Inhaler', '#262626', '#000000', 'Rx')
    },
    {
      pharmacy_id: ph1,
      name: 'Electrolyte ORS Hydration Pack',
      generic_name: 'WHO Oral Rehydration Salts',
      category: 'Digestive Health',
      description: 'Balanced sodium, potassium, and glucose sachets for rapid hydration after exercise or dehydration.',
      dosage_info: 'Dissolve 1 sachet in 200ml clean drinking water.',
      manufacturer: 'FDC Wellness',
      price: 6.5,
      discount_percent: 0,
      stock: 200,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('ORS Hydration', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Cetirizine 10mg Allergy Relief',
      generic_name: 'Cetirizine Hydrochloride',
      category: 'Respiratory',
      description: 'Non-drowsy 24-hour antihistamine for sneezing, watery eyes, and seasonal allergic rhinitis.',
      dosage_info: '1 tablet once daily, preferably in the evening.',
      manufacturer: 'UCB Care',
      price: 5.5,
      discount_percent: 10,
      stock: 95,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Cetirizine 10mg', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Complete Home First-Aid Kit',
      generic_name: 'Antiseptic, Bandages, Gauze',
      category: 'First Aid',
      description: '45-piece compact emergency kit with antiseptic wipes, sterile gauze pads, adhesive bandages, and medical tape.',
      dosage_info: 'For external wound care and minor cuts.',
      manufacturer: 'MediShield',
      price: 19.99,
      discount_percent: 15,
      stock: 40,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('First-Aid Kit', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Probiotic Gut Balance 10B CFU',
      generic_name: 'Lactobacillus & Bifidobacterium',
      category: 'Digestive Health',
      description: 'Daily multi-strain probiotic supporting healthy digestion, nutrient absorption, and gut flora.',
      dosage_info: '1 delayed-release capsule every morning before breakfast.',
      manufacturer: 'BioFlora',
      price: 24.0,
      discount_percent: 10,
      stock: 64,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Probiotic 10B CFU', '#262626', '#000000', 'OTC')
    },
    {
      pharmacy_id: ph1,
      name: 'Tramadol HCl 50mg (Controlled)',
      generic_name: 'Tramadol Hydrochloride',
      category: 'Pain Relief',
      description: 'Schedule-controlled opioid analgesic for severe post-surgical pain. Requires valid Rx and specialist authorization code.',
      dosage_info: 'Strictly under specialist supervision only.',
      manufacturer: 'Apex Clinical',
      price: 28.0,
      discount_percent: 0,
      stock: 15,
      requires_prescription: 1,
      is_restricted: 1,
      image_url: makeMedicineSvg('Tramadol 50mg', '#262626', '#000000', 'RESTRICTED')
    },
    {
      pharmacy_id: ph2,
      name: 'Digital Blood Pressure Monitor',
      generic_name: 'Upper-Arm Oscillometric Cuff',
      category: 'Cardiac Care',
      description: 'Clinically validated home BP monitor with irregular heartbeat indicator and 60-reading memory.',
      dosage_info: 'Measure seated at rest after 5 minutes calm breathing.',
      manufacturer: 'Omron Care',
      price: 49.0,
      discount_percent: 12,
      stock: 22,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('BP Monitor', '#262626', '#000000', 'DEVICE')
    },
    {
      pharmacy_id: ph2,
      name: 'Glucometer Test Strips (50ct)',
      generic_name: 'Blood Glucose Test Strips',
      category: 'Diabetes Care',
      description: 'Fast 5-second capillary blood glucose strips compatible with AccuCare meters.',
      dosage_info: 'Single-use sterile strips; store tightly capped.',
      manufacturer: 'AccuCare',
      price: 21.5,
      discount_percent: 10,
      stock: 70,
      requires_prescription: 0,
      is_restricted: 0,
      image_url: makeMedicineSvg('Glucose Strips', '#262626', '#000000', 'OTC')
    }
  ];

  const insertMed = db.prepare(`
    INSERT INTO medicines (
      pharmacy_id, name, generic_name, category, description, dosage_info,
      manufacturer, price, discount_percent, stock, requires_prescription, is_restricted, image_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const medIds = [];
  for (const m of meds) {
    const id = Number(
      insertMed.run(
        m.pharmacy_id,
        m.name,
        m.generic_name,
        m.category,
        m.description,
        m.dosage_info,
        m.manufacturer,
        m.price,
        m.discount_percent,
        m.stock,
        m.requires_prescription,
        m.is_restricted,
        m.image_url
      ).lastInsertRowid
    );
    medIds.push({ id, ...m });
  }

  // Daily routine + 7-day history for demo patient
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(`
    INSERT INTO daily_routines (
      user_id, water_goal_glasses, water_consumed, walk_goal_minutes, walk_completed_minutes,
      sleep_goal_hours, sleep_logged_hours, morning_reminder_time, water_reminder_interval_mins,
      exercise_reminder_time, sleep_reminder_time, medicine_reminders_json, reminders_enabled, log_date
    ) VALUES (?, 8, 5, 30, 20, 8.0, 7.5, '07:00', 120, '17:30', '22:00', ?, 1, ?)
  `).run(
    patientId,
    JSON.stringify([
      { id: 'rem-1', name: 'Vitamin D3 + K2 Daily', dosage: '1 softgel after breakfast', time: '08:30', takenToday: true },
      { id: 'rem-2', name: 'Omega-3 Triple Strength', dosage: '1 softgel with lunch', time: '13:30', takenToday: false },
      { id: 'rem-3', name: 'Probiotic Gut Balance', dosage: '1 capsule before dinner', time: '19:30', takenToday: false }
    ]),
    today
  );

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dateStr = d.toISOString().slice(0, 10);
    db.prepare(`
      INSERT INTO daily_health_logs (user_id, log_date, water_glasses, walk_minutes, sleep_hours, medicines_taken, medicines_total, calories_logged)
      VALUES (?, ?, ?, ?, ?, ?, 3, ?)
    `).run(
      patientId,
      dateStr,
      i === 0 ? 5 : 6 + (i % 3),
      i === 0 ? 20 : 25 + ((6 - i) * 3) % 20,
      i === 0 ? 7.5 : 7 + (i % 2) * 0.8,
      i === 0 ? 1 : 2 + (i % 2),
      1850 + (i % 3) * 110
    );
  }

  // Seed Sample Orders across workflow stages
  // Order 1: Delivered
  const order1Id = Number(
    db
      .prepare(`
        INSERT INTO orders (
          order_number, patient_id, pharmacy_id, driver_id, status,
          subtotal, discount_total, delivery_fee, total_amount,
          payment_method, payment_status, payment_reference,
          delivery_address, delivery_lat, delivery_lng,
          requires_prescription, prescription_status,
          pharmacy_confirmed_at, driver_assigned_at, driver_accepted_at, picked_up_at, delivered_at
        ) VALUES (
          'VC-100201', ?, ?, ?, 'Delivered',
          19.49, 2.67, 3.50, 20.32,
          'online', 'paid', 'PAY-DEMO-201',
          '42 Indiranagar 100 Feet Rd, Bengaluru 560038', 12.9784, 77.6408,
          0, 'not_required',
          datetime('now', '-2 day'), datetime('now', '-2 day'), datetime('now', '-2 day'), datetime('now', '-2 day'), datetime('now', '-2 day')
        )
      `)
      .run(patientId, ph1, driver1).lastInsertRowid
  );
  db.prepare(`INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription) VALUES (?, ?, ?, 1, 4.99, 10, 0)`).run(order1Id, medIds[0].id, medIds[0].name);
  db.prepare(`INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription) VALUES (?, ?, ?, 1, 14.50, 15, 0)`).run(order1Id, medIds[1].id, medIds[1].name);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Order Placed', 'Order placed online.', 'patient')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Pharmacy Notified', 'Sent to GreenCross Central Pharmacy.', 'system')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Order Accepted', 'Stock verified and order accepted.', 'pharmacy')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Driver Assigned', 'Assigned to Vikram Gowda.', 'pharmacy')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Picked Up', 'Picked up from pharmacy.', 'driver')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Out for Delivery', 'On the way to customer.', 'driver')`).run(order1Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Delivered', 'Delivered safely.', 'driver')`).run(order1Id);

  // Order 2: Driver Assigned (for Driver Dashboard demo)
  const order2Id = Number(
    db
      .prepare(`
        INSERT INTO orders (
          order_number, patient_id, pharmacy_id, driver_id, status,
          subtotal, discount_total, delivery_fee, total_amount,
          payment_method, payment_status, payment_reference,
          delivery_address, delivery_lat, delivery_lng,
          requires_prescription, prescription_status,
          pharmacy_confirmed_at, driver_assigned_at
        ) VALUES (
          'VC-100202', ?, ?, ?, 'Driver Assigned',
          22.00, 4.40, 3.50, 21.10,
          'cod', 'pending', 'COD-ON-DELIVERY',
          '42 Indiranagar 100 Feet Rd, Bengaluru 560038', 12.9784, 77.6408,
          0, 'not_required',
          datetime('now', '-25 minutes'), datetime('now', '-10 minutes')
        )
      `)
      .run(patientId, ph1, driver1).lastInsertRowid
  );
  db.prepare(`INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription) VALUES (?, ?, ?, 1, 22.00, 20, 0)`).run(order2Id, medIds[2].id, medIds[2].name);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Order Placed', 'Cash on Delivery order placed.', 'patient')`).run(order2Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Pharmacy Notified', 'Pharmacy notified.', 'system')`).run(order2Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Order Accepted', 'Confirmed availability.', 'pharmacy')`).run(order2Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Preparing Order', 'Packed and ready for pickup.', 'pharmacy')`).run(order2Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Driver Assigned', 'Vikram Gowda assigned for delivery.', 'pharmacy')`).run(order2Id);

  // Order 3: Pharmacy Notified (for Pharmacy Dashboard demo)
  const order3Id = Number(
    db
      .prepare(`
        INSERT INTO orders (
          order_number, patient_id, pharmacy_id, status,
          subtotal, discount_total, delivery_fee, total_amount,
          payment_method, payment_status, payment_reference,
          delivery_address, delivery_lat, delivery_lng,
          requires_prescription, prescription_status
        ) VALUES (
          'VC-100203', ?, ?, 'Pharmacy Notified',
          26.49, 3.00, 3.50, 26.99,
          'online', 'paid', 'PAY-DEMO-203',
          '42 Indiranagar 100 Feet Rd, Bengaluru 560038', 12.9784, 77.6408,
          0, 'not_required'
        )
      `)
      .run(patientId, ph1).lastInsertRowid
  );
  db.prepare(`INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription) VALUES (?, ?, ?, 1, 6.50, 0, 0)`).run(order3Id, medIds[7].id, medIds[7].name);
  db.prepare(`INSERT INTO order_items (order_id, medicine_id, medicine_name, quantity, unit_price, discount_percent, requires_prescription) VALUES (?, ?, ?, 1, 19.99, 15, 0)`).run(order3Id, medIds[9].id, medIds[9].name);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Order Placed', 'Order placed online.', 'patient')`).run(order3Id);
  db.prepare(`INSERT INTO order_status_history (order_id, status, note, updated_by_role) VALUES (?, 'Pharmacy Notified', 'Awaiting GreenCross Central Pharmacy confirmation.', 'system')`).run(order3Id);

  // Notifications
  const insertNotif = db.prepare(`
    INSERT INTO notifications (user_id, title, message, type, related_order_id)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertNotif.run(patientId, 'Morning Hydration', 'Good morning! Start your day with a glass of water.', 'water', null);
  insertNotif.run(patientId, 'Daily Nutrition Tip', "Today's recommendation: Eat fresh fruits and vegetables.", 'nutrition', null);
  insertNotif.run(patientId, 'Driver Assigned (VC-100202)', 'Vikram Gowda has been assigned to deliver your order.', 'order_status', order2Id);
  insertNotif.run(pharmacyOwner1, 'New Order VC-100203', '2 items awaiting confirmation from GreenCross Central Pharmacy.', 'order_new', order3Id);
  insertNotif.run(driverUser1, 'Assigned Delivery VC-100202', 'Pickup at GreenCross Central Pharmacy → 42 Indiranagar 100 Feet Rd.', 'driver_assigned', order2Id);
  insertNotif.run(adminId, 'System Ready', 'VitalCare platform initialized with 2 verified pharmacies and 2 drivers.', 'info', null);

  // Support ticket
  db.prepare(`
    INSERT INTO support_tickets (user_id, name, email, category, subject, message, status, admin_reply)
    VALUES (?, 'Aarav Sharma', 'patient@vitalcare.com', 'Delivery Inquiry', 'Evening delivery window preference', 'Can my recurring vitamin orders be delivered after 6 PM?', 'resolved', 'Yes! You can add evening delivery notes in your profile or checkout address.')
  `).run(patientId);

  console.log('Seed completed successfully!');
}

// Allow running `npm run seed` directly
if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  seedIfEmpty().then(() => process.exit(0));
}
