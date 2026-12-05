import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { createNotification } from '@/lib/socket';

export async function POST(request) {
  const authUser = getAuthUser(request);
  const { name, email, category = 'General Inquiry', subject, message } = await request.json();
  if (!name || !email || !subject || !message) {
    return NextResponse.json({ error: 'Name, email, subject, and message are required.' }, { status: 400 });
  }

  const result = db.prepare(`
    INSERT INTO support_tickets (user_id, name, email, category, subject, message)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(authUser?.id || null, name.trim(), email.trim(), category, subject.trim(), message.trim());

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(result.lastInsertRowid);
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
  for (const admin of admins) {
    createNotification({
      userId: admin.id,
      title: 'New Support Ticket',
      message: `${name.trim()} submitted: "${subject.trim()}"`,
      type: 'support'
    });
  }

  return NextResponse.json({ ticket, message: 'Support request submitted. Our team will respond shortly.' }, { status: 201 });
}
