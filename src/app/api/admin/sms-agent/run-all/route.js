import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth';
import { runDailySmsAgentBatch } from '@/lib/smsAgent';

export async function POST(request) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const results = await runDailySmsAgentBatch('admin_batch');
  const dispatched = results.filter(result => result.status === 'submitted').length;
  return NextResponse.json({
    dispatched,
    results,
    message: `Daily food & prescription SMS agent submitted ${dispatched} of ${results.length} SMS messages.`
  });
}
