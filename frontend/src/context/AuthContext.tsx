import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from '../lib/api';
import { UserProfile, UserRole } from '../types';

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
  allowRoleSelection: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (input: {
    email: string;
    password: string;
    fullName: string;
    studentCode?: string;
    className?: string;
    role?: UserRole;
  }) => Promise<UserProfile>;
  switchRole: (role: 'student' | 'pharmacist') => Promise<UserProfile>;
  loginLecturer: (password: string) => Promise<UserProfile>;
  exitLecturer: () => Promise<UserProfile>;
  logout: () => void;
  refreshMe: () => Promise<void>;
  updateProfile: (patch: {
    fullName?: string;
    studentCode?: string | null;
    className?: string | null;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [serverMode, setServerMode] = useState<'local' | 'supabase' | null>(null);
  const [allowRoleSelection, setAllowRoleSelection] = useState(false);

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
        const health = await apiRequest<{
          mode: 'local' | 'supabase';
          allowRoleSelection: boolean;
        }>('/api/health');
        if (active) {
          setServerMode(health.mode);
          setAllowRoleSelection(Boolean(health.allowRoleSelection));
        }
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

      // Auto-enter directly as Student without blocking behind a login screen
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

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      studentCode?: string;
      className?: string;
      role?: UserRole;
    }) => {
      const res = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      setToken(res.token);
      setUser(res.user);
      return res.user;
    },
    []
  );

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

  const exitLecturer = useCallback(async () => {
    return ensureGuestSession('student');
  }, [ensureGuestSession]);

  const logout = useCallback(() => {
    apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    ensureGuestSession('student').catch(() => {
      setToken(null);
      setUser(null);
    });
  }, [ensureGuestSession]);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
    } catch {
      // ignore
    }
  }, []);

  const updateProfile = useCallback(
    async (patch: {
      fullName?: string;
      studentCode?: string | null;
      className?: string | null;
    }) => {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUser(res.user);
    },
    []
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        serverMode,
        allowRoleSelection,
        login,
        register,
        switchRole,
        loginLecturer,
        exitLecturer,
        logout,
        refreshMe,
        updateProfile,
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
