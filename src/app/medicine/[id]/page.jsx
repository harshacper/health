'use client';

import MedicineImage from '@/components/MedicineImage';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, FileText, ShieldCheck, ShoppingCart, Store } from 'lucide-react';
import api from '@/lib/clientApi';
import { useCart } from '@/context/CartContext';

export default function MedicineDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { addToCart } = useCart();
  const [medicine, setMedicine] = useState(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/medicines/${id}`)
      .then((res) => setMedicine(res.data.medicine))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <div className="p-8 text-center text-neutral-500">Loading medicine details...</div>;
  if (!medicine) return <div className="p-8 text-center text-black">Medicine not found.</div>;

  const finalPrice = (medicine.price * (1 - (medicine.discount_percent || 0) / 100)).toFixed(2);
  const outOfStock = medicine.stock <= 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <Link href="/store" className="inline-flex items-center gap-1.5 text-sm font-semibold text-black hover:underline">
        <ArrowLeft className="w-4 h-4" /> Back to Medicine Store
      </Link>

      <div className="card-surface p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="rounded-2xl overflow-hidden bg-neutral-100 h-72 sm:h-80">
          <MedicineImage src={medicine.image_url} alt={medicine.name} />
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-neutral-100 text-black">{medicine.category}</span>
              {Boolean(medicine.requires_prescription) && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 text-black border border-neutral-300 inline-flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> Prescription Required
                </span>
              )}
              {Boolean(medicine.is_restricted) && (
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-neutral-100 text-black border border-neutral-300 inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> Restricted Authorization Required
                </span>
              )}
            </div>

            <h1 className="text-2xl font-extrabold text-neutral-900">{medicine.name}</h1>
            <p className="text-sm text-neutral-500">
              Generic: <span className="font-medium text-neutral-700">{medicine.generic_name || 'Standard Formulation'}</span> • By{' '}
              <span className="font-medium text-neutral-700">{medicine.manufacturer || 'Certified Lab'}</span>
            </p>
            <p className="text-sm text-neutral-700 leading-relaxed">{medicine.description}</p>

            {medicine.dosage_info && (
              <div className="p-3 rounded-xl bg-neutral-100 border border-neutral-300 text-xs text-black">
                <span className="font-bold">Usage &amp; Dosage Guidance:</span> {medicine.dosage_info}
              </div>
            )}

            <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 flex items-center gap-2">
              <Store className="w-4 h-4 text-black shrink-0" />
              <div>
                <p className="font-bold text-neutral-900 flex items-center gap-1">
                  {medicine.pharmacy_name}
                  {Boolean(medicine.pharmacy_verified) && <ShieldCheck className="w-3.5 h-3.5 text-black" />}
                </p>
                <p className="text-neutral-500">{medicine.pharmacy_address}, {medicine.pharmacy_city}</p>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-100 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-3xl font-extrabold text-neutral-900">₹{finalPrice}</span>
                {medicine.discount_percent > 0 && (
                  <span className="ml-2 text-sm line-through text-neutral-400">₹{medicine.price.toFixed(2)}</span>
                )}
              </div>
              <span className={`text-xs font-bold ${outOfStock ? 'text-black' : 'text-black'}`}>
                {outOfStock ? 'Out of Stock' : `${medicine.stock} units available`}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center border border-neutral-200 rounded-xl overflow-hidden">
                <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2 text-sm font-bold hover:bg-neutral-50">-</button>
                <span className="px-4 py-2 text-sm font-semibold">{qty}</span>
                <button onClick={() => setQty((q) => Math.min(medicine.stock || 1, q + 1))} className="px-3 py-2 text-sm font-bold hover:bg-neutral-50">+</button>
              </div>
              <button
                disabled={outOfStock}
                onClick={() => addToCart(medicine, qty)}
                className="flex-1 py-2.5 rounded-xl border border-black text-black hover:bg-neutral-100 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <ShoppingCart className="w-4 h-4" /> Add to Cart
              </button>
              <button
                disabled={outOfStock}
                onClick={() => {
                  addToCart(medicine, qty);
                  router.push('/checkout');
                }}
                className="flex-1 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-semibold text-sm disabled:opacity-40"
              >
                Buy Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
