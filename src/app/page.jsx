'use client';

import MedicineImage from '@/components/MedicineImage';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Apple,
  ArrowRight,
  Bell,
  Clock,
  HeartPulse,
  Pill,
  Search,
  ShieldCheck,
  Store,
  Truck
} from 'lucide-react';
import api from '@/lib/clientApi';
import { getHomePathForRole, useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import SosButton from '@/components/SosButton';
import VoiceCareAgent from '@/components/VoiceCareAgent';

export default function HomePage() {
  const { user } = useAuth();
  const { addToCart } = useCart();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [featuredMeds, setFeaturedMeds] = useState([]);

  useEffect(() => {
    api
      .get('/medicines')
      .then((res) => setFeaturedMeds((res.data.medicines || []).slice(0, 4)))
      .catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    router.push(`/store?search=${encodeURIComponent(search.trim())}`);
  };

  return (
    <div className="space-y-10">
      {/* Editorial Black & White Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-neutral-950 text-white p-8 sm:p-12 shadow-xl border border-neutral-800">
        <div
          className="hero-texture absolute inset-0 pointer-events-none"
          aria-hidden="true"
        />
        <div className="max-w-3xl relative z-10">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold tracking-wide mb-5">
            <HeartPulse className="w-4 h-4 text-white" />
            Smart Health Care &amp; Real-Time Medicine Delivery
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12]">
            Your Daily Health Routine, Nutrition &amp; Pharmacy Delivery in One Place
          </h1>
          <p className="mt-4 text-neutral-300 text-base sm:text-lg max-w-2xl leading-relaxed">
            Track hydration, walks, sleep, and medicine schedules, receive automated daily food &amp; prescription texts at your chosen time, and order verified medicines with live tracking.
          </p>

          <form onSubmit={handleSearch} className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-xl">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search medicines"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search medicines, vitamins, inhalers..."
                className="w-full pl-11 pr-4 py-3 rounded-xl text-neutral-950 bg-white focus:outline-none focus:ring-2 focus:ring-white/60 text-sm shadow-sm"
              />
            </div>
            <button
              type="submit"
              className="px-6 py-3 rounded-xl bg-white text-black hover:bg-neutral-200 font-bold text-sm shadow-sm transition shrink-0"
            >
              Search Store
            </button>
          </form>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {user ? (
              <Link
                href={getHomePathForRole(user.role)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-bold text-sm hover:bg-neutral-200 transition"
              >
                Go to My Dashboard <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-black font-bold text-sm hover:bg-neutral-200 transition"
              >
                Get Started / Demo Login <ArrowRight className="w-4 h-4" />
              </Link>
            )}
            <Link
              href="/nutrition"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm transition"
            >
              Explore Nutrition Planner
            </Link>
            <a href="/hormoneher.html" className="inline-flex items-center gap-2 rounded-xl border border-white/40 px-5 py-2.5 text-sm font-semibold hover:bg-white/15">
              HormoneHer screening <ArrowRight className="w-4 h-4" />
            </a>
            <VoiceCareAgent variant="hero" />
            <SosButton variant="hero" />
          </div>
        </div>
      </section>

      {/* Core Pillars */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[
          {
            icon: Activity,
            title: 'Daily Health Dashboard',
            desc: 'Water, 30-min walk, 7–9h sleep, and medicine reminders with live progress tracking.',
            to: '/dashboard'
          },
          {
            icon: Apple,
            title: 'Food & Nutrition Guide',
            desc: 'Breakfast, lunch, snacks, dinner, weekly planner, veg/non-veg & allergy filtering.',
            to: '/nutrition'
          },
          {
            icon: Pill,
            title: 'Verified Medicine Store',
            desc: 'OTC & Rx medicines with pharmacist prescription verification and secure checkout.',
            to: '/store'
          },
          {
            icon: Bell,
            title: 'Real-Time Socket Tracking',
            desc: 'Instant pharmacy confirmation, driver dispatch alerts, and live 9-step order tracking.',
            to: '/orders'
          }
        ].map((f) => {
          const Icon = f.icon;
          return (
            <Link
              key={f.title}
              href={f.to}
              className="card-surface p-5 hover:shadow-md hover:border-neutral-400 transition-all group"
            >
              <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-neutral-950 text-white group-hover:scale-105 transition-transform">
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="mt-4 font-bold text-neutral-950 text-base">{f.title}</h3>
              <p className="mt-1.5 text-xs text-neutral-600 leading-relaxed">{f.desc}</p>
            </Link>
          );
        })}
      </section>

      {/* Popular Medicines */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-neutral-950 tracking-tight">Popular Medicines &amp; Wellness</h2>
            <p className="text-sm text-neutral-500">Supplied by verified partner pharmacies</p>
          </div>
          <Link href="/store" className="text-sm font-bold text-black hover:underline flex items-center gap-1">
            View All <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {featuredMeds.map((med) => {
            const finalPrice = (med.price * (1 - (med.discount_percent || 0) / 100)).toFixed(2);
            return (
              <div key={med.id} className="card-surface overflow-hidden flex flex-col hover:shadow-md hover:border-neutral-300 transition-all group">
                <Link href={`/medicine/${med.id}`} className="block bg-neutral-900 h-40 overflow-hidden">
                  <MedicineImage src={med.image_url} alt={med.name} />
                </Link>
                <div className="p-4 flex-1 flex flex-col">
                  <span className="text-[11px] font-semibold text-neutral-800 bg-neutral-100 border border-neutral-200 px-2.5 py-0.5 rounded-full w-fit">
                    {med.category}
                  </span>
                  <Link href={`/medicine/${med.id}`} className="mt-2.5 font-bold text-neutral-950 text-sm hover:underline line-clamp-1">
                    {med.name}
                  </Link>
                  <p className="text-xs text-neutral-500 mt-1 line-clamp-2 flex-1">{med.description}</p>
                  <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center justify-between">
                    <div>
                      <span className="text-base font-extrabold text-neutral-950">₹{finalPrice}</span>
                      {med.discount_percent > 0 && (
                        <span className="ml-1.5 text-xs line-through text-neutral-400">₹{med.price.toFixed(2)}</span>
                      )}
                    </div>
                    <button
                      onClick={() => addToCart(med, 1)}
                      className="px-3.5 py-1.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-semibold transition"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Four Roles */}
      <section className="card-surface p-6 sm:p-8 bg-white">
        <div className="max-w-2xl">
          <h2 className="text-xl font-extrabold text-neutral-950 tracking-tight">Dedicated Dashboards for Every Role</h2>
          <p className="text-sm text-neutral-600 mt-1">
            Sign in with any role on the Login page (including 1-click demo accounts) to test the complete real-time workflow.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5">
          {[
            { icon: Clock, role: 'Patient / User', desc: 'Health dashboard, automated daily food & Rx SMS agent, checkout & live tracking.' },
            { icon: Store, role: 'Medical Store Owner', desc: 'Instant order alerts, Rx verification, inventory CRUD, driver dispatch & sales.' },
            { icon: Truck, role: 'Delivery Driver', desc: 'Assigned delivery alerts, Google Maps navigation, pickup/drop confirmation & earnings.' },
            { icon: ShieldCheck, role: 'Admin', desc: 'Verify pharmacies, manage users/drivers/medicines, monitor orders & support tickets.' }
          ].map((r) => {
            const Icon = r.icon;
            return (
              <div key={r.role} className="p-4 rounded-xl bg-neutral-50 border border-neutral-200/80 hover:border-neutral-400 transition">
                <div className="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="mt-3 font-bold text-sm text-neutral-950">{r.role}</h3>
                <p className="mt-1 text-xs text-neutral-600 leading-relaxed">{r.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
