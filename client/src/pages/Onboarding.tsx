import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { firebaseUpdateProfile } from '@/lib/firebase';

const STYLES = [
  { id: 'default', name: 'Classic', colors: ['#6366f1', '#a855f7'] },
  { id: 'sierra', name: 'Sierra', colors: ['#ea580c', '#d97706'] },
  { id: 'forest', name: 'Forest', colors: ['#15803d', '#16a34a'] },
  { id: 'ocean', name: 'Ocean', colors: ['#0369a1', '#0891b2'] },
  { id: 'slate', name: 'Slate', colors: ['#475569', '#64748b'] },
];

export default function Onboarding() {
  const [style, setStyle] = useState('default');
  const [headline, setHeadline] = useState('');
  const [profession, setProfession] = useState('');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { add } = useToast();
  const { setAuth, user, token } = useStore();

  async function handleSubmit() {
    if (!user) return;
    setLoading(true);
    try {
      const patch = {
        headline: headline.trim(),
        profession: profession.trim() || 'Explorer',
        bio: bio.trim(),
        avatar_style: style,
        avatar_colors: JSON.stringify(STYLES.find((s) => s.id === style)?.colors ?? ['#6366f1', '#a855f7']),
      };
      if (token?.startsWith('fb:')) {
        firebaseUpdateProfile(user.id, patch);
        setAuth({ ...user, ...patch }, token);
        add({ title: 'Profile ready', variant: 'success' });
        navigate('/world');
        return;
      }
      const res = await fetch('/api/users/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
        credentials: 'include',
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) {
        firebaseUpdateProfile(user.id, patch);
        setAuth({ ...user, ...patch }, token ?? '');
        add({ title: 'Profile ready', variant: 'success' });
        navigate('/world');
        return;
      }
      if (!res.ok) throw new Error('Failed to save profile');
      const data = await res.json();
      setAuth(data.user, localStorage.getItem('nw_token') ?? '');
      add({ title: 'Profile ready', variant: 'success' });
      navigate('/world');
    } catch (err: any) {
      add({ title: err.message || 'Failed', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-2xl shadow-lg flex items-center justify-center">
            <span className="text-white font-bold text-xl">N</span>
          </div>
          <span className="text-2xl font-bold text-white tracking-tight">NetWorld</span>
        </div>
        <div className="p-6 rounded-2xl border border-slate-800 bg-slate-900/50 backdrop-blur shadow-2xl space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">Create your avatar</h2>
            <p className="text-sm text-slate-400">Choose your style and introduce yourself.</p>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 uppercase tracking-wider">Style</label>
            <div className="grid grid-cols-3 gap-2">
              {STYLES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStyle(s.id)}
                  className={`aspect-square rounded-xl border cursor-pointer transition-all ${
                    style === s.id
                      ? 'ring-2 ring-indigo-500 bg-slate-800 border-indigo-500'
                      : 'bg-slate-900 border-slate-700 hover:border-slate-500'
                  }`}
                >
                  <div
                    className="h-2 rounded-t-xl bg-gradient-to-r from-[--c1] to-[--c2]"
                    style={{ '--c1': s.colors[0], '--c2': s.colors[1] } as React.CSSProperties}
                  ></div>
                  <span className="mt-1 block text-xs text-center text-slate-300">{s.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">Headline</label>
            <input
              className="w-full h-10 rounded-xl border border-slate-700 bg-slate-900/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. Product Designer at Studio"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">Profession</label>
            <input
              className="w-full h-10 rounded-xl border border-slate-700 bg-slate-900/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="e.g. Software Engineer"
              value={profession}
              onChange={(e) => setProfession(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 block">Bio</label>
            <textarea
              className="w-full h-24 rounded-xl border border-slate-700 bg-slate-900/50 text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 p-2 resize-none"
              placeholder="Tell people about yourself..."
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>
          <div className="pt-4 grid grid-cols-2 gap-3">
            <a href="/login" className="text-sm text-slate-400 hover:text-white underline">Back to sign in</a>
            <Button className="w-full" onClick={handleSubmit} disabled={loading}>
              {loading ? 'Saving...' : 'Enter the world'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
