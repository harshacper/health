import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { sendDailyWellnessSmsForUser } from '@/lib/smsAgent';

export async function POST(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  try {
    const smsLog = await sendDailyWellnessSmsForUser(user.id, 'manual_agent');
    return NextResponse.json({
      smsLog,
      message:
        smsLog.notice ||
        `Daily food, routine & prescription details submitted for SMS delivery to ${smsLog.recipient_phone}.`
    });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Failed to run SMS agent.' }, { status: 500 });
  }
}
