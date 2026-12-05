'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, FileText, MapPin, Package, Store, Truck, XCircle } from 'lucide-react';
import api from '@/lib/clientApi';
import { useSocket } from '@/context/SocketContext';
import StatusBadge from '@/components/StatusBadge';
import ProtectedRoute from '@/components/ProtectedRoute';

const PIPELINE_STEPS = [
  'Order Placed',
  'Pharmacy Notified',
  'Order Accepted',
  'Preparing Order',
  'Driver Assigned',
  'Picked Up',
  'Out for Delivery',
  'Delivered'
];

function OrderTrackingInner({ orderIdParam = null }) {
  const { socket } = useSocket();
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    try {
      const res = await api.get('/orders/my');
      const list = res.data.orders || [];
      setOrders(list);
      if (orderIdParam) {
        const match = list.find((o) => String(o.id) === String(orderIdParam));
        if (match) setSelectedOrder(match);
        else {
          const single = await api.get(`/orders/${orderIdParam}`);
          setSelectedOrder(single.data.order);
        }
      } else if (list.length > 0) {
        setSelectedOrder(list[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [orderIdParam]);

  useEffect(() => {
    if (!socket) return;
    if (selectedOrder?.id) socket.emit('join_order', selectedOrder.id);

    const handleUpdate = (updated) => {
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setSelectedOrder((curr) => (curr && curr.id === updated.id ? updated : curr));
    };
    const handleLocation = ({ orderId, lat, lng }) => {
      setSelectedOrder((curr) => (curr && curr.id === orderId ? { ...curr, driver_lat: lat, driver_lng: lng } : curr));
    };
    socket.on('order:updated', handleUpdate);
    socket.on('order:new', handleUpdate);
    socket.on('driver:location', handleLocation);
    return () => {
      if (selectedOrder?.id) socket.emit('leave_order', selectedOrder.id);
      socket.off('order:updated', handleUpdate);
      socket.off('order:new', handleUpdate);
      socket.off('driver:location', handleLocation);
    };
  }, [socket, selectedOrder?.id]);

  const cancelOrder = async (orderId) => {
    if (!window.confirm('Cancel this medicine order?')) return;
    const res = await api.post(`/orders/${orderId}/cancel`, { reason: 'Cancelled by patient' });
    setSelectedOrder(res.data.order);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? res.data.order : o)));
  };

  if (loading) return <div className="p-8 text-center text-neutral-500">Loading your orders...</div>;

  if (orders.length === 0 && !selectedOrder) {
    return (
      <div className="max-w-xl mx-auto card-surface p-10 text-center space-y-3">
        <Package className="w-12 h-12 text-neutral-300 mx-auto" />
        <h1 className="text-xl font-bold text-neutral-900">No Orders Yet</h1>
        <p className="text-sm text-neutral-500">Place your first medicine order to track real-time pharmacy &amp; driver updates.</p>
        <Link href="/store" className="inline-block px-5 py-2.5 rounded-xl bg-black text-white text-sm font-semibold">
          Browse Store
        </Link>
      </div>
    );
  }

  const currentIdx = selectedOrder ? PIPELINE_STEPS.indexOf(selectedOrder.status) : -1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-neutral-900">Order History &amp; Live Tracking</h1>
        <p className="text-sm text-neutral-500">Real-time updates via WebSockets as pharmacy &amp; driver fulfill your order.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card-surface overflow-hidden h-fit">
          <div className="p-4 bg-neutral-50 border-b border-neutral-200 font-bold text-sm text-neutral-900">
            Your Orders ({orders.length})
          </div>
          <div className="divide-y divide-neutral-100 max-h-[540px] overflow-y-auto">
            {orders.map((o) => (
              <button
                key={o.id}
                onClick={() => setSelectedOrder(o)}
                className={`w-full text-left p-4 hover:bg-neutral-50 transition ${
                  selectedOrder?.id === o.id ? 'bg-neutral-100 border-l-4 border-black' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm text-neutral-900">{o.order_number}</span>
                  <StatusBadge status={o.status} />
                </div>
                <p className="text-xs text-neutral-500 mt-1">{o.pharmacy_name}</p>
                <div className="flex justify-between text-xs mt-2 text-neutral-600">
                  <span>{o.items?.length} item(s)</span>
                  <span className="font-bold text-neutral-900">${o.total_amount.toFixed(2)}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {selectedOrder && (
          <div className="lg:col-span-2 space-y-5">
            <div className="card-surface p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-100">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-xl font-extrabold text-neutral-900">{selectedOrder.order_number}</h2>
                    <StatusBadge status={selectedOrder.status} />
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">
                    Placed {new Date(selectedOrder.created_at).toLocaleString()} • Payment:{' '}
                    <span className="uppercase font-semibold">{selectedOrder.payment_method}</span> ({selectedOrder.payment_status})
                  </p>
                </div>
                {!['Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled'].includes(selectedOrder.status) && (
                  <button
                    onClick={() => cancelOrder(selectedOrder.id)}
                    className="px-3.5 py-2 rounded-xl border border-neutral-300 text-black hover:bg-neutral-100 text-xs font-semibold"
                  >
                    Cancel Order
                  </button>
                )}
              </div>

              {selectedOrder.status === 'Cancelled' ? (
                <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 flex items-center gap-3 text-black">
                  <XCircle className="w-6 h-6 shrink-0" />
                  <div>
                    <p className="font-bold text-sm">Order Cancelled</p>
                    <p className="text-xs mt-0.5">{selectedOrder.cancellation_reason || 'Order was cancelled.'}</p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {PIPELINE_STEPS.map((step, idx) => {
                    const done = idx <= currentIdx;
                    return (
                      <div
                        key={step}
                        className={`p-3 rounded-xl border text-xs flex items-center gap-2 transition ${
                          done ? 'bg-neutral-100 border-neutral-300 text-black font-semibold' : 'bg-neutral-50 border-neutral-200 text-neutral-400'
                        }`}
                      >
                        <CheckCircle2 className={`w-4 h-4 shrink-0 ${done ? 'text-black' : 'text-neutral-300'}`} />
                        <span>{step}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                  <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-black" /> Pharmacy Details
                  </p>
                  <p className="font-semibold text-neutral-700">{selectedOrder.pharmacy_name}</p>
                  <p className="text-neutral-500">{selectedOrder.pharmacy_address}</p>
                  {Boolean(selectedOrder.requires_prescription) && (
                    <p className="pt-1 font-semibold text-black flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" />
                      Rx Status: {selectedOrder.prescription_status.replace('_', ' ')}
                    </p>
                  )}
                </div>

                <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1">
                  <p className="font-bold text-neutral-900 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-black" /> Delivery &amp; Driver
                  </p>
                  <p className="text-neutral-700">{selectedOrder.delivery_address}</p>
                  {selectedOrder.driver_name ? (
                    <div className="pt-1 text-black font-semibold flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" />
                      {selectedOrder.driver_name} ({selectedOrder.driver_vehicle_type} • {selectedOrder.driver_vehicle_number})
                    </div>
                  ) : (
                    <p className="pt-1 text-neutral-400">Driver will be assigned after pharmacy confirms availability.</p>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">Medicines</h3>
                <div className="border border-neutral-200 rounded-xl divide-y divide-neutral-100 text-xs">
                  {selectedOrder.items?.map((item) => (
                    <div key={item.id} className="p-3 flex justify-between">
                      <span className="font-semibold text-neutral-800">{item.medicine_name} × {item.quantity}</span>
                      <span className="font-bold text-neutral-900">
                        ${(item.unit_price * item.quantity * (1 - (item.discount_percent || 0) / 100)).toFixed(2)}
                      </span>
                    </div>
                  ))}
                  <div className="p-3 bg-neutral-50 flex justify-between font-extrabold text-sm text-neutral-900">
                    <span>Total Paid / Due</span><span>${selectedOrder.total_amount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">Live Activity Timeline</h3>
                <div className="space-y-2">
                  {selectedOrder.history?.map((h) => (
                    <div key={h.id} className="flex items-start gap-2.5 text-xs">
                      <span className="w-2 h-2 rounded-full bg-black mt-1.5 shrink-0" />
                      <div>
                        <span className="font-bold text-neutral-800">{h.status}:</span>{' '}
                        <span className="text-neutral-600">{h.note}</span>
                        <span className="ml-2 text-[10px] text-neutral-400">{new Date(h.created_at).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrderTrackingView({ orderIdParam = null }) {
  return (
    <ProtectedRoute allowedRoles={['patient']}>
      <OrderTrackingInner orderIdParam={orderIdParam} />
    </ProtectedRoute>
  );
}
