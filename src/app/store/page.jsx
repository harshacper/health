'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, BookOpen, FileText, Search, ShoppingCart, Store } from 'lucide-react';
import MedicineImage from '@/components/MedicineImage';
import api from '@/lib/clientApi';
import { useCart } from '@/context/CartContext';

function MedicineStoreInner() {
  const searchParams = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState('All');
  const [rxFilter, setRxFilter] = useState('');
  const [sort, setSort] = useState('name');
  const [medicines, setMedicines] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const { addToCart } = useCart();
  const router = useRouter();

  const loadMedicines = async () => {
    setLoading(true);
    try {
      const res = await api.get('/medicines', { params: { search, category, rx: rxFilter, sort } });
      setMedicines(res.data.medicines || []);
      setCategories(res.data.categories || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMedicines();
  }, [category, rxFilter, sort]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadMedicines();
  };

  const handleBuyNow = (med) => {
    addToCart(med, 1);
    router.push('/checkout');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-neutral-900">Online Medicine Store</h1>
          <p className="text-sm text-neutral-500">Browse OTC essentials and prescription medicines from verified pharmacies.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/medicine-reference" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-semibold hover:bg-neutral-100">
            <BookOpen className="h-4 w-4" /> Medicine Reference
          </Link>
          <Link href="/cart" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-black px-4 text-sm font-semibold text-white hover:bg-neutral-800">
            <ShoppingCart className="w-4 h-4" /> View Cart
          </Link>
        </div>
      </div>

      <div className="card-surface p-4 space-y-3">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicines by brand, generic name, or symptom..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-neutral-200 text-sm"
            />
          </div>
          <select value={rxFilter} onChange={(e) => setRxFilter(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm bg-white">
            <option value="">All Types (OTC & Rx)</option>
            <option value="otc">OTC Only (No Rx)</option>
            <option value="rx">Prescription Required</option>
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value)} className="px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm bg-white">
            <option value="name">Sort: Default</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="discount">Highest Discount</option>
          </select>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-black hover:bg-neutral-800 text-white text-sm font-semibold">
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {['All', ...categories].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                category === cat ? 'bg-black text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="p-10 text-center text-neutral-500">Loading medicines...</div>
      ) : medicines.length === 0 ? (
        <div className="card-surface p-10 text-center text-neutral-500">No medicines matched your filters.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {medicines.map((med) => {
            const finalPrice = (med.price * (1 - (med.discount_percent || 0) / 100)).toFixed(2);
            const outOfStock = med.stock <= 0;
            return (
              <div key={med.id} className="card-surface overflow-hidden flex flex-col hover:shadow-md transition">
                <Link href={`/medicine/${med.id}`} className="relative block h-44 bg-neutral-100">
                  <MedicineImage src={med.image_url} alt={med.name} />
                  {med.discount_percent > 0 && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-black text-white text-[10px] font-bold">
                      {med.discount_percent}% OFF
                    </span>
                  )}
                </Link>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-neutral-100 text-black">{med.category}</span>
                    {Boolean(med.requires_prescription) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-black border border-neutral-300 inline-flex items-center gap-1">
                        <FileText className="w-3 h-3" /> Rx Required
                      </span>
                    )}
                    {Boolean(med.is_restricted) && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-neutral-100 text-black border border-neutral-300 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Restricted
                      </span>
                    )}
                  </div>

                  <Link href={`/medicine/${med.id}`} className="mt-2 font-bold text-neutral-900 text-sm hover:text-black">
                    {med.name}
                  </Link>
                  <p className="text-[11px] text-neutral-400">{med.generic_name}</p>
                  <p className="text-xs text-neutral-600 mt-1.5 line-clamp-2 flex-1">{med.description}</p>

                  <div className="mt-2 flex items-center gap-1 text-[11px] text-neutral-500">
                    <Store className="w-3.5 h-3.5 text-black" />
                    <span className="truncate">{med.pharmacy_name}</span>
                  </div>

                  <div className="mt-3 pt-3 border-t border-neutral-100">
                    <div className="flex items-baseline justify-between">
                      <div>
                        <span className="text-lg font-extrabold text-neutral-900">₹{finalPrice}</span>
                        {med.discount_percent > 0 && (
                          <span className="ml-1.5 text-xs line-through text-neutral-400">₹{med.price.toFixed(2)}</span>
                        )}
                      </div>
                      <span className={`text-[11px] font-semibold ${outOfStock ? 'text-black' : 'text-black'}`}>
                        {outOfStock ? 'Out of Stock' : `In Stock (${med.stock})`}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        disabled={outOfStock}
                        onClick={() => addToCart(med, 1)}
                        className="py-2 rounded-xl border border-black text-black hover:bg-neutral-100 text-xs font-semibold disabled:opacity-40"
                      >
                        Add to Cart
                      </button>
                      <button
                        disabled={outOfStock}
                        onClick={() => handleBuyNow(med)}
                        className="py-2 rounded-xl bg-black hover:bg-neutral-800 text-white text-xs font-semibold disabled:opacity-40"
                      >
                        Buy Now
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function MedicineStorePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-neutral-500">Loading store...</div>}>
      <MedicineStoreInner />
    </Suspense>
  );
}
