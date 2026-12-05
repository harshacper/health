import nodemailer from 'nodemailer';
import db, { initSchema } from './db.js';
import { createNotification } from './socket.js';
import { hasSmsSettings, normalizePhone, sendRawSms } from './smsAgent.js';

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

/**
 * Dispatches an emergency SOS ticket, real-time notifications, SMS, and email alerts.
 */
export async function dispatchEmergencySos({ authUser = null, payload = {} }) {
  initSchema();

  const profile = authUser
    ? db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id)
    : null;

  const category = String(payload.category || 'Medical Emergency').trim().slice(0, 80);
  const note = String(payload.message || '').trim().slice(0, 600);
  const callerName = String(payload.contactName || profile?.name || 'Guest User').trim().slice(0, 80);
  const callerPhone = String(payload.contactPhone || profile?.phone || '').trim().slice(0, 40);
  const callerEmail = String(profile?.email || 'guest@vitalcare.local').trim();
  const emergencyContactName = profile?.emergency_contact_name || '';
  const emergencyContactPhone = String(
    payload.emergencyPhone || profile?.emergency_contact_phone || ''
  ).trim();
  const address = String(payload.address || profile?.address || '').trim();

  const lat = Number.isFinite(Number(payload.location?.lat)) ? Number(payload.location.lat) : null;
  const lng = Number.isFinite(Number(payload.location?.lng)) ? Number(payload.location.lng) : null;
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

  return {
    ticketId,
    summaryText,
    dispatched: {
      adminsNotified: adminUsers.length,
      pharmaciesNotified: pharmacyUsers.length,
      driversNotified: driverUsers.length,
      smsResults,
      email: emailResult
    }
  };
}
