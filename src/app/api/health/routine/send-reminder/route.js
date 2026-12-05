import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { createNotification } from '@/lib/socket';

export async function POST(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const { kind = 'water' } = await request.json();
  const templates = {
    morning: {
      title: 'Morning Routine Reminder',
      message: 'Good morning! Start your day with a glass of water and light stretching.',
      type: 'health'
    },
    water: {
      title: 'Hydration Reminder',
      message: 'Time for a glass of water! Staying hydrated supports focus and kidney health.',
      type: 'water'
    },
    exercise: {
      title: 'Daily Activity Reminder',
      message: 'Walk for 30 minutes to maintain an active lifestyle.',
      type: 'exercise'
    },
    medicine: {
      title: 'Medicine Schedule Reminder',
      message: 'Remember to take your prescribed medicine on time.',
      type: 'medicine_reminder'
    },
    sleep: {
      title: 'Sleep Schedule Reminder',
      message: 'Remember to get 7–9 hours of sleep. Begin winding down for tonight.',
      type: 'sleep'
    },
    nutrition: {
      title: 'Daily Nutrition Tip',
      message: "Today's recommendation: Eat fresh fruits and vegetables.",
      type: 'nutrition'
    }
  };

  const tpl = templates[kind] || templates.water;
  const notification = createNotification({
    userId: user.id,
    title: tpl.title,
    message: tpl.message,
    type: tpl.type
  });

  if (!notification) {
    return NextResponse.json(
      { error: 'Wellness notifications are turned off in your profile consent settings.' },
      { status: 400 }
    );
  }

  return NextResponse.json({ notification });
}
