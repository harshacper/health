import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { sendDailyWellnessSmsForUser } from '@/lib/smsAgent';

function getOrCreateRoutine(userId) {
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

function syncDailyLog(userId, routine) {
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

export async function GET(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;
  return NextResponse.json({ routine: getOrCreateRoutine(user.id) });
}

export async function PUT(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const current = getOrCreateRoutine(user.id);
  const body = await request.json();
  const updatedMeds = Array.isArray(body.medicine_reminders) ? body.medicine_reminders : current.medicine_reminders;

  const nextDigestTime = body.email_digest_time ?? (current.email_digest_time || '08:00');
  const timeChanged = body.email_digest_time !== undefined && body.email_digest_time !== current.email_digest_time;

  db.prepare(`
    UPDATE daily_routines SET
      water_goal_glasses = ?,
      water_consumed = ?,
      walk_goal_minutes = ?,
      walk_completed_minutes = ?,
      sleep_goal_hours = ?,
      sleep_logged_hours = ?,
      morning_reminder_time = ?,
      water_reminder_interval_mins = ?,
      exercise_reminder_time = ?,
      sleep_reminder_time = ?,
      medicine_reminders_json = ?,
      reminders_enabled = ?,
      sms_digest_enabled = ?,
      email_digest_time = ?,
      last_sms_sent_date = CASE WHEN ? = 1 THEN '' ELSE last_sms_sent_date END
    WHERE user_id = ?
  `).run(
    body.water_goal_glasses !== undefined ? Number(body.water_goal_glasses) : current.water_goal_glasses,
    body.water_consumed !== undefined ? Math.max(0, Number(body.water_consumed)) : current.water_consumed,
    body.walk_goal_minutes !== undefined ? Number(body.walk_goal_minutes) : current.walk_goal_minutes,
    body.walk_completed_minutes !== undefined ? Math.max(0, Number(body.walk_completed_minutes)) : current.walk_completed_minutes,
    body.sleep_goal_hours !== undefined ? Number(body.sleep_goal_hours) : current.sleep_goal_hours,
    body.sleep_logged_hours !== undefined ? Math.max(0, Number(body.sleep_logged_hours)) : current.sleep_logged_hours,
    body.morning_reminder_time ?? current.morning_reminder_time,
    body.water_reminder_interval_mins !== undefined ? Number(body.water_reminder_interval_mins) : current.water_reminder_interval_mins,
    body.exercise_reminder_time ?? current.exercise_reminder_time,
    body.sleep_reminder_time ?? current.sleep_reminder_time,
    JSON.stringify(updatedMeds),
    body.reminders_enabled !== undefined ? (body.reminders_enabled ? 1 : 0) : current.reminders_enabled,
    body.sms_digest_enabled !== undefined ? (body.sms_digest_enabled ? 1 : 0) : (current.sms_digest_enabled ?? 0),
    nextDigestTime,
    timeChanged && !body.send_sms_now ? 1 : 0,
    user.id
  );

  const updated = getOrCreateRoutine(user.id);
  syncDailyLog(user.id, updated);

  let smsLog = null;
  let smsError = '';
  if (body.send_sms_now) {
    try {
      smsLog = await sendDailyWellnessSmsForUser(user.id, 'routine_saved');
    } catch (err) {
      smsError = err.message;
    }
  }

  return NextResponse.json({ routine: updated, smsLog, smsError, message: 'Daily routine updated.' });
}
