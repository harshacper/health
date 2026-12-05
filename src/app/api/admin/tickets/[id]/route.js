import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { createNotification } from '@/lib/socket';

export async function PATCH(request, { params }) {
  const { error } = requireAuth(request, ['admin']);
  if (error) return error;

  const ticket = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(params.id);
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });

  const body = await request.json();
  const status = body.status || ticket.status;
  const admin_reply = body.admin_reply ?? ticket.admin_reply;
  db.prepare('UPDATE support_tickets SET status = ?, admin_reply = ? WHERE id = ?').run(status, admin_reply, ticket.id);

  if (ticket.user_id && admin_reply) {
    createNotification({
      userId: ticket.user_id,
      title: `Support Ticket Update: ${ticket.subject}`,
      message: `Status: ${status}. Reply: ${admin_reply}`,
      type: 'support'
    });
  }

  const updated = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(ticket.id);
  return NextResponse.json({ ticket: updated });
}
