import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { firebaseSignIn, firebaseGoogleSignIn, firebaseResetPassword } from '@/lib/firebase';
import LoginStage3D from '@/components/3d/LoginStage3D';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { add } = useToast();
  const setAuth = useStore((s) => s.setAuth);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
        credentials: 'include',
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        const fb = await firebaseSignIn(email, password);
        localStorage.setItem('nw_token', fb.token);
        sessionStorage.setItem('nw_pick_character', '1');
        setAuth(fb.user, fb.token);
        add({ title: 'Welcome back', variant: 'success' });
        navigate('/world');
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      localStorage.setItem('nw_token', data.token);
      sessionStorage.setItem('nw_pick_character', '1');
      setAuth(data.user, data.token);
      add({ title: 'Welcome back', variant: 'success' });
      navigate('/world');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    setError('');
    if (!email.trim()) {
      setError('Enter your email above first, then click Set / Forgot password.');
      return;
    }
    setLoading(true);
    try {
      await firebaseResetPassword(email);
      add({
        title: 'Password link sent!',
        description: `Check ${email.trim()} to set or reset your password.`,
        variant: 'success',
      });
    } catch (err: any) {
      setError(err.message || 'Could not send reset link.');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setLoading(true);
    try {
      const fb = await firebaseGoogleSignIn();
      if (!fb) return; // Redirect fallback kicked in smoothly
      localStorage.setItem('nw_token', fb.token);
      sessionStorage.setItem('nw_pick_character', '1');
      setAuth(fb.user, fb.token);
      add({ title: `Welcome, ${fb.user.display_name}!`, variant: 'success' });
      navigate('/world');
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_48%,_#070b14_100%)] text-white">
      {/* Subtle warm golden & emerald ambient aurora glows */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/18 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/3 w-80 h-80 rounded-full bg-emerald-500/12 blur-3xl" />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-12 items-center">
        {/* Left: Live 3D Animated Brick-Minifigure Stage! */}
        <div className="lg:col-span-7 relative flex flex-col h-[420px] lg:h-screen">
          <div className="px-8 pt-8 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-[#d4a373] to-[#9b6b3e] rounded-2xl shadow-lg flex items-center justify-center text-slate-950 font-black text-lg">
                S
              </div>
              <div>
                <div className="text-xl font-bold tracking-tight leading-none">NetWorld</div>
                <div className="text-[11px] text-[#e6be82]/85 font-medium tracking-wider uppercase">The Solarium · 3D Campus</div>
              </div>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] text-emerald-200">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              5 Islands · Live Audio
            </span>
          </div>

          <div className="px-8 pt-4 max-w-md pointer-events-none">
            <h1 className="text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight bg-gradient-to-r from-[#f8f5ef] via-[#f0cfa0] to-[#9de8d4] bg-clip-text text-transparent">
              Step into your living 3D world.
            </h1>
            <p className="mt-1.5 text-xs lg:text-sm text-slate-300/80">
              Pick your brick character, pet garden bunnies, swim past koi ponds & hang out across 5 connected ocean islands.
            </p>
          </div>

          <div className="flex-1 min-h-0">
            <LoginStage3D />
          </div>
        </div>

        {/* Right: Sleek Frosted Sign-In Card */}
        <div className="lg:col-span-5 flex items-center justify-center px-6 py-10 lg:px-12">
          <div className="w-full max-w-md">
            <div className="space-y-4 p-7 rounded-3xl border border-white/15 bg-slate-950/70 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.55)]">
              <div className="space-y-1">
                <h2 className="text-2xl font-bold text-white">Welcome back</h2>
                <p className="text-xs text-slate-400">Sign in with Google or email to jump right into The Solarium.</p>
              </div>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loading}
                className="w-full h-11 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-lg transition active:scale-[0.98] disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                {loading ? 'Connecting…' : 'Continue with Google'}
              </button>

              <div className="flex items-center gap-3 text-[11px] text-slate-500">
                <div className="h-px flex-1 bg-white/10" />
                <span>or email</span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    disabled={loading}
                    className="text-[11px] text-[#e6be82] hover:text-[#f5d7a8] hover:underline disabled:opacity-50"
                  >
                    Set / Forgot password?
                  </button>
                </div>
                {error && (
                  <p className="text-xs text-red-300 bg-red-500/10 border border-red-400/25 rounded-xl px-3 py-2">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full h-11 rounded-2xl bg-gradient-to-r from-[#d4a373] to-[#b88652] hover:from-[#e0b284] hover:to-[#c89660] text-slate-950 font-bold" disabled={loading}>
                  {loading ? 'Signing in...' : 'Enter The Solarium'}
                </Button>
              </form>
            </div>

            <p className="mt-5 text-center text-xs text-slate-400">
              New here?{' '}
              <a href="/register" className="text-[#e6be82] hover:text-[#f5d7a8] font-medium underline">
                Create a free account
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
