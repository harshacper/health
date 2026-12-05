'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  MapPin,
  PhoneCall,
  Send,
  ShieldAlert,
  X
} from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

const EMERGENCY_CATEGORIES = [
  'Medical Emergency',
  'Chest Pain / Trouble Breathing',
  'Severe Allergic Reaction / Accident',
  'Women Safety / Urgent Help',
  'Other Emergency'
];

const AUTHORITY_NUMBERS = [
  { number: '112', label: 'National Emergency' },
  { number: '108', label: 'Ambulance' },
  { number: '100', label: 'Police' },
  { number: '181', label: 'Women Helpline' }
];

export default function SosButton({ variant = 'header' }) {
  const { user } = useAuth();
  const { pushToast } = useSocket();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [category, setCategory] = useState(EMERGENCY_CATEGORIES[0]);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');
  const [location, setLocation] = useState(null);
  const [locStatus, setLocStatus] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (user) {
      setContactName((prev) => prev || user.name || '');
      setContactPhone((prev) => prev || user.phone || '');
      setEmergencyPhone((prev) => prev || user.emergency_contact_phone || '');
      setAddress((prev) => prev || user.address || '');
    }
  }, [user]);

  const attachLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocStatus('GPS location is unavailable in this browser.');
      return;
    }
    setLocStatus('Fetching GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        });
        setLocStatus('Live GPS coordinates attached.');
      },
      () => {
        setLocStatus('Could not access GPS permission. Your saved address will still be included.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleOpen = () => {
    setError('');
    setResult(null);
    setCopied(false);
    setOpen(true);
  };

  const handleSendSos = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const res = await api.post('/emergency/sos', {
        category,
        contactName,
        contactPhone,
        emergencyPhone,
        address,
        message,
        location
      });
      setResult(res.data);
      pushToast({
        title: `SOS Alert Dispatched (#${res.data.ticketId})`,
        message: 'Authorities, partner pharmacies, responders, and your emergency contact were notified.'
      });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to send SOS alert. Please call 112 or 108 directly.');
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.summaryText) return;
    try {
      await navigator.clipboard.writeText(result.summaryText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const buttonClass =
    variant === 'hero'
      ? 'inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-sm transition'
      : variant === 'dashboard'
        ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-sm transition'
        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-sm transition';

  const modal =
    open && mounted
      ? createPortal(
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sos-modal-title"
          >
            <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="bg-red-600 text-white px-5 py-4 flex items-center justify-between rounded-t-2xl">
                <div className="flex items-center gap-2.5">
                  <ShieldAlert className="w-6 h-6 shrink-0" />
                  <div>
                    <h2 id="sos-modal-title" className="font-extrabold text-base leading-tight">
                      Emergency SOS Dispatch
                    </h2>
                    <p className="text-xs text-red-100">
                      Call emergency services or alert authorities &amp; contacts
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-red-700 text-white"
                  aria-label="Close SOS modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-5">
                {/* Direct Emergency Authority Call Links */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    Call Emergency Authorities Directly
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {AUTHORITY_NUMBERS.map((item) => (
                      <a
                        key={item.number}
                        href={`tel:${item.number}`}
                        className="flex flex-col items-center justify-center p-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-900 transition text-center"
                      >
                        <span className="text-base font-extrabold flex items-center gap-1">
                          <PhoneCall className="w-3.5 h-3.5" />
                          {item.number}
                        </span>
                        <span className="text-[11px] font-medium text-red-700">{item.label}</span>
                      </a>
                    ))}
                  </div>
                  {user?.emergency_contact_phone && (
                    <a
                      href={`tel:${user.emergency_contact_phone}`}
                      className="flex items-center justify-between p-3 rounded-xl border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-900"
                    >
                      <span>
                        Call Emergency Contact: {user.emergency_contact_name || 'Saved Contact'}{' '}
                        {user.emergency_contact_relation ? `(${user.emergency_contact_relation})` : ''}
                      </span>
                      <span className="inline-flex items-center gap-1 text-red-700 font-bold">
                        <PhoneCall className="w-3.5 h-3.5" />
                        {user.emergency_contact_phone}
                      </span>
                    </a>
                  )}
                </div>

                {result ? (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                        SOS Alert Sent (Ticket #{result.ticketId})
                      </div>
                      <ul className="text-xs space-y-1 text-emerald-900 list-disc pl-5">
                        <li>
                          VitalCare Coordinators notified: {result.dispatched.adminsNotified}
                        </li>
                        <li>
                          Partner Pharmacies alerted: {result.dispatched.pharmaciesNotified}
                        </li>
                        <li>
                          Nearby Responders / Drivers alerted: {result.dispatched.driversNotified}
                        </li>
                        {result.dispatched.smsResults?.map((s) => (
                          <li key={s.phone}>
                            SMS to {s.label} ({s.phone}): <strong>{s.status}</strong>
                          </li>
                        ))}
                        {result.dispatched.email?.status && (
                          <li>
                            Authority Email Alert: <strong>{result.dispatched.email.status}</strong>
                          </li>
                        )}
                      </ul>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <a
                        href={`sms:${encodeURIComponent(emergencyPhone || '')}?body=${encodeURIComponent(result.summaryText)}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-bold"
                      >
                        <Send className="w-3.5 h-3.5" /> Open Device SMS
                      </a>
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-900"
                      >
                        <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy Alert'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSendSos} className="space-y-3 border-t border-neutral-100 pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                      Send SOS Message to Authorities &amp; Contacts
                    </p>

                    {error && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-medium">
                        {error}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Emergency Type
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                      >
                        {EMERGENCY_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Your Name
                        </label>
                        <input
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="Full name"
                          className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Your Phone
                        </label>
                        <input
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Emergency Contact Phone
                        </label>
                        <input
                          value={emergencyPhone}
                          onChange={(e) => setEmergencyPhone(e.target.value)}
                          placeholder="+91 98XXXXXXXX"
                          className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-neutral-700 mb-1">
                          Location / Address
                        </label>
                        <input
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          placeholder="Street, area, landmark"
                          className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Brief Details (Optional)
                      </label>
                      <textarea
                        rows={2}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Describe symptoms, situation, or floor/landmark..."
                        className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={attachLocation}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-300 bg-neutral-50 hover:bg-neutral-100 text-xs font-semibold text-neutral-800"
                      >
                        <MapPin className="w-3.5 h-3.5 text-red-600" />
                        {location ? `GPS Attached (${location.lat}, ${location.lng})` : 'Attach Live GPS'}
                      </button>
                      {locStatus && <span className="text-[11px] text-neutral-500">{locStatus}</span>}
                    </div>

                    <button
                      type="submit"
                      disabled={sending}
                      className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      <Send className="w-4 h-4" />
                      {sending ? 'Sending SOS Alert...' : 'Send SOS Alert to Authorities'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <button type="button" onClick={handleOpen} className={buttonClass}>
        <AlertTriangle className={variant === 'header' ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        <span>{variant === 'header' ? 'SOS' : 'SOS Emergency'}</span>
      </button>
      {modal}
    </>
  );
}
