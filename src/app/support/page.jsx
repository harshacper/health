'use client';

import React, { useEffect, useState } from 'react';
import { MessageSquare, PhoneCall, Send, Stethoscope } from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

export default function SupportPage() {
  const { user } = useAuth();
  const { pushToast } = useSocket();
  const [form, setForm] = useState({
    name: '',
    email: '',
    category: 'Consult Healthcare Professional',
    subject: '',
    message: ''
  });
  const [tickets, setTickets] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = async () => {
    if (!user) return;
    try {
      const res = await api.get('/support/my');
      setTickets(res.data.tickets || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) {
      setForm((f) => ({ ...f, name: user.name, email: user.email }));
      loadTickets();
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/support', form);
      pushToast({ title: 'Ticket Submitted', message: 'Our care support desk has received your request.' });
      setForm((f) => ({ ...f, subject: '', message: '' }));
      await loadTickets();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-neutral-900">Contact, Healthcare Consultation &amp; Support</h1>
        <p className="text-sm text-neutral-500">
          Connect with qualified pharmacists/healthcare professionals or submit order &amp; account support requests.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card-surface p-5 space-y-2">
          <Stethoscope className="w-6 h-6 text-black" />
          <h2 className="font-bold text-sm text-neutral-900">Qualified Pharmacist &amp; Doctor Line</h2>
          <p className="text-xs text-neutral-600">Have questions about a prescription, dosage, or drug interaction? Consult a licensed healthcare professional.</p>
          <p className="text-xs font-bold text-black">+91 80 4123 8800 (24/7 Care Desk)</p>
        </div>
        <div className="card-surface p-5 space-y-2">
          <PhoneCall className="w-6 h-6 text-black" />
          <h2 className="font-bold text-sm text-neutral-900">Medical Emergency Notice</h2>
          <p className="text-xs text-neutral-600">VitalCare is not an emergency medical service. In case of urgent symptoms, call local emergency services (112 / 911).</p>
        </div>
        <div className="card-surface p-5 space-y-2">
          <MessageSquare className="w-6 h-6 text-black" />
          <h2 className="font-bold text-sm text-neutral-900">Order &amp; Complaint Desk</h2>
          <p className="text-xs text-neutral-600">Submit missing item reports, prescription verification inquiries, or delivery feedback below.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSubmit} className="card-surface p-6 space-y-4">
          <h2 className="font-bold text-neutral-900">Submit a Support / Consultation Request</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Your Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            <input required type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
          </div>
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white">
            <option>Consult Healthcare Professional</option>
            <option>Order &amp; Delivery Issue</option>
            <option>Prescription Verification Help</option>
            <option>Payment &amp; Refund</option>
            <option>General Feedback</option>
          </select>
          <input required placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
          <textarea required rows={4} placeholder="Describe how we can help..." value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
          <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold">
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Send Support Request'}
          </button>
        </form>

        <div className="card-surface p-6 space-y-3">
          <h2 className="font-bold text-neutral-900">Your Support Tickets</h2>
          {!user ? (
            <p className="text-xs text-neutral-500">Sign in to view your support ticket history and admin responses.</p>
          ) : tickets.length === 0 ? (
            <p className="text-xs text-neutral-500">You have not submitted any tickets yet.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="p-3.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs space-y-1.5">
                  <div className="flex justify-between font-bold text-neutral-900">
                    <span>{t.subject}</span>
                    <span className="uppercase text-black">{t.status}</span>
                  </div>
                  <p className="text-neutral-600">{t.message}</p>
                  {t.admin_reply && (
                    <p className="p-2 rounded-lg bg-neutral-100 text-black border border-neutral-300">
                      <strong>Support Reply:</strong> {t.admin_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
