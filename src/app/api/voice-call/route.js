import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { triggerRoutineVoiceCall } from '@/lib/voiceCallAgent';

export async function POST(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  try {
    const body = await request.json().catch(() => ({}));
    const result = await triggerRoutineVoiceCall({
      userId: user.id,
      targetPhone: body.phone || '',
      callMode: body.callMode || 'smart',
      tzOffsetMinutes: typeof body.tzOffsetMinutes === 'number' ? body.tzOffsetMinutes : undefined
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('Voice call error:', err);
    return NextResponse.json({ error: err.message || 'Could not start AI voice call.' }, { status: 500 });
  }
}
