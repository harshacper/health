import { NextResponse } from 'next/server';
import { cookieName, getRegister, readPatients, validPatient, writePatient } from '@/lib/thyroidRegister';

export const dynamic = 'force-dynamic';
const reply = (data, status = 200) => NextResponse.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' }
});

export function GET(request) {
  const register = getRegister(request, true);
  if (register.error) return reply({ error: 'session' }, register.error);
  const response = reply({ records: readPatients(register.key), access: register.access, register: register.tag });
  if (register.newCookie) {
    response.cookies.set(cookieName, register.newCookie, {
      httpOnly: true, sameSite: 'strict', secure: request.nextUrl.protocol === 'https:',
      path: '/api/hormoneher', maxAge: 365 * 24 * 60 * 60
    });
  }
  return response;
}

export async function PUT(request) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json' ||
      request.headers.get('sec-fetch-site') === 'cross-site') return reply({ error: 'request' }, 403);
  const register = getRegister(request, false);
  if (register.error) return reply({ error: 'session' }, register.error);
  if (Number(request.headers.get('content-length')) > 1024 * 1024) return reply({ error: 'size' }, 413);
  const raw = await request.text();
  if (Buffer.byteLength(raw) > 1024 * 1024) return reply({ error: 'size' }, 413);
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply({ error: 'record' }, 400);
  }
  if (body?.register !== register.tag) return reply({ error: 'session' }, 403);
  if (!Number.isSafeInteger(body.revision) || body.revision < 0 || !validPatient(body.patient)) {
    return reply({ error: 'record' }, 422);
  }
  const revision = writePatient(register.key, body.patient, body.revision);
  return revision === null ? reply({ error: 'conflict' }, 409) : reply({ revision });
}
