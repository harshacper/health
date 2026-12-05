import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'VitalCare Next.js Smart Health & Medicine Delivery API',
    timestamp: new Date().toISOString()
  });
}
