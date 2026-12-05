'use client';

import React, { useEffect, useState } from 'react';
import { HelpCircle, Mail, Package, Pill, Send, ShieldCheck, Store, Truck, Users } from 'lucide-react';
import api from '@/lib/clientApi';
import StatusBadge from '@/components/StatusBadge';
import { useSocket } from '@/context/SocketContext';
import ProtectedRoute from '@/components/ProtectedRoute';

function AdminInner() {
  const { pushToast } = useSocket();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('pharmacies');
  const [ticketReply, setTicketReply] = useState({});
  const [runningAgent, setRunningAgent] = useState(false);

  const loadOverview = async () => {
    try {
      const res = await api.get('/admin/overview');
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const toggleUser = async (id) => {
    await api.patch(`/admin/users/${id}/toggle`);
    await loadOverview();
  };

  const toggleVerifyPharmacy = async (id) => {
    await api.patch(`/admin/pharmacies/${id}/verify`, {});
    pushToast({ title: 'Pharmacy Verification Updated', message: 'Store status updated.' });
    await loadOverview();
  };

  const toggleVerifyDriver = async (id) => {
    await api.patch(`/admin/drivers/${id}/verify`);
    await loadOverview();
  };

  const deleteMedicine = async (id) => {
    if (!window.confirm('Remove this medicine from platform catalog?')) return;
    await api.delete(`/medicines/${id}`);
    await loadOverview();
  };

  const updateTicket = async (id, status) => {
    await api.patch(`/admin/tickets/${id}`, {
      status,
      admin_reply: ticketReply[id] || 'Resolved by VitalCare Admin Support.'
    });
    pushToast({ title: 'Support Ticket Updated', message: `Ticket #${id} marked as ${status}.` });
    await loadOverview();
  };

  const runSmsAgentBatch = async () => {
    setRunningAgent(true);
    try {
      const res = await api.post('/admin/sms-agent/run-all');
      pushToast({ title: 'Daily SMS Agent Complete', message: res.data.message });
      await loadOverview();
    } finally {
      setRunningAgent(false);
    }
  };

  if (loading || !data) return <div className="p-8 text-center text-neutral-500">Loading admin dashboard...</div>;

  const { stats, users, pharmacies, drivers, medicines, orders, tickets, smsLogs = [] } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-neutral-900 flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-black" />
          Platform Admin Control Center
        </h1>
        <p className="text-sm text-neutral-500">
          Verify pharmacies, manage users &amp; drivers, monitor transactions, and oversee scheduled SMS messages.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {[
          { label: 'Total Users', val: stats.totalUsers, color: 'text-black' },
          { label: 'Verified Stores', val: `${stats.verifiedPharmacies}/${stats.pharmaciesCount}`, color: 'text-black' },
          { label: 'Drivers', val: stats.driversCount, color: 'text-black' },
          { label: 'Orders / Revenue', val: `${stats.ordersCount} ($${stats.totalRevenue})`, color: 'text-black' },
          { label: 'Open Tickets', val: stats.openTickets, color: 'text-black' }
        ].map((k) => (
          <div key={k.label} className="card-surface p-4">
            <p className="text-xs text-neutral-500 font-semibold">{k.label}</p>
            <p className={`text-xl font-extrabold mt-1 ${k.color}`}>{k.val}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'pharmacies', label: 'Medical Stores', icon: Store },
          { id: 'users', label: 'Users', icon: Users },
          { id: 'drivers', label: 'Drivers', icon: Truck },
          { id: 'medicines', label: 'Medicines', icon: Pill },
          { id: 'orders', label: 'Orders & Transactions', icon: Package },
          { id: 'tickets', label: 'Support Tickets', icon: HelpCircle },
          { id: 'sms_agent', label: `SMS Agent Logs (${smsLogs.length})`, icon: Mail }
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                tab === t.id ? 'bg-black text-white' : 'bg-white border border-neutral-200 text-neutral-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'pharmacies' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
              <tr><th className="p-3.5">Store Name</th><th className="p-3.5">Owner</th><th className="p-3.5">License</th><th className="p-3.5">City</th><th className="p-3.5">Status</th><th className="p-3.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {pharmacies.map((p) => (
                <tr key={p.id}>
                  <td className="p-3.5 font-bold text-neutral-900">{p.store_name}</td>
                  <td className="p-3.5">{p.owner_name} ({p.owner_email})</td>
                  <td className="p-3.5">{p.license_number}</td>
                  <td className="p-3.5">{p.city}</td>
                  <td className="p-3.5"><span className={`px-2 py-0.5 rounded-full font-bold ${p.is_verified ? 'bg-neutral-100 text-black' : 'bg-neutral-100 text-black'}`}>{p.is_verified ? 'Verified' : 'Pending'}</span></td>
                  <td className="p-3.5 text-right"><button onClick={() => toggleVerifyPharmacy(p.id)} className="px-3 py-1.5 rounded-lg bg-black text-white font-semibold">{p.is_verified ? 'Revoke' : 'Verify Store'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'users' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
              <tr><th className="p-3.5">Name</th><th className="p-3.5">Email</th><th className="p-3.5">Role</th><th className="p-3.5">Status</th><th className="p-3.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3.5 font-bold text-neutral-900">{u.name}</td>
                  <td className="p-3.5">{u.email}</td>
                  <td className="p-3.5 uppercase font-semibold">{u.role}</td>
                  <td className="p-3.5">{u.is_active ? 'Active' : 'Disabled'}</td>
                  <td className="p-3.5 text-right">
                    {u.role !== 'admin' && <button onClick={() => toggleUser(u.id)} className="px-3 py-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 font-semibold">{u.is_active ? 'Deactivate' : 'Activate'}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'drivers' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
              <tr><th className="p-3.5">Driver</th><th className="p-3.5">Vehicle</th><th className="p-3.5">Deliveries</th><th className="p-3.5">Earnings</th><th className="p-3.5">Verified</th><th className="p-3.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {drivers.map((d) => (
                <tr key={d.id}>
                  <td className="p-3.5 font-bold text-neutral-900">{d.name}</td>
                  <td className="p-3.5">{d.vehicle_type} ({d.vehicle_number})</td>
                  <td className="p-3.5">{d.total_deliveries}</td>
                  <td className="p-3.5 font-bold">${d.total_earnings.toFixed(2)}</td>
                  <td className="p-3.5">{d.is_verified ? 'Verified' : 'Unverified'}</td>
                  <td className="p-3.5 text-right"><button onClick={() => toggleVerifyDriver(d.id)} className="px-3 py-1 rounded-lg bg-neutral-100 text-black font-semibold">{d.is_verified ? 'Unverify' : 'Verify'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'medicines' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
              <tr><th className="p-3.5">Name</th><th className="p-3.5">Pharmacy</th><th className="p-3.5">Category</th><th className="p-3.5">Price</th><th className="p-3.5">Stock</th><th className="p-3.5 text-right">Action</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {medicines.map((m) => (
                <tr key={m.id}>
                  <td className="p-3.5 font-bold text-neutral-900">{m.name}</td>
                  <td className="p-3.5">{m.pharmacy_name}</td>
                  <td className="p-3.5">{m.category}</td>
                  <td className="p-3.5">${m.price.toFixed(2)}</td>
                  <td className="p-3.5">{m.stock}</td>
                  <td className="p-3.5 text-right"><button onClick={() => deleteMedicine(m.id)} className="px-3 py-1 rounded-lg bg-neutral-100 text-black font-semibold">Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && (
        <div className="card-surface overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
              <tr><th className="p-3.5">Order #</th><th className="p-3.5">Patient</th><th className="p-3.5">Pharmacy</th><th className="p-3.5">Total</th><th className="p-3.5">Payment</th><th className="p-3.5">Status</th></tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="p-3.5 font-bold text-neutral-900">{o.order_number}</td>
                  <td className="p-3.5">{o.patient_name}</td>
                  <td className="p-3.5">{o.pharmacy_name}</td>
                  <td className="p-3.5 font-bold">${o.total_amount.toFixed(2)}</td>
                  <td className="p-3.5 uppercase">{o.payment_method} ({o.payment_status})</td>
                  <td className="p-3.5"><StatusBadge status={o.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'tickets' && (
        <div className="space-y-4">
          {tickets.map((t) => (
            <div key={t.id} className="card-surface p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div><span className="font-bold text-sm text-neutral-900">{t.subject}</span><span className="ml-2 px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-700 font-semibold">{t.category}</span></div>
                <span className="uppercase font-bold text-black">{t.status}</span>
              </div>
              <p className="text-neutral-600">From {t.name} ({t.email}): {t.message}</p>
              {t.admin_reply && <p className="p-2.5 rounded-lg bg-neutral-100 text-black"><strong>Admin Reply:</strong> {t.admin_reply}</p>}
              <div className="flex flex-col sm:flex-row gap-2">
                <input placeholder="Write admin response..." value={ticketReply[t.id] || ''} onChange={(e) => setTicketReply({ ...ticketReply, [t.id]: e.target.value })} className="flex-1 px-3 py-2 rounded-xl border border-neutral-200" />
                <button onClick={() => updateTicket(t.id, 'in_progress')} className="px-3.5 py-2 rounded-xl bg-black text-white font-semibold">Mark In Progress</button>
                <button onClick={() => updateTicket(t.id, 'resolved')} className="px-3.5 py-2 rounded-xl bg-black text-white font-semibold">Reply &amp; Resolve</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'sms_agent' && (
        <div className="space-y-4">
          <div className="card-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-bold text-neutral-900 text-sm">Autonomous Daily Food, Routine &amp; Prescription SMS Agent</h2>
              <p className="text-xs text-neutral-500">
                Runs automatically in the background at each user&apos;s scheduled time. You can also inspect delivery logs or trigger a manual batch here.
              </p>
            </div>
            <button onClick={runSmsAgentBatch} disabled={runningAgent} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold shrink-0">
              <Send className="w-3.5 h-3.5" />
              {runningAgent ? 'Running Agent...' : 'Manual Batch Override'}
            </button>
          </div>
          <div className="card-surface overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-neutral-50 border-b border-neutral-200 uppercase text-neutral-600">
                <tr><th className="p-3.5">Recipient</th><th className="p-3.5">Subject</th><th className="p-3.5">Trigger</th><th className="p-3.5">Status</th><th className="p-3.5">Attempted at</th></tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {smsLogs.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-neutral-500">No SMS attempts yet.</td></tr>
                ) : (
                  smsLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="p-3.5 font-bold text-neutral-900">{log.recipient_phone}</td>
                      <td className="p-3.5">{log.subject}</td>
                      <td className="p-3.5">{log.trigger_type}</td>
                      <td className="p-3.5 uppercase font-semibold text-black">{log.status}</td>
                      <td className="p-3.5 text-neutral-500">{new Date(log.created_at).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <ProtectedRoute allowedRoles={['admin']}>
      <AdminInner />
    </ProtectedRoute>
  );
}
