import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from '../lib/api';
import { UserProfile } from '../types';

const DEVICE_ID_KEY = 'emr_hup_device_id';
const CACHED_USER_KEY = 'emr_hup_cached_user';

function readCachedUser(): UserProfile | null {
  try {
    if (!getToken()) return null;
    const raw = localStorage.getItem(CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    return parsed && parsed.id && parsed.role ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: UserProfile | null): void {
  try {
    if (user) localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(CACHED_USER_KEY);
  } catch {
    // ignore storage failures
  }
}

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
  switchRole: (role: 'student' | 'pharmacist') => Promise<UserProfile>;
  loginLecturer: (password: string) => Promise<UserProfile>;
  exitLecturer: () => Promise<UserProfile>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<UserProfile | null>(() => readCachedUser());
  const [loading, setLoading] = useState<boolean>(() => !readCachedUser());

  const setUser = useCallback((next: UserProfile | null) => {
    writeCachedUser(next);
    setUserState(next);
  }, []);

  const ensureGuestSession = useCallback(async (role: 'student' | 'pharmacist' = 'student') => {
    const deviceId = getOrCreateDeviceId();
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify({ deviceId, role }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, [setUser]);

  useEffect(() => {
    let active = true;
    (async () => {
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
          writeCachedUser(null);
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
  }, [setUser]);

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
    [ensureGuestSession, setUser, user]
  );

  const loginLecturer = useCallback(async (password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/lecturer-login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, [setUser]);

  const exitLecturer = useCallback(async () => ensureGuestSession('student'), [ensureGuestSession]);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // ignore
    }
  }, [setUser]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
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
