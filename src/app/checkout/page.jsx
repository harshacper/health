'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CreditCard, FileUp, Lock, MapPin, ShieldCheck, Truck } from 'lucide-react';
import api from '@/lib/clientApi';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';

export default function CheckoutPage() {
  const { user } = useAuth();
  const {
    items,
    subtotal,
    discountTotal,
    deliveryFee,
    totalAmount,
    requiresPrescription,
    hasRestricted,
    clearCart
  } = useCart();
  const router = useRouter();

  const [address, setAddress] = useState(user?.address || '42 Indiranagar 100 Feet Rd, Bengaluru 560038');
  const [paymentMethod, setPaymentMethod] = useState('online');
  const [cardLast4, setCardLast4] = useState('4242');
  const [upiId, setUpiId] = useState('');
  const [prescriptionFile, setPrescriptionFile] = useState(null);
  const [authCode, setAuthCode] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto card-surface p-8 text-center space-y-4">
        <Lock className="w-10 h-10 text-black mx-auto" />
        <h1 className="text-xl font-bold text-neutral-900">Sign In Required for Checkout</h1>
        <p className="text-sm text-neutral-600">
          Please log in as a Patient to upload prescriptions, enter your delivery address, and place your medicine order.
        </p>
        <Link href="/auth" className="inline-block px-6 py-2.5 rounded-xl bg-black text-white font-semibold text-sm">
          Go to Login / Register
        </Link>
      </div>
    );
  }

  if (user.role !== 'patient') {
    return (
      <div className="max-w-xl mx-auto card-surface p-8 text-center space-y-3">
        <p className="font-bold text-neutral-900">Patient Account Required</p>
        <p className="text-sm text-neutral-600">
          You are signed in as <span className="font-semibold uppercase">{user.role}</span>. Only patient accounts can place medicine orders.
        </p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto card-surface p-8 text-center space-y-3">
        <p className="font-bold text-neutral-900">Your cart is empty.</p>
        <Link href="/store" className="text-sm font-semibold text-black hover:underline">Browse Medicine Store →</Link>
      </div>
    );
  }

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    setError('');

    if (requiresPrescription && !prescriptionFile) {
      setError('Please upload a valid prescription file (PDF, PNG, JPG) for prescription medicines.');
      return;
    }
    if (hasRestricted && !authCode.trim()) {
      setError('Restricted medicines require a valid Medical Authorization Code.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('items', JSON.stringify(items.map((i) => ({ medicine_id: i.id, quantity: i.quantity }))));
      formData.append('delivery_address', address);
      formData.append('payment_method', paymentMethod);
      formData.append(
        'payment_reference',
        paymentMethod === 'online' ? (upiId ? `UPI-${upiId}` : `CARD-****-${cardLast4 || '4242'}`) : 'COD'
      );
      formData.append('prescription_notes', notes);
      if (authCode.trim()) formData.append('doctor_authorization_code', authCode.trim());
      if (prescriptionFile) formData.append('prescription', prescriptionFile);

      const res = await api.post('/orders', formData);
      clearCart();
      router.push(`/orders/${res.data.order.id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-extrabold text-neutral-900">Secure Medicine Checkout</h1>

      {error && <div className="p-3.5 rounded-xl bg-neutral-100 border border-neutral-300 text-black text-sm">{error}</div>}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-5">
          <div className="card-surface p-5 space-y-3">
            <h2 className="font-bold text-neutral-900 flex items-center gap-2 text-sm">
              <MapPin className="w-4 h-4 text-black" />
              Delivery Address
            </h2>
            <textarea
              required
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Enter full street address, apartment, landmark, and PIN code"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery or pharmacist notes (optional)"
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          {(requiresPrescription || hasRestricted) && (
            <div className="card-surface p-5 space-y-3 border-neutral-300 bg-neutral-100">
              <h2 className="font-bold text-neutral-900 flex items-center gap-2 text-sm">
                <FileUp className="w-4 h-4 text-black" />
                Prescription Upload &amp; Pharmacist Verification
              </h2>
              <p className="text-xs text-neutral-600">
                Upload a clear photo or PDF of your doctor&apos;s prescription. Only authorized pharmacy staff can verify it before dispatch.
              </p>
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                required={requiresPrescription}
                onChange={(e) => setPrescriptionFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-neutral-600 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-black file:text-white hover:file:bg-neutral-800"
              />

              {hasRestricted && (
                <div className="pt-2 space-y-1.5">
                  <label className="block text-xs font-bold text-black flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Restricted Medicine Authorization Code *
                  </label>
                  <input
                    required
                    value={authCode}
                    onChange={(e) => setAuthCode(e.target.value)}
                    placeholder="Enter specialist authorization code (e.g., AUTH-RX-2026)"
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 bg-white text-sm"
                  />
                </div>
              )}
            </div>
          )}

          <div className="card-surface p-5 space-y-4">
            <h2 className="font-bold text-neutral-900 flex items-center gap-2 text-sm">
              <CreditCard className="w-4 h-4 text-black" />
              Payment Method
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('online')}
                className={`p-3.5 rounded-xl border text-left transition ${
                  paymentMethod === 'online' ? 'border-black bg-neutral-100' : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <p className="font-bold text-sm text-neutral-900">Online Payment</p>
                <p className="text-xs text-neutral-500">Card / UPI Instant Gateway</p>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('cod')}
                className={`p-3.5 rounded-xl border text-left transition ${
                  paymentMethod === 'cod' ? 'border-black bg-neutral-100' : 'border-neutral-200 hover:bg-neutral-50'
                }`}
              >
                <p className="font-bold text-sm text-neutral-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-black" /> Cash on Delivery
                </p>
                <p className="text-xs text-neutral-500">Pay driver upon medicine handoff</p>
              </button>
            </div>

            {paymentMethod === 'online' && (
              <div className="p-4 rounded-xl bg-neutral-50 border border-neutral-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Card Last 4 Digits (Simulated Gateway)</label>
                  <input value={cardLast4} onChange={(e) => setCardLast4(e.target.value)} maxLength={4} className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm bg-white" />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">Or UPI ID (optional)</label>
                  <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@upi" className="w-full px-3 py-2 rounded-lg border border-neutral-200 text-sm bg-white" />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="card-surface p-5 h-fit space-y-4">
          <h2 className="font-bold text-neutral-900">Order Summary</h2>
          <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between">
                <span className="text-neutral-700">{item.name} × {item.quantity}</span>
                <span className="font-semibold">₹{(item.price * item.quantity * (1 - (item.discount_percent || 0) / 100)).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-neutral-200 space-y-1.5 text-sm">
            <div className="flex justify-between text-neutral-600"><span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-black"><span>Discounts</span><span>-₹{discountTotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-neutral-600"><span>Delivery Fee</span><span>₹{deliveryFee.toFixed(2)}</span></div>
            <div className="pt-2 border-t border-neutral-200 flex justify-between font-extrabold text-neutral-900 text-base">
              <span>Payable Total</span><span>₹{totalAmount.toFixed(2)}</span>
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {submitting ? 'Placing Order...' : 'Confirm & Place Order'}
          </button>
        </div>
      </form>
    </div>
  );
}
