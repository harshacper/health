import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { startTwilioPhoneVerification } from '@/lib/voiceCallAgent';

export async function POST(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  try {
    const body = await request.json().catch(() => ({}));
    const targetPhone = body.phone || user.phone || '';
    const result = await startTwilioPhoneVerification({
      phone: targetPhone,
      friendlyName: user.name || 'VitalCare User'
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Could not start phone verification.' }, { status: 400 });
  }
}
