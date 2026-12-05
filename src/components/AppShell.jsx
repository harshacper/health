'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Activity,
  Apple,
  Bell,
  Clock,
  HeartPulse,
  HelpCircle,
  Home,
  LogOut,
  Menu,
  Package,
  Pill,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  User,
  X
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { useSocket } from '@/context/SocketContext';
import SosButton from '@/components/SosButton';
import VoiceCareAgent from '@/components/VoiceCareAgent';

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const { notifications, unreadCount, markAsRead, markAllRead, toasts, dismissToast } = useSocket();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = () => {
    logout();
    router.push('/auth');
  };

  const navItems = () => {
    if (!user) {
      return [
        { to: '/', label: 'Home', icon: Home },
        { to: '/store', label: 'Medicine Store', icon: Pill },
        { to: '/nutrition', label: 'Food & Nutrition', icon: Apple },
        { to: '/support', label: 'Contact & Support', icon: HelpCircle }
      ];
    }
    if (user.role === 'pharmacy') {
      return [
        { to: '/pharmacy', label: 'Pharmacy Dashboard', icon: Store },
        { to: '/profile', label: 'My Profile', icon: User },
        { to: '/support', label: 'Support', icon: HelpCircle }
      ];
    }
    if (user.role === 'driver') {
      return [
        { to: '/driver', label: 'Driver Dashboard', icon: Truck },
        { to: '/profile', label: 'My Profile', icon: User },
        { to: '/support', label: 'Support', icon: HelpCircle }
      ];
    }
    if (user.role === 'admin') {
      return [
        { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
        { to: '/store', label: 'Browse Store', icon: Pill },
        { to: '/profile', label: 'My Profile', icon: User },
        { to: '/support', label: 'Support Desk', icon: HelpCircle }
      ];
    }
    return [
      { to: '/dashboard', label: 'Health Dashboard', icon: Activity },
      { to: '/routine', label: 'Daily Routine & Email', icon: Clock },
      { to: '/nutrition', label: 'Food & Nutrition', icon: Apple },
      { to: '/store', label: 'Medicine Store', icon: Pill },
      { to: '/orders', label: 'Order Tracking', icon: Package },
      { to: '/profile', label: 'Profile & Health Info', icon: User },
      { to: '/support', label: 'Contact & Support', icon: HelpCircle }
    ];
  };

  const links = [...navItems(), { to: '/hormoneher.html', label: 'HormoneHer screening', icon: HeartPulse, standalone: true }];

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50 text-neutral-900">
      {/* Live Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto bg-white border border-neutral-300 border-l-4 border-l-black shadow-lg rounded-xl p-3.5 flex items-start gap-3"
          >
            <Bell className="w-5 h-5 text-black shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-black">{t.title}</p>
              <p className="text-xs text-neutral-600 mt-0.5">{t.message}</p>
            </div>
            <button onClick={() => dismissToast(t.id)} className="text-neutral-400 hover:text-black">
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 rounded-lg text-neutral-700 hover:bg-neutral-100"
              aria-label="Toggle Menu"
            >
              {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-black flex items-center justify-center text-white shadow-sm">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div>
                <span className="text-lg font-extrabold tracking-tight text-black">VitalCare</span>
                <span className="hidden sm:block text-[10px] font-medium text-neutral-500 -mt-1">
                  Next.js Health &amp; Pharmacy
                </span>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <VoiceCareAgent variant="header" />
            <SosButton variant="header" />
            {(!user || user.role === 'patient') && (
              <Link
                href="/cart"
                className="relative p-2 rounded-xl text-neutral-700 hover:bg-neutral-100 hover:text-black transition"
                title="Shopping Cart"
              >
                <ShoppingCart className="w-5 h-5" />
                {itemCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 bg-black text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                    {itemCount}
                  </span>
                )}
              </Link>
            )}

            {user && (
              <div className="relative">
                <button
                  onClick={() => setNotifOpen(!notifOpen)}
                  className="relative p-2 rounded-xl text-neutral-700 hover:bg-neutral-100 hover:text-black transition"
                  title="Notifications"
                >
                  <Bell className="w-5 h-5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 bg-black text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-neutral-200 overflow-hidden z-50">
                    <div className="px-4 py-3 bg-neutral-50 border-b border-neutral-200 flex items-center justify-between">
                      <span className="font-semibold text-sm text-black">Notifications</span>
                      {unreadCount > 0 && (
                        <button onClick={markAllRead} className="text-xs font-medium text-black underline">
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-neutral-100">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-sm text-neutral-500">No notifications yet.</div>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              markAsRead(n.id);
                              if (n.related_order_id && user.role === 'patient') {
                                router.push(`/orders/${n.related_order_id}`);
                                setNotifOpen(false);
                              }
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-neutral-50 transition ${
                              !n.is_read ? 'bg-neutral-100/70' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-black">{n.title}</span>
                              {!n.is_read && <span className="w-2 h-2 rounded-full bg-black shrink-0" />}
                            </div>
                            <p className="text-xs text-neutral-600 mt-0.5">{n.message}</p>
                            <p className="text-[10px] text-neutral-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2 pl-2 border-l border-neutral-200">
                <div className="hidden sm:block text-right">
                  <p className="text-xs font-semibold text-black leading-tight">{user.name}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">{user.role}</p>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-neutral-700 hover:bg-black hover:text-white border border-neutral-300 transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Logout</span>
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white bg-black hover:bg-neutral-800 shadow-sm transition"
              >
                Login / Register
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Layout Body with Sidebar */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-neutral-200 bg-white py-6 px-3 gap-1">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-2">Navigation</p>
          {links.map((item) => {
            const Icon = item.icon;
            const NavLink = item.standalone ? 'a' : Link;
            const isActive = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
            return (
              <NavLink
                key={item.to}
                href={item.to}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-black text-white font-semibold'
                    : 'text-neutral-600 hover:bg-neutral-100 hover:text-black'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {item.label}
              </NavLink>
            );
          })}

          <div className="mt-auto p-3.5 rounded-2xl bg-neutral-100 border border-neutral-200">
            <p className="text-xs font-bold text-black">24/7 Care Guidance</p>
            <p className="text-[11px] text-neutral-600 mt-1">
              Wellness tips are informational. Consult a qualified doctor for medical advice.
            </p>
            <Link href="/support" className="mt-2 inline-block text-xs font-semibold text-black underline">
              Contact Healthcare Support →
            </Link>
          </div>
        </aside>

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-black/40" onClick={() => setSidebarOpen(false)} />
            <div className="relative w-72 bg-white h-full p-4 flex flex-col gap-1 shadow-xl">
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-neutral-200">
                <span className="font-bold text-black">VitalCare Menu</span>
                <button onClick={() => setSidebarOpen(false)} className="p-1 text-neutral-500">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {links.map((item) => {
                const Icon = item.icon;
                const NavLink = item.standalone ? 'a' : Link;
                const isActive = item.to === '/' ? pathname === '/' : pathname.startsWith(item.to);
                return (
                  <NavLink
                    key={item.to}
                    href={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      isActive ? 'bg-black text-white font-semibold' : 'text-neutral-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>

      <footer className="bg-white border-t border-neutral-200 py-5 px-4 text-center text-xs text-neutral-500">
        VitalCare Smart Health Care &amp; Medicine Delivery Platform (Next.js Full-Stack) • General wellness &amp; nutrition guidance is not a substitute for professional medical diagnosis or treatment.
      </footer>
    </div>
  );
}
