'use client';

import React, { useEffect, useState } from 'react';
import { Bell, Clock, Eye, Mail, PhoneCall, Plus, Save, Send, Trash2, X } from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import ProtectedRoute from '@/components/ProtectedRoute';

function DailyRoutineInner() {
  const { user, refreshUser } = useAuth();
  const { socket, pushToast } = useSocket();
  const [routine, setRoutine] = useState(null);
  const [smsLogs, setSmsLogs] = useState([]);
  const [previewEmail, setPreviewEmail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [callingUser, setCallingUser] = useState(false);
  const [callMode, setCallMode] = useState('smart');
  const [callPhone, setCallPhone] = useState('');
  const [verifiedNumbers, setVerifiedNumbers] = useState([]);
  const [verifyingPhone, setVerifyingPhone] = useState(false);
  const [verificationResult, setVerificationResult] = useState(null);
  const [autoSendOnSave, setAutoSendOnSave] = useState(false);
  const [newMed, setNewMed] = useState({ name: '', dosage: '', time: '09:00' });

  const loadData = async () => {
    try {
      const [routineRes, logsRes, voiceInfoRes] = await Promise.all([
        api.get('/health/routine'),
        api.get('/health/sms-agent/logs'),
        api.get('/voice-call').catch(() => ({ data: {} }))
      ]);
      setRoutine(routineRes.data.routine);
      setSmsLogs(logsRes.data.logs || []);
      if (voiceInfoRes.data?.phone) {
        setCallPhone((prev) => prev || voiceInfoRes.data.phone);
      }
      if (Array.isArray(voiceInfoRes.data?.verifiedNumbers)) {
        setVerifiedNumbers(voiceInfoRes.data.verifiedNumbers);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleRefresh = () => loadData();
    window.addEventListener('vitalcare:routine-updated', handleRefresh);
    return () => window.removeEventListener('vitalcare:routine-updated', handleRefresh);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleEmailSent = (log) => {
      setSmsLogs((prev) => (prev.some((item) => item.id === log.id) ? prev : [log, ...prev]));
    };
    socket.on('sms:submitted', handleEmailSent);
    return () => socket.off('sms:submitted', handleEmailSent);
  }, [socket]);

  const saveRoutine = async (e) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/health/routine', {
        ...routine,
        send_sms_now: autoSendOnSave
      });
      setRoutine(res.data.routine);
      if (res.data.smsError) {
        pushToast({ title: 'Routine saved, SMS notice', message: res.data.smsError });
      } else if (res.data.smsLog) {
        setSmsLogs((prev) => [res.data.smsLog, ...prev]);
        pushToast({
          title: res.data.smsLog.status === 'submitted' ? 'Routine Saved & SMS Dispatched' : 'Routine Saved & Digest Ready',
          message:
            res.data.smsLog.notice ||
            `Daily food & prescription summary submitted for SMS delivery to ${res.data.smsLog.recipient_phone}.`
        });
      } else {
        pushToast({
          title: 'Routine Saved',
          message: res.data.routine.sms_digest_enabled ? `Scheduled daily SMS active for ${res.data.routine.email_digest_time || '08:00'} daily.` : 'Daily SMS is off.'
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const runVoiceCallNow = async (selectedMode = callMode, phoneOverride = callPhone, savePhoneToProfile = false) => {
    setCallingUser(true);
    try {
      const res = await api.post('/voice-call', {
        callMode: selectedMode,
        phone: (phoneOverride || '').trim(),
        savePhone: savePhoneToProfile || Boolean((phoneOverride || '').trim() && phoneOverride !== user?.phone),
        tzOffsetMinutes: new Date().getTimezoneOffset()
      });
      if (res.data.verifiedNumbers?.length) {
        setVerifiedNumbers(res.data.verifiedNumbers);
      }
      if (res.data.phone) {
        setCallPhone(res.data.phone);
      }
      if (savePhoneToProfile) {
        await refreshUser?.();
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('vitalcare:open-voice-call', {
            detail: { voiceCallData: res.data }
          })
        );
      }
      if (res.data.callStatus === 'initiated') {
        pushToast({
          title: `Calling ${res.data.phone}`,
          message: res.data.notice
        });
      }
      const logsRes = await api.get('/health/sms-agent/logs');
      setSmsLogs(logsRes.data.logs || []);
    } catch (err) {
      pushToast({ title: 'Voice Call Error', message: err.response?.data?.error || 'Could not place AI call.' });
    } finally {
      setCallingUser(false);
    }
  };

  const verifyCallPhone = async () => {
    const target = (callPhone || user?.phone || '').trim();
    if (!target || verifyingPhone) return;
    setVerifyingPhone(true);
    setVerificationResult(null);
    try {
      const res = await api.post('/voice-call/verify', { phone: target });
      setVerificationResult(res.data);
      pushToast({
        title: res.data.alreadyVerified ? 'Phone Already Verified' : `Enter Code: ${res.data.validationCode}`,
        message: res.data.message
      });
      if (res.data.alreadyVerified) {
        await loadData();
      }
    } catch (err) {
      pushToast({ title: 'Verification Error', message: err.response?.data?.error || 'Could not start Twilio verification call.' });
    } finally {
      setVerifyingPhone(false);
    }
  };

  const runSmsAgentNow = async () => {
    setSendingEmail(true);
    try {
      const res = await api.post('/health/sms-agent/send');
      setSmsLogs((prev) => (prev.some((l) => l.id === res.data.smsLog.id) ? prev : [res.data.smsLog, ...prev]));
      pushToast({ title: 'Daily SMS Agent Completed', message: res.data.message });
    } catch (err) {
      pushToast({ title: 'SMS Agent Error', message: err.response?.data?.error || 'Could not submit SMS.' });
    } finally {
      setSendingEmail(false);
    }
  };

  const addMedReminder = () => {
    if (!newMed.name.trim()) return;
    const next = [
      ...(routine.medicine_reminders || []),
      {
        id: `med-${Date.now()}`,
        name: newMed.name.trim(),
        dosage: newMed.dosage.trim() || '1 dose as directed',
        time: newMed.time || '09:00',
        takenToday: false
      }
    ];
    setRoutine({ ...routine, medicine_reminders: next });
    setNewMed({ name: '', dosage: '', time: '09:00' });
  };

  const removeMedReminder = (id) => {
    setRoutine({ ...routine, medicine_reminders: routine.medicine_reminders.filter((m) => m.id !== id) });
  };

  const sendTestReminder = async (kind) => {
    try {
      await api.post('/health/routine/send-reminder', { kind });
    } catch (err) {
      pushToast({ title: 'Notification Blocked', message: err.response?.data?.error || 'Enable wellness notifications in Profile.' });
    }
  };

  if (loading || !routine) {
    return <div className="p-8 text-center text-neutral-500">Loading routine settings...</div>;
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">Daily Routine & Autonomous SMS Agent</h1>
          <p className="text-sm text-neutral-500">
            Set your routine &amp; schedule time — the agent automatically texts your daily food plan &amp; prescriptions to{' '}
            <span className="font-semibold text-black">{user?.phone || 'your profile phone number'}</span>.
          </p>
        </div>
        <button
          onClick={saveRoutine}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold shadow-sm"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Routine'}
        </button>
      </div>

      <form onSubmit={saveRoutine} className="card-surface p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <h2 className="font-bold text-neutral-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-black" />
            Daily Goals & Reminder Times
          </h2>
          <label className="flex items-center gap-2 text-xs font-semibold text-neutral-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(routine.reminders_enabled)}
              onChange={(e) => setRoutine({ ...routine, reminders_enabled: e.target.checked ? 1 : 0 })}
              className="rounded text-black"
            />
            Reminders Enabled
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Water Goal (glasses/day)</label>
            <input
              type="number"
              min={1}
              max={20}
              value={routine.water_goal_glasses}
              onChange={(e) => setRoutine({ ...routine, water_goal_glasses: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Walking Goal (mins/day)</label>
            <input
              type="number"
              min={5}
              max={180}
              value={routine.walk_goal_minutes}
              onChange={(e) => setRoutine({ ...routine, walk_goal_minutes: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Sleep Goal (hours/night)</label>
            <input
              type="number"
              step="0.5"
              min={4}
              max={12}
              value={routine.sleep_goal_hours}
              onChange={(e) => setRoutine({ ...routine, sleep_goal_hours: Number(e.target.value) })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Morning Wakeup</label>
            <input
              type="time"
              value={routine.morning_reminder_time}
              onChange={(e) => setRoutine({ ...routine, morning_reminder_time: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Water Interval (mins)</label>
            <select
              value={routine.water_reminder_interval_mins}
              onChange={(e) => setRoutine({ ...routine, water_reminder_interval_mins: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            >
              <option value={60}>Every 60 mins</option>
              <option value={90}>Every 90 mins</option>
              <option value={120}>Every 2 hours</option>
              <option value={180}>Every 3 hours</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Exercise Walk Time</label>
            <input
              type="time"
              value={routine.exercise_reminder_time}
              onChange={(e) => setRoutine({ ...routine, exercise_reminder_time: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">Bedtime Reminder</label>
            <input
              type="time"
              value={routine.sleep_reminder_time}
              onChange={(e) => setRoutine({ ...routine, sleep_reminder_time: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-black" />
                Automated Food &amp; Prescription SMS Agent
              </h3>
              <p className="text-xs text-neutral-600">
                Runs autonomously every day at your scheduled time below — automatically sending your food plan, routine &amp; prescriptions to{' '}
                <strong>{user?.phone || 'your profile phone number'}</strong> (no admin action needed).
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={Boolean(routine.sms_digest_enabled ?? 0)}
                onChange={(e) => setRoutine({ ...routine, sms_digest_enabled: e.target.checked ? 1 : 0 })}
                className="rounded text-black"
              />
              Daily SMS Active
            </label>
          </div>

          <div className="flex flex-col gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Registered Phone to Call</label>
                <input
                  type="tel"
                  value={callPhone}
                  onChange={(e) => setCallPhone(e.target.value)}
                  placeholder="+919380268436"
                  className="px-3 py-1.5 rounded-xl border border-neutral-300 text-xs bg-white font-semibold w-40"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Scheduled Send Time</label>
                <input
                  type="time"
                  value={routine.email_digest_time || '08:00'}
                  onChange={(e) => setRoutine({ ...routine, email_digest_time: e.target.value })}
                  className="px-3 py-1.5 rounded-xl border border-neutral-200 text-xs bg-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-neutral-700 cursor-pointer mt-4">
                <input
                  type="checkbox"
                  checked={autoSendOnSave}
                  onChange={(e) => setAutoSendOnSave(e.target.checked)}
                  className="rounded text-black"
                />
                Also send immediately on save
              </label>
            </div>

            {verifiedNumbers.length > 0 && !verifiedNumbers.some((v) => v.phoneNumber === callPhone) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <span>
                  Your Twilio Trial account dials verified numbers on your carrier phone:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {verifiedNumbers.map((v) => (
                    <button
                      key={v.phoneNumber}
                      type="button"
                      disabled={callingUser}
                      onClick={() => {
                        setCallPhone(v.phoneNumber);
                        runVoiceCallNow(callMode, v.phoneNumber, true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                    >
                      Use {v.phoneNumber} &amp; Call Real Phone
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="AI Voice Call Mode"
                value={callMode}
                onChange={(e) => setCallMode(e.target.value)}
                className="px-3 py-2 rounded-xl border border-neutral-300 bg-white text-xs font-semibold text-neutral-800"
              >
                <option value="smart">This Time + Daily Plan</option>
                <option value="current_time">Right-Now (This Time) Routine</option>
                <option value="daily_plan">Full Daily Routine Plan</option>
              </select>
              <button
                type="button"
                onClick={() => runVoiceCallNow(callMode, callPhone, false)}
                disabled={callingUser}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                {callingUser ? 'Dialing...' : 'AI Call Routine Now'}
              </button>
              <button
                type="button"
                onClick={verifyCallPhone}
                disabled={verifyingPhone || !callPhone.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50"
              >
                {verifyingPhone ? 'Calling Code...' : 'Verify Phone on Twilio'}
              </button>
              <button
                type="button"
                onClick={runSmsAgentNow}
                disabled={sendingEmail}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                {sendingEmail ? 'Dispatching...' : 'Send Food & Rx SMS Now'}
              </button>
            </div>

            {verificationResult && (
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
                <span>{verificationResult.message}</span>
                {verificationResult.validationCode && (
                  <span className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-extrabold tracking-widest text-sm">
                    Code: {verificationResult.validationCode}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </form>

      <div className="card-surface p-6 space-y-4">
        <h2 className="font-bold text-neutral-900">Medicine Reminders</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            placeholder="Medicine name"
            value={newMed.name}
            onChange={(e) => setNewMed({ ...newMed, name: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            placeholder="Dosage (e.g. 1 tab after lunch)"
            value={newMed.dosage}
            onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
          <input
            type="time"
            value={newMed.time}
            onChange={(e) => setNewMed({ ...newMed, time: e.target.value })}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
          />
          <button
            type="button"
            onClick={addMedReminder}
            className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Medicine
          </button>
        </div>

        <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
          {(routine.medicine_reminders || []).map((med) => (
            <div key={med.id} className="p-3.5 bg-white flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-neutral-900">{med.name}</p>
                <p className="text-xs text-neutral-500">
                  {med.dosage} • Scheduled at <span className="font-semibold text-black">{med.time}</span>
                </p>
              </div>
              <button type="button" onClick={() => removeMedReminder(med.id)} className="p-2 text-black hover:bg-neutral-100 rounded-lg">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="card-surface p-6 space-y-3">
        <h2 className="font-bold text-neutral-900 flex items-center gap-2">
          <Mail className="w-4 h-4 text-black" />
          SMS history for {user?.phone || 'your profile phone number'} ({smsLogs.length})
        </h2>
        {smsLogs.length === 0 ? (
          <p className="text-xs text-neutral-500">
            No SMS attempts yet. Your scheduled daily SMS will appear here automatically at {routine.email_digest_time || '08:00'}.
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 border border-neutral-200 rounded-xl overflow-hidden">
            {smsLogs.map((log) => (
              <div key={log.id} className="p-3.5 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-neutral-900 truncate">{log.subject}</p>
                  <p className="text-neutral-500 mt-0.5">
                    To: {log.recipient_phone} • Trigger: <span className="font-semibold">{log.trigger_type}</span> • Status:{' '}
                    <span className="uppercase font-semibold text-black">{log.status}</span> •{' '}
                    {new Date(log.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewEmail(log)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-neutral-100 text-black font-semibold hover:bg-neutral-100"
                  >
                    <Eye className="w-3.5 h-3.5" /> View SMS
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card-surface p-6">
        <h2 className="font-bold text-neutral-900 flex items-center gap-2">
          <Bell className="w-4 h-4 text-black" />
          Trigger Live Notification Preview
        </h2>
        <div className="flex flex-wrap gap-2.5 mt-4">
          {[
            { kind: 'morning', label: 'Morning Water' },
            { kind: 'medicine', label: 'Medicine Alert' },
            { kind: 'nutrition', label: 'Fruits & Veggies' },
            { kind: 'exercise', label: '30-Min Walk' },
            { kind: 'sleep', label: '7–9h Sleep' }
          ].map((btn) => (
            <button
              key={btn.kind}
              type="button"
              onClick={() => sendTestReminder(btn.kind)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-100 hover:bg-neutral-100 text-black text-xs font-semibold border border-neutral-300"
            >
              <Send className="w-3.5 h-3.5" />
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {previewEmail && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
              <div className="min-w-0">
                <p className="font-bold text-sm text-neutral-900 truncate">{previewEmail.subject}</p>
                <p className="text-[11px] text-neutral-500">
                  Recipient: {previewEmail.recipient_phone}
                </p>
              </div>
              <button onClick={() => setPreviewEmail(null)} className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-200">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 bg-neutral-100" style={{ whiteSpace: 'pre-wrap' }}>{previewEmail.text_summary}</div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DailyRoutinePage() {
  return (
    <ProtectedRoute allowedRoles={['patient']}>
      <DailyRoutineInner />
    </ProtectedRoute>
  );
}
