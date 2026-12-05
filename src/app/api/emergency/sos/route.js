import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth';
import { dispatchEmergencySos } from '@/lib/emergencySos';

export async function POST(request) {
  try {
    const authUser = getAuthUser(request);
    const body = await request.json().catch(() => ({}));
    const result = await dispatchEmergencySos({ authUser, payload: body });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error('SOS dispatch error:', err);
    return NextResponse.json({ error: 'Failed to dispatch SOS alert.' }, { status: 500 });
  }
}
