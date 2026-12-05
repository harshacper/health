import nodemailer from 'nodemailer';
import { NextResponse } from 'next/server';
import db, { initSchema } from '@/lib/db';
import { getAuthUser } from '@/lib/auth';
import { createNotification } from '@/lib/socket';
import { hasSmsSettings, normalizePhone, sendRawSms } from '@/lib/smsAgent';

function hasSmtpSettings() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

async function sendEmergencyEmail({ toList, subject, text, html }) {
  if (!hasSmtpSettings() || !toList.length) {
    return { status: 'skipped', reason: 'SMTP not configured' };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: toList.join(', '),
      subject,
      text,
      html
    });
    return { status: 'sent', messageId: info.messageId, recipients: toList };
  } catch (err) {
    return { status: 'failed', error: err.message };
  }
}

export async function POST(request) {
  try {
    initSchema();
    const authUser = getAuthUser(request);
    const body = await request.json().catch(() => ({}));

    const profile = authUser
      ? db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)
      : null;

    const category = String(body.category || 'Medical Emergency').trim().slice(0, 80);
    const note = String(body.message || '').trim().slice(0, 600);
    const callerName = String(body.contactName || profile?.name || 'Guest User').trim().slice(0, 80);
    const callerPhone = String(body.contactPhone || profile?.phone || '').trim().slice(0, 40);
    const callerEmail = String(profile?.email || 'guest@vitalcare.local').trim();
    const emergencyContactName = profile?.emergency_contact_name || '';
    const emergencyContactPhone = String(
      body.emergencyPhone || profile?.emergency_contact_phone || ''
    ).trim();
    const address = String(body.address || profile?.address || '').trim();

    const lat = Number.isFinite(Number(body.location?.lat)) ? Number(body.location.lat) : null;
    const lng = Number.isFinite(Number(body.location?.lng)) ? Number(body.location.lng) : null;
    const mapUrl = lat !== null && lng !== null ? `https://maps.google.com/?q=${lat},${lng}` : '';

    const summaryLines = [
      `URGENT SOS ALERT — ${category}`,
      `Person: ${callerName}${callerPhone ? ` (${callerPhone})` : ''}`,
      profile?.blood_group ? `Blood Group: ${profile.blood_group}` : '',
      profile?.allergies ? `Allergies: ${profile.allergies}` : '',
      address ? `Address: ${address}` : '',
      mapUrl ? `Live GPS: ${mapUrl}` : '',
      note ? `Details: ${note}` : '',
      emergencyContactPhone
        ? `Emergency Contact: ${emergencyContactName || 'Contact'} (${emergencyContactPhone})`
        : '',
      `Triggered at: ${new Date().toISOString()}`
    ].filter(Boolean);

    const summaryText = summaryLines.join('\n');

    // 1. Log high-priority emergency ticket for Admin & Support Authorities
    const ticketInfo = db
      .prepare(`
        INSERT INTO support_tickets (user_id, name, email, category, subject, message, status)
        VALUES (?, ?, ?, 'Emergency SOS', ?, ?, 'open')
      `)
      .run(
        profile?.id || null,
        callerName,
        callerEmail,
        `URGENT SOS: ${category} (${callerName})`,
        summaryText
      );
    const ticketId = Number(ticketInfo.lastInsertRowid);

    // 2. Real-time notifications to Admins, Partner Pharmacies, and Available Drivers
    const adminUsers = db
      .prepare("SELECT id, name, email, phone FROM users WHERE role = 'admin' AND is_active = 1")
      .all();
    const pharmacyUsers = db
      .prepare("SELECT id FROM users WHERE role = 'pharmacy' AND is_active = 1")
      .all();
    const driverUsers = db
      .prepare("SELECT id FROM users WHERE role = 'driver' AND is_active = 1")
      .all();

    const shortAlert = `${callerName}${callerPhone ? ` (${callerPhone})` : ''} triggered ${category}${
      mapUrl ? ` • Location: ${mapUrl}` : address ? ` • ${address}` : ''
    }${note ? ` • "${note}"` : ''}`;

    for (const admin of adminUsers) {
      createNotification({
        userId: admin.id,
        title: `URGENT SOS #${ticketId}: ${category}`,
        message: shortAlert,
        type: 'emergency_sos'
      });
    }
    for (const ph of pharmacyUsers) {
      createNotification({
        userId: ph.id,
        title: `Medical SOS Alert #${ticketId}`,
        message: shortAlert,
        type: 'emergency_sos'
      });
    }
    for (const drv of driverUsers) {
      createNotification({
        userId: drv.id,
        title: `Nearby SOS Dispatch Alert #${ticketId}`,
        message: shortAlert,
        type: 'emergency_sos'
      });
    }
    if (profile?.id) {
      createNotification({
        userId: profile.id,
        title: `SOS Alert Sent (#${ticketId})`,
        message: 'Emergency alert dispatched to VitalCare coordinators, partner pharmacies, responders, and your emergency contact.',
        type: 'emergency_sos'
      });
    }

    // 3. Dispatch Twilio SMS to Emergency Contact & Authority Phone (when configured)
    const smsTargets = [];
    if (emergencyContactPhone) {
      smsTargets.push({
        label: emergencyContactName || 'Emergency Contact',
        phone: normalizePhone(emergencyContactPhone)
      });
    }
    const authorityPhone = process.env.EMERGENCY_AUTHORITY_PHONE || '';
    if (authorityPhone) {
      smsTargets.push({ label: 'Emergency Authority', phone: normalizePhone(authorityPhone) });
    }

    const seenPhones = new Set();
    const smsResults = [];
    for (const target of smsTargets) {
      if (!target.phone || seenPhones.has(target.phone)) continue;
      seenPhones.add(target.phone);
      if (!hasSmsSettings()) {
        smsResults.push({ label: target.label, phone: target.phone, status: 'skipped' });
        continue;
      }
      try {
        const sid = await sendRawSms(target.phone, summaryText.slice(0, 1500));
        if (profile?.id) {
          db.prepare(`
            INSERT INTO sms_logs (user_id, recipient_phone, subject, text_summary, trigger_type, provider_id, status)
            VALUES (?, ?, ?, ?, 'emergency_sos', ?, 'sent')
          `).run(profile.id, target.phone, `SOS: ${category}`, summaryText, sid);
        }
        smsResults.push({ label: target.label, phone: target.phone, status: 'sent', sid });
      } catch (err) {
        if (profile?.id) {
          db.prepare(`
            INSERT INTO sms_logs (user_id, recipient_phone, subject, text_summary, trigger_type, status, error_message)
            VALUES (?, ?, ?, ?, 'emergency_sos', 'failed', ?)
          `).run(profile.id, target.phone, `SOS: ${category}`, summaryText, err.message);
        }
        smsResults.push({ label: target.label, phone: target.phone, status: 'failed', error: err.message });
      }
    }

    // 4. Send Email Alert to Admin / Authority Inbox via SMTP
    const emailRecipients = Array.from(
      new Set(
        [process.env.SMTP_USER, ...adminUsers.map((a) => a.email)].filter(
          (e) => e && e.includes('@') && !e.endsWith('@vitalcare.com')
        )
      )
    );
    const emailResult = await sendEmergencyEmail({
      toList: emailRecipients,
      subject: `[URGENT SOS #${ticketId}] ${category} — ${callerName}`,
      text: summaryText,
      html: `<h2>URGENT VITALCARE SOS ALERT (#${ticketId})</h2><pre style="font-family:sans-serif;white-space:pre-wrap;">${summaryText
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')}</pre>`
    });

    if (profile?.id && emailRecipients.length) {
      db.prepare(`
        INSERT INTO email_logs (user_id, recipient_email, subject, html_body, text_summary, trigger_type, delivery_mode, status, error_message)
        VALUES (?, ?, ?, ?, ?, 'emergency_sos', 'smtp', ?, ?)
      `).run(
        profile.id,
        emailRecipients.join(', '),
        `[URGENT SOS #${ticketId}] ${category}`,
        summaryText,
        summaryText,
        emailResult.status,
        emailResult.error || ''
      );
    }

    return NextResponse.json(
      {
        ticketId,
        summaryText,
        dispatched: {
          adminsNotified: adminUsers.length,
          pharmaciesNotified: pharmacyUsers.length,
          driversNotified: driverUsers.length,
          smsResults,
          email: emailResult
        }
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('SOS dispatch error:', err);
    return NextResponse.json({ error: 'Failed to dispatch SOS alert.' }, { status: 500 });
  }
}
