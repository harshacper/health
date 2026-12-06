import { NextResponse } from 'next/server';
import { buildDailyRoutineCallPayload, buildRoutineTwiml } from '@/lib/voiceCallAgent';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const userId = Number(searchParams.get('userId') || 1);
  const callMode = searchParams.get('callMode') || 'smart';
  const tzOffsetRaw = searchParams.get('tzOffsetMinutes');
  const tzOffsetMinutes = tzOffsetRaw !== null ? Number(tzOffsetRaw) : undefined;

  try {
    const { script } = buildDailyRoutineCallPayload(userId, { callMode, tzOffsetMinutes });
    return new NextResponse(buildRoutineTwiml(script), {
      status: 200,
      headers: { 'Content-Type': 'text/xml; charset=utf-8' }
    });
  } catch {
    return new NextResponse(
      buildRoutineTwiml('Hello from VitalCare. Please open the VitalCare app to view your daily health routine. Goodbye.'),
      { status: 200, headers: { 'Content-Type': 'text/xml; charset=utf-8' } }
    );
  }
}

export async function POST(request) {
  return GET(request);
}
