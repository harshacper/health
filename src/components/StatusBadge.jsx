'use client';

import React from 'react';

const STATUS_STYLES = {
  'Order Placed': 'bg-white text-neutral-700 border-neutral-300',
  'Pharmacy Notified': 'bg-neutral-100 text-neutral-800 border-neutral-300',
  'Order Accepted': 'bg-neutral-200 text-neutral-900 border-neutral-400',
  'Preparing Order': 'bg-neutral-700 text-white border-neutral-700',
  'Driver Assigned': 'bg-neutral-800 text-white border-neutral-800',
  'Picked Up': 'bg-neutral-900 text-white border-neutral-900',
  'Out for Delivery': 'bg-neutral-900 text-white border-black',
  Delivered: 'bg-black text-white border-black',
  Cancelled: 'bg-white text-neutral-500 border-neutral-400 line-through'
};

export default function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] || 'bg-neutral-100 text-neutral-800 border-neutral-300';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}>
      {status}
    </span>
  );
}
