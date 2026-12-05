import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { DAILY_HEALTH_TIPS, NUTRITION_DISCLAIMER, buildPersonalizedNutrition } from '@/lib/healthData';
import { buildMlHealthInsights } from '@/lib/healthMl';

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
  } else if (routine.log_date !== today) {
    const meds = JSON.parse(routine.medicine_reminders_json || '[]').map((m) => ({ ...m, takenToday: false }));
    db.prepare(`
      UPDATE daily_routines
      SET water_consumed = 0, walk_completed_minutes = 0, sleep_logged_hours = 0,
          medicine_reminders_json = ?, log_date = ?
      WHERE user_id = ?
    `).run(JSON.stringify(meds), today, userId);
    routine = db.prepare('SELECT * FROM daily_routines WHERE user_id = ?').get(userId);
  }

  return {
    ...routine,
    medicine_reminders: JSON.parse(routine.medicine_reminders_json || '[]')
  };
}

export async function GET(request) {
  const { user: authUser, error } = requireAuth(request);
  if (error) return error;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id);
  const routine = getOrCreateRoutine(authUser.id);
  const history = db
    .prepare('SELECT * FROM daily_health_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 7')
    .all(authUser.id)
    .reverse();

  const nutrition = buildPersonalizedNutrition({
    dietaryPreference: user.dietary_preference || 'both',
    allergies: user.allergies || ''
  });

  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayName = dayNames[new Date().getDay()];
  const todayPlan = nutrition.weeklyPlan.find((p) => p.day === todayName) || nutrition.weeklyPlan[0];

  const meds = routine.medicine_reminders;
  const medsTaken = meds.filter((m) => m.takenToday).length;

  const waterScore = Math.min(100, Math.round((routine.water_consumed / Math.max(1, routine.water_goal_glasses)) * 100));
  const walkScore = Math.min(100, Math.round((routine.walk_completed_minutes / Math.max(1, routine.walk_goal_minutes)) * 100));
  const sleepScore = Math.min(100, Math.round((routine.sleep_logged_hours / Math.max(1, routine.sleep_goal_hours)) * 100));
  const medScore = meds.length > 0 ? Math.round((medsTaken / meds.length) * 100) : 100;
  const overallProgress = Math.round((waterScore + walkScore + sleepScore + medScore) / 4);

  const dailyMessages = [
    `Good morning, ${user.name.split(' ')[0]}! Start your day with a glass of water.`,
    'Remember to take your prescribed medicine on schedule.',
    "Today's recommendation: Eat fresh fruits and vegetables.",
    `Walk for ${routine.walk_goal_minutes} minutes to maintain an active lifestyle.`,
    'Remember to get 7–9 hours of sleep.'
  ];

  const mlInsights = buildMlHealthInsights({ routine, history });

  return NextResponse.json({
    routine,
    progress: { overall: overallProgress, water: waterScore, walk: walkScore, sleep: sleepScore, medicine: medScore },
    history,
    tips: DAILY_HEALTH_TIPS,
    dailyMessages,
    todayMeals: todayPlan,
    mlInsights,
    disclaimer: NUTRITION_DISCLAIMER
  });
}
