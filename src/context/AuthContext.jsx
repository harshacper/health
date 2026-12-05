'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '@/lib/clientApi';
import { createClient } from '@/utils/supabase/client';

const AuthContext = createContext(null);

export function getHomePathForRole(role) {
  switch (role) {
    case 'pharmacy':
      return '/pharmacy';
    case 'driver':
      return '/driver';
    case 'admin':
      return '/admin';
    case 'patient':
    default:
      return '/dashboard';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = localStorage.getItem('vitalcare_token');
    if (!stored) {
      setLoading(false);
      return;
    }
    setToken(stored);
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => {
        localStorage.removeItem('vitalcare_token');
        setToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    localStorage.setItem('vitalcare_token', res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    if (res.data?.requiresEmailConfirmation) {
      return res.data;
    }
    localStorage.setItem('vitalcare_token', res.data.token);
    setToken(res.data.token);
    setUser(res.data.user);
    return { user: res.data.user };
  };

  const refreshUser = async () => {
    if (!token) return null;
    const res = await api.get('/auth/me');
    setUser(res.data.user);
    return res.data.user;
  };

  const updateProfile = async (payload) => {
    const res = await api.put('/auth/profile', payload);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('vitalcare_token');
    setToken(null);
    setUser(null);
    try {
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
        createClient().auth.signOut().catch(() => {});
      }
    } catch {
      // Ignore client sign-out errors
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, updateProfile, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
