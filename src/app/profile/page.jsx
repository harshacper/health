'use client';

import React, { useEffect, useState } from 'react';
import { Save, Shield, User } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import ProtectedRoute from '@/components/ProtectedRoute';

function ProfileInner() {
  const { user, updateProfile } = useAuth();
  const { pushToast } = useSocket();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        age: user.age || '',
        height_cm: user.height_cm || '',
        weight_kg: user.weight_kg || '',
        blood_group: user.blood_group || '',
        dietary_preference: user.dietary_preference || 'both',
        allergies: user.allergies || '',
        health_preferences: user.health_preferences || '',
        emergency_contact_name: user.emergency_contact_name || '',
        emergency_contact_phone: user.emergency_contact_phone || '',
        emergency_contact_relation: user.emergency_contact_relation || '',
        notification_consent: Boolean(user.notification_consent)
      });
    }
  }, [user]);

  if (!form) return null;

  const bmi =
    form.height_cm && form.weight_kg
      ? (Number(form.weight_kg) / Math.pow(Number(form.height_cm) / 100, 2)).toFixed(1)
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile(form);
      pushToast({ title: 'Profile Updated', message: 'Your health and emergency details have been saved.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-neutral-900">User Profile &amp; Health Preferences</h1>
        <p className="text-sm text-neutral-500">Keep your metrics, food allergies, and emergency contact details up to date.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="card-surface p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <h2 className="font-bold text-neutral-900 flex items-center gap-2 text-sm">
              <User className="w-4 h-4 text-black" />
              Personal Information ({user.email})
            </h2>
            {bmi && <span className="px-3 py-1 rounded-full bg-neutral-100 text-black text-xs font-bold">BMI: {bmi}</span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Full Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Phone Number</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Default Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
          </div>
        </div>

        <div className="card-surface p-6 space-y-4">
          <h2 className="font-bold text-neutral-900 text-sm border-b border-neutral-100 pb-3">Health Metrics &amp; Food Preferences</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Age</label>
              <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Height (cm)</label>
              <input type="number" value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Weight (kg)</label>
              <input type="number" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Blood Group</label>
              <input value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Dietary Preference</label>
              <select value={form.dietary_preference} onChange={(e) => setForm({ ...form, dietary_preference: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white">
                <option value="both">Vegetarian &amp; Non-Veg</option>
                <option value="veg">Vegetarian Only</option>
                <option value="non-veg">Non-Vegetarian</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Allergies</label>
              <input value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="e.g., peanuts, dairy" className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">Basic Health Preferences</label>
              <input value={form.health_preferences} onChange={(e) => setForm({ ...form, health_preferences: e.target.value })} className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
          </div>
        </div>

        <div className="card-surface p-6 space-y-4">
          <h2 className="font-bold text-neutral-900 text-sm flex items-center gap-2 border-b border-neutral-100 pb-3">
            <Shield className="w-4 h-4 text-black" />
            Emergency Contact &amp; Consent
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input placeholder="Emergency Contact Name" value={form.emergency_contact_name} onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })} className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            <input placeholder="Emergency Contact Phone" value={form.emergency_contact_phone} onChange={(e) => setForm({ ...form, emergency_contact_phone: e.target.value })} className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
            <input placeholder="Relationship" value={form.emergency_contact_relation} onChange={(e) => setForm({ ...form, emergency_contact_relation: e.target.value })} className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm" />
          </div>
          <label className="flex items-center gap-2.5 text-xs text-neutral-700 cursor-pointer pt-2">
            <input type="checkbox" checked={form.notification_consent} onChange={(e) => setForm({ ...form, notification_consent: e.target.checked })} className="rounded text-black" />
            I consent to receive wellness, hydration, exercise, scheduled food emails, and medicine reminders.
          </label>
        </div>

        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm shadow-sm">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileInner />
    </ProtectedRoute>
  );
}
