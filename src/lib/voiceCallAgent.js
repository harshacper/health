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

function toMinutes(hhmm, fallback = 480) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return fallback;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Computes the user's local wall-clock date/hour.
 * Defaults to India Standard Time (+05:30) when called without client offset on UTC servers.
 */
function resolveLocalClock(tzOffsetMinutes) {
  const nowUtcMs = Date.now();
  const offsetFromUtcMins =
    typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
      ? -tzOffsetMinutes
      : 330; // Default IST (+05:30)
  const shifted = new Date(nowUtcMs + offsetFromUtcMins * 60000);
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const dayIndex = shifted.getUTCDay();
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 || 12;
  const currentTimeLabel = `${hour12}:${String(minute).padStart(2, '0')} ${suffix}`;

  let periodKey = 'morning';
  let periodTitle = 'Morning Routine';
  if (hour >= 12 && hour < 17) {
    periodKey = 'afternoon';
    periodTitle = 'Afternoon Routine';
  } else if (hour >= 17 && hour < 21) {
    periodKey = 'evening';
    periodTitle = 'Evening Routine';
  } else if (hour >= 21 || hour < 5) {
    periodKey = 'night';
    periodTitle = 'Night & Bedtime Routine';
  }

  return { hour, minute, totalMins: hour * 60 + minute, dayIndex, currentTimeLabel, periodKey, periodTitle };
}

function getMedPeriod(hhmm) {
  const mins = toMinutes(hhmm, 540);
  if (mins < 720) return 'morning';
  if (mins < 1020) return 'afternoon';
  if (mins < 1260) return 'evening';
  return 'night';
}

