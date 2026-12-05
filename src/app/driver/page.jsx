'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, IndianRupee, MapPin, Navigation, Package, Store, Truck } from 'lucide-react';
import api from '@/lib/clientApi';
import { useSocket } from '@/context/SocketContext';
import StatusBadge from '@/components/StatusBadge';
import ProtectedRoute from '@/components/ProtectedRoute';

function DriverInner() {
  const { socket, pushToast } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/driver/dashboard');
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadDashboard();
    socket.on('order:updated', refresh);
    socket.on('order:new', refresh);
    return () => {
      socket.off('order:updated', refresh);
      socket.off('order:new', refresh);
    };
  }, [socket]);

  const toggleAvailability = async () => {
    await api.patch('/driver/availability');
    await loadDashboard();
  };

  const acceptDelivery = async (orderId) => {
    await api.post(`/orders/${orderId}/driver-accept`);
    pushToast({ title: 'Delivery Accepted', message: 'Navigate to pharmacy for medicine pickup.' });
    await loadDashboard();
  };

  const advanceStatus = async (orderId, nextStatus) => {
    await api.patch(`/orders/${orderId}/driver-status`, { status: nextStatus });
    pushToast({ title: `Status Updated: ${nextStatus}`, message: 'Customer and pharmacy notified in real time.' });
    await loadDashboard();
  };

  if (loading || !data) return <div className="p-8 text-center text-neutral-500">Loading driver dashboard...</div>;

  const { driver, activeDeliveries, completedDeliveries, stats } = data;

  return (
    <div className="space-y-6">
      <div className="card-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-black" />
            Delivery Driver Dashboard
          </h1>
          <p className="text-xs text-neutral-500 mt-1">{driver.vehicle_type} • Plate: {driver.vehicle_number} • License: {driver.license_number}</p>
        </div>
        <button onClick={toggleAvailability} className={`px-4 py-2 rounded-xl text-xs font-bold transition ${driver.is_available ? 'bg-black text-white' : 'bg-neutral-200 text-neutral-700'}`}>
          {driver.is_available ? 'Online & Available for Dispatch' : 'Offline / Unavailable'}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Active Deliveries</p><p className="text-2xl font-extrabold text-black mt-1">{stats.activeCount}</p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Completed Trips</p><p className="text-2xl font-extrabold text-black mt-1">{stats.totalDeliveries}</p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Total Earnings</p><p className="text-2xl font-extrabold text-neutral-900 mt-1 flex items-center gap-1"><IndianRupee className="w-5 h-5 text-black" />{stats.totalEarnings.toFixed(2)}</p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Verification Status</p><p className="text-sm font-bold text-black mt-2">{driver.is_verified ? 'Verified Partner' : 'Pending Verification'}</p></div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-neutral-900">Assigned Deliveries</h2>
        {activeDeliveries.length === 0 ? (
          <div className="card-surface p-8 text-center text-neutral-500 text-sm">
            No active deliveries assigned right now. You will receive an instant notification once a pharmacy confirms and assigns an order to you.
          </div>
        ) : (
          activeDeliveries.map((order) => {
            const mapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(`${order.pharmacy_address}, ${order.pharmacy_city}`)}&destination=${encodeURIComponent(order.delivery_address)}&travelmode=driving`;
            return (
              <div key={order.id} className="card-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-neutral-900">{order.order_number}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">
                      {order.items.length} medicine item(s) • Payout: <strong className="text-black">₹{(order.driver_earning || 4.5).toFixed(2)}</strong> •{' '}
                      {order.payment_method === 'cod' ? `Collect Cash on Delivery: ₹${order.total_amount.toFixed(2)}` : 'Prepaid Online'}
                    </p>
                  </div>
                  <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">
                    <Navigation className="w-4 h-4" /> Navigate in Google Maps
                  </a>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-neutral-100 border border-neutral-300 space-y-1">
                    <p className="font-bold text-black flex items-center gap-1.5"><Store className="w-4 h-4" /> Pharmacy Pickup Location</p>
                    <p className="font-semibold text-neutral-800">{order.pharmacy_name}</p>
                    <p className="text-neutral-600">{order.pharmacy_address}, {order.pharmacy_city}</p>
                    <p className="text-neutral-500">Phone: {order.pharmacy_phone}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-neutral-100 border border-neutral-300 space-y-1">
                    <p className="font-bold text-black flex items-center gap-1.5"><MapPin className="w-4 h-4" /> Customer Delivery Address</p>
                    <p className="font-semibold text-neutral-800">{order.patient_name}</p>
                    <p className="text-neutral-600">{order.delivery_address}</p>
                    <p className="text-neutral-500">Phone: {order.patient_phone}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {order.status === 'Driver Assigned' && !order.driver_accepted_at && (
                    <button onClick={() => acceptDelivery(order.id)} className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">Accept Assigned Delivery</button>
                  )}
                  {order.status === 'Driver Assigned' && (
                    <button onClick={() => advanceStatus(order.id, 'Picked Up')} className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                      <Package className="w-4 h-4" /> Confirm Medicine Pickup
                    </button>
                  )}
                  {order.status === 'Picked Up' && (
                    <button onClick={() => advanceStatus(order.id, 'Out for Delivery')} className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">Start Trip (Out for Delivery)</button>
                  )}
                  {order.status === 'Out for Delivery' && (
                    <button onClick={() => advanceStatus(order.id, 'Delivered')} className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" /> Confirm Successful Delivery
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="card-surface overflow-hidden">
        <div className="p-4 bg-neutral-50 border-b border-neutral-200 font-bold text-sm text-neutral-900">
          Previous Completed Deliveries ({completedDeliveries.length})
        </div>
        <div className="divide-y divide-neutral-100">
          {completedDeliveries.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">No completed deliveries yet.</div>
          ) : (
            completedDeliveries.map((d) => (
              <div key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-bold text-neutral-900">{d.order_number}</span>
                  <span className="ml-2 text-neutral-500">{d.pharmacy_name} → {d.delivery_address}</span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={d.status} />
                  <span className="font-bold text-black">+₹{(d.driver_earning || 4.5).toFixed(2)}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export default function DriverDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['driver']}>
      <DriverInner />
    </ProtectedRoute>
  );
}
