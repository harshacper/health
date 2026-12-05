import db from './db.js';

export function getOrCreateRoutine(userId) {
  let routine = db.prepare('SELECT * FROM daily_routines WHERE user_id = ?').get(userId);
  const today = new Date().toISOString().slice(0, 10);

  if (!routine) {
    const defaultMeds = [
      { id: 'med-1', name: 'Vitamin D3 1000 IU', dosage: '1 capsule after breakfast', time: '08:30', takenToday: false },
      { id: 'med-2', name: 'Omega-3 Wellness', dosage: '1 softgel with lunch', time: '13:30', takenToday: false }
    ];
    db.prepare('INSERT INTO daily_routines (user_id, medicine_reminders_json, log_date) VALUES (?, ?, ?)').run(
      userId,
      JSON.stringify(defaultMeds),
      today
    );
    routine = db.prepare('SELECT * FROM daily_routines WHERE user_id = ?').get(userId);
  }

  return {
    ...routine,
    medicine_reminders: JSON.parse(routine.medicine_reminders_json || '[]')
  };
}

export function syncDailyLog(userId, routine) {
  const today = new Date().toISOString().slice(0, 10);
  const meds = routine.medicine_reminders || [];
  const medsTaken = meds.filter((m) => m.takenToday).length;

  db.prepare(`
    INSERT INTO daily_health_logs (user_id, log_date, water_glasses, walk_minutes, sleep_hours, medicines_taken, medicines_total)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, log_date) DO UPDATE SET
      water_glasses = excluded.water_glasses,
      walk_minutes = excluded.walk_minutes,
      sleep_hours = excluded.sleep_hours,
      medicines_taken = excluded.medicines_taken,
      medicines_total = excluded.medicines_total
  `).run(
    userId,
    today,
    routine.water_consumed,
    routine.walk_completed_minutes,
    routine.sleep_logged_hours,
    medsTaken,
    meds.length
  );
}
