import { useState } from 'react';
import { Disc3, Music, Plus, SkipForward, Trash2, X } from 'lucide-react';
import { requestYouTubeSong, removeQueuedSong, advanceDJQueue, type DJState } from '@/lib/djQueue';
import { isFounderEmail } from '@/lib/characters';

interface DJQueueModalProps {
  djState: DJState;
  user: { id: string; display_name: string; email?: string | null };
  onClose: () => void;
  onSuccess?: (msg: string) => void;
}

export default function DJQueueModal({ djState, user, onClose, onSuccess }: DJQueueModalProps) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isFounder = isFounderEmail(user.email);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await requestYouTubeSong(url, user);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setUrl('');
      onSuccess?.(
        res.mode === 'playing'
          ? `Now playing: ${res.title}`
          : `Queued #${res.position}: ${res.title}`
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-lg rounded-3xl border border-fuchsia-400/40 bg-slate-950/92 backdrop-blur-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-white/10 bg-gradient-to-r from-fuchsia-500/15 via-purple-500/10 to-cyan-500/15">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-cyan-400 flex items-center justify-center shadow-lg">
              <Disc3 className="w-5 h-5 text-slate-950 animate-spin" style={{ animationDuration: '4s' }} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white leading-tight">DJ Solaris · Song Queue</h2>
              <p className="text-[11px] text-fuchsia-200/80">
                YouTube links only · Requests play strictly in order when the current song ends!
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Now Playing */}
          <div className="p-4 rounded-2xl border border-cyan-400/35 bg-cyan-500/10 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-400/20 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4 text-cyan-300 animate-pulse" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                {djState.nowPlaying ? '● Now Playing (DJ Queue)' : '● Now Playing (Party Playlist)'}
              </div>
              <div className="text-sm font-semibold text-white truncate mt-0.5">
                {djState.nowPlaying ? djState.nowPlaying.title : 'Solaris Party Arena Playlist'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {djState.nowPlaying
                  ? `Requested by ${djState.nowPlaying.requestedBy}`
                  : 'Request a YouTube song below to jump into the queue!'}
              </div>
            </div>
            {djState.nowPlaying && (isFounder || djState.nowPlaying.requestedById === user.id) && (
              <button
                type="button"
                onClick={() => void advanceDJQueue(djState.nowPlaying!.videoId)}
                title="Skip to next song (or default party music if queue is empty)"
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-cyan-500/25 border border-white/15 text-[11px] font-semibold text-cyan-200 flex items-center gap-1 shrink-0 transition"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Skip
              </button>
            )}
          </div>

          {/* YouTube Request Form */}
          <form onSubmit={handleSubmit} className="space-y-2.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-300 block">
              Paste YouTube Song Link Only
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (error) setError('');
                }}
                placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-fuchsia-400/60"
                required
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 h-10 rounded-xl bg-gradient-to-r from-fuchsia-500 to-cyan-400 hover:brightness-110 text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0 transition disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {submitting ? 'Adding...' : 'Queue'}
              </button>
            </div>
            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/25 rounded-xl px-3 py-2">
                {error}
              </p>
            )}
          </form>

          {/* Up Next FIFO Queue */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Up Next Queue ({djState.queue.length})</span>
              <span>FIFO · Auto-advances</span>
            </div>
            {djState.queue.length === 0 ? (
              <div className="p-4 rounded-2xl border border-white/10 bg-white/5 text-center text-xs text-slate-400">
                Queue is empty — paste a YouTube song link above!
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                {djState.queue.map((item, idx) => {
                  const canRemove = isFounder || item.requestedById === user.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 px-3 py-2.5 rounded-xl border border-white/10 bg-white/5"
                    >
                      <span className="w-6 h-6 rounded-lg bg-fuchsia-500/20 text-fuchsia-200 text-[11px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-white truncate">{item.title}</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          Requested by {item.requestedBy}
                        </div>
                      </div>
                      {canRemove && (
                        <button
                          type="button"
                          onClick={() => void removeQueuedSong(item.id)}
                          title="Remove from queue"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
