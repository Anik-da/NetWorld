import { useEffect, useMemo, useState } from 'react';
import { Star, RefreshCw, X, Bug, MessageSquareText, ThumbsUp, Smartphone } from 'lucide-react';
import { fetchAllFeedback, supabase, type FeedbackRow } from '@/lib/supabase';

interface FeedbackDashboardModalProps {
  onClose: () => void;
}

type FilterMode = 'all' | '5' | '4' | 'low' | 'bugs';

export default function FeedbackDashboardModal({ onClose }: FeedbackDashboardModalProps) {
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');

  async function load() {
    setLoading(true);
    setError('');
    const res = await fetchAllFeedback();
    if (res.error) setError(res.error);
    setRows(res.data);
    setLoading(false);
  }

  useEffect(() => {
    void load();
    // Real-time live updates whenever anyone submits feedback to Supabase!
    const channel = supabase
      .channel('nw-feedback-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'feedback' },
        (payload) => {
          const row = payload.new as FeedbackRow;
          if (!row?.id) return;
          setRows((prev) => (prev.some((r) => r.id === row.id) ? prev : [row, ...prev]));
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const stats = useMemo(() => {
    if (rows.length === 0) return { avg: 0, returnPct: 0, topFeature: '—', bugCount: 0 };
    const avg = rows.reduce((acc, r) => acc + (r.rating || 0), 0) / rows.length;
    const retKnown = rows.filter((r) => typeof r.would_return === 'boolean');
    const returnPct = retKnown.length
      ? Math.round((retKnown.filter((r) => r.would_return).length / retKnown.length) * 100)
      : 0;
    const counts = new Map<string, number>();
    for (const r of rows) {
      for (const f of r.favorite_parts || []) {
        counts.set(f, (counts.get(f) || 0) + 1);
      }
    }
    let topFeature = '—';
    let maxC = 0;
    counts.forEach((v, k) => {
      if (v > maxC) {
        maxC = v;
        topFeature = k;
      }
    });
    const bugCount = rows.filter((r) => r.bug_report && r.bug_report.trim().length > 0).length;
    return { avg, returnPct, topFeature, bugCount };
  }, [rows]);

  const filtered = useMemo(() => {
    if (filter === '5') return rows.filter((r) => r.rating === 5);
    if (filter === '4') return rows.filter((r) => r.rating === 4);
    if (filter === 'low') return rows.filter((r) => r.rating <= 3);
    if (filter === 'bugs') return rows.filter((r) => r.bug_report && r.bug_report.trim().length > 0);
    return rows;
  }, [rows, filter]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-5 pointer-events-auto">
      <div className="w-full max-w-3xl max-h-[90dvh] rounded-3xl border border-[#d4a373]/35 bg-[#0b101b]/96 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquareText className="w-4 h-4 text-[#d4a373]" />
              NetWorld Feedback
              <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/35 text-[10px] font-semibold text-amber-200">
                Founder & Co-Founder Only
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live realtime updates from Supabase · newest first
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={load}
              disabled={loading}
              title="Refresh feedback"
              className="p-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 transition disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={onClose}
              aria-label="Close feedback"
              className="p-2 rounded-xl bg-white/8 hover:bg-white/15 text-slate-200 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-4 border-b border-white/10 bg-white/[0.02]">
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Responses</div>
            <div className="text-xl font-bold text-white mt-0.5">{rows.length}</div>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Rating</div>
            <div className="text-xl font-bold text-amber-300 mt-0.5 flex items-center gap-1">
              {stats.avg > 0 ? stats.avg.toFixed(1) : '—'}
              <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Would Return</div>
            <div className="text-xl font-bold text-emerald-300 mt-0.5 flex items-center gap-1">
              <ThumbsUp className="w-4 h-4" />
              {rows.length > 0 ? `${stats.returnPct}%` : '—'}
            </div>
          </div>
          <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">Most Loved</div>
            <div className="text-sm font-bold text-[#f3d4aa] mt-1.5 truncate">{stats.topFeature}</div>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="flex items-center gap-1.5 px-4 py-2.5 border-b border-white/10 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `All (${rows.length})` },
              { id: '5', label: '5 ★' },
              { id: '4', label: '4 ★' },
              { id: 'low', label: '≤ 3 ★' },
              { id: 'bugs', label: `Bugs (${stats.bugCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition ${
                filter === f.id
                  ? 'bg-[#d4a373] border-[#d4a373] text-slate-950 font-semibold'
                  : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {error ? (
            <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
              {error}
            </div>
          ) : loading ? (
            <div className="text-center py-12 text-xs text-slate-400">Loading feedback from Supabase…</div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-400">
              No feedback entries match this filter yet.
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-2"
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-white">{item.user_name}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          item.user_role === 'Founder'
                            ? 'bg-amber-400/20 text-amber-200 border border-amber-400/35'
                            : item.user_role === 'Co-Founder'
                            ? 'bg-sky-400/20 text-sky-200 border border-sky-400/35'
                            : 'bg-white/10 text-slate-300'
                        }`}
                      >
                        {item.user_role}
                      </span>
                      {item.device_type && (
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                          <Smartphone className="w-2.5 h-2.5" /> {item.device_type}
                        </span>
                      )}
                    </div>
                    {item.user_email && (
                      <div className="text-[10px] text-slate-500 mt-0.5">{item.user_email}</div>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="flex items-center gap-0.5 justify-end">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          className={`w-3.5 h-3.5 ${
                            n <= item.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      {new Date(item.created_at).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </div>
                  </div>
                </div>

                {item.favorite_parts && item.favorite_parts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.favorite_parts.map((part) => (
                      <span
                        key={part}
                        className="px-2 py-0.5 rounded-full bg-[#d4a373]/15 border border-[#d4a373]/25 text-[10px] text-[#f3d4aa]"
                      >
                        {part}
                      </span>
                    ))}
                  </div>
                )}

                {item.improvements && (
                  <div className="px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#d4a373]">
                      Thoughts &amp; Improvements
                    </div>
                    <p className="text-xs text-slate-100 leading-relaxed whitespace-pre-wrap">
                      {item.improvements}
                    </p>
                  </div>
                )}

                {item.bug_report && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-rose-500/10 border border-rose-400/25 text-[11px] text-rose-200 flex items-start gap-1.5">
                    <Bug className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{item.bug_report}</span>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
