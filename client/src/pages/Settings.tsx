import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { useStore } from '@/lib/store';
import { firebaseUpdateProfile } from '@/lib/firebase';

export default function Settings() {
  const { user, setAuth, token } = useStore();
  const [headline, setHeadline] = useState(user?.headline || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [profession, setProfession] = useState(user?.profession || '');
  const [skills, setSkills] = useState(user?.skills || '');
  const [interests, setInterests] = useState(user?.interests || '');
  const [saving, setSaving] = useState(false);
  const { add } = useToast();

  useEffect(() => {
    if (user) {
      setHeadline(user.headline || '');
      setBio(user.bio || '');
      setLocation(user.location || '');
      setProfession(user.profession || '');
      setSkills(user.skills || '');
      setInterests(user.interests || '');
    }
  }, [user]);

  async function save() {
    if (!user) return;
    setSaving(true);
    try {
      const patch = {
        headline: headline.trim(),
        bio: bio.trim(),
        location: location.trim(),
        profession: profession.trim() || 'Explorer',
        skills: skills.trim(),
        interests: interests.trim(),
      };
      if (token?.startsWith('fb:')) {
        firebaseUpdateProfile(user.id, patch);
        setAuth({ ...user, ...patch }, token);
        add({ title: 'Settings saved', variant: 'success' });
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
        add({ title: 'Settings saved', variant: 'success' });
        return;
      }
      if (!res.ok) throw new Error('Failed to save');
      const data = await res.json();
      setAuth(data.user, token ?? '');
      add({ title: 'Settings saved', variant: 'success' });
    } catch (err: any) {
      add({ title: err.message || 'Save failed', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 p-6">
      <nav className="mb-6 flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => window.history.back()}>Back</Button>
        <span className="text-xs text-slate-500">/</span>
        <span className="text-sm font-medium text-slate-300">Settings</span>
      </nav>
      <div className="max-w-2xl">
        <h1 className="text-2xl font-bold text-white mb-6">Profile settings</h1>
        <form onSubmit={(e) => { e.preventDefault(); save(); }} className="space-y-5 p-6 rounded-2xl border border-slate-800 bg-slate-900/50 backdrop-blur shadow-2xl">
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-300 uppercase tracking-wider">Display name</label>
            <Input disabled value={user?.display_name || ''} />
          </div>
          <Input label="Headline" value={headline} onChange={(e) => setHeadline(e.target.value)} />
          <Input label="Profession" value={profession} onChange={(e) => setProfession(e.target.value)} />
          <Input label="Location" value={location} onChange={(e) => setLocation(e.target.value)} />
          <Input label="Skills (comma-separated)" value={skills} onChange={(e) => setSkills(e.target.value)} />
          <Input label="Interests (comma-separated)" value={interests} onChange={(e) => setInterests(e.target.value)} />
          <Input label="Bio" value={bio} onChange={(e) => setBio(e.target.value)} />
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? 'Saving...' : 'Save changes'}
          </Button>
        </form>
      </div>
    </div>
  );
}
