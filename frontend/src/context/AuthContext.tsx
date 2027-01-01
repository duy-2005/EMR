import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from '../lib/api';
import { UserProfile } from '../types';

const DEVICE_ID_KEY = 'emr_hup_device_id';

function getOrCreateDeviceId(): string {
  try {
    let existing = localStorage.getItem(DEVICE_ID_KEY);
    if (!existing) {
      existing =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `dev-${Date.now()}`;
  }
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  serverMode: 'local' | 'supabase' | null;
  switchRole: (role: 'student' | 'pharmacist') => Promise<UserProfile>;
  loginLecturer: (password: string) => Promise<UserProfile>;
  exitLecturer: () => Promise<UserProfile>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverMode, setServerMode] = useState<'local' | 'supabase' | null>(null);

  const ensureGuestSession = useCallback(async (role: 'student' | 'pharmacist' = 'student') => {
    const deviceId = getOrCreateDeviceId();
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ deviceId, role }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const health = await apiRequest<{ mode: 'local' | 'supabase' }>('/api/health');
        if (active) setServerMode(health.mode);
      } catch {
        // ignore if health temporarily unreachable
      }

      if (getToken()) {
        try {
          const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
          if (active) {
            setUser(res.user);
            setLoading(false);
          }
          return;
        } catch {
          setToken(null);
        }
      }

      try {
        const deviceId = getOrCreateDeviceId();
        const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/guest', {
          method: 'POST',
          body: JSON.stringify({ deviceId, role: 'student' }),
        });
        setToken(res.token);
        if (active) setUser(res.user);
      } catch {
        if (active) setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const switchRole = useCallback(
    async (role: 'student' | 'pharmacist') => {
      if (user && (user.role === 'lecturer' || user.role === 'admin')) {
        return ensureGuestSession(role);
      }
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/switch-mode', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    [ensureGuestSession, user]
  );

  const loginLecturer = useCallback(async (password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/lecturer-login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const exitLecturer = useCallback(async () => ensureGuestSession('student'), [ensureGuestSession]);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // ignore
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        serverMode,
        switchRole,
        loginLecturer,
        exitLecturer,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
