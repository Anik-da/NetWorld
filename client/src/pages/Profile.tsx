import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Crown, Mail, Lock, Save, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { resolveExclusiveGroup } from '@/lib/characters';
import { firebaseChangeEmail, firebaseChangePassword, firebaseUpdateProfile } from '@/lib/firebase';

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const { user: me, token, setAuth } = useStore();
  const targetId = id || me?.id;
  const isMe = Boolean(me && targetId === me.id);

  const [profile, setProfile] = useState<any>(isMe ? me : null);
  const [loading, setLoading] = useState(!isMe);
  const navigate = useNavigate();
  const { add } = useToast();

  // Editable Profile fields (self only)
  const [displayName, setDisplayName] = useState(me?.display_name || '');
  const [headline, setHeadline] = useState(me?.headline || '');
  const [profession, setProfession] = useState(me?.profession || '');
  const [bio, setBio] = useState(me?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account Security (Email & Password change for Founders / Co-Founders & Firebase users!)
  const [curPasswordForEmail, setCurPasswordForEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);

  const [curPasswordForPw, setCurPasswordForPw] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  useEffect(() => {
    if (isMe && me) {
      setProfile(me);
      setDisplayName(me.display_name || '');
      setHeadline(me.headline || '');
      setProfession(me.profession || '');
      setBio(me.bio || '');
      setLoading(false);
      return;
    }
    if (!targetId) {
      setLoading(false);
      return;
    }
    fetch(`/api/users/${targetId}`, { credentials: 'include' })
      .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : null))
      .then((data) => {
        setProfile(data?.user || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [targetId, isMe, me?.id]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    setSavingProfile(true);
    try {
      const patch = {
        display_name: displayName.trim() || me.display_name,
        headline: headline.trim(),
        profession: profession.trim() || 'Explorer',
        bio: bio.trim(),
      };
      if (token?.startsWith('fb:')) {
        firebaseUpdateProfile(me.id, patch);
        setAuth({ ...me, ...patch }, token);
        setProfile({ ...me, ...patch });
      } else {
        const res = await fetch('/api/users/me', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Failed to update profile');
        const data = await res.json();
        setAuth(data.user, token ?? '');
        setProfile(data.user);
      }
      add({ title: 'Profile updated!', variant: 'success' });
    } catch (err: any) {
      add({ title: err?.message || 'Could not update profile', variant: 'destructive' });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangeEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setSavingEmail(true);
    try {
      if (token?.startsWith('fb:')) {
        await firebaseChangeEmail(curPasswordForEmail, newEmail.trim());
        setCurPasswordForEmail('');
        setNewEmail('');
        add({
          title: 'Verification email sent!',
          description: 'Open your new inbox to confirm the change. Your exclusive characters stay linked to your account!',
          variant: 'success',
        });
      } else {
        throw new Error('Sign in with Firebase Auth to update your email directly.');
      }
    } catch (err: any) {
      add({ title: err?.message || 'Could not change email', variant: 'destructive' });
    } finally {
      setSavingEmail(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      add({ title: 'Password must be at least 6 characters', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      add({ title: 'Passwords do not match', variant: 'destructive' });
      return;
    }
    setSavingPw(true);
    try {
      if (token?.startsWith('fb:')) {
        await firebaseChangePassword(curPasswordForPw, newPassword);
        setCurPasswordForPw('');
        setNewPassword('');
        setConfirmPassword('');
        add({ title: 'Password updated successfully!', variant: 'success' });
      } else {
        throw new Error('Sign in with Firebase Auth to update your password directly.');
      }
    } catch (err: any) {
      add({ title: err?.message || 'Could not change password', variant: 'destructive' });
    } finally {
      setSavingPw(false);
    }
  }

  if (loading) return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-400">Loading...</div>;
  if (!profile) return <div className="flex min-h-screen items-center justify-center bg-slate-950 text-red-400">User not found</div>;

  let colors: string[] = [];
  try {
    colors = JSON.parse(profile.avatar_colors || '[]');
  } catch {
    colors = [];
  }
  const roleGroup = resolveExclusiveGroup(profile.email, profile.exclusive_role);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <nav className="max-w-4xl mx-auto mb-6 flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/world')}>
          <ArrowLeft className="w-4 h-4 mr-1" /> Back to World
        </Button>
        <span className="text-xs text-slate-500">/</span>
        <span className="text-sm font-medium text-slate-300">{profile.display_name}</span>
      </nav>

      <div className="max-w-4xl mx-auto grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="p-6 rounded-2xl border border-slate-800 bg-slate-900/60 flex flex-col items-center gap-3 text-center">
            <div
              className="w-28 h-28 rounded-3xl border border-white/15 flex items-center justify-center shadow-2xl"
              style={{
                background: `linear-gradient(135deg, ${colors[0] || '#d4a373'}, ${colors[1] || '#283645'})`,
              }}
            >
              <span className="text-4xl font-bold text-white">
                {(profile.display_name || '?').charAt(0).toUpperCase()}
              </span>
            </div>
            <h1 className="text-xl font-bold text-white">{profile.display_name}</h1>
            {roleGroup && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400/15 border border-amber-300/40 text-amber-200 text-[11px] font-bold">
                <Crown className="w-3 h-3" /> {roleGroup.badgeLabel}
              </span>
            )}
            {profile.headline && <p className="text-[#e6be82] text-xs font-medium">{profile.headline}</p>}
            {profile.profession && <p className="text-slate-400 text-xs">{profile.profession}</p>}
            {isMe && profile.email && (
              <p className="text-[11px] text-slate-500 break-all">{profile.email}</p>
            )}
            {!isMe && (
              <div className="mt-2 flex gap-2">
                <Button variant="outline" size="sm">Message</Button>
                <Button size="sm">Connect</Button>
              </div>
            )}
          </div>
          {profile.bio && (
            <div className="p-4 rounded-2xl border border-slate-800 bg-slate-900/50">
              <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">About</p>
              <p className="text-xs text-slate-300 leading-relaxed">{profile.bio}</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-2 space-y-6">
          {isMe ? (
            <>
              <form
                onSubmit={saveProfile}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-white">Edit Profile</h2>
                  <Button type="submit" size="sm" disabled={savingProfile}>
                    <Save className="w-3.5 h-3.5 mr-1.5" />
                    {savingProfile ? 'Saving...' : 'Save Profile'}
                  </Button>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input
                    label="Display Name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                  <Input
                    label="Profession / Title"
                    value={profession}
                    onChange={(e) => setProfession(e.target.value)}
                  />
                </div>
                <Input
                  label="Headline"
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g. Co-Founder at NetWorld"
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300 block">Bio</label>
                  <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#d4a373]/60 resize-none"
                    placeholder="Write a short bio..."
                  />
                </div>
              </form>

              <div className="rounded-2xl border border-amber-400/25 bg-slate-900/60 p-6 space-y-6 shadow-xl">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#d4a373]" /> Account Security
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    Update your login email or password anytime.{' '}
                    {roleGroup
                      ? `Your ${roleGroup.badgeLabel} exclusive characters stay permanently linked to your account even after changing your email.`
                      : 'Keep your credentials private and secure.'}
                  </p>
                </div>

                <form onSubmit={handleChangeEmail} className="space-y-3 pt-2 border-t border-white/10">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f3dfb8]">
                    <Mail className="w-3.5 h-3.5" /> Change Email Address
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <Input
                      type="email"
                      label="New Email"
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="new@example.com"
                      required
                    />
                    <Input
                      type="password"
                      label="Current Password (if email login)"
                      value={curPasswordForEmail}
                      onChange={(e) => setCurPasswordForEmail(e.target.value)}
                      placeholder="Current password"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="outline" disabled={savingEmail}>
                    {savingEmail ? 'Sending verification...' : 'Send Email Change Link'}
                  </Button>
                </form>

                <form onSubmit={handleChangePassword} className="space-y-3 pt-4 border-t border-white/10">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#f3dfb8]">
                    <Lock className="w-3.5 h-3.5" /> Change Password
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <Input
                      type="password"
                      label="Current Password"
                      value={curPasswordForPw}
                      onChange={(e) => setCurPasswordForPw(e.target.value)}
                      placeholder="Current password"
                    />
                    <Input
                      type="password"
                      label="New Password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 6 characters"
                      required
                    />
                    <Input
                      type="password"
                      label="Confirm New"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      required
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={savingPw}>
                    {savingPw ? 'Updating...' : 'Update Password'}
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg">
              <h2 className="text-lg font-bold text-white mb-3">Activity</h2>
              <div className="text-sm text-slate-400">
                Meet {profile.display_name} inside The Solarium!
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
