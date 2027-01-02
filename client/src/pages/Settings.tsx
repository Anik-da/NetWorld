import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Crown, Lock, LogOut, Mail, Shirt, User as UserIcon, Save } from 'lucide-react';
import { LinkedInIcon } from '@/components/ui/LinkedInIcon';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { useAuth } from '@/context/AuthContext';
import { resolveExclusiveGroup } from '@/lib/characters';
import {
  firebaseChangeEmail,
  firebaseChangePassword,
  firebaseSignOut,
  firebaseUpdateProfile,
} from '@/lib/firebase';

export default function Settings() {
  const { user, setAuth, token } = useStore();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { add } = useToast();

  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [savingName, setSavingName] = useState(false);

  const [newEmail, setNewEmail] = useState('');
  const [curPwEmail, setCurPwEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [savingPw, setSavingPw] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const roleGroup = resolveExclusiveGroup(user?.email, (user as any)?.exclusive_role);
  const roleLabel = roleGroup?.badgeLabel || user?.profession || 'Explorer';
  const isFirebase = Boolean(token?.startsWith('fb:'));

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    const clean = displayName.trim();
    if (!clean) return;
    setSavingName(true);
    try {
      if (isFirebase) {
        firebaseUpdateProfile(user.id, { display_name: clean });
      }
      setAuth({ ...user, display_name: clean }, token ?? '');
      add({ title: 'Display name updated!', variant: 'success' });
    } catch (err: any) {
      add({ title: err?.message || 'Could not update name', variant: 'destructive' });
    } finally {
      setSavingName(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setSavingEmail(true);
    try {
      if (!isFirebase) throw new Error('Sign in with Firebase Auth to update your email.');
      await firebaseChangeEmail(curPwEmail, newEmail.trim());
      setNewEmail('');
      setCurPwEmail('');
      add({
        title: 'Verification email sent!',
        description: 'Confirm from your new inbox to finish updating your email.',
        variant: 'success',
      });
    } catch (err: any) {
      add({ title: err?.message || 'Could not change email', variant: 'destructive' });
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPw.length < 6) {
      add({ title: 'Password must be at least 6 characters', variant: 'destructive' });
      return;
    }
    if (newPw !== confirmPw) {
      add({ title: 'Passwords do not match', variant: 'destructive' });
      return;
    }
    setSavingPw(true);
    try {
      if (!isFirebase) throw new Error('Sign in with Firebase Auth to update your password.');
      await firebaseChangePassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      add({ title: 'Password updated successfully!', variant: 'success' });
    } catch (err: any) {
      add({ title: err?.message || 'Could not update password', variant: 'destructive' });
    } finally {
      setSavingPw(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await firebaseSignOut();
      logout();
      navigate('/login');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <div className="min-h-screen w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_48%,_#070b14_100%)] text-white p-4 sm:p-8">
      <div className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/16 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 right-0 w-96 h-96 rounded-full bg-emerald-500/10 blur-3xl" />

      <div className="relative z-10 max-w-2xl mx-auto space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/world')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/60 hover:bg-slate-900/80 border border-white/10 text-xs font-medium text-slate-200 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to World
          </button>
            <Link
              to={`/profile/${user?.id || ''}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0a66c2]/20 hover:bg-[#0a66c2]/30 border border-[#0a66c2]/45 text-xs font-medium text-[#7cc4ff] transition"
            >
              <LinkedInIcon className="w-3.5 h-3.5" /> Profile &amp; Socials
            </Link>
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#f8f5ef] tracking-tight">Settings</h1>
          <p className="text-xs text-slate-400 mt-1">Manage your account name, avatar shortcut, and login security.</p>
        </div>

        {/* Account Summary & Quick Actions */}
        <div className="rounded-3xl border border-white/15 bg-slate-950/75 backdrop-blur-2xl shadow-2xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d4a373] to-[#9b6b3e] text-slate-950 flex items-center justify-center font-black text-xl shrink-0">
                {(user?.display_name || '?').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold text-white truncate">{user?.display_name}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      roleLabel === 'Founder'
                        ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                        : roleLabel === 'Co-Founder'
                        ? 'bg-sky-400/20 border-sky-300/45 text-sky-200'
                        : 'bg-white/10 border-white/15 text-slate-200'
                    }`}
                  >
                    {(roleLabel === 'Founder' || roleLabel === 'Co-Founder') && <Crown className="w-2.5 h-2.5" />}
                    {roleLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem('nw_pick_character', '1');
                navigate('/world');
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-100 inline-flex items-center gap-1.5 transition"
            >
              <Shirt className="w-3.5 h-3.5" /> Change Character
            </button>
          </div>

          {/* Display Name */}
          <form onSubmit={saveName} className="pt-5 border-t border-white/10 space-y-2.5">
            <label className="text-xs font-semibold text-[#f3dfb8] flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5" /> Display Name
            </label>
            <div className="flex items-center gap-2">
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name in The Solarium"
                className="flex-1 h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
              <button
                type="submit"
                disabled={savingName || !displayName.trim()}
                className="h-10 px-4 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] disabled:opacity-50 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 transition shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {savingName ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>

          {/* LinkedIn Shortcut */}
          <div className="pt-5 border-t border-white/10 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                <LinkedInIcon className="w-3.5 h-3.5 text-[#58a6ff]" /> LinkedIn &amp; Instagram Links
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {user?.linkedin_url || user?.instagram_url
                  ? 'Linked — visible in the People section.'
                  : 'Not added yet (optional).'}
              </p>
            </div>
            <Link
              to={`/profile/${user?.id || ''}`}
              className="px-3.5 py-2 rounded-xl bg-[#0a66c2]/20 hover:bg-[#0a66c2]/30 border border-[#0a66c2]/45 text-xs font-semibold text-[#7cc4ff] transition"
            >
              {user?.linkedin_url || user?.instagram_url ? 'Edit Links' : 'Add Links'}
            </Link>
          </div>
        </div>

        {/* Account Security */}
        <div className="rounded-3xl border border-white/15 bg-slate-950/75 backdrop-blur-2xl shadow-2xl p-6 space-y-6">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#d4a373]" /> Account Security
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Update your email or password anytime.{' '}
              {roleGroup
                ? `Your ${roleGroup.badgeLabel} exclusive characters stay permanently linked to your account.`
                : 'If you sign in with Google, you can leave current password blank when setting a password.'}
            </p>
          </div>

          <form onSubmit={handleChangeEmail} className="space-y-3 pt-2 border-t border-white/10">
            <div className="text-xs font-semibold text-[#f3dfb8] flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5" /> Change Email
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="new@example.com"
                required
                className="h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
              <input
                type="password"
                value={curPwEmail}
                onChange={(e) => setCurPwEmail(e.target.value)}
                placeholder="Current password (if email login)"
                className="h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
            </div>
            <button
              type="submit"
              disabled={savingEmail}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition disabled:opacity-50"
            >
              {savingEmail ? 'Sending…' : 'Send Email Change Link'}
            </button>
          </form>

          <form onSubmit={handleChangePassword} className="space-y-3 pt-4 border-t border-white/10">
            <div className="text-xs font-semibold text-[#f3dfb8] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Change Password
            </div>
            <div className="grid sm:grid-cols-3 gap-2.5">
              <input
                type="password"
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                placeholder="Current password"
                className="h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
              <input
                type="password"
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New (min 6 chars)"
                required
                className="h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
              <input
                type="password"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Confirm new"
                required
                className="h-10 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60"
              />
            </div>
            <button
              type="submit"
              disabled={savingPw}
              className="px-4 py-2 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] text-slate-950 text-xs font-bold transition disabled:opacity-50"
            >
              {savingPw ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Sign Out */}
        <div className="flex justify-center pb-4">
          <button
            type="button"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition disabled:opacity-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            {signingOut ? 'Signing out…' : 'Sign out of Google account'}
          </button>
        </div>
      </div>
    </div>
  );
}
