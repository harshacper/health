import db, { initSchema } from './db.js';
import { buildPersonalizedNutrition } from './healthData.js';
import { buildMlHealthInsights } from './healthMl.js';
import { getOrCreateRoutine } from './routineHelper.js';
import { hasSmsSettings, normalizePhone } from './smsAgent.js';
import { createNotification } from './socket.js';

function formatTimeSpoken(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '8 AM';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return m === 0 ? `${hour12} ${suffix}` : `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function buildDailyRoutineCallPayload(userId) {
  initSchema();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!user) throw new Error('User account not found.');

  const routine = getOrCreateRoutine(userId);
  const history = db
    .prepare('SELECT * FROM daily_health_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 7')
    .all(userId)
    .reverse();

  const nutrition = buildPersonalizedNutrition({
    dietaryPreference: user.dietary_preference || 'both',
    allergies: user.allergies || ''
  });
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[new Date().getDay()];
  const todayPlan = nutrition.weeklyPlan.find((p) => p.day === todayName) || nutrition.weeklyPlan[0];

  const ml = buildMlHealthInsights({ routine, history });
  const meds = routine.medicine_reminders || [];
  const pendingMeds = meds.filter((m) => !m.takenToday);
  const firstName = (user.name || 'Friend').split(' ')[0];

  const medSentence = pendingMeds.length
    ? `You have ${pendingMeds.length} medicine reminder remaining today: ${pendingMeds
        .map((m) => `${m.name} at ${formatTimeSpoken(m.time)}`)
        .join(', ')}.`
    : 'All of your scheduled medicines are already taken for today.';

  const script = [
    `Hello ${firstName}, this is your VitalCare AI Care Assistant calling with your daily routine for ${todayPlan.day}.`,
    `Your hydration goal is ${routine.water_goal_glasses} glasses of water, and you have logged ${routine.water_consumed} so far.`,
    `Your walk goal is ${routine.walk_goal_minutes} minutes, with ${routine.walk_completed_minutes} minutes completed, and your sleep goal is ${routine.sleep_goal_hours} hours.`,
    medSentence,
    `For today's meals, we suggest ${todayPlan.breakfast.name} for breakfast, ${todayPlan.lunch.name} for lunch, and ${todayPlan.dinner.name} for dinner.`,
    `Our machine learning wellness forecast predicts ${ml.forecast.predictedTomorrowScore} percent for tomorrow, with ${ml.risk.riskLevel} adherence risk. ${ml.risk.recommendation}`,
    `Thank you for staying healthy with VitalCare. Goodbye!`
  ].join(' ');

  return { user, routine, todayPlan, ml, script };
}

export function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRoutineTwiml(script) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Polly.Aditi" language="en-IN">${escapeXml(script)}</Say>
  <Pause length="1"/>
  <Hangup/>
</Response>`;
}

/**
 * Initiates an outbound Twilio Programmable Voice call that reads the user's daily routine
 * and hangs up (<Hangup/>), falling back gracefully to an interactive in-app AI call on trial 21608.
 */
export async function triggerRoutineVoiceCall({ userId, targetPhone = '' }) {
  const { user, routine, todayPlan, ml, script } = buildDailyRoutineCallPayload(userId);
  const normalized = normalizePhone(targetPhone || user.phone || '');
  const twiml = buildRoutineTwiml(script);

  let callStatus = 'simulated_in_app';
  let callSid = '';
  let notice = '';

  if (hasSmsSettings() && /^\+[1-9]\d{7,14}$/.test(normalized)) {
    const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from } = process.env;
    try {
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Calls.json`,
        {
          method: 'POST',
          headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
          body: new URLSearchParams({ To: normalized, From: from, Twiml: twiml }),
          signal: AbortSignal.timeout(20000)
        }
      );
      const data = await response.json();
      if (response.ok && data.sid) {
        callStatus = 'initiated';
        callSid = data.sid;
        notice = `Dialing ${normalized} via Twilio Voice. The call will read your routine and hang up automatically.`;
      } else {
        const code = data.code || data.error_code || response.status;
        notice =
          Number(code) === 21608
            ? `Twilio trial code 21608 (verify ${normalized} in Twilio Console for carrier calls). Playing live in-app AI Voice Call and auto-ending after reading.`
            : `Twilio call fallback (code ${code}). Playing live in-app AI Voice Call now.`;
      }
    } catch (err) {
      notice = `Network call fallback (${err.message}). Playing live in-app AI Voice Call now.`;
    }
  } else {
    notice = 'Playing live in-app AI Voice Call with your daily routine and ML forecast, then auto-cutting the call.';
  }

  db.prepare(`
    INSERT INTO sms_logs (user_id, recipient_phone, subject, text_summary, trigger_type, provider_id, status, error_message)
    VALUES (?, ?, ?, ?, 'voice_call_agent', ?, ?, ?)
  `).run(
    userId,
    normalized || user.email,
    `AI Voice Call: Daily Routine (${todayPlan.day})`,
    script,
    callSid,
    callStatus === 'initiated' ? 'submitted' : 'preview',
    callStatus === 'initiated' ? '' : notice
  );

  createNotification({
    userId,
    title: callStatus === 'initiated' ? 'AI Routine Call Placed' : 'AI Routine Voice Call Ready',
    message:
      callStatus === 'initiated'
        ? `VitalCare AI called ${normalized} with your ${todayPlan.day} routine and hung up after reading.`
        : `AI Routine Call ran for ${user.name} (${todayPlan.day}) with ML wellness forecast ${ml.forecast.predictedTomorrowScore}%.`,
    type: 'health'
  });

  return {
    callStatus,
    callSid,
    phone: normalized || user.phone || '',
    autoHangup: true,
    notice,
    script,
    routine,
    todayPlan,
    ml
  };
}
