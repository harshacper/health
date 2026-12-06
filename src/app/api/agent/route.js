import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { dispatchEmergencySos } from '@/lib/emergencySos';
import { buildPersonalizedNutrition } from '@/lib/healthData';
import { getOrCreateRoutine, syncDailyLog } from '@/lib/routineHelper';
import { buildMlHealthInsights } from '@/lib/healthMl';
import { createNotification } from '@/lib/socket';
import { parseVoiceCommand } from '@/lib/voiceAgentParser';
import { triggerRoutineVoiceCall } from '@/lib/voiceCallAgent';

function formatTime12h(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || '';
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function findMatchingMedicine(query) {
  if (!query) return null;
  const words = query.split(/\s+/).filter((w) => w.length >= 2);
  const allMeds = db
    .prepare(`
      SELECT m.*, p.store_name AS pharmacy_name
      FROM medicines m
      JOIN pharmacies p ON m.pharmacy_id = p.id
      WHERE m.stock > 0
      ORDER BY m.id ASC
    `)
    .all();

  let best = null;
  let bestScore = 0;
  for (const med of allMeds) {
    const haystack = `${med.name} ${med.generic_name} ${med.category} ${med.description}`.toLowerCase();
    let score = 0;
    if (haystack.includes(query.toLowerCase())) score += 10;
    for (const word of words) {
      if (haystack.includes(word)) score += 3;
    }
    if (score > bestScore) {
      bestScore = score;
      best = med;
    }
  }
  return bestScore > 0 ? best : null;
}

export async function POST(request) {
  try {
    initSchema();
    const authUser = getAuthUser(request);
    const body = await request.json().catch(() => ({}));
    const transcript = String(body.transcript || '').trim();

    const parsed = parseVoiceCommand(transcript);

    if (parsed.intent === 'empty') {
      return NextResponse.json({
        intent: 'empty',
        badge: 'Listening',
        replyText: 'Please tap Speak Now and tell me what you need, such as logging water, setting a medicine reminder, ordering medicine, or booking a doctor checkup.'
      });
    }

    // 1. Emergency SOS
    if (parsed.intent === 'emergency') {
      const sosResult = await dispatchEmergencySos({
        authUser,
        payload: {
          category: 'Voice SOS Emergency',
          message: transcript,
          location: body.location || null
        }
      });
      return NextResponse.json({
        intent: 'emergency',
        badge: `SOS Sent (#${sosResult.ticketId})`,
        sosResult,
        callLinks: ['108', '112'],
        replyText: `This sounds urgent. I have sent an emergency SOS alert under ticket number ${sosResult.ticketId} to VitalCare coordinators, partner pharmacies, responders, and your emergency contact. Please tap Call 108 for an ambulance or 112 right away.`
      });
    }

    // 1b. AI Outbound Routine Voice Call (speaks routine & auto-cuts call)
    if (parsed.intent === 'voice_call') {
      if (!authUser) {
        return NextResponse.json({
          intent: 'auth_required',
          badge: 'Sign In Needed',
          navigateTo: '/auth',
          replyText: 'Please sign in first so I can call you with your personal daily routine.'
        });
      }
      const lower = transcript.toLowerCase();
      const callMode = /\b(right now|this time|that time|current time|now)\b/i.test(lower)
        ? 'current_time'
        : /\b(full|whole|entire|daily plan)\b/i.test(lower)
          ? 'daily_plan'
          : 'smart';
      const callData = await triggerRoutineVoiceCall({
        userId: authUser.id,
        callMode,
        tzOffsetMinutes: typeof body.tzOffsetMinutes === 'number' ? body.tzOffsetMinutes : undefined
      });
      return NextResponse.json({
        intent: 'voice_call',
        badge: callData.callStatus === 'initiated' ? 'Calling Phone...' : `${callData.clock?.periodTitle || 'AI Call Active'}`,
        voiceCall: callData,
        mlInsights: callData.ml,
        mlConfidence: parsed.mlConfidence,
        replyText: callData.notice
      });
    }

    // 1c. ML Wellness Forecast & Habit Risk Analysis
    if (parsed.intent === 'ml_insights') {
      if (!authUser) {
        return NextResponse.json({
          intent: 'auth_required',
          badge: 'Sign In Needed',
          navigateTo: '/auth',
          replyText: 'Please sign in so our machine learning model can analyze your daily routine and health logs.'
        });
      }
      const routine = getOrCreateRoutine(authUser.id);
      const history = db
        .prepare('SELECT * FROM daily_health_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 7')
        .all(authUser.id)
        .reverse();
      const ml = buildMlHealthInsights({ routine, history });
      return NextResponse.json({
        intent: 'ml_insights',
        badge: `ML Forecast: ${ml.forecast.predictedTomorrowScore}%`,
        mlInsights: ml,
        mlConfidence: parsed.mlConfidence,
        replyText: ml.summaryText
      });
    }

    // 2. Book Doctor Checkup / Support Consultation
    if (parsed.intent === 'book_appointment') {
      if (!authUser) {
        return NextResponse.json({
          intent: 'auth_required',
          badge: 'Sign In Needed',
          navigateTo: '/auth',
          replyText: 'Please sign in first so I can book your doctor checkup under your profile. I am opening the Sign In page for you.'
        });
      }
      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
      const timeNote = parsed.preferredTime ? ` at ${formatTime12h(parsed.preferredTime)}` : '';
      const subject = `Senior Voice Booking: Doctor Checkup${timeNote}`;
      const message = `Voice request from ${user.name}${user.phone ? ` (${user.phone})` : ''}: "${transcript}"`;

      const info = db
        .prepare(`
          INSERT INTO support_tickets (user_id, name, email, category, subject, message, status)
          VALUES (?, ?, ?, 'Doctor Appointment', ?, ?, 'open')
        `)
        .run(user.id, user.name, user.email, subject, message);

      const ticketId = Number(info.lastInsertRowid);
      const admins = db.prepare("SELECT id FROM users WHERE role = 'admin' AND is_active = 1").all();
      for (const admin of admins) {
        createNotification({
          userId: admin.id,
          title: `New Doctor Checkup Request (#${ticketId})`,
          message: `${user.name} requested via Voice Assistant: "${transcript}"`,
          type: 'support'
        });
      }

      return NextResponse.json({
        intent: 'book_appointment',
        badge: `Booked (#${ticketId})`,
        ticketId,
        replyText: `I have booked your doctor checkup request${timeNote}. Your request number is ${ticketId}, and our care team has been notified.`
      });
    }

    // 3. Order / Find Medicine
    if (parsed.intent === 'order_medicine') {
      const med = findMatchingMedicine(parsed.query);
      if (!med) {
        return NextResponse.json({
          intent: 'order_medicine_not_found',
          badge: 'Browse Store',
          navigateTo: parsed.query ? `/store?search=${encodeURIComponent(parsed.query)}` : '/store',
          replyText: parsed.query
            ? `I could not find ${parsed.query} in stock right now. Let me open the Medicine Store so you can see available options.`
            : 'Let me open the Medicine Store so you can pick the medicine you need.'
        });
      }
      const finalPrice = (med.price * (1 - (med.discount_percent || 0) / 100)).toFixed(2);
      return NextResponse.json({
        intent: 'order_medicine',
        badge: 'Added to Cart',
        addToCartMedicine: med,
        addToCartQty: parsed.quantity,
        replyText: `I found ${med.name} for ${finalPrice} rupees and added ${parsed.quantity} to your cart. Tap Checkout whenever you are ready to place the order.`
      });
    }

    // 4. Track Order
    if (parsed.intent === 'track_order') {
      if (!authUser) {
        return NextResponse.json({
          intent: 'auth_required',
          badge: 'Sign In Needed',
          navigateTo: '/auth',
          replyText: 'Please sign in first so I can check your medicine orders.'
        });
      }
      const latest = db
        .prepare(`
          SELECT o.id, o.order_number, o.status, o.total_amount, p.store_name AS pharmacy_name
          FROM orders o
          JOIN pharmacies p ON o.pharmacy_id = p.id
          WHERE o.patient_id = ?
          ORDER BY o.id DESC
          LIMIT 1
        `)
        .get(authUser.id);
      if (!latest) {
        return NextResponse.json({
          intent: 'track_order',
          badge: 'No Orders Yet',
          replyText: 'You do not have any medicine orders yet. You can ask me to order a medicine anytime.'
        });
      }
      return NextResponse.json({
        intent: 'track_order',
        badge: latest.status,
        navigateTo: `/orders/${latest.id}`,
        replyText: `Your latest order ${latest.order_number} from ${latest.pharmacy_name} is currently ${latest.status}, for ${latest.total_amount.toFixed(2)} rupees.`
      });
    }

    // 5. Routine & Health Actions
    if (
      [
        'log_water',
        'set_water_goal',
        'log_walk',
        'set_walk_goal',
        'log_sleep',
        'set_sleep_time',
        'set_morning_time',
        'set_exercise_time',
        'add_medicine_reminder',
        'mark_medicine_taken',
        'health_summary'
      ].includes(parsed.intent)
    ) {
      if (!authUser) {
        return NextResponse.json({
          intent: 'auth_required',
          badge: 'Sign In Needed',
          navigateTo: '/auth',
          replyText: 'Please sign in to your VitalCare account so I can save or read your daily routine.'
        });
      }
      const routine = getOrCreateRoutine(authUser.id);
      const meds = routine.medicine_reminders || [];

      if (parsed.intent === 'log_water') {
        const nextWater = routine.water_consumed + Math.max(1, Math.round(parsed.amount));
        db.prepare('UPDATE daily_routines SET water_consumed = ? WHERE user_id = ?').run(nextWater, authUser.id);
        const updated = getOrCreateRoutine(authUser.id);
        syncDailyLog(authUser.id, updated);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Water: ${updated.water_consumed}/${updated.water_goal_glasses}`,
          routineUpdated: true,
          replyText: `Well done! I logged ${Math.max(1, Math.round(parsed.amount))} glass of water. You have had ${updated.water_consumed} out of ${updated.water_goal_glasses} glasses today.`
        });
      }

      if (parsed.intent === 'set_water_goal') {
        const goal = Math.max(1, Math.min(20, Math.round(parsed.amount)));
        db.prepare('UPDATE daily_routines SET water_goal_glasses = ? WHERE user_id = ?').run(goal, authUser.id);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Water Goal: ${goal}`,
          routineUpdated: true,
          replyText: `Got it. Your daily water goal is now set to ${goal} glasses.`
        });
      }

      if (parsed.intent === 'log_walk') {
        const mins = Math.max(1, Math.round(parsed.minutes));
        const nextWalk = routine.walk_completed_minutes + mins;
        db.prepare('UPDATE daily_routines SET walk_completed_minutes = ? WHERE user_id = ?').run(nextWalk, authUser.id);
        const updated = getOrCreateRoutine(authUser.id);
        syncDailyLog(authUser.id, updated);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Walk: ${updated.walk_completed_minutes}/${updated.walk_goal_minutes}m`,
          routineUpdated: true,
          replyText: `Great job walking! I added ${mins} minutes. You have walked ${updated.walk_completed_minutes} minutes out of your ${updated.walk_goal_minutes} minute goal today.`
        });
      }

      if (parsed.intent === 'set_walk_goal') {
        const goal = Math.max(5, Math.min(180, Math.round(parsed.minutes)));
        db.prepare('UPDATE daily_routines SET walk_goal_minutes = ? WHERE user_id = ?').run(goal, authUser.id);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Walk Goal: ${goal}m`,
          routineUpdated: true,
          replyText: `Your daily walking goal is now set to ${goal} minutes.`
        });
      }

      if (parsed.intent === 'log_sleep') {
        const hrs = Math.max(0.5, Math.min(16, Number(parsed.hours)));
        db.prepare('UPDATE daily_routines SET sleep_logged_hours = ? WHERE user_id = ?').run(hrs, authUser.id);
        const updated = getOrCreateRoutine(authUser.id);
        syncDailyLog(authUser.id, updated);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Sleep: ${hrs}h`,
          routineUpdated: true,
          replyText: `I logged ${hrs} hours of sleep for today.`
        });
      }

      if (parsed.intent === 'set_sleep_time') {
        db.prepare('UPDATE daily_routines SET sleep_reminder_time = ?, reminders_enabled = 1 WHERE user_id = ?').run(
          parsed.time,
          authUser.id
        );
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Bedtime: ${formatTime12h(parsed.time)}`,
          routineUpdated: true,
          replyText: `Your bedtime reminder is set for ${formatTime12h(parsed.time)} every night.`
        });
      }

      if (parsed.intent === 'set_morning_time') {
        db.prepare('UPDATE daily_routines SET morning_reminder_time = ?, reminders_enabled = 1 WHERE user_id = ?').run(
          parsed.time,
          authUser.id
        );
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Morning: ${formatTime12h(parsed.time)}`,
          routineUpdated: true,
          replyText: `Your morning routine reminder is now set for ${formatTime12h(parsed.time)}.`
        });
      }

      if (parsed.intent === 'set_exercise_time') {
        db.prepare('UPDATE daily_routines SET exercise_reminder_time = ?, reminders_enabled = 1 WHERE user_id = ?').run(
          parsed.time,
          authUser.id
        );
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Walk Time: ${formatTime12h(parsed.time)}`,
          routineUpdated: true,
          replyText: `Your daily walk reminder is set for ${formatTime12h(parsed.time)}.`
        });
      }

      if (parsed.intent === 'add_medicine_reminder') {
        const cleanName = parsed.medName.slice(0, 60);
        const nextMeds = [
          ...meds,
          {
            id: `rem-${Date.now()}`,
            name: cleanName,
            dosage: 'Voice reminder',
            time: parsed.time,
            takenToday: false
          }
        ];
        db.prepare('UPDATE daily_routines SET medicine_reminders_json = ?, reminders_enabled = 1 WHERE user_id = ?').run(
          JSON.stringify(nextMeds),
          authUser.id
        );
        const updated = getOrCreateRoutine(authUser.id);
        syncDailyLog(authUser.id, updated);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Reminder: ${formatTime12h(parsed.time)}`,
          routineUpdated: true,
          replyText: `Done! I added a daily reminder for ${cleanName} at ${formatTime12h(parsed.time)}.`
        });
      }

      if (parsed.intent === 'mark_medicine_taken') {
        const nextIdx = meds.findIndex((m) => !m.takenToday);
        if (nextIdx === -1) {
          return NextResponse.json({
            intent: parsed.intent,
            badge: 'All Taken',
            replyText: 'All of your scheduled medicines are already marked as taken for today.'
          });
        }
        const targetMed = meds[nextIdx];
        const nextMeds = meds.map((m, idx) => (idx === nextIdx ? { ...m, takenToday: true } : m));
        db.prepare('UPDATE daily_routines SET medicine_reminders_json = ? WHERE user_id = ?').run(
          JSON.stringify(nextMeds),
          authUser.id
        );
        const updated = getOrCreateRoutine(authUser.id);
        syncDailyLog(authUser.id, updated);
        return NextResponse.json({
          intent: parsed.intent,
          badge: `Taken: ${targetMed.name}`,
          routineUpdated: true,
          replyText: `Great! I marked ${targetMed.name} as taken for today.`
        });
      }

      // health_summary
      const remainingMeds = meds.filter((m) => !m.takenToday);
      const medMsg = remainingMeds.length
        ? `You still have ${remainingMeds.length} medicine reminder left today: ${remainingMeds.map((m) => `${m.name} at ${formatTime12h(m.time)}`).join(', ')}.`
        : 'All your medicines are marked as taken today.';
      return NextResponse.json({
        intent: 'health_summary',
        badge: 'Today Summary',
        replyText: `Today you have drunk ${routine.water_consumed} of ${routine.water_goal_glasses} glasses of water, walked ${routine.walk_completed_minutes} of ${routine.walk_goal_minutes} minutes, and logged ${routine.sleep_logged_hours} hours of sleep. ${medMsg}`
      });
    }

    // 6. Food & Nutrition Advice
    if (parsed.intent === 'nutrition_advice') {
      const user = authUser ? db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id) : null;
      const nutrition = buildPersonalizedNutrition({
        dietaryPreference: user?.dietary_preference || 'both',
        allergies: user?.allergies || ''
      });
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const todayName = dayNames[new Date().getDay()];
      const plan = nutrition.weeklyPlan.find((p) => p.day === todayName) || nutrition.weeklyPlan[0];
      return NextResponse.json({
        intent: 'nutrition_advice',
        badge: `${plan.day} Meals`,
        replyText: `For ${plan.day}, I recommend ${plan.breakfast.name} for breakfast, ${plan.lunch.name} for lunch, ${plan.snack.name} for a snack, and ${plan.dinner.name} for dinner.`
      });
    }

    // 7. Page Navigation
    if (parsed.intent === 'navigate') {
      return NextResponse.json({
        intent: 'navigate',
        badge: parsed.label,
        navigateTo: parsed.path,
        replyText: `Opening ${parsed.label} for you now.`
      });
    }

    // Fallback help
    return NextResponse.json({
      intent: 'unknown',
      badge: 'Care Assistant',
      replyText: 'I heard you, and I can help with your daily care. Try saying: Log 1 glass of water, Remind me to take medicine at 8 AM, Order Vitamin D3, Book a doctor checkup, Track my order, or Emergency SOS.'
    });
  } catch (err) {
    console.error('Voice agent error:', err);
    return NextResponse.json(
      { error: 'The voice assistant had trouble processing that. Please try again.' },
      { status: 500 }
    );
  }
}
