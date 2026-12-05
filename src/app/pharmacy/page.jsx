'use client';

import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, FileText, Package, Plus, Store, Truck, XCircle } from 'lucide-react';
import api from '@/lib/clientApi';
import { useSocket } from '@/context/SocketContext';
import StatusBadge from '@/components/StatusBadge';
import ProtectedRoute from '@/components/ProtectedRoute';

function PharmacyInner() {
  const { socket, pushToast } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('orders');
  const [selectedDrivers, setSelectedDrivers] = useState({});
  const [newMed, setNewMed] = useState({
    name: '',
    generic_name: '',
    category: 'Pain Relief',
    description: '',
    dosage_info: '',
    manufacturer: '',
    price: '',
    discount_percent: '0',
    stock: '50',
    requires_prescription: false,
    is_restricted: false
  });
  const [editingMed, setEditingMed] = useState(null);

  const loadDashboard = async () => {
    try {
      const res = await api.get('/pharmacy/dashboard');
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
    socket.on('order:new', refresh);
    socket.on('order:updated', refresh);
    return () => {
      socket.off('order:new', refresh);
      socket.off('order:updated', refresh);
    };
  }, [socket]);

  const toggleOpen = async () => {
    await api.patch('/pharmacy/toggle-open');
    await loadDashboard();
  };

  const verifyRx = async (orderId, decision) => {
    await api.post(`/orders/${orderId}/verify-prescription`, {
      decision,
      notes: decision === 'verified' ? 'Verified by licensed pharmacist' : 'Prescription unreadable or invalid'
    });
    pushToast({ title: 'Prescription Updated', message: `Marked as ${decision}` });
    await loadDashboard();
  };

  const respondOrder = async (orderId, action) => {
    try {
      await api.post(`/orders/${orderId}/respond`, {
        action,
        reason: action === 'reject' ? 'Out of stock / declined by pharmacy' : ''
      });
      await loadDashboard();
    } catch (err) {
      alert(err.response?.data?.error || 'Could not update order.');
    }
  };

  const markPreparing = async (orderId) => {
    await api.patch(`/orders/${orderId}/prepare`);
    await loadDashboard();
  };

  const assignDriver = async (orderId) => {
    const driverId = selectedDrivers[orderId] || '';
    await api.post(`/orders/${orderId}/assign-driver`, { driver_id: driverId ? Number(driverId) : undefined });
    pushToast({ title: 'Driver Dispatched', message: 'Assigned driver notified in real time.' });
    await loadDashboard();
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    await api.post('/medicines', {
      ...newMed,
      price: Number(newMed.price),
      discount_percent: Number(newMed.discount_percent || 0),
      stock: Number(newMed.stock || 0)
    });
    setNewMed({
      name: '', generic_name: '', category: 'Pain Relief', description: '', dosage_info: '',
      manufacturer: '', price: '', discount_percent: '0', stock: '50', requires_prescription: false, is_restricted: false
    });
    pushToast({ title: 'Medicine Added', message: 'New product added to store inventory.' });
    await loadDashboard();
  };

  const saveEditMedicine = async (e) => {
    e.preventDefault();
    await api.put(`/medicines/${editingMed.id}`, editingMed);
    setEditingMed(null);
    pushToast({ title: 'Inventory Updated', message: 'Medicine price and stock updated.' });
    await loadDashboard();
  };

  if (loading || !data) return <div className="p-8 text-center text-neutral-500">Loading pharmacy dashboard...</div>;

  const { pharmacy, orders, inventory, availableDrivers, stats, salesChart } = data;

  return (
    <div className="space-y-6">
      <div className="card-surface p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
        <div>
          <div className="flex items-center gap-2">
            <Store className="w-6 h-6 text-black" />
            <h1 className="text-2xl font-extrabold text-neutral-900">{pharmacy.store_name}</h1>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${pharmacy.is_verified ? 'bg-neutral-100 text-black' : 'bg-neutral-100 text-black'}`}>
              {pharmacy.is_verified ? 'Verified Pharmacy' : 'Pending Admin Verification'}
            </span>
          </div>
          <p className="text-xs text-neutral-500 mt-1">License: {pharmacy.license_number} • {pharmacy.address}, {pharmacy.city}</p>
        </div>
        <button onClick={toggleOpen} className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${pharmacy.is_open ? 'bg-black text-white border-black' : 'bg-neutral-200 text-neutral-700 border-neutral-300'}`}>
          {pharmacy.is_open ? 'Store Open (Accepting Orders)' : 'Store Closed'}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">New Incoming Orders</p><p className="text-2xl font-extrabold text-black mt-1">{stats.pendingOrders}</p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Today&apos;s Orders / Revenue</p><p className="text-2xl font-extrabold text-black mt-1">{stats.dailyOrdersCount} <span className="text-sm font-bold text-neutral-400">(${stats.dailyRevenue})</span></p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Monthly Orders / Revenue</p><p className="text-2xl font-extrabold text-black mt-1">{stats.monthlyOrdersCount} <span className="text-sm font-bold text-neutral-400">(${stats.monthlyRevenue})</span></p></div>
        <div className="card-surface p-4"><p className="text-xs text-neutral-500 font-semibold">Low Stock Medicines</p><p className="text-2xl font-extrabold text-black mt-1">{stats.lowStockCount}</p></div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-neutral-200 pb-2">
        {[
          { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
          { id: 'inventory', label: `Inventory (${inventory.length})`, icon: Plus },
          { id: 'reports', label: 'Sales Reports', icon: BarChart3 }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${tab === t.id ? 'bg-black text-white' : 'bg-white text-neutral-600 border border-neutral-200'}`}>
              <Icon className="w-4 h-4" />{t.label}
            </button>
          );
        })}
      </div>

      {tab === 'orders' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="card-surface p-8 text-center text-neutral-500">No medicine orders yet.</div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="card-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-neutral-900">{order.order_number}</span>
                      <StatusBadge status={order.status} />
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">
                      Customer: <span className="font-semibold text-neutral-700">{order.patient_name}</span> ({order.patient_phone}) • Delivery: {order.delivery_address}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-neutral-900">${order.total_amount.toFixed(2)}</p>
                    <p className="text-[11px] text-neutral-500 uppercase">{order.payment_method} ({order.payment_status})</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {order.items.map((it) => (
                    <div key={it.id} className="p-2.5 rounded-xl bg-neutral-50 border border-neutral-100 flex justify-between">
                      <span className="font-semibold text-neutral-800">{it.medicine_name} × {it.quantity}</span>
                      <span>${(it.unit_price * it.quantity).toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                {Boolean(order.requires_prescription) && (
                  <div className="p-3.5 rounded-xl bg-neutral-100 border border-neutral-300 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-black" />
                      <div>
                        <p className="font-bold text-black">Prescription Status: {order.prescription_status.replace('_', ' ')}</p>
                        {order.prescription_notes && <p className="text-black">{order.prescription_notes}</p>}
                        {order.prescription_file && (
                          <a href={order.prescription_file} target="_blank" rel="noreferrer" className="text-black font-semibold underline">
                            View Uploaded Prescription File
                          </a>
                        )}
                      </div>
                    </div>
                    {order.prescription_status === 'pending_verification' && (
                      <div className="flex gap-2">
                        <button onClick={() => verifyRx(order.id, 'verified')} className="px-3 py-1.5 rounded-lg bg-black text-white font-semibold">Verify Rx</button>
                        <button onClick={() => verifyRx(order.id, 'rejected')} className="px-3 py-1.5 rounded-lg bg-black text-white font-semibold">Reject Rx</button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {['Order Placed', 'Pharmacy Notified'].includes(order.status) && (
                    <>
                      <button onClick={() => respondOrder(order.id, 'accept')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4" /> Confirm Stock &amp; Accept Order
                      </button>
                      <button onClick={() => respondOrder(order.id, 'reject')} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-neutral-100 text-black border border-neutral-300 text-xs font-semibold">
                        <XCircle className="w-4 h-4" /> Reject Order
                      </button>
                    </>
                  )}
                  {order.status === 'Order Accepted' && (
                    <button onClick={() => markPreparing(order.id)} className="px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">
                      Mark Preparing Order
                    </button>
                  )}
                  {['Order Accepted', 'Preparing Order'].includes(order.status) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={selectedDrivers[order.id] || ''}
                        onChange={(e) => setSelectedDrivers({ ...selectedDrivers, [order.id]: e.target.value })}
                        className="px-3 py-2 rounded-xl border border-neutral-200 text-xs bg-white"
                      >
                        <option value="">Auto-Select Available Driver</option>
                        {availableDrivers.map((d) => (
                          <option key={d.id} value={d.id}>{d.name} ({d.vehicle_type}) {d.is_available ? '• Available' : '• Busy'}</option>
                        ))}
                      </select>
                      <button onClick={() => assignDriver(order.id)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">
                        <Truck className="w-4 h-4" /> Assign &amp; Notify Driver
                      </button>
                    </div>
                  )}
                  {order.driver_name && (
                    <span className="text-xs text-neutral-600">Assigned Driver: <strong className="text-neutral-900">{order.driver_name}</strong> ({order.driver_phone})</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'inventory' && (
        <div className="space-y-6">
          <form onSubmit={handleAddMedicine} className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-neutral-900 text-sm">Add New Medicine to Inventory</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input required placeholder="Medicine Name *" value={newMed.name} onChange={(e) => setNewMed({ ...newMed, name: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <input placeholder="Generic Name" value={newMed.generic_name} onChange={(e) => setNewMed({ ...newMed, generic_name: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <select value={newMed.category} onChange={(e) => setNewMed({ ...newMed, category: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white">
                <option>Pain Relief</option><option>Vitamins &amp; Supplements</option><option>Antibiotics (Rx)</option><option>Diabetes Care</option><option>Cardiac Care</option><option>Respiratory</option><option>Digestive Health</option><option>First Aid</option>
              </select>
              <input required type="number" step="0.01" placeholder="Price ($) *" value={newMed.price} onChange={(e) => setNewMed({ ...newMed, price: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <input type="number" placeholder="Discount %" value={newMed.discount_percent} onChange={(e) => setNewMed({ ...newMed, discount_percent: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <input required type="number" placeholder="Stock Qty *" value={newMed.stock} onChange={(e) => setNewMed({ ...newMed, stock: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <input required placeholder="Description *" value={newMed.description} onChange={(e) => setNewMed({ ...newMed, description: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
              <input placeholder="Dosage Info" value={newMed.dosage_info} onChange={(e) => setNewMed({ ...newMed, dosage_info: e.target.value })} className="px-3 py-2 rounded-xl border border-neutral-200 text-sm" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newMed.requires_prescription} onChange={(e) => setNewMed({ ...newMed, requires_prescription: e.target.checked })} />Prescription Required</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={newMed.is_restricted} onChange={(e) => setNewMed({ ...newMed, is_restricted: e.target.checked })} />Restricted Medicine</label>
              </div>
              <button type="submit" className="px-5 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold">+ Add Medicine</button>
            </div>
          </form>

          {editingMed && (
            <form onSubmit={saveEditMedicine} className="card-surface p-5 border-neutral-300 bg-neutral-100 space-y-3">
              <h3 className="font-bold text-sm text-neutral-900">Edit: {editingMed.name}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div><label className="text-[11px] font-semibold">Price ($)</label><input type="number" step="0.01" value={editingMed.price} onChange={(e) => setEditingMed({ ...editingMed, price: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white" /></div>
                <div><label className="text-[11px] font-semibold">Discount (%)</label><input type="number" value={editingMed.discount_percent} onChange={(e) => setEditingMed({ ...editingMed, discount_percent: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white" /></div>
                <div><label className="text-[11px] font-semibold">Stock Units</label><input type="number" value={editingMed.stock} onChange={(e) => setEditingMed({ ...editingMed, stock: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-neutral-200 text-sm bg-white" /></div>
              </div>
              <div className="flex gap-2">
                <button type="submit" className="px-4 py-2 rounded-xl bg-black text-white text-xs font-semibold">Save Price &amp; Stock</button>
                <button type="button" onClick={() => setEditingMed(null)} className="px-4 py-2 rounded-xl bg-white border border-neutral-200 text-xs font-semibold">Cancel</button>
              </div>
            </form>
          )}

          <div className="card-surface overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-600 uppercase">
                <tr><th className="p-3.5">Medicine</th><th className="p-3.5">Category</th><th className="p-3.5">Price</th><th className="p-3.5">Discount</th><th className="p-3.5">Stock</th><th className="p-3.5">Type</th><th className="p-3.5 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {inventory.map((m) => (
                  <tr key={m.id}>
                    <td className="p-3.5 font-bold text-neutral-900">{m.name}</td>
                    <td className="p-3.5 text-neutral-600">{m.category}</td>
                    <td className="p-3.5 font-semibold">${m.price.toFixed(2)}</td>
                    <td className="p-3.5">{m.discount_percent}%</td>
                    <td className={`p-3.5 font-bold ${m.stock <= 10 ? 'text-black' : 'text-black'}`}>{m.stock}</td>
                    <td className="p-3.5">{m.is_restricted ? 'Restricted' : m.requires_prescription ? 'Rx' : 'OTC'}</td>
                    <td className="p-3.5 text-right">
                      <button onClick={() => setEditingMed(m)} className="px-3 py-1 rounded-lg bg-neutral-100 text-black font-semibold hover:bg-neutral-100">Edit Price/Stock</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="card-surface p-5 space-y-3">
            <h2 className="font-bold text-neutral-900">Revenue Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between p-3 rounded-xl bg-neutral-50"><span>Daily Orders</span><span className="font-bold">{stats.dailyOrdersCount} (${stats.dailyRevenue})</span></div>
              <div className="flex justify-between p-3 rounded-xl bg-neutral-50"><span>Monthly Orders</span><span className="font-bold">{stats.monthlyOrdersCount} (${stats.monthlyRevenue})</span></div>
              <div className="flex justify-between p-3 rounded-xl bg-neutral-100 text-black"><span>Cumulative Total Revenue</span><span className="font-extrabold">${stats.totalRevenue}</span></div>
            </div>
          </div>
          <div className="card-surface p-5">
            <h2 className="font-bold text-neutral-900 mb-3">Recent Daily Sales</h2>
            {salesChart.length === 0 ? <p className="text-xs text-neutral-500">No sales data yet.</p> : (
              <div className="space-y-2.5">
                {salesChart.map((d) => (
                  <div key={d.date} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-700 w-24">{d.date}</span>
                    <div className="flex-1 mx-3 bg-neutral-100 rounded-full h-3 overflow-hidden"><div className="bg-black h-3 rounded-full" style={{ width: `${Math.min(100, d.revenue * 2)}%` }} /></div>
                    <span className="font-bold text-neutral-900 w-24 text-right">{d.orders} ord • ${d.revenue}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PharmacyDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['pharmacy']}>
      <PharmacyInner />
    </ProtectedRoute>
  );
}
