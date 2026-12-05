import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import {
  ensureLocalUserFromSupabase,
  isSupabaseConfigured,
  sanitizeUser,
  signToken,
  syncSupabaseProfile
} from '@/lib/auth';
import { createClient } from '@/utils/supabase/server';

export async function POST(request) {
  try {
    initSchema();
    const { email, password } = await request.json();
    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (isSupabaseConfigured()) {
      const supabase = createClient();
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });

      if (!authError && authData?.user) {
        const profile = await syncSupabaseProfile(supabase, authData.user);
        if (profile?.is_active === false) {
          await supabase.auth.signOut();
          return NextResponse.json(
            { error: 'Your account has been deactivated. Contact support.' },
            { status: 403 }
          );
        }

        const localUser = ensureLocalUserFromSupabase(authData.user, profile);
        const token = signToken(localUser);
        return NextResponse.json({ token, user: sanitizeUser(localUser) });
      }

      // Fall back to local/serverless bcrypt check if user was registered during a Supabase email rate limit
      const localFallback = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
      if (localFallback && localFallback.password_hash && !localFallback.password_hash.startsWith('supabase:')) {
        if (!localFallback.is_active) {
          return NextResponse.json({ error: 'Your account has been deactivated. Contact support.' }, { status: 403 });
        }
        const validLocal = await bcrypt.compare(password, localFallback.password_hash);
        if (validLocal) {
          const token = signToken(localFallback);
          return NextResponse.json({ token, user: sanitizeUser(localFallback) });
        }
      }

      const message =
        authError?.message === 'Invalid login credentials'
          ? 'Invalid email or password.'
          : authError?.message || 'Invalid email or password.';
      return NextResponse.json({ error: message }, { status: 401 });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!user) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }
    if (!user.is_active) {
      return NextResponse.json({ error: 'Your account has been deactivated. Contact support.' }, { status: 403 });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
    }

    const token = signToken(user);
    return NextResponse.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Login failed.' }, { status: 500 });
  }
}
