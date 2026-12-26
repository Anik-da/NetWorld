import { useEffect, useState } from 'react';
import { Compass, Plus, Users, X } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

interface DistrictsPanelProps {
  onTravel: (regionId: string) => void;
  onClose: () => void;
}

const TYPE_BADGE: Record<string, string> = {
  plaza: 'bg-amber-500/20 text-amber-200',
  lounge: 'bg-emerald-500/20 text-emerald-200',
  conference: 'bg-sky-500/20 text-sky-200',
  hub: 'bg-indigo-500/20 text-indigo-200',
  outdoor: 'bg-lime-500/20 text-lime-200',
};

export default function DistrictsPanel({ onTravel, onClose }: DistrictsPanelProps) {
  const { regions, currentRegion, setRegions } = useStore();
  const [expanding, setExpanding] = useState(false);
  const [newType, setNewType] = useState('lounge');
  const { add: toast } = useToast();

  useEffect(() => {
    fetch('/api/world/regions', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => Array.isArray(d.regions) && setRegions(d.regions))
      .catch(() => {});
  }, []);

  async function expand() {
    setExpanding(true);
    try {
      const res = await fetch('/api/world/regions/expand', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: newType }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Expansion failed');
      toast({ title: `Allocated ${data.region.name}`, description: 'Traveling there is now available.', variant: 'success' });
      const list = await fetch('/api/world/regions', { credentials: 'include' }).then((r) => r.json());
      if (Array.isArray(list.regions)) setRegions(list.regions);
    } catch (err: any) {
      toast({ title: err.message, variant: 'destructive' });
    } finally {
      setExpanding(false);
    }
  }

  return (
    <div className="fixed top-20 right-5 bottom-24 z-30 w-80 max-w-[calc(100vw-2.5rem)] rounded-2xl border border-white/15 bg-slate-950/85 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div>
          <div className="text-sm font-semibold text-white">Districts</div>
          <div className="text-[11px] text-slate-400">{regions.length} active regions · auto-scaling</div>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {regions.map((r) => {
          const isHere = currentRegion?.id === r.id;
          const pct = Math.min(100, Math.round((r.occupancy || 0) * 100));
          return (
            <div
              key={r.id}
              className={`p-3 rounded-xl border transition ${
                isHere ? 'border-sky-400/50 bg-sky-500/12' : 'border-white/10 bg-white/5 hover:bg-white/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">{r.name}</div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded capitalize ${TYPE_BADGE[r.type] || 'bg-white/10 text-slate-300'}`}>
                      {r.type}
                    </span>
                    {r.isBusy && <span className="text-[10px] text-amber-300 font-medium">Busy</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-slate-300 shrink-0">
                  <Users className="w-3 h-3" /> {r.population}/{r.capacity}
                </div>
              </div>
              <div className="mt-2 h-1 rounded-full bg-white/10 overflow-hidden">
                <div className={`h-full rounded-full ${r.isBusy ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${Math.max(pct, r.population > 0 ? 6 : 0)}%` }} />
              </div>
              <button
                disabled={isHere}
                onClick={() => onTravel(r.id)}
                className={`mt-2.5 w-full py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                  isHere
                    ? 'bg-white/5 text-slate-400 cursor-default'
                    : 'bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/30 text-sky-100'
                }`}
              >
                <Compass className="w-3 h-3" /> {isHere ? 'You are here' : 'Travel here'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-white/10 bg-white/[0.03] space-y-2">
        <div className="text-[11px] font-medium text-slate-300">Expand universe manually</div>
        <div className="flex gap-2">
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value)}
            className="flex-1 h-8 px-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none"
          >
            <option value="plaza">Welcome Plaza</option>
            <option value="lounge">Networking Lounge</option>
            <option value="conference">Conference Center</option>
            <option value="hub">Innovation Hub</option>
            <option value="outdoor">Outdoor Gardens</option>
          </select>
          <button
            onClick={expand}
            disabled={expanding}
            className="px-3 h-8 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-medium flex items-center gap-1 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>
    </div>
  );
}
