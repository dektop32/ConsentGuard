'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { call, ClientError } from './api';

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: 'ADMIN' | 'OFFICER' | 'AUDITOR' | 'USER';
  status: string;
  city: string;
  phone: string;
  language: 'en' | 'hi' | 'kn';
  theme: string;
  notifyEmail: boolean;
  notifyInApp: boolean;
  initials: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface Session {
  user: SessionUser;
  roleLabel: string;
  unreadNotifications: number;
  healthScore: number | null;
  reconsentRequired: boolean;
  pendingCount: number;
  policyVersion: number;
}

interface AuthCtx {
  session: Session | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (u: Partial<SessionUser>) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({ session: null, loading: true, refresh: async () => undefined, setUser: () => undefined, signOut: async () => undefined });
export const useAuth = () => useContext(Ctx);

/** Holds the signed-in session and exposes sign-out. Loads once on mount. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setSession(await call<Session>('/auth/me'));
    } catch (e) {
      if (e instanceof ClientError && e.status === 401) setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setUser = useCallback((u: Partial<SessionUser>) => {
    setSession((s) => (s ? { ...s, user: { ...s.user, ...u } } : s));
  }, []);

  const signOut = useCallback(async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
    setSession(null);
    window.location.assign('/login');
  }, []);

  return <Ctx.Provider value={{ session, loading, refresh, setUser, signOut }}>{children}</Ctx.Provider>;
}

/** Home page for each role after sign-in. */
export function homeFor(role: string): string {
  if (role === 'USER') return '/consent';
  if (role === 'AUDITOR') return '/audit';
  return '/dashboard';
}

/** Navigation for each role. Only items the role may use are listed. */
export const NAV_BY_ROLE: Record<string, { href: string; label: string; icon: string }[]> = {
  ADMIN: [
    { href: '/dashboard', label: 'Dashboard', icon: 'gauge' },
    { href: '/users', label: 'Users', icon: 'users' },
    { href: '/purposes', label: 'Purposes', icon: 'bookmark' },
    { href: '/policies', label: 'Policies', icon: 'scroll-text' },
    { href: '/audit', label: 'Audit trail', icon: 'fingerprint' },
    { href: '/insights', label: 'Insights', icon: 'activity' },
    { href: '/developer', label: 'Developer hub', icon: 'code' },
    { href: '/notifications', label: 'Notifications', icon: 'bell' },
    { href: '/settings', label: 'Settings', icon: 'settings' },
  ],
  OFFICER: [
    { href: '/dashboard', label: 'Dashboard', icon: 'gauge' },
    { href: '/users', label: 'Users', icon: 'users' },
    { href: '/purposes', label: 'Purposes', icon: 'bookmark' },
    { href: '/policies', label: 'Policies', icon: 'scroll-text' },
    { href: '/insights', label: 'Insights', icon: 'activity' },
    { href: '/notifications', label: 'Notifications', icon: 'bell' },
    { href: '/settings', label: 'Settings', icon: 'settings' },
  ],
  AUDITOR: [
    { href: '/audit', label: 'Audit trail', icon: 'fingerprint' },
    { href: '/policies', label: 'Policies', icon: 'scroll-text' },
    { href: '/purposes', label: 'Purposes', icon: 'bookmark' },
    { href: '/notifications', label: 'Notifications', icon: 'bell' },
    { href: '/settings', label: 'Settings', icon: 'settings' },
  ],
  USER: [
    { href: '/consent', label: 'Consent centre', icon: 'shield-check' },
    { href: '/receipts', label: 'Receipts', icon: 'qr-code' },
    { href: '/data-rights', label: 'Data rights', icon: 'lock' },
    { href: '/notifications', label: 'Notifications', icon: 'bell' },
    { href: '/settings', label: 'Settings', icon: 'settings' },
  ],
};
