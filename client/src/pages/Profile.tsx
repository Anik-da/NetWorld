import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { Crown, ArrowLeft, ExternalLink, Check, Settings, Trash2 } from 'lucide-react';
import { LinkedInIcon } from '@/components/ui/LinkedInIcon';
import { ref as rtdbRef, get as rtdbGet } from 'firebase/database';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { resolveExclusiveGroup } from '@/lib/characters';
import { firebaseUpdateProfile, normalizeLinkedInUrl, rtdb } from '@/lib/firebase';

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const { user: me, token, setAuth } = useStore();
  const targetId = id || me?.id;
  const isMe = Boolean(me && targetId === me.id);

  const [profile, setProfile] = useState<any>(isMe ? me : null);
  const [loading, setLoading] = useState(!isMe);
  const [linkedinInput, setLinkedinInput] = useState(me?.linkedin_url || '');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const navigate = useNavigate();
  const { add } = useToast();

  const isFirebase = Boolean(token?.startsWith('fb:'));

  useEffect(() => {
    if (isMe && me) {
      setProfile(me);
      setLinkedinInput(me.linkedin_url || '');
      setLoading(false);
      // Refresh latest saved profile from Firebase RTDB
      if (isFirebase) {
        rtdbGet(rtdbRef(rtdb, `profiles/${me.id}`))
          .then((snap) => {
            if (snap.exists()) {
              const data = snap.val();
              const li = data?.linkedin_url || '';
              setLinkedinInput(li);
              setProfile({ ...me, ...data, id: me.id });
              setAuth({ ...me, linkedin_url: li }, token ?? '');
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

  async function saveLinkedIn(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    const raw = linkedinInput.trim();
    const normalized = raw ? normalizeLinkedInUrl(raw) : '';
    if (raw && !normalized) {
      add({
        title: 'Enter a valid LinkedIn URL',
        description: 'Example: https://www.linkedin.com/in/your-name',
        variant: 'destructive',
      });
      return;
    }
    setSaving(true);
    try {
      const patch = { linkedin_url: normalized };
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
        if (!res.ok) throw new Error('Could not save LinkedIn URL');
        const data = await res.json();
        setAuth(data.user, token ?? '');
        setProfile(data.user);
      }
      setLinkedinInput(normalized);
      setSavedFlag(true);
      window.setTimeout(() => setSavedFlag(false), 2000);
      add({
        title: normalized ? 'LinkedIn saved!' : 'LinkedIn removed',
        description: normalized
          ? 'People can now connect with you on LinkedIn from the People section.'
          : undefined,
        variant: 'success',
      });
    } catch (err: any) {
      add({ title: err?.message || 'Could not save LinkedIn', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function removeLinkedIn() {
    if (!me) return;
    setSaving(true);
    try {
      if (isFirebase) {
        firebaseUpdateProfile(me.id, { linkedin_url: '' });
      }
      setAuth({ ...me, linkedin_url: '' }, token ?? '');
      setProfile({ ...profile, ...me, linkedin_url: '' });
      setLinkedinInput('');
      add({ title: 'LinkedIn removed from profile', variant: 'default' });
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

  return (
    <div className={pageShell}>
      {/* Ambient Solarium glows */}
      <div className="pointer-events-none fixed -top-24 -left-24 w-96 h-96 rounded-full bg-[#d4a373]/16 blur-3xl" />
      <div className="pointer-events-none fixed bottom-0 right-0 w-96 h-96 rounded-full bg-sky-500/12 blur-3xl" />

      <div className="relative z-10 max-w-lg mx-auto space-y-6">
        {/* Top bar */}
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

        {/* Main Profile Glass Card */}
        <div className="rounded-3xl border border-white/15 bg-slate-950/75 backdrop-blur-2xl shadow-[0_24px_80px_rgba(0,0,0,0.55)] overflow-hidden">
          <div className="h-24 bg-gradient-to-r from-[#d4a373]/30 via-[#1e3a5f]/50 to-[#0a66c2]/30 border-b border-white/10" />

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

            {/* Self: ONLY optional LinkedIn URL */}
            {isMe ? (
              <form onSubmit={saveLinkedIn} className="w-full mt-6 pt-6 border-t border-white/10 text-left space-y-4">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0a66c2]/20 border border-[#0a66c2]/45 flex items-center justify-center text-[#58a6ff] shrink-0">
                    <LinkedInIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-white">LinkedIn Profile <span className="text-slate-400 font-normal">(optional)</span></h2>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                      Add your LinkedIn link so others can connect with you directly from the <span className="text-[#e6be82] font-medium">People</span> section.
                    </p>
                  </div>
                </div>

                <input
                  type="text"
                  value={linkedinInput}
                  onChange={(e) => setLinkedinInput(e.target.value)}
                  placeholder="https://www.linkedin.com/in/your-name"
                  className="w-full h-11 px-4 rounded-xl bg-slate-900 border border-white/20 text-sm text-slate-100 placeholder:text-slate-500 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#0a66c2]/60"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 h-11 rounded-xl bg-[#d4a373] hover:bg-[#e2b486] disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg transition"
                  >
                    {savedFlag ? <Check className="w-4 h-4" /> : null}
                    {saving ? 'Saving…' : savedFlag ? 'Saved!' : 'Save LinkedIn'}
                  </button>
                  {safeLinkedIn && (
                    <button
                      type="button"
                      onClick={removeLinkedIn}
                      disabled={saving}
                      title="Remove LinkedIn link"
                      className="h-11 px-3.5 rounded-xl bg-white/10 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/40 text-slate-300 hover:text-rose-200 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {safeLinkedIn && (
                  <a
                    href={safeLinkedIn}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-10 rounded-xl bg-[#0a66c2]/20 hover:bg-[#0a66c2]/30 border border-[#0a66c2]/45 text-[#7cc4ff] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <LinkedInIcon className="w-3.5 h-3.5" />
                    Preview your LinkedIn link
                    <ExternalLink className="w-3 h-3 opacity-80" />
                  </a>
                )}
              </form>
            ) : (
              <div className="w-full mt-6 pt-6 border-t border-white/10">
                {safeLinkedIn ? (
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
                ) : (
                  <p className="text-xs text-slate-400">
                    {profile.display_name} hasn&apos;t linked a LinkedIn profile yet.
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
