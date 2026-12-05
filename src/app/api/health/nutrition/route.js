import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { buildPersonalizedNutrition } from '@/lib/healthData';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  let dietaryPreference = searchParams.get('diet') || 'both';
  let allergies = searchParams.get('allergies') || '';

  const authUser = getAuthUser(request);
  if (authUser) {
    const user = db.prepare('SELECT dietary_preference, allergies FROM users WHERE id = ?').get(authUser.id);
    if (!searchParams.get('diet') && user?.dietary_preference) {
      dietaryPreference = user.dietary_preference;
    }
    if (!searchParams.get('allergies') && user?.allergies) {
      allergies = user.allergies;
    }
  }

  return NextResponse.json(buildPersonalizedNutrition({ dietaryPreference, allergies }));
}
