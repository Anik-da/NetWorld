import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Crown, ArrowLeft, ExternalLink, Check, Settings, Trash2 } from 'lucide-react';
import { LinkedInIcon } from '@/components/ui/LinkedInIcon';
import { InstagramIcon } from '@/components/ui/InstagramIcon';
import { ref as rtdbRef, get as rtdbGet } from 'firebase/database';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { resolveExclusiveGroup } from '@/lib/characters';
import {
  firebaseUpdateProfile,
  normalizeInstagramUrl,
  normalizeLinkedInUrl,
  rtdb,
} from '@/lib/firebase';

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const { user: me, token, setAuth } = useStore();
  const targetId = id || me?.id;
  const isMe = Boolean(me && targetId === me.id);

  const [profile, setProfile] = useState<any>(isMe ? me : null);
  const [loading, setLoading] = useState(!isMe);
  const [linkedinInput, setLinkedinInput] = useState(me?.linkedin_url || '');
  const [instagramInput, setInstagramInput] = useState(me?.instagram_url || '');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const navigate = useNavigate();
  const { add } = useToast();

  const isFirebase = Boolean(token?.startsWith('fb:'));

  useEffect(() => {
    if (isMe && me) {
      setProfile(me);
      setLinkedinInput(me.linkedin_url || '');
      setInstagramInput(me.instagram_url || '');
      setLoading(false);
      if (isFirebase) {
        rtdbGet(rtdbRef(rtdb, `profiles/${me.id}`))
          .then((snap) => {
            if (snap.exists()) {
              const data = snap.val();
              const li = data?.linkedin_url || '';
              const ig = data?.instagram_url || '';
              setLinkedinInput(li);
              setInstagramInput(ig);
              setProfile({ ...me, ...data, id: me.id });
              setAuth({ ...me, linkedin_url: li, instagram_url: ig }, token ?? '');
            }
          })
          .catch(() => {});
      }
      return;
    }
    if (!targetId) {
      setLoading(false);
      return;
    }
    if (isFirebase) {
      rtdbGet(rtdbRef(rtdb, `profiles/${targetId}`))
        .then((snap) => {
          if (snap.exists()) {
            setProfile({ id: targetId, ...snap.val() });
          } else {
            setProfile(null);
          }
          setLoading(false);
        })
        .catch(() => setLoading(false));
      return;
    }
    fetch(`/api/users/${targetId}`, { credentials: 'include' })
      .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : null))
      .then((data) => {
        setProfile(data?.user || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [targetId, isMe, me?.id, isFirebase]);

  async function saveSocials(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    const rawLi = linkedinInput.trim();
    const rawIg = instagramInput.trim();
    const normalizedLi = rawLi ? normalizeLinkedInUrl(rawLi) : '';
    const normalizedIg = rawIg ? normalizeInstagramUrl(rawIg) : '';

    if (rawLi && !normalizedLi) {
      add({
        title: 'Enter a valid LinkedIn URL',
        description: 'Example: https://www.linkedin.com/in/your-name',
        variant: 'destructive',
      });
      return;
    }
    if (rawIg && !normalizedIg) {
      add({
        title: 'Enter a valid Instagram username or URL',
        description: 'Example: @yourhandle or https://www.instagram.com/yourhandle/',
        variant: 'destructive',
      });
      return;
    }

    setSaving(true);
    try {
      const patch = { linkedin_url: normalizedLi, instagram_url: normalizedIg };
      if (isFirebase) {
        firebaseUpdateProfile(me.id, patch);
        setAuth({ ...me, ...patch }, token ?? '');
        setProfile({ ...profile, ...me, ...patch });
      } else {
        const res = await fetch('/api/users/me', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('Could not save profile links');
        const data = await res.json();
        setAuth(data.user, token ?? '');
        setProfile(data.user);
      }
      setLinkedinInput(normalizedLi);
      setInstagramInput(normalizedIg);
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2000);
      add({
        title: normalizedLi || normalizedIg ? 'Profile links saved!' : 'Profile links cleared',
        description:
          normalizedLi || normalizedIg
            ? 'People can now connect with you directly from the People section.'
            : undefined,
        variant: 'success',
      });
    } catch (err: any) {
      add({ title: err?.message || 'Could not save links', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function removeField(field: 'linkedin_url' | 'instagram_url') {
    if (!me) return;
    setSaving(true);
    try {
      const patch = { [field]: '' };
      if (isFirebase) {
        firebaseUpdateProfile(me.id, patch);
      }
      setAuth({ ...me, ...patch }, token ?? '');
      setProfile({ ...profile, ...me, ...patch });
      if (field === 'linkedin_url') setLinkedinInput('');
      else setInstagramInput('');
      add({
        title: field === 'linkedin_url' ? 'LinkedIn removed' : 'Instagram removed',
        variant: 'default',
      });
    } finally {
      setSaving(false);
    }
  }

  const pageShell =
    'min-h-screen w-full relative overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_#1e3a5f_0%,_#0b1526_48%,_#070b14_100%)] text-white p-4 sm:p-8';

  if (loading) {
    return (
      <div className={`${pageShell} flex items-center justify-center`}>
        <span className="text-sm text-slate-300">Loading profile…</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className={`${pageShell} flex flex-col items-center justify-center gap-4`}>
        <div className="text-base font-semibold text-rose-300">Profile not found</div>
        <button
          onClick={() => navigate('/world')}
          className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium text-white transition"
        >
          Back to World
        </button>
      </div>
    );
  }

  let colors: string[] = [];
  try {
    colors = JSON.parse(profile.avatar_colors || '[]');
  } catch {
    colors = [];
  }
  const roleGroup = resolveExclusiveGroup(profile.email, profile.exclusive_role);
  const roleLabel = roleGroup?.badgeLabel || profile.profession || 'Explorer';
  const safeLinkedIn = normalizeLinkedInUrl(profile.linkedin_url);
  const safeInstagram = normalizeInstagramUrl(profile.instagram_url);

  return (
    <div className={pageShell}>
      <div className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/16 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 right-0 w-96 h-96 rounded-full bg-pink-500/10 blur-3xl" />

      <div className="relative z-10 max-w-lg mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            onClick={() => navigate('/world')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/60 hover:bg-slate-900/80 border border-white/10 text-xs font-medium text-slate-200 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to World
          </button>
          {isMe && (
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/60 hover:bg-slate-900/80 border border-white/10 text-xs font-medium text-slate-200 transition"
            >
              <Settings className="w-3.5 h-3.5" /> Settings
            </Link>
          )}
        </div>

        <div className="rounded-3xl border border-white/15 bg-slate-950/75 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.55)] overflow-hidden">
          <div className="h-24 bg-gradient-to-r from-[#d4a373]/30 via-[#1e3a5f]/50 to-[#e1306c]/25 border-b border-white/10" />

          <div className="px-6 sm:px-8 pb-8 -mt-12 flex flex-col items-center text-center">
            <div
              className="w-24 h-24 rounded-3xl border-2 border-white/20 flex items-center justify-center shadow-2xl ring-4 ring-slate-950/80"
              style={{
                background: `linear-gradient(135deg, ${colors[0] || '#d4a373'}, ${colors[1] || '#1e3a5f'})`,
              }}
            >
              <span className="text-4xl font-black text-white">
                {(profile.display_name || '?').charAt(0).toUpperCase()}
              </span>
            </div>

            <h1 className="mt-4 text-2xl font-bold text-[#f8f5ef] tracking-tight">
              {profile.display_name}
            </h1>

            <div className="mt-2 flex items-center gap-2 flex-wrap justify-center">
              <span
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  roleLabel === 'Founder'
                    ? 'bg-amber-400/20 border-amber-300/45 text-amber-200'
                    : roleLabel === 'Co-Founder'
                    ? 'bg-sky-400/20 border-sky-300/45 text-sky-200'
                    : 'bg-white/10 border-white/15 text-slate-200'
                }`}
              >
                {(roleLabel === 'Founder' || roleLabel === 'Co-Founder') && <Crown className="w-3 h-3" />}
                {roleLabel}
              </span>
            </div>

            {isMe && profile.email && (
              <p className="mt-2 text-xs text-slate-400 break-all">{profile.email}</p>
            )}

            {isMe ? (
              <form onSubmit={saveSocials} className="w-full mt-6 pt-6 border-t border-white/10 text-left space-y-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Add your <span className="text-[#e6be82] font-medium">LinkedIn</span> and/or <span className="text-[#f472b6] font-medium">Instagram</span> (both optional) so people can connect with you from the <span className="text-white font-medium">People</span> section.
                </p>

                {/* LinkedIn */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <LinkedInIcon className="w-3.5 h-3.5 text-[#58a6ff]" />
                    LinkedIn <span className="text-slate-500 font-normal">(optional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={linkedinInput}
                      onChange={(e) => setLinkedinInput(e.target.value)}
                      placeholder="https://www.linkedin.com/in/your-name"
                      className="flex-1 h-11 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/60"
                    />
                    {safeLinkedIn && (
                      <button
                        type="button"
                        onClick={() => removeField('linkedin_url')}
                        disabled={saving}
                        title="Remove LinkedIn"
                        className="h-11 px-3 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-slate-300 hover:text-rose-200 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Instagram */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <InstagramIcon className="w-3.5 h-3.5 text-[#f472b6]" />
                    Instagram <span className="text-slate-500 font-normal">(optional)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={instagramInput}
                      onChange={(e) => setInstagramInput(e.target.value)}
                      placeholder="@yourhandle or instagram.com/yourhandle"
                      className="flex-1 h-11 px-3.5 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#e1306c]/60"
                    />
                    {safeInstagram && (
                      <button
                        type="button"
                        onClick={() => removeField('instagram_url')}
                        disabled={saving}
                        title="Remove Instagram"
                        className="h-11 px-3 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-slate-300 hover:text-rose-200 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full h-11 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg transition"
                >
                  {savedFlag ? <Check className="w-4 h-4" /> : null}
                  {saving ? 'Saving…' : savedFlag ? 'Saved!' : 'Save Links'}
                </button>

                {(safeLinkedIn || safeInstagram) && (
                  <div className={`grid gap-2 pt-1 ${safeLinkedIn && safeInstagram ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {safeLinkedIn && (
                      <a
                        href={safeLinkedIn}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 rounded-xl bg-[#0a66c2]/20 hover:bg-[#0a66c2]/30 border border-[#0a66c2]/45 text-[#7cc4ff] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        <LinkedInIcon className="w-3.5 h-3.5" />
                        LinkedIn
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    )}
                    {safeInstagram && (
                      <a
                        href={safeInstagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 rounded-xl bg-[#e1306c]/20 hover:bg-[#e1306c]/30 border border-[#e1306c]/45 text-[#fda4af] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        <InstagramIcon className="w-3.5 h-3.5" />
                        Instagram
                        <ExternalLink className="w-3 h-3 opacity-80" />
                      </a>
                    )}
                  </div>
                )}
              </form>
            ) : (
              <div className="w-full mt-6 pt-6 border-t border-white/10 space-y-2.5">
                {safeLinkedIn || safeInstagram ? (
                  <>
                    {safeLinkedIn && (
                      <a
                        href={safeLinkedIn}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-11 rounded-xl bg-[#0a66c2] hover:bg-[#0b74de] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition"
                      >
                        <LinkedInIcon className="w-4 h-4" />
                        Connect on LinkedIn
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    {safeInstagram && (
                      <a
                        href={safeInstagram}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-11 rounded-xl bg-gradient-to-r from-[#833ab4] via-[#e1306c] to-[#f77737] hover:opacity-95 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg transition"
                      >
                        <InstagramIcon className="w-4 h-4" />
                        Follow on Instagram
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-slate-400">
                    {profile.display_name} hasn&apos;t added LinkedIn or Instagram yet.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
