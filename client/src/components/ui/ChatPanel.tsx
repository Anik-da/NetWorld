import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, Send, Smile, Users, X } from 'lucide-react';
import { ref, push, set, onValue, off } from 'firebase/database';
import { rtdb } from '@/lib/firebase';
import { useStore } from '@/lib/store';
import type { WorldManager } from '@/world/WorldManager';

interface ChatPanelProps {
  wm: WorldManager | null;
  dmTarget: { id: string; display_name: string } | null;
  onClearDm: () => void;
  onClose: () => void;
}

const QUICK_EMOJIS = ['😀', '❤️', '😂', '👍', '🔥', '🎉', '👏', '🙌', '🤩', '😎'];
const SENDER_COLORS = ['#53bdeb', '#d6a564', '#e57a77', '#7dd3a2', '#c39bff', '#f5b041'];

function dmConversationId(a: string, b: string) {
  return `dm:${[a, b].sort().join(':')}`;
}

function colorForName(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return SENDER_COLORS[h % SENDER_COLORS.length];
}

function fmtTime(raw?: string) {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const URL_REGEX = /(https?:\/\/[^\s<>]+|www\.[^\s<>]+)/gi;

function renderMessageWithLinks(body: string) {
  const text = String(body || '');
  const parts = text.split(URL_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^(https?:\/\/|www\.)/i.test(part)) {
      // Trim trailing sentence punctuation so links open cleanly
      const match = part.match(/^(.*?)([.,!?;:)\]]*)$/);
      const cleanUrl = match ? match[1] : part;
      const trailing = match ? match[2] : '';
      const href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
      return (
        <span key={idx}>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#53bdeb] underline underline-offset-2 hover:text-[#8cd7f9] break-all"
          >
            {cleanUrl}
          </a>
          {trailing}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/**
 * WhatsApp-style messaging drawer:
 * - Deep teal dark wallpaper, #202c33 header & composer, #005c4b outgoing bubbles with double ticks (✓✓)
 * - Live Cloud Firestore sync when signed in via Firebase (works publicly on networld-virtual.web.app!)
 * - Full Node/Socket.IO sync on localhost backend
 */
export default function ChatPanel({ wm, dmTarget, onClearDm, onClose }: ChatPanelProps) {
  const { user, token, currentRegion, chatMessages, setChatMessages, clearUnreadChat } = useStore();
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [view, setView] = useState<'thread' | 'list'>('thread');
  const [fbMessages, setFbMessages] = useState<any[]>([]);
  const [fbError, setFbError] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  const isFirebase = Boolean(token?.startsWith('fb:'));
  const activeConvId =
    dmTarget && user ? dmConversationId(user.id, dmTarget.id) : currentRegion?.id || 'region-plaza-1';

  useEffect(() => {
    clearUnreadChat();
    if (isFirebase) {
      setFbError('');
      const chatRef = ref(rtdb, `chat/${activeConvId}`);
      onValue(
        chatRef,
        (snap) => {
          const val = snap.val() || {};
          const rows = Object.keys(val)
            .map((k) => ({ id: k, ...val[k] }))
            .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
            .slice(-100);
          setFbMessages(rows);
        },
        () => setFbError('Could not connect to live chat right now.')
      );
      return () => off(chatRef);
    }

    fetch(`/api/messages/${encodeURIComponent(activeConvId)}`, { credentials: 'include' })
      .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : {}) as Promise<{ messages?: any[] }>)
      .then((d) => {
        if (Array.isArray(d.messages)) setChatMessages(d.messages);
      })
      .catch(() => {});
  }, [activeConvId, isFirebase]);

  const visibleMessages = isFirebase
    ? fbMessages
    : chatMessages.filter((m) => m.conversation_id === activeConvId);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setShowEmoji(false);

    if (isFirebase && user) {
      const msgRef = push(ref(rtdb, `chat/${activeConvId}`));
      set(msgRef, {
        id: msgRef.key || `m-${Date.now()}`,
        conversation_id: activeConvId,
        sender_id: user.id,
        sender_name: user.display_name || 'Guest',
        body: text,
        created_at: new Date().toISOString(),
        type: dmTarget ? 'dm' : 'group',
      }).catch(() => setFbError('Failed to send message.'));
      return;
    }

    if (!wm) return;
    wm.getRegionClient().sendChatMessage({
      conversationId: activeConvId,
      body: text,
      type: dmTarget ? 'dm' : 'group',
      recipientId: dmTarget?.id,
    });
  }

  const chatTitle = dmTarget ? dmTarget.display_name : `${currentRegion?.name || 'The Solarium'} Group`;
  const lastMsg = visibleMessages[visibleMessages.length - 1];

  return (
    <div className="fixed left-2 right-2 top-[96px] bottom-[78px] sm:left-auto sm:right-5 sm:top-20 sm:bottom-24 z-30 sm:w-[340px] rounded-2xl border border-[#2a3942] bg-[#0b141a] shadow-[0_20px_70px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden pointer-events-auto">
      {/* WhatsApp-style Header */}
      <div className="flex items-center gap-2.5 px-3 py-2.5 bg-[#202c33] border-b border-[#2a3942]">
        {view === 'thread' ? (
          <button
            onClick={() => (dmTarget ? onClearDm() : setView('list'))}
            title="Chats"
            className="p-1.5 rounded-full text-[#aebac1] hover:text-white hover:bg-white/10 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : null}
        <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#00a884] to-[#005c4b] flex items-center justify-center text-white font-bold text-sm shrink-0">
          {dmTarget ? (
            dmTarget.display_name[0]?.toUpperCase()
          ) : (
            <Users className="w-4 h-4" />
          )}
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#25d366] ring-2 ring-[#202c33]" />
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="text-[13px] font-semibold text-[#e9edef] truncate">
            {view === 'list' ? 'Chats' : chatTitle}
          </div>
          <div className="text-[10.5px] text-[#8696a0] truncate">
            {view === 'list'
              ? 'Tap a conversation'
              : dmTarget
              ? 'online · end-to-end district chat'
              : 'group chat · everyone in this island'}
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-full text-[#aebac1] hover:text-white hover:bg-white/10 transition">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Chat List View */}
      {view === 'list' ? (
        <div className="flex-1 overflow-y-auto bg-[#111b21]">
          <button
            onClick={() => setView('thread')}
            className="w-full flex items-center gap-3 px-3.5 py-3 hover:bg-[#202c33] border-b border-[#202c33]/70 text-left transition"
          >
            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#00a884] to-[#005c4b] flex items-center justify-center text-white shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#e9edef] truncate">{chatTitle}</span>
                <span className="text-[10px] text-[#8696a0] shrink-0">{fmtTime(lastMsg?.created_at)}</span>
              </div>
              <div className="text-[11.5px] text-[#8696a0] truncate mt-0.5">
                {lastMsg ? `${lastMsg.sender_name || 'Guest'}: ${lastMsg.body}` : 'No messages yet — say hi!'}
              </div>
            </div>
          </button>
        </div>
      ) : (
        <>
          {/* WhatsApp-style Subtle Wallpaper Message Canvas */}
          <div
            className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5"
            style={{
              backgroundColor: '#0b141a',
              backgroundImage:
                'radial-gradient(rgba(134, 150, 160, 0.08) 1px, transparent 1px), radial-gradient(rgba(0, 168, 132, 0.05) 1px, transparent 1px)',
              backgroundSize: '20px 20px',
              backgroundPosition: '0 0, 10px 10px',
            }}
          >
            {/* Date separator pill */}
            <div className="flex justify-center mb-2">
              <span className="px-3 py-1 rounded-lg bg-[#182229] text-[10px] font-medium text-[#8696a0] shadow">
                TODAY
              </span>
            </div>

            {fbError && (
              <div className="text-[10.5px] text-amber-200/90 bg-amber-500/15 border border-amber-400/25 rounded-lg px-2.5 py-1.5 text-center mb-2">
                {fbError}
              </div>
            )}

            {visibleMessages.length === 0 ? (
              <div className="flex justify-center pt-10">
                <span className="px-3.5 py-2 rounded-xl bg-[#182229] text-[11px] text-[#8696a0] text-center max-w-[85%] shadow">
                  Say hello to everyone on {currentRegion?.name || 'this island'}!
                </span>
              </div>
            ) : (
              visibleMessages.map((m, idx) => {
                const mine = m.sender_id === user?.id;
                const prevSame = idx > 0 && visibleMessages[idx - 1].sender_id === m.sender_id;
                const senderName = m.sender_name || 'Guest';
                return (
                  <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'} ${prevSame ? 'mt-0.5' : 'mt-2'}`}>
                    <div
                      className={`relative max-w-[82%] px-2.5 pt-1.5 pb-1 shadow-sm text-[12.5px] leading-[1.38] break-words ${
                        mine
                          ? 'bg-[#005c4b] text-[#e9edef] rounded-lg rounded-tr-none'
                          : 'bg-[#202c33] text-[#e9edef] rounded-lg rounded-tl-none'
                      }`}
                    >
                      {!mine && !prevSame && !dmTarget && (
                        <div className="text-[11px] font-semibold mb-0.5" style={{ color: colorForName(senderName) }}>
                          {senderName}
                        </div>
                      )}
                      <div className="flex items-end gap-2">
                        <span className="flex-1 whitespace-pre-wrap">{renderMessageWithLinks(m.body)}</span>
                        <span className="flex items-center gap-0.5 text-[9.5px] text-[#b4c4cb]/80 shrink-0 translate-y-[2px]">
                          {fmtTime(m.created_at) || 'now'}
                          {mine && <CheckCheck className="w-3 h-3 text-[#53bdeb]" />}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Emoji Strip */}
          {showEmoji && (
            <div className="px-2.5 py-2 bg-[#182229] border-t border-[#2a3942] flex items-center justify-between gap-1">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setDraft((d) => d + em)}
                  className="text-base hover:scale-125 transition"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {/* WhatsApp-style Bottom Composer Bar */}
          <form onSubmit={send} className="px-2 py-2 bg-[#202c33] flex items-center gap-2">
            <div className="flex-1 flex items-center gap-1.5 bg-[#2a3942] rounded-full px-3 h-10">
              <button
                type="button"
                onClick={() => setShowEmoji((v) => !v)}
                className={`p-1 rounded-full transition ${showEmoji ? 'text-[#00a884]' : 'text-[#8696a0] hover:text-white'}`}
                title="Emojis"
              >
                <Smile className="w-4 h-4" />
              </button>
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type a message"
                className="flex-1 bg-transparent text-[13px] text-[#e9edef] placeholder-[#8696a0] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={!draft.trim()}
              className="h-10 w-10 rounded-full bg-[#00a884] hover:bg-[#06cf9c] disabled:opacity-45 text-[#111b21] flex items-center justify-center shadow transition shrink-0"
              title="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );
}
