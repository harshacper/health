'use client';

import { useParams } from 'next/navigation';
import OrderTrackingView from '@/components/OrderTrackingView';

export default function OrderDetailsPage() {
  const { id } = useParams();
  return <OrderTrackingView orderIdParam={id} />;
}