export function buildDailyRoutineCallPayload(userId, options = {}) {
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

  const callMode = ['current_time', 'daily_plan', 'smart'].includes(options.callMode)
    ? options.callMode
    : 'smart';
  const clock = resolveLocalClock(options.tzOffsetMinutes);

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[clock.dayIndex];
  const todayPlan = nutrition.weeklyPlan.find((p) => p.day === todayName) || nutrition.weeklyPlan[0];

  const ml = buildMlHealthInsights({ routine, history });
  const meds = routine.medicine_reminders || [];
  const pendingMeds = meds.filter((m) => !m.takenToday);
  const firstName = (user.name || 'Friend').split(' ')[0];

  const remainingWater = Math.max(0, Number(routine.water_goal_glasses || 8) - Number(routine.water_consumed || 0));
  const remainingWalk = Math.max(0, Number(routine.walk_goal_minutes || 30) - Number(routine.walk_completed_minutes || 0));

  const formatMedList = (list) =>
    list.map((m) => `${m.name} (${m.dosage}) at ${formatTimeSpoken(m.time)}`).join(', ');

  const morningMeds = meds.filter((m) => getMedPeriod(m.time) === 'morning');
  const afternoonMeds = meds.filter((m) => getMedPeriod(m.time) === 'afternoon');
  const eveningMeds = meds.filter((m) => getMedPeriod(m.time) === 'evening');
  const nightMeds = meds.filter((m) => getMedPeriod(m.time) === 'night');
  const currentPeriodPendingMeds = pendingMeds.filter((m) => getMedPeriod(m.time) === clock.periodKey);

  const mealForPeriod = {
    morning: `For breakfast, have ${todayPlan.breakfast.name}.`,
    afternoon: `For lunch, have ${todayPlan.lunch.name}, plus ${todayPlan.snack.name} in the late afternoon.`,
    evening: `For dinner tonight, enjoy ${todayPlan.dinner.name}.`,
    night: `Keep dinner light (${todayPlan.dinner.name}) and hydrate gently before resting.`
  };

  const actionForPeriod = {
    morning: `Start your morning at ${formatTimeSpoken(routine.morning_reminder_time)} with warm water. You still have ${remainingWater} glasses of water left for today's ${routine.water_goal_glasses}-glass goal.`,
    afternoon: `Mid-day check: you have logged ${routine.water_consumed} of ${routine.water_goal_glasses} water glasses. Sip water every ${routine.water_reminder_interval_mins} minutes.`,
    evening:
      remainingWalk > 0
        ? `It is exercise walk time around ${formatTimeSpoken(routine.exercise_reminder_time)}. You still need ${remainingWalk} minutes of walking to finish today's ${routine.walk_goal_minutes}-minute goal.`
        : `Great job completing your ${routine.walk_goal_minutes}-minute walk today! Relax and prepare for dinner.`,
    night: `Bedtime is scheduled at ${formatTimeSpoken(routine.sleep_reminder_time)} for your ${routine.sleep_goal_hours}-hour sleep goal. Wind down away from screens.`
  };

  const currentMedLine = currentPeriodPendingMeds.length
    ? `Medicines due in this ${clock.periodKey} window: ${formatMedList(currentPeriodPendingMeds)}.`
    : pendingMeds.length
      ? `No dose is overdue for this ${clock.periodKey} slot; next pending dose later today: ${formatMedList(pendingMeds.slice(0, 2))}.`
      : 'All scheduled medicines for today are already marked taken.';

  const segments = [
    {
      id: 'greeting',
      title: `Right Now (${clock.currentTimeLabel} • ${todayPlan.day})`,
      periodLabel: clock.periodTitle,
      activeNow: true,
      text: `Hello ${firstName}, this is your VitalCare AI Care Assistant calling at ${clock.currentTimeLabel} with your ${todayPlan.day} ${clock.periodTitle.toLowerCase()}.`
    },
    {
      id: 'that_time',
      title: `This Time Action (${clock.periodTitle})`,
      periodLabel: 'Active Now',
      activeNow: true,
      text: `${actionForPeriod[clock.periodKey]} ${mealForPeriod[clock.periodKey]} ${currentMedLine}`
    },
    {
      id: 'morning',
      title: `Morning Plan (${formatTimeSpoken(routine.morning_reminder_time)})`,
      periodLabel: 'Morning',
      activeNow: clock.periodKey === 'morning',
      text: `Morning routine: wake up at ${formatTimeSpoken(routine.morning_reminder_time)}, breakfast is ${todayPlan.breakfast.name}${
        morningMeds.length ? `, and morning medicine: ${formatMedList(morningMeds)}` : ''
      }.`
    },
    {
      id: 'afternoon',
      title: 'Afternoon Plan (12:00 PM – 5:00 PM)',
      periodLabel: 'Afternoon',
      activeNow: clock.periodKey === 'afternoon',
      text: `Afternoon routine: lunch is ${todayPlan.lunch.name}, snack is ${todayPlan.snack.name}${
        afternoonMeds.length ? `, and afternoon medicine: ${formatMedList(afternoonMeds)}` : ''
      }.`
    },
    {
      id: 'evening',
      title: `Evening Plan (${formatTimeSpoken(routine.exercise_reminder_time)})`,
      periodLabel: 'Evening',
      activeNow: clock.periodKey === 'evening',
      text: `Evening routine: ${routine.walk_goal_minutes}-minute walk at ${formatTimeSpoken(routine.exercise_reminder_time)} (${routine.walk_completed_minutes} mins done), dinner is ${todayPlan.dinner.name}${
        eveningMeds.length ? `, and evening medicine: ${formatMedList(eveningMeds)}` : ''
      }.`
    },
    {
      id: 'night',
      title: `Night & Sleep (${formatTimeSpoken(routine.sleep_reminder_time)})`,
      periodLabel: 'Night',
      activeNow: clock.periodKey === 'night',
      text: `Night routine: bedtime at ${formatTimeSpoken(routine.sleep_reminder_time)} for ${routine.sleep_goal_hours} hours of sleep${
        nightMeds.length ? `, and night medicine: ${formatMedList(nightMeds)}` : ''
      }.`
    },
    {
      id: 'ml_tip',
      title: `ML Forecast (${ml.forecast.predictedTomorrowScore}% Tomorrow)`,
      periodLabel: 'ML Insight',
      activeNow: false,
      text: `Machine learning forecast: ${ml.forecast.predictedTomorrowScore} percent wellness tomorrow with ${ml.risk.riskLevel} adherence risk. Priority tip: ${ml.risk.recommendation}`
    },
    {
      id: 'closing',
      title: 'Auto-Cut Ending',
      periodLabel: 'Goodbye',
      activeNow: false,
      text: 'Thank you for staying healthy with VitalCare. Hanging up the call now. Goodbye!'
    }
  ];

  const selectedSegments =
    callMode === 'current_time'
      ? segments.filter((s) => ['greeting', 'that_time', 'ml_tip', 'closing'].includes(s.id))
      : callMode === 'daily_plan'
        ? segments.filter((s) => ['greeting', 'morning', 'afternoon', 'evening', 'night', 'ml_tip', 'closing'].includes(s.id))
        : segments;

  const script = selectedSegments.map((s) => s.text).join(' ');

  return {
    user,
    routine,
    todayPlan,
    ml,
    callMode,
    clock,
    segments: selectedSegments,
    allSegments: segments,
    script
  };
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
  <Pause length="1"/>
  <Say voice="Polly.Aditi" language="en-IN">${escapeXml(script)}</Say>
  <Pause length="1"/>
  <Hangup/>
</Response>`;
}

export async function getTwilioVerifiedNumbers() {
  if (!hasSmsSettings()) return [];
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token } = process.env;
  try {
    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/OutgoingCallerIds.json`,
      {
        headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
        signal: AbortSignal.timeout(10000)
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.outgoing_caller_ids || []).map((item) => ({
      phoneNumber: item.phone_number,
      friendlyName: item.friendly_name || item.phone_number
    }));
  } catch {
    return [];
  }
}

