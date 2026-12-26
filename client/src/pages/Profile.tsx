import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

import { useStore } from '@/lib/store';

export default function Profile() {
  const { id } = useParams<{ id: string }>();
  const me = useStore((s) => s.user);
  const targetId = id || me?.id;
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const { add } = useToast();

  useEffect(() => {
    if (!targetId) { setLoading(false); return; }
    fetch(`/api/users/${targetId}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((data) => { setUser(data.user); setLoading(false); })
      .catch(() => setLoading(false));
  }, [targetId]);

  if (loading) return <div className="flex min-h-screen items-center justify-center text-slate-400">Loading...</div>;
  if (!user) return <div className="flex min-h-screen items-center justify-center text-red-400">User not found</div>;

  const colors = JSON.parse(user.avatar_colors || '[]');

  return (
    <div className="min-h-screen bg-slate-950 p-6">
      <nav className="mb-6 flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>Back</Button>
        <span className="text-xs text-slate-500">/</span>
        <span className="text-sm font-medium text-slate-300">{user.display_name}</span>
      </nav>
      <div className="max-w-3xl mx-auto grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="flex flex-col items-center gap-4">
            <div className="w-32 h-32 rounded-3xl border border-slate-700 bg-gradient-to-br from-[--c1] to-[--c2] flex items-center justify-center shadow-2xl" style={{ '--c1': colors[0] || '#6366f1', '--c2': colors[1] || '#a855f7' }}>
              <span className="text-4xl font-bold text-white">{user.display_name.charAt(0).toUpperCase()}</span>
            </div>
            <h1 className="text-2xl font-bold text-white">{user.display_name}</h1>
            {user.headline && <p className="text-indigo-400 text-sm font-medium">{user.headline}</p>}
            {user.profession && <p className="text-slate-400 text-sm">{user.profession}</p>}
            <div className="mt-4 flex gap-2">
              <Button variant="outline" size="sm">Message</Button>
              <Button size="sm">Connect</Button>
            </div>
          </div>
          {user.bio && (
            <div className="mt-6 p-4 rounded-xl border border-slate-800 bg-slate-900/50">
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">About</p>
              <p className="text-slate-300">{user.bio}</p>
            </div>
          )}
        </div>
        <div className="lg:col-span-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg">
            <h2 className="text-lg font-bold text-white mb-4">Activity</h2>
            <div className="text-sm text-slate-400">No recent activity. Start by exploring the world and meeting people.</div>
          </div>
        </div>
      </div>
    </div>
  );
}
