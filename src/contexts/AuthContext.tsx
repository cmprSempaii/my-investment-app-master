import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { getAuthStatus, getCurrentUser, login as loginRequest, logout as logoutRequest, setupAdmin, updateProfile as updateProfileRequest } from '@/services/auth';
import type { AuthUser } from '@/types';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  setupRequired: boolean;
  error: string | null;
  login: (username: string, password: string) => Promise<void>;
  setup: (username: string, displayName: string, password: string) => Promise<void>;
  updateProfile: (data: { username: string; displayName: string; password?: string }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const getErrorMessage = (error: unknown, fallback: string) => {
  if (isAxiosError<{ error?: string }>(error)) {
    if (error.response?.data?.error) return error.response.data.error;
  }
  return error instanceof Error ? error.message : fallback;
};

const saveSession = (token: string) => window.sessionStorage.setItem('investment-app-session', token);
const clearSession = () => window.sessionStorage.removeItem('investment-app-session');

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      try {
        const status = await getAuthStatus();
        if (!active) return;
        setSetupRequired(!status.data.configured);
        if (!status.data.configured) return;

        const token = window.sessionStorage.getItem('investment-app-session');
        if (!token) return;
        try {
          const current = await getCurrentUser();
          if (active) setUser(current.data.user);
        } catch (sessionError) {
          if (isAxiosError(sessionError) && sessionError.response?.status === 401) {
            clearSession();
          } else if (active) {
            setError(getErrorMessage(sessionError, 'Не удалось проверить сеанс пользователя'));
          }
        }
      } catch (initializationError) {
        if (active) setError(getErrorMessage(initializationError, 'Не удалось подключиться к серверу'));
      } finally {
        if (active) setLoading(false);
      }
    };
    initialize();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const expireSession = () => {
      clearSession();
      setUser(null);
      setError('Сеанс завершён. Войдите в систему ещё раз.');
    };
    window.addEventListener('investment-app:session-expired', expireSession);
    return () => window.removeEventListener('investment-app:session-expired', expireSession);
  }, []);

  const login = async (username: string, password: string) => {
    setError(null);
    try {
      const response = await loginRequest({ username, password });
      saveSession(response.data.token);
      setUser(response.data.user);
      setSetupRequired(false);
    } catch (loginError) {
      const errorMessage = getErrorMessage(loginError, 'Не удалось войти');
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const setup = async (username: string, displayName: string, password: string) => {
    setError(null);
    try {
      const response = await setupAdmin({ username, displayName, password });
      saveSession(response.data.token);
      setUser(response.data.user);
      setSetupRequired(false);
    } catch (setupError) {
      const errorMessage = getErrorMessage(setupError, 'Не удалось создать администратора');
      setError(errorMessage);
      throw new Error(errorMessage);
    }
  };

  const updateProfile = async (data: { username: string; displayName: string; password?: string }) => {
    const response = await updateProfileRequest(data);
    setUser(response.data.user);
  };

  const logout = async () => {
    try {
      if (user) await logoutRequest();
    } finally {
      clearSession();
      setUser(null);
      setError(null);
    }
  };

  const value = useMemo(() => ({
    user,
    loading,
    setupRequired,
    error,
    login,
    setup,
    updateProfile,
    logout,
  }), [user, loading, setupRequired, error]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
