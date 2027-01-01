import { useState, useEffect, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from '@/lib/store';
import { AuthProvider } from '@/context/AuthContext';
import ToastProvider from '@/components/ui/Toast';
import { auth, buildProfileFromFirebaseUser, handleGoogleRedirectResult } from '@/lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { resolveExclusiveGroup } from '@/lib/characters';
import PreLaunchLockScreen, { isPreLaunchLockedForRole } from '@/components/ui/PreLaunchLockScreen';

const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/Register'));
const World = lazy(() => import('@/pages/World'));
const Lobby = lazy(() => import('@/pages/Lobby'));
const Onboarding = lazy(() => import('@/pages/Onboarding'));
const Profile = lazy(() => import('@/pages/Profile'));
const Settings = lazy(() => import('@/pages/Settings'));

export default function App() {
  const { user, isAuthenticated, isLoading, clearAuth } = useStore();
  const [mounted, setMounted] = useState(false);
  const [, forceUnlockTick] = useState(0);

  useEffect(() => {
    setMounted(true);

    // 1) Handle Google Sign-In redirect completion cleanly (for popup-blocked browsers / mobile!)
    handleGoogleRedirectResult().then((res) => {
      if (res) {
        localStorage.setItem('nw_token', res.token);
        sessionStorage.setItem('nw_pick_character', '1');
        useStore.getState().setAuth(res.user, res.token);
        useStore.setState({ isLoading: false });
      }
    });

    // 2) ALWAYS hydrate Zustand from an active Firebase Auth session (fixes redirect loop to /login!)
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const res = await buildProfileFromFirebaseUser(fbUser);
        localStorage.setItem('nw_token', res.token);
        useStore.getState().setAuth(res.user, res.token);
        useStore.setState({ isLoading: false });
      }
    });

    const cur = useStore.getState();
    if (cur.token?.startsWith('fb:')) {
      useStore.setState({ isAuthenticated: Boolean(cur.user), isLoading: false });
    } else if (cur.token && !cur.isAuthenticated) {
      fetch('/api/auth/me', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${cur.token}` },
      })
        .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : {}) as Promise<{ user?: Record<string, unknown> }>)
        .then(({ user: u }) => {
          if (u) {
            const { password_hash: _passwordHash, ...rest } = u;
            useStore.setState({ user: rest as any, isAuthenticated: true, isLoading: false });
          } else {
            clearAuth();
          }
        })
        .catch(() => clearAuth());
    } else {
      useStore.setState({ isLoading: false });
    }

    return () => unsub();
  }, [clearAuth]);

  if (!mounted || isLoading) {
    return (
      <div className="fixed inset-0 bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-2xl shadow-lg flex items-center justify-center">
            <span className="text-white font-bold text-xl">N</span>
          </div>
          <div className="w-6 h-6 rounded-full border-2 border-indigo-500 border-b-transparent animate-spin"></div>
        </div>
      </div>
    );
  }

  const roleBadge = resolveExclusiveGroup(user?.email, (user as any)?.exclusive_role)?.badgeLabel;
  const lockedForUser = isAuthenticated && isPreLaunchLockedForRole(roleBadge);

  const requireAuth = () => (
    <Navigate to={isAuthenticated ? '/world' : '/login'} replace />
  );

  const gateWorld = (node: React.ReactNode) =>
    lockedForUser ? <PreLaunchLockScreen onUnlocked={() => forceUnlockTick((x) => x + 1)} /> : node;

  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Suspense fallback={null}>
            <Routes>
              <Route path="/" element={requireAuth()} />
              <Route
                path="/login"
                element={
                  isAuthenticated
                    ? lockedForUser
                      ? <PreLaunchLockScreen onUnlocked={() => forceUnlockTick((x) => x + 1)} />
                      : <Navigate to="/world" replace />
                    : <Login />
                }
              />
              <Route path="/register" element={isAuthenticated ? <Navigate to="/world" replace /> : <Register />} />
              <Route
                path="/world"
                element={
                  isAuthenticated ? (
                    gateWorld(user?.avatar_style ? <World /> : <Onboarding />)
                  ) : (
                    requireAuth()
                  )
                }
              />
              <Route
                path="/lobby"
                element={isAuthenticated ? gateWorld(<Lobby />) : requireAuth()}
              />
              <Route path="/profile" element={isAuthenticated ? <Profile /> : requireAuth()} />
              <Route path="/profile/:id" element={isAuthenticated ? <Profile /> : requireAuth()} />
              <Route path="/settings" element={isAuthenticated ? <Settings /> : requireAuth()} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
