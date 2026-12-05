'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getHomePathForRole, useAuth } from '@/context/AuthContext';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/auth');
      return;
    }
    if (allowedRoles && !allowedRoles.includes(user.role)) {
      router.replace(getHomePathForRole(user.role));
    }
  }, [user, loading, allowedRoles, router]);

  if (loading || !user || (allowedRoles && !allowedRoles.includes(user.role))) {
    return <div className="p-8 text-center text-neutral-500">Checking session...</div>;
  }

  return children;
}
