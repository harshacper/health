import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { isSupabaseConfigured, requireAuth } from '@/lib/auth';
import { normalizePhone } from '@/lib/smsAgent';
import { getTwilioVerifiedNumbers, triggerRoutineVoiceCall } from '@/lib/voiceCallAgent';
import { createClient } from '@/utils/supabase/server';

export async function GET(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  const current = db.prepare('SELECT phone FROM users WHERE id = ?').get(user.id);
  const normalizedPhone = normalizePhone(current?.phone || user.phone || '');
  const verifiedNumbers = await getTwilioVerifiedNumbers();
  const isVerifiedOnTwilio =
    Boolean(normalizedPhone) && verifiedNumbers.some((v) => v.phoneNumber === normalizedPhone);

  return NextResponse.json({
    phone: current?.phone || user.phone || '',
    normalizedPhone,
    verifiedNumbers,
    isVerifiedOnTwilio
  });
}

export async function POST(request) {
  const { user, error } = requireAuth(request);
  if (error) return error;

  try {
    const body = await request.json().catch(() => ({}));
    const rawPhone = String(body.phone || '').trim();
    const normalizedPhone = rawPhone ? normalizePhone(rawPhone) : '';

    if (body.savePhone && /^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(normalizedPhone, user.id);
      if (isSupabaseConfigured()) {
        try {
          const supabase = createClient();
          const { data: authUser } = await supabase.auth.getUser();
          if (authUser?.user) {
            await supabase.from('profiles').update({ phone: normalizedPhone }).eq('id', authUser.user.id);
          }
        } catch {
          // Ignore Supabase profile sync failure during call trigger
        }
      }
    }

    const result = await triggerRoutineVoiceCall({
      userId: user.id,
      targetPhone: normalizedPhone,
      callMode: body.callMode || 'smart',
      tzOffsetMinutes: typeof body.tzOffsetMinutes === 'number' ? body.tzOffsetMinutes : undefined
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('Voice call error:', err);
    return NextResponse.json({ error: err.message || 'Could not start AI voice call.' }, { status: 500 });
  }
}
