'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Apple,
  Bell,
  CheckCircle2,
  Droplets,
  Footprints,
  Moon,
  Pill,
  Plus,
  Sparkles,
  Stethoscope
} from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import SosButton from '@/components/SosButton';
import VoiceCareAgent from '@/components/VoiceCareAgent';

function HealthDashboardInner() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/health/dashboard');
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
    const handleRefresh = () => loadDashboard();
    window.addEventListener('vitalcare:routine-updated', handleRefresh);
    return () => window.removeEventListener('vitalcare:routine-updated', handleRefresh);
  }, []);

  const updateRoutine = async (patch) => {
    setSaving(true);
    try {
      await api.put('/health/routine', patch);
      await loadDashboard();
    } finally {
      setSaving(false);
    }
  };

  const toggleMedicine = async (medId) => {
    const meds = data.routine.medicine_reminders.map((m) =>
      m.id === medId ? { ...m, takenToday: !m.takenToday } : m
    );
    await updateRoutine({ medicine_reminders: meds });
  };

  if (loading || !data) {
    return <div className="p-8 text-center text-neutral-500">Loading your health dashboard...</div>;
  }

  const { routine, progress, history, tips, dailyMessages, todayMeals, mlInsights, disclaimer } = data;

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-neutral-950 text-white p-6 sm:p-8 border border-neutral-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <p className="text-neutral-300 text-xs font-semibold uppercase tracking-wider">Daily Health Care Overview</p>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Good day, {user?.name}!</h1>
          <p className="text-neutral-300 text-sm mt-1">{dailyMessages[0]}</p>
          <div className="flex flex-wrap gap-2 mt-4">
            <Link href="/routine" className="px-3.5 py-2 rounded-xl bg-white text-black font-semibold text-xs hover:bg-neutral-100">
              Customize Reminders & SMS
            </Link>
            <Link href="/store" className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs">
              Order Medicines
            </Link>
            <VoiceCareAgent variant="dashboard" />
            <SosButton variant="dashboard" />
          </div>
        </div>

        <div className="bg-white/15 backdrop-blur rounded-2xl p-4 min-w-[180px] text-center">
          <p className="text-xs text-neutral-300 font-medium">Today&apos;s Wellness Score</p>
          <p className="text-4xl font-extrabold mt-1">{progress.overall}%</p>
          <div className="w-full bg-white/25 rounded-full h-2 mt-2">
            <div className="bg-white h-2 rounded-full transition-all" style={{ width: `${progress.overall}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 text-black flex items-center justify-center">
              <Droplets className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-black">{progress.water}%</span>
          </div>
          <h3 className="mt-3 font-bold text-neutral-900 text-sm">Drinking Water</h3>
          <p className="text-2xl font-extrabold text-neutral-900 mt-1">
            {routine.water_consumed}{' '}
            <span className="text-sm font-medium text-neutral-400">/ {routine.water_goal_glasses} glasses</span>
          </p>
          <div className="mt-3 flex gap-2">
            <button
              disabled={saving}
              onClick={() => updateRoutine({ water_consumed: routine.water_consumed + 1 })}
              className="flex-1 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> 1 Glass
            </button>
            <button
              disabled={saving || routine.water_consumed <= 0}
              onClick={() => updateRoutine({ water_consumed: Math.max(0, routine.water_consumed - 1) })}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 text-neutral-600 text-xs font-semibold"
            >
              -1
            </button>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 text-black flex items-center justify-center">
              <Footprints className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-black">{progress.walk}%</span>
          </div>
          <h3 className="mt-3 font-bold text-neutral-900 text-sm">Walk & Exercise</h3>
          <p className="text-2xl font-extrabold text-neutral-900 mt-1">
            {routine.walk_completed_minutes}{' '}
            <span className="text-sm font-medium text-neutral-400">/ {routine.walk_goal_minutes} mins</span>
          </p>
          <div className="mt-3 flex gap-2">
            <button
              disabled={saving}
              onClick={() => updateRoutine({ walk_completed_minutes: routine.walk_completed_minutes + 10 })}
              className="flex-1 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold"
            >
              +10 mins
            </button>
            <button
              disabled={saving}
              onClick={() => updateRoutine({ walk_completed_minutes: routine.walk_goal_minutes })}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 text-black text-xs font-semibold"
            >
              Complete
            </button>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 text-black flex items-center justify-center">
              <Moon className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-black">{progress.sleep}%</span>
          </div>
          <h3 className="mt-3 font-bold text-neutral-900 text-sm">Sleep Schedule</h3>
          <p className="text-2xl font-extrabold text-neutral-900 mt-1">
            {routine.sleep_logged_hours}{' '}
            <span className="text-sm font-medium text-neutral-400">/ {routine.sleep_goal_hours} hrs</span>
          </p>
          <div className="mt-3 flex gap-2">
            <button
              disabled={saving}
              onClick={() => updateRoutine({ sleep_logged_hours: Number((routine.sleep_logged_hours + 0.5).toFixed(1)) })}
              className="flex-1 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold"
            >
              +0.5 hr
            </button>
            <button
              disabled={saving}
              onClick={() => updateRoutine({ sleep_logged_hours: 8 })}
              className="px-3 py-1.5 rounded-lg bg-neutral-100 text-black text-xs font-semibold"
            >
              8h Rest
            </button>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="flex items-center justify-between">
            <div className="w-10 h-10 rounded-xl bg-neutral-100 text-black flex items-center justify-center">
              <Pill className="w-5 h-5" />
            </div>
            <span className="text-xs font-bold text-black">{progress.medicine}%</span>
          </div>
          <h3 className="mt-3 font-bold text-neutral-900 text-sm">Medicine Schedule</h3>
          <p className="text-2xl font-extrabold text-neutral-900 mt-1">
            {routine.medicine_reminders.filter((m) => m.takenToday).length}{' '}
            <span className="text-sm font-medium text-neutral-400">/ {routine.medicine_reminders.length} taken</span>
          </p>
          <Link href="/routine" className="mt-3 block text-center py-1.5 rounded-lg bg-neutral-100 text-black hover:bg-neutral-200 text-xs font-semibold">
            Manage Doses
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {mlInsights && (
            <div className="card-surface p-5 border-neutral-300 bg-neutral-50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold text-neutral-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-700" />
                  ML Wellness Forecast &amp; Habit Risk
                </h2>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white border border-neutral-200 text-neutral-800">
                  Confidence: {mlInsights.forecast.confidence}% ({mlInsights.forecast.sampleDays}d regression)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-white border border-neutral-200">
                  <p className="text-neutral-500 font-semibold">Predicted Tomorrow</p>
                  <p className="text-xl font-extrabold text-neutral-950 mt-0.5">
                    {mlInsights.forecast.predictedTomorrowScore}%{' '}
                    <span className="text-xs font-bold text-emerald-700">({mlInsights.forecast.trendLabel})</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-neutral-200">
                  <p className="text-neutral-500 font-semibold">Adherence Risk (Logistic ML)</p>
                  <p className="text-xl font-extrabold text-neutral-950 mt-0.5">
                    {mlInsights.risk.riskLevel}{' '}
                    <span className="text-xs font-medium text-neutral-500">({mlInsights.risk.riskPercent}%)</span>
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white border border-neutral-200">
                  <p className="text-neutral-500 font-semibold">ML Priority Focus</p>
                  <p className="text-sm font-extrabold text-neutral-950 mt-1">{mlInsights.risk.primaryFocus}</p>
                  <p className="text-[11px] text-neutral-500">Best call time: {mlInsights.optimalCallTime}</p>
                </div>
              </div>
              <p className="text-xs text-neutral-700">{mlInsights.risk.recommendation}</p>
            </div>
          )}

          <div className="card-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-neutral-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-black" />
                Today&apos;s Health & Routine Messages
              </h2>
              <span className="text-xs text-neutral-400">Morning {routine.morning_reminder_time} • Sleep {routine.sleep_reminder_time}</span>
            </div>
            <div className="space-y-2">
              {dailyMessages.map((msg, idx) => (
                <div key={idx} className="p-3 rounded-xl bg-neutral-100 border border-neutral-300 text-sm text-neutral-700 flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-black shrink-0" />
                  {msg}
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-5">
            <h2 className="font-bold text-neutral-900 mb-4">7-Day Activity & Hydration Progress</h2>
            <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
              {history.map((day) => {
                const waterPct = Math.min(100, Math.round((day.water_glasses / 8) * 100));
                const walkPct = Math.min(100, Math.round((day.walk_minutes / 30) * 100));
                return (
                  <div key={day.log_date} className="flex flex-col items-center h-full justify-end gap-1">
                    <div className="w-full flex items-end justify-center gap-1 h-28">
                      <div title={`Water: ${day.water_glasses} glasses`} className="w-3 bg-black rounded-t-md" style={{ height: `${Math.max(8, waterPct)}%` }} />
                      <div title={`Walk: ${day.walk_minutes} mins`} className="w-3 bg-neutral-400 rounded-t-md" style={{ height: `${Math.max(8, walkPct)}%` }} />
                    </div>
                    <span className="text-[10px] font-medium text-neutral-500">{day.log_date.slice(5)}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-neutral-600">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-black" /> Water (glasses)</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-neutral-400" /> Walk (minutes)</span>
            </div>
          </div>

          <div className="card-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-neutral-900">Today&apos;s Medicine Checklist</h2>
              <Link href="/routine" className="text-xs font-semibold text-black hover:underline">+ Add Reminder</Link>
            </div>
            <div className="space-y-2.5">
              {routine.medicine_reminders.map((med) => (
                <div
                  key={med.id}
                  onClick={() => toggleMedicine(med.id)}
                  className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between transition ${
                    med.takenToday ? 'bg-neutral-100 border-neutral-300' : 'bg-white border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className={`w-5 h-5 ${med.takenToday ? 'text-black' : 'text-neutral-300'}`} />
                    <div>
                      <p className={`text-sm font-semibold ${med.takenToday ? 'line-through text-neutral-500' : 'text-neutral-900'}`}>{med.name}</p>
                      <p className="text-xs text-neutral-500">{med.dosage}</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700">{med.time}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card-surface p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-neutral-900 flex items-center gap-2">
                <Apple className="w-4 h-4 text-black" />
                Today&apos;s Meal Suggestions
              </h2>
              <Link href="/nutrition" className="text-xs font-semibold text-black hover:underline">Full Planner</Link>
            </div>
            {todayMeals && (
              <div className="space-y-3 text-xs">
                {[
                  { label: 'Breakfast', meal: todayMeals.breakfast },
                  { label: 'Lunch', meal: todayMeals.lunch },
                  { label: 'Snack', meal: todayMeals.snack },
                  { label: 'Dinner', meal: todayMeals.dinner }
                ].map((slot) => (
                  <div key={slot.label} className="p-3 rounded-xl bg-neutral-50 border border-neutral-100">
                    <div className="flex justify-between font-bold text-neutral-800">
                      <span>{slot.label}</span>
                      <span className="text-black">{slot.meal.calories} kcal</span>
                    </div>
                    <p className="font-semibold text-neutral-700 mt-1">{slot.meal.name}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card-surface p-5">
            <h2 className="font-bold text-neutral-900 mb-3">Daily Health Tips</h2>
            <div className="space-y-2.5">
              {tips.slice(0, 3).map((tip) => (
                <div key={tip.id} className="p-3 rounded-xl bg-neutral-100 border border-neutral-300">
                  <span className="text-[10px] font-bold uppercase text-black">{tip.category}</span>
                  <p className="text-xs font-bold text-neutral-900 mt-0.5">{tip.title}</p>
                  <p className="text-xs text-neutral-600 mt-1">{tip.message}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card-surface p-4 bg-neutral-100 border-neutral-300">
            <div className="flex items-start gap-2.5">
              <Stethoscope className="w-5 h-5 text-black shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-neutral-900">Consult a Healthcare Professional</p>
                <p className="text-[11px] text-neutral-600 mt-1">{disclaimer}</p>
                <Link href="/support" className="mt-2 inline-block text-xs font-semibold text-black hover:underline">
                  Request Pharmacist / Doctor Callback →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HealthDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['patient']}>
      <HealthDashboardInner />
    </ProtectedRoute>
  );
}