/**
 * Initiates an outbound Twilio Programmable Voice call that reads the user's time-aware
 * or full daily routine and hangs up (<Hangup/>), falling back cleanly to the live
 * interactive in-app AI Voice Call UI when carrier calling is unavailable on Twilio Trial.
 */
export async function triggerRoutineVoiceCall({ userId, targetPhone = '', callMode = 'smart', tzOffsetMinutes }) {
  const { user, routine, todayPlan, ml, clock, segments, allSegments, script } = buildDailyRoutineCallPayload(userId, {
    callMode,
    tzOffsetMinutes
  });
  const normalized = normalizePhone(targetPhone || user.phone || '');
  const twiml = buildRoutineTwiml(script);

  let callStatus = 'simulated_in_app';
  let callSid = '';
  let notice = '';
  let twilioErrorCode = 0;
  let twilioTrialRestricted = false;
  let verifiedNumbers = [];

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
        notice = `Dialing ${normalized} via Twilio Voice now — it will speak your ${clock.periodTitle.toLowerCase()} & daily routine and cut the call automatically.`;
      } else {
        twilioErrorCode = Number(data.code || data.error_code || response.status);
        if (twilioErrorCode === 21608 || twilioErrorCode === 21219) {
          twilioTrialRestricted = true;
          verifiedNumbers = await getTwilioVerifiedNumbers();
          notice = verifiedNumbers.length
            ? `Twilio Trial cannot ring unverified ${normalized}. Select verified phone ${verifiedNumbers[0].phoneNumber} to place a real carrier call, or listen live below.`
            : `Twilio Trial only dials numbers verified in Twilio Console (${normalized} is unverified).`;
        } else {
          notice = `Carrier call unavailable (code ${twilioErrorCode}). Running live in-app AI Voice Call for your ${clock.periodTitle}.`;
        }
      }
    } catch {
      notice = `Could not reach carrier right now. Running live in-app AI Voice Call for your ${clock.periodTitle}.`;
    }
  } else {
    verifiedNumbers = await getTwilioVerifiedNumbers();
    notice = /^\+[1-9]\d{7,14}$/.test(normalized)
      ? `Running live in-app AI Voice Call for your ${clock.periodTitle}.`
      : `Add a valid registered phone number with country code (e.g. +91...) to ring your mobile phone.`;
  }

  db.prepare(`
    INSERT INTO sms_logs (user_id, recipient_phone, subject, text_summary, trigger_type, provider_id, status, error_message)
    VALUES (?, ?, ?, ?, 'voice_call_agent', ?, ?, ?)
  `).run(
    userId,
    normalized || user.email,
    `AI Voice Call: ${clock.periodTitle} (${todayPlan.day})`,
    script,
    callSid,
    callStatus === 'initiated' ? 'submitted' : 'completed_in_app',
    twilioTrialRestricted ? `Twilio Trial 21219: verify ${normalized}` : ''
  );

  createNotification({
    userId,
    title: callStatus === 'initiated' ? `Calling ${normalized}` : `${clock.periodTitle} AI Call`,
    message:
      callStatus === 'initiated'
        ? `VitalCare AI dialed ${normalized} with your ${clock.periodTitle} (${todayPlan.day}) and auto-hangup.`
        : `AI Voice Call explained your ${clock.periodTitle} & ${todayPlan.day} plan (ML forecast: ${ml.forecast.predictedTomorrowScore}%).`,
    type: 'health'
  });

  return {
    callStatus,
    callSid,
    phone: normalized || user.phone || 'In-App Voice',
    autoHangup: true,
    twilioErrorCode,
    twilioTrialRestricted,
    verifiedNumbers,
    callMode,
    clock,
    notice,
    segments,
    allSegments,
    script,
    routine,
    todayPlan,
    ml
  };
}
