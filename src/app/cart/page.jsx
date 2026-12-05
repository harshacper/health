'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRight, FileText, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '@/context/CartContext';

export default function CartPage() {
  const {
    items,
    updateQuantity,
    removeFromCart,
    clearCart,
    subtotal,
    discountTotal,
    deliveryFee,
    totalAmount,
    requiresPrescription,
    hasRestricted
  } = useCart();
  const router = useRouter();

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto card-surface p-10 text-center space-y-4">
        <ShoppingBag className="w-12 h-12 text-neutral-300 mx-auto" />
        <h1 className="text-xl font-bold text-neutral-900">Your Medicine Cart is Empty</h1>
        <p className="text-sm text-neutral-500">Browse our verified pharmacies to add medicines, vitamins, or health essentials.</p>
        <Link href="/store" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black text-white text-sm font-semibold hover:bg-neutral-800">
          Browse Medicine Store <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">Shopping Cart</h1>
          <p className="text-xs text-neutral-500">Fulfilled by: {items[0]?.pharmacy_name}</p>
        </div>
        <button onClick={clearCart} className="text-xs font-semibold text-black hover:underline">Clear Cart</button>
      </div>

      {requiresPrescription && (
        <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 flex items-start gap-3">
          <FileText className="w-5 h-5 text-black shrink-0 mt-0.5" />
          <div className="text-xs text-black">
            <p className="font-bold">Prescription Verification Required at Checkout</p>
            <p className="mt-0.5">Your cart contains prescription medicine(s). You will be asked to upload a valid prescription for pharmacist review.</p>
          </div>
        </div>
      )}

      {hasRestricted && (
        <div className="p-4 rounded-2xl bg-neutral-100 border border-neutral-300 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-black shrink-0 mt-0.5" />
          <div className="text-xs text-black">
            <p className="font-bold">Restricted Medicine Authorization Policy</p>
            <p className="mt-0.5">Controlled/restricted medicines require both a valid prescription upload and a verified specialist authorization code.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card-surface divide-y divide-neutral-100 overflow-hidden">
          {items.map((item) => {
            const unitFinal = item.price * (1 - (item.discount_percent || 0) / 100);
            return (
              <div key={item.id} className="p-4 flex items-center gap-4">
                <img src={item.image_url} alt={item.name} className="w-20 h-20 rounded-xl object-cover bg-neutral-100 shrink-0" />
                <div className="flex-1 min-w-0">
                  <Link href={`/medicine/${item.id}`} className="font-bold text-neutral-900 text-sm hover:text-black">{item.name}</Link>
                  <p className="text-xs text-neutral-500">{item.category}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-sm font-bold text-neutral-900">${unitFinal.toFixed(2)}</span>
                    {item.discount_percent > 0 && <span className="text-xs line-through text-neutral-400">${item.price.toFixed(2)}</span>}
                  </div>
                </div>

                <div className="flex items-center border border-neutral-200 rounded-xl overflow-hidden">
                  <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="px-2.5 py-1 text-sm font-bold hover:bg-neutral-50">-</button>
                  <span className="px-3 py-1 text-xs font-bold">{item.quantity}</span>
                  <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="px-2.5 py-1 text-sm font-bold hover:bg-neutral-50">+</button>
                </div>

                <button onClick={() => removeFromCart(item.id)} className="p-2 text-black hover:bg-neutral-100 rounded-lg">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="card-surface p-5 h-fit space-y-4">
          <h2 className="font-bold text-neutral-900">Order Summary</h2>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between text-neutral-600"><span>Subtotal</span><span>${subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-black"><span>Medicine Discounts</span><span>-${discountTotal.toFixed(2)}</span></div>
            <div className="flex justify-between text-neutral-600"><span>Delivery Fee {deliveryFee === 0 ? '(Free $40+)' : ''}</span><span>${deliveryFee.toFixed(2)}</span></div>
            <div className="pt-2 border-t border-neutral-200 flex justify-between font-extrabold text-neutral-900 text-base">
              <span>Total</span><span>${totalAmount.toFixed(2)}</span>
            </div>
          </div>
          <button
            onClick={() => router.push('/checkout')}
            className="w-full py-3 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm flex items-center justify-center gap-2"
          >
            Proceed to Checkout <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
