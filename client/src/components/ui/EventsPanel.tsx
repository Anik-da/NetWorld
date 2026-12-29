import { useEffect, useState } from 'react';
import { Calendar, Radio, ThumbsUp, X, Send, Mic, MicOff } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';

interface EventsPanelProps {
  onTravelToConference: () => void;
  onClose: () => void;
}

export default function EventsPanel({ onTravelToConference, onClose }: EventsPanelProps) {
  const { user, activeEvent, setActiveEvent } = useStore();
  const [events, setEvents] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [slideTitle, setSlideTitle] = useState('');
  const [slideBody, setSlideBody] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [qText, setQText] = useState('');
  const { add: toast } = useToast();

  function refresh() {
    fetch('/api/events', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.events)) {
          setEvents(d.events);
          const live = d.events.find((e: any) => e.is_live);
          if (live) setActiveEvent(live);
        }
      })
      .catch(() => {});
  }

  useEffect(() => {
    refresh();
  }, []);

  useEffect(() => {
    if (!selected) return;
    fetch(`/api/events/${selected.id}/questions`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => Array.isArray(d.questions) && setQuestions(d.questions))
      .catch(() => {});
  }, [selected?.id]);

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch('/api/events', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description: desc,
        room_id: 'region-conference-1',
        start_time: Date.now(),
        slide_title: title,
        slide_body: desc,
      }),
    });
    if (res.ok) {
      setTitle(''); setDesc(''); setShowCreate(false);
      refresh();
      toast({ title: 'Event created', variant: 'success' });
    }
  }

  async function updateLive(ev: any, patch: any) {
    const res = await fetch(`/api/events/${ev.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok) {
      setActiveEvent(data.event);
      setSelected(data.event);
      refresh();
      toast({ title: 'Stage updated live', variant: 'success' });
    }
  }

  async function join(ev: any) {
    await fetch(`/api/events/${ev.id}/join`, { method: 'POST', credentials: 'include' });
    setSelected(ev);
    setSlideTitle(ev.slide_title || ev.title);
    setSlideBody(ev.slide_body || ev.description || '');
    onTravelToConference();
  }

  async function askQuestion(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !qText.trim()) return;
    const res = await fetch(`/api/events/${selected.id}/questions`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: qText }),
    });
    const data = await res.json();
    if (res.ok) {
      setQuestions((prev) => [...prev, data.question]);
      setQText('');
    }
  }

  async function upvote(qId: string) {
    if (!selected) return;
    await fetch(`/api/events/${selected.id}/questions/${qId}/upvote`, { method: 'POST', credentials: 'include' });
    setQuestions((prev) => prev.map((q) => (q.id === qId ? { ...q, upvotes: q.upvotes + 1 } : q)));
  }

  return (
    <div className="fixed left-2 right-2 top-[96px] bottom-[78px] sm:left-auto sm:right-5 sm:top-20 sm:bottom-24 z-30 sm:w-80 rounded-2xl border border-white/15 bg-slate-950/90 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-sky-300" />
          <span className="text-sm font-semibold text-white">Events & Stage</span>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
      </div>

      {!selected ? (
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="w-full py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-100 text-xs font-medium"
          >
            {showCreate ? 'Cancel' : '+ Host new event'}
          </button>

          {showCreate && (
            <form onSubmit={createEvent} className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-2">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Event title"
                required
                className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none"
              />
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Description / opening slide text"
                rows={2}
                className="w-full p-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white focus:outline-none resize-none"
              />
              <button type="submit" className="w-full py-1.5 rounded-lg bg-sky-500 text-white text-xs font-medium">
                Create event
              </button>
            </form>
          )}

          {events.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-8">No events scheduled yet. Host one to present on the 3D Conference Stage!</p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="p-3 rounded-xl border border-white/10 bg-white/5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-semibold text-white">{ev.title}</div>
                  {ev.is_live ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 flex items-center gap-1 shrink-0">
                      <Radio className="w-2.5 h-2.5" /> LIVE
                    </span>
                  ) : null}
                </div>
                {ev.description && <p className="text-[11px] text-slate-400 line-clamp-2">{ev.description}</p>}
                <div className="text-[10px] text-slate-500">Host: {ev.host_name} · {ev.participant_count || 0} joined</div>
                <button
                  onClick={() => join(ev)}
                  className="mt-1 w-full py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-medium"
                >
                  Enter stage & Q&A
                </button>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <button onClick={() => setSelected(null)} className="text-[11px] text-sky-400 hover:underline">← All events</button>
          <div>
            <div className="text-sm font-semibold text-white">{selected.title}</div>
            <div className="text-[11px] text-slate-400">Host: {selected.host_name || 'You'}</div>
          </div>

          {selected.host_id === user?.id && (
            <div className="p-3 rounded-xl border border-sky-400/25 bg-sky-500/10 space-y-2">
              <div className="text-[11px] font-semibold text-sky-200">Host Stage Controls</div>
              <input
                value={slideTitle}
                onChange={(e) => setSlideTitle(e.target.value)}
                placeholder="3D Stage slide title"
                className="w-full h-8 px-2.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-white"
              />
              <textarea
                value={slideBody}
                onChange={(e) => setSlideBody(e.target.value)}
                placeholder="Slide bullet / message"
                rows={2}
                className="w-full p-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white resize-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => updateLive(selected, { is_live: !selected.is_live, slide_title: slideTitle, slide_body: slideBody })}
                  className={`py-1.5 rounded-lg text-[11px] font-medium ${selected.is_live ? 'bg-red-500/80 text-white' : 'bg-emerald-500 text-white'}`}
                >
                  {selected.is_live ? 'End Live' : 'Go Live'}
                </button>
                <button
                  onClick={() => updateLive(selected, { slide_title: slideTitle, slide_body: slideBody })}
                  className="py-1.5 rounded-lg bg-sky-500 text-white text-[11px] font-medium"
                >
                  Push Slide
                </button>
              </div>
              <button
                onClick={() => updateLive(selected, { audience_mic_enabled: selected.audience_mic_enabled ? 0 : 1 })}
                className="w-full py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] flex items-center justify-center gap-1"
              >
                {selected.audience_mic_enabled ? <Mic className="w-3 h-3" /> : <MicOff className="w-3 h-3" />}
                Audience mics: {selected.audience_mic_enabled ? 'Allowed' : 'Muted'}
              </button>
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-slate-300">Live Q&A ({questions.length})</div>
            <form onSubmit={askQuestion} className="flex gap-1.5">
              <input
                value={qText}
                onChange={(e) => setQText(e.target.value)}
                placeholder="Ask a question…"
                className="flex-1 h-8 px-2.5 rounded-lg bg-white/8 border border-white/10 text-xs text-white"
              />
              <button type="submit" className="w-8 h-8 rounded-lg bg-sky-500 text-white flex items-center justify-center">
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
            {questions.map((q) => (
              <div key={q.id} className="p-2.5 rounded-lg border border-white/10 bg-white/5 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] text-slate-400">{q.author_name}</div>
                  <div className="text-xs text-white break-words">{q.body}</div>
                </div>
                <button
                  onClick={() => upvote(q.id)}
                  className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[10px] text-sky-200 flex items-center gap-1 shrink-0"
                >
                  <ThumbsUp className="w-2.5 h-2.5" /> {q.upvotes}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
      {activeEvent?.is_live ? (
        <div className="px-3 py-2 border-t border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-200 truncate">
          ● Live on Conference Stage: {activeEvent.title}
        </div>
      ) : null}
    </div>
  );
}
