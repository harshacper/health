'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { HeartPulse, KeyRound, ShieldCheck, Store, Truck, UserPlus } from 'lucide-react';
import { getHomePathForRole, useAuth } from '@/context/AuthContext';

const DEMO_ACCOUNTS = [
  { role: 'Patient', email: 'patient@vitalcare.com', password: 'password123', badge: 'bg-neutral-100 text-black border-neutral-300' },
  { role: 'Medical Store', email: 'pharmacy@vitalcare.com', password: 'password123', badge: 'bg-neutral-100 text-black border-neutral-300' },
  { role: 'Delivery Driver', email: 'driver@vitalcare.com', password: 'password123', badge: 'bg-neutral-100 text-black border-neutral-300' },
  { role: 'Admin', email: 'admin@vitalcare.com', password: 'password123', badge: 'bg-neutral-100 text-black border-neutral-300' }
];

export default function AuthPage() {
  const { login, register } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [regForm, setRegForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'patient',
    phone: '',
    address: '',
    age: '',
    height_cm: '',
    weight_kg: '',
    dietary_preference: 'both',
    allergies: '',
    health_preferences: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relation: '',
    notification_consent: true,
    store_name: '',
    license_number: '',
    city: 'Bengaluru',
    vehicle_type: 'Scooter',
    vehicle_number: ''
  });

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const u = await login(loginForm.email, loginForm.password);
      router.push(getHomePathForRole(u.role));
    } catch (err) {
      setError(err.response?.data?.error || 'Invalid credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemoLogin = async (demo) => {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const u = await login(demo.email, demo.password);
      router.push(getHomePathForRole(u.role));
    } catch (err) {
      setError(err.response?.data?.error || 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      const result = await register(regForm);
      if (result?.requiresEmailConfirmation) {
        setNotice(result.message);
        setMode('login');
        setLoginForm((prev) => ({ ...prev, email: regForm.email }));
        return;
      }
      const u = result?.user || result;
      router.push(getHomePathForRole(u.role));
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="card-surface p-5 bg-neutral-100 border-neutral-300">
        <div className="flex items-center gap-2 text-sm font-bold text-neutral-900">
          <KeyRound className="w-4 h-4 text-black" />
          Quick Demo Sign-In (Test All 4 Role Dashboards)
        </div>
        <p className="text-xs text-neutral-600 mt-1">
          Click any role below to sign in immediately with seeded data (password: <code className="bg-white px-1 rounded">password123</code>).
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
          {DEMO_ACCOUNTS.map((d) => (
            <button
              key={d.email}
              disabled={submitting}
              onClick={() => quickDemoLogin(d)}
              className={`px-3 py-2.5 rounded-xl border text-left hover:shadow-sm transition bg-white ${d.badge}`}
            >
              <p className="text-xs font-bold">{d.role}</p>
              <p className="text-[11px] opacity-80 truncate">{d.email}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="card-surface overflow-hidden">
        <div className="flex border-b border-neutral-200 bg-neutral-50">
          <button
            onClick={() => {
              setMode('login');
              setError('');
              setNotice('');
            }}
            className={`flex-1 py-3.5 text-sm font-bold transition ${
              mode === 'login' ? 'bg-white text-black border-b-2 border-black' : 'text-neutral-500'
            }`}
          >
            Sign In
          </button>
          <button
            onClick={() => {
              setMode('register');
              setError('');
              setNotice('');
            }}
            className={`flex-1 py-3.5 text-sm font-bold transition ${
              mode === 'register' ? 'bg-white text-black border-b-2 border-black' : 'text-neutral-500'
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {notice && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">{notice}</div>
          )}
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-neutral-100 border border-neutral-300 text-black text-sm">{error}</div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4 max-w-md mx-auto">
              <div className="text-center mb-4">
                <HeartPulse className="w-8 h-8 text-black mx-auto" />
                <h1 className="text-xl font-bold text-neutral-900 mt-2">Welcome Back to VitalCare</h1>
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-2">Register As</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { value: 'patient', label: 'Patient / User', icon: UserPlus },
                    { value: 'pharmacy', label: 'Medical Store Owner', icon: Store },
                    { value: 'driver', label: 'Delivery Driver', icon: Truck }
                  ].map((r) => {
                    const Icon = r.icon;
                    const active = regForm.role === r.value;
                    return (
                      <button
                        type="button"
                        key={r.value}
                        onClick={() => setRegForm({ ...regForm, role: r.value })}
                        className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition ${
                          active
                            ? 'border-black bg-neutral-100 text-black font-semibold'
                            : 'border-neutral-200 hover:bg-neutral-50 text-neutral-700'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-sm">{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Full Name *</label>
                  <input
                    required
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Password (min 6) *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Phone Number</label>
                  <input
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">Address</label>
                  <input
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                  />
                </div>
              </div>

              {regForm.role === 'patient' && (
                <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-black">
                    Health Profile & Emergency Contact
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <input
                      type="number"
                      placeholder="Age"
                      value={regForm.age}
                      onChange={(e) => setRegForm({ ...regForm, age: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <input
                      type="number"
                      placeholder="Height (cm)"
                      value={regForm.height_cm}
                      onChange={(e) => setRegForm({ ...regForm, height_cm: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <input
                      type="number"
                      placeholder="Weight (kg)"
                      value={regForm.weight_kg}
                      onChange={(e) => setRegForm({ ...regForm, weight_kg: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <select
                      value={regForm.dietary_preference}
                      onChange={(e) => setRegForm({ ...regForm, dietary_preference: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    >
                      <option value="both">Diet: Veg & Non-Veg</option>
                      <option value="veg">Vegetarian Only</option>
                      <option value="non-veg">Non-Vegetarian</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      placeholder="Food allergies (e.g., peanuts, dairy)"
                      value={regForm.allergies}
                      onChange={(e) => setRegForm({ ...regForm, allergies: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <input
                      placeholder="Health goals / preferences"
                      value={regForm.health_preferences}
                      onChange={(e) => setRegForm({ ...regForm, health_preferences: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      placeholder="Emergency Contact Name"
                      value={regForm.emergency_contact_name}
                      onChange={(e) => setRegForm({ ...regForm, emergency_contact_name: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <input
                      placeholder="Emergency Contact Phone"
                      value={regForm.emergency_contact_phone}
                      onChange={(e) => setRegForm({ ...regForm, emergency_contact_phone: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                    <input
                      placeholder="Relationship"
                      value={regForm.emergency_contact_relation}
                      onChange={(e) => setRegForm({ ...regForm, emergency_contact_relation: e.target.value })}
                      className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                    />
                  </div>
                </div>
              )}

              {regForm.role === 'pharmacy' && (
                <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Medical Store Name *"
                    value={regForm.store_name}
                    onChange={(e) => setRegForm({ ...regForm, store_name: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  />
                  <input
                    required
                    placeholder="Pharmacy License No *"
                    value={regForm.license_number}
                    onChange={(e) => setRegForm({ ...regForm, license_number: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  />
                  <input
                    placeholder="City"
                    value={regForm.city}
                    onChange={(e) => setRegForm({ ...regForm, city: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  />
                </div>
              )}

              {regForm.role === 'driver' && (
                <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <select
                    value={regForm.vehicle_type}
                    onChange={(e) => setRegForm({ ...regForm, vehicle_type: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  >
                    <option value="Scooter">Scooter</option>
                    <option value="Electric Scooter">Electric Scooter</option>
                    <option value="Motorbike">Motorbike</option>
                    <option value="Car">Car</option>
                  </select>
                  <input
                    placeholder="Vehicle Plate Number"
                    value={regForm.vehicle_number}
                    onChange={(e) => setRegForm({ ...regForm, vehicle_number: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  />
                  <input
                    placeholder="Driver License Number"
                    value={regForm.license_number}
                    onChange={(e) => setRegForm({ ...regForm, license_number: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white"
                  />
                </div>
              )}

              <label className="flex items-start gap-2.5 text-xs text-neutral-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regForm.notification_consent}
                  onChange={(e) => setRegForm({ ...regForm, notification_consent: e.target.checked })}
                  className="mt-0.5 rounded text-black"
                />
                <span>
                  I consent to receive daily health routine notifications, hydration/medicine reminders, scheduled food &amp; prescription emails, and real-time order updates.
                </span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                {submitting ? 'Creating Account...' : 'Register & Enter Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
