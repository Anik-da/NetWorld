import { createContext, useContext, type ReactNode } from 'react';
import { useStore } from '@/lib/store';

const AuthContext = createContext<{
  user: any;
  token: string | null;
  login: (user: any, token: string) => void;
  logout: () => void;
  isLoading: boolean;
} | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { user, token, isAuthenticated, isLoading, setAuth, clearAuth } = useStore();
  return (
    <AuthContext.Provider value={{ user, token, login: setAuth, logout: clearAuth, isLoading: isLoading || !isAuthenticated }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
