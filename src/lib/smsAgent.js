import nodemailer from 'nodemailer';
import db from './db.js';
import { buildPersonalizedNutrition } from './healthData.js';
import { createNotification, getIO } from './socket.js';

function getLocalDateStr(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hasSmsSettings() {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
}

export function normalizePhone(phone) {
  const cleaned = String(phone || '').replace(/[\s()-]/g, '').trim();
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  return cleaned;
}

export async function sendRawSms(phone, body) {
  const normalized = normalizePhone(phone);
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error('Add your phone number with its country code in your VitalCare profile.');
  }
  if (!hasSmsSettings()) throw new Error('SMS delivery needs a configured Twilio sender.');
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = process.env;
  const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
    body: new URLSearchParams({ To: normalized, From: from, Body: body }),
    signal: AbortSignal.timeout(20000)
  });
  const result = await response.json();
  if (!response.ok || !result.sid || ['failed', 'undelivered', 'canceled'].includes(result.status)) {
    const code = result.code || result.error_code || response.status;
    const msg =
      Number(code) === 21608
        ? `Twilio trial accounts only send carrier SMS to verified numbers (code 21608). Verify ${normalized} in Twilio Console or update your Profile phone.`
        : `SMS provider rejected the message (code ${code}).`;
    const err = new Error(msg);
    err.code = code;
    throw err;
  }
  return result.sid;
}

