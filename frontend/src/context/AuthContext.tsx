import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getToken, setToken } from '../lib/api';
import { UserProfile, UserRole } from '../types';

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
  logout: () => void;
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

      if (!getToken()) {
        if (active) setLoading(false);
        return;
      }

      try {
        const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
        if (active) setUser(res.user);
      } catch {
        setToken(null);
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

  const logout = useCallback(() => {
    apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setToken(null);
    setUser(null);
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
        logout,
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