export async function sendDailyWellnessSmsForUser(userId, triggerType = 'manual') {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user || !user.is_active) {
    throw new Error('User account not found or inactive.');
  }

  let routine = db.prepare('SELECT * FROM daily_routines WHERE user_id = ?').get(userId);
  if (!routine) {
    db.prepare('INSERT INTO daily_routines (user_id, medicine_reminders_json) VALUES (?, ?)').run(
      userId,
      '[]'
    );
    routine = db.prepare('SELECT * FROM daily_routines WHERE user_id = ?').get(userId);
  }

  const medicineReminders = JSON.parse(routine.medicine_reminders_json || '[]');
  const nutrition = buildPersonalizedNutrition({
    dietaryPreference: user.dietary_preference || 'both',
    allergies: user.allergies || ''
  });

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[new Date().getDay()];
  const todayPlan =
    nutrition.weeklyPlan.find((p) => p.day === todayName) || nutrition.weeklyPlan[0];

  const rawOrders = db
    .prepare(`
      SELECT o.id, o.order_number, o.status, o.prescription_status, o.requires_prescription,
             p.store_name AS pharmacy_name
      FROM orders o
      JOIN pharmacies p ON o.pharmacy_id = p.id
      WHERE o.patient_id = ?
      ORDER BY o.id DESC
      LIMIT 5
    `)
    .all(userId);

  const phone = (user.phone || '').replace(/[\s().-]/g, '');
  const subject = 'VitalCare daily digest';
  const sections = [
    `VitalCare | ${todayPlan.day}`,
    `Water: ${routine.water_goal_glasses} glasses. Walk: ${routine.walk_goal_minutes} min. Sleep: ${routine.sleep_goal_hours} hours.`,
    `Meals: ${todayPlan.breakfast.name}, ${todayPlan.lunch.name}, ${todayPlan.snack.name}, ${todayPlan.dinner.name}.`,
    'Medicines: ' + (medicineReminders.map(m => [m.name, m.dosage, m.time].filter(Boolean).join(' ')).join(', ') || 'None scheduled.'),
    'Orders: ' + (rawOrders.map(o => `${o.order_number} (${o.status})`).join(', ') || 'None.')
  ];
  const summary = sections.join('\n');
  const body = summary.length <= 1500 ? summary : sections.slice(0, 2).join('\n') + '\nOpen VitalCare for your full meal, medicine and order details.';
  let providerId = '';
  let errorMessage = '';
  let status = 'submitted';
  let fallbackNotice = '';

  try {
    providerId = await sendRawSms(phone, body);
  } catch (err) {
    errorMessage = err.message;
    const isTrialUnverified = Number(err.code) === 21608 || /21608/.test(err.message || '');
    if (isTrialUnverified || !hasSmsSettings()) {
      status = 'preview';
      // Deliver via SMTP email when configured so the patient/owner still receives the digest
      if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        const targetEmail =
          user.email && !user.email.endsWith('@vitalcare.com') ? user.email : process.env.SMTP_USER;
        try {
          const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true',
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          });
          await transporter.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: targetEmail,
            subject: `${subject} (${todayPlan.day})`,
            text: body
          });
          status = 'email_fallback';
        } catch {
          // Keep preview status if SMTP also fails
        }
      }
      fallbackNotice = isTrialUnverified
        ? `Saved in SMS history & sent to your alerts (Twilio trial code 21608: verify ${phone || 'this number'} in Twilio Console for carrier SMS).`
        : 'Saved in SMS history & sent to your in-app alerts.';
    } else {
      status = 'failed';
    }
  }

  const result = db.prepare(`
    INSERT INTO sms_logs (user_id, recipient_phone, subject, text_summary, trigger_type, provider_id, status, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(userId, phone, subject, body, triggerType, providerId, status, errorMessage);

  if (status === 'failed') throw new Error(errorMessage);
  db.prepare('UPDATE daily_routines SET last_sms_sent_date = ? WHERE user_id = ?').run(getLocalDateStr(), userId);

  const logEntry = db.prepare('SELECT * FROM sms_logs WHERE id = ?').get(result.lastInsertRowid);
  if (fallbackNotice) {
    logEntry.notice = fallbackNotice;
  }

  createNotification({
    userId,
    title: status === 'submitted' ? 'Daily SMS submitted' : 'Daily Food & Rx Digest Ready',
    message:
      status === 'submitted'
        ? `Your personalized daily food, routine & medicine digest was submitted for SMS delivery to ${phone}.`
        : `${todayPlan.day} digest logged for ${phone || 'your profile'}. Open Routine -> View SMS to read full details.`,
    type: 'nutrition'
  });

  const io = getIO();
  if (io) {
    io.to(`user:${userId}`).emit('sms:submitted', logEntry);
  }

  return logEntry;
}

export async function runDailySmsAgentBatch(triggerType = 'scheduled_daily') {
  const candidates = db
    .prepare(`
      SELECT u.id
      FROM users u
      JOIN daily_routines r ON r.user_id = u.id
      WHERE u.role = 'patient'
        AND u.is_active = 1
        AND u.notification_consent = 1
        AND r.sms_digest_enabled = 1
    `)
    .all();

  const results = [];
  for (const row of candidates) {
    try {
      const log = await sendDailyWellnessSmsForUser(row.id, triggerType);
      results.push({ userId: row.id, phone: log.recipient_phone, status: log.status });
    } catch (err) {
      results.push({ userId: row.id, status: 'failed', error: err.message });
    }
  }
  return results;
}

let tickRunning = false;
async function runScheduledTick() {
  if (tickRunning || !hasSmsSettings()) return;
  tickRunning = true;
  try {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentHHMM = `${hh}:${mm}`;
    const todayDate = getLocalDateStr(now);

    const dueUsers = db
      .prepare(`
        SELECT u.id, COALESCE(r.email_digest_time, '08:00') AS scheduled_time
        FROM users u
        JOIN daily_routines r ON r.user_id = u.id
        WHERE u.role = 'patient'
          AND u.is_active = 1
          AND u.notification_consent = 1
          AND r.sms_digest_enabled = 1
          AND COALESCE(r.email_digest_time, '08:00') <= ?
          AND COALESCE(r.last_sms_sent_date, '') != ?
          AND NOT EXISTS (
            SELECT 1 FROM sms_logs l WHERE l.user_id = u.id
              AND l.trigger_type = 'scheduled_daily' AND l.status = 'failed'
              AND l.created_at > datetime('now', '-30 minutes')
          )
      `)
      .all(currentHHMM, todayDate);

    for (const row of dueUsers) {
      try {
        await sendDailyWellnessSmsForUser(row.id, 'scheduled_daily');
      } catch (err) {
        console.error('[SmsAgent] Scheduled submission failed:', err.message);
      }
    }
  } catch (err) {
    console.error('Daily SMS agent scheduler tick error:', err);
  } finally {
    tickRunning = false;
  }
}

export function startDailySmsScheduler() {
  if (globalThis.__vitalcareSchedulerStarted) return;
  globalThis.__vitalcareSchedulerStarted = true;

  setTimeout(runScheduledTick, 2500);
  setInterval(runScheduledTick, 15 * 1000);
}
