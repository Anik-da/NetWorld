import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCheck, Send, Smile, Users, X } from 'lucide-react';
import { ref, push, set, remove, onDisconnect, onValue } from 'firebase/database';
import { rtdb } from '@/lib/firebase';
import { useStore } from '@/lib/store';
import type { WorldManager } from '@/world/WorldManager';

interface ChatPanelProps {
  wm: WorldManager | null;
  dmTarget: { id: string; display_name: string } | null;
  onSelectDm: (u: { id: string; display_name: string }) => void;
  onClearDm: () => void;
  onActiveConvChange?: (convId: string | null) => void;
  onClose: () => void;
}

interface ConvSummary {
  convId: string;
  isDm: boolean;
  title: string;
  otherUserId?: string;
  lastBody: string;
  lastSenderId?: string;
  lastSenderName?: string;
  lastTime?: string;
  unread: number;
  online?: boolean;
}

const QUICK_EMOJIS = ['😀', '❤️', '😂', '👍', '🔥', '🎉', '👏', '🙌', '🤩', '😎'];
const SENDER_COLORS = ['#53bdeb', '#d6a564', '#e57a77', '#7dd3a2', '#c39bff', '#f5b041'];
const AVATAR_BG = [
  'from-[#0ea5e9] to-[#0369a1]',
  'from-[#f59e0b] to-[#b45309]',
  'from-[#ec4899] to-[#be185d]',
  'from-[#8b5cf6] to-[#6d28d9]',
  'from-[#14b8a6] to-[#0f766e]',
  'from-[#ef4444] to-[#b91c1c]',
];

function dmConversationId(a: string, b: string) {
  return `dm:${[a, b].sort().join(':')}`;
}

function hashStr(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function colorForName(name: string) {
  return SENDER_COLORS[hashStr(name) % SENDER_COLORS.length];
}

function avatarGradientForName(name: string) {
  return AVATAR_BG[hashStr(name) % AVATAR_BG.length];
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
 * - Shows a real Chats list with ALL personal DMs + Group Chat, sender previews, timestamps & green unread badges!
 * - Clicking a person in PeoplePanel jumps directly into their personal thread; opening the Chat icon with unread DMs opens the Chats list so you immediately see who texted you!
 * - Live Firebase RTDB sync on networld-virtual.web.app + Socket.IO fallback on localhost backend.
 */
export default function ChatPanel({
  wm,
  dmTarget,
  onSelectDm,
  onClearDm,
  onActiveConvChange,
  onClose,
}: ChatPanelProps) {
  const { user, token, currentRegion, chatMessages, setChatMessages, unreadByConv, markConvRead } = useStore();
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);

  // If opened from PeoplePanel with a specific dmTarget -> jump straight to their thread.
  // If opened from the dock Chat icon and there are unread DMs -> open the WhatsApp Chats list immediately so you see who texted!
  const [view, setView] = useState<'thread' | 'list'>(() => {
    if (dmTarget) return 'thread';
    const hasUnreadDm = Object.keys(useStore.getState().unreadByConv || {}).some(
      (k) => k.startsWith('dm:') && (useStore.getState().unreadByConv[k] || 0) > 0
    );
    return hasUnreadDm ? 'list' : 'thread';
  });
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [fbRoot, setFbRoot] = useState<Record<string, Record<string, any>>>({});
  const [fbUserDms, setFbUserDms] = useState<Record<string, any>>({});
  const [fbMessages, setFbMessages] = useState<any[]>([]);
  const [fbError, setFbError] = useState('');
  const [typingUsers, setTypingUsers] = useState<Array<{ uid: string; name: string }>>([]);
  const rawTypingRef = useRef<Record<string, { name?: string; ts?: number }>>({});
  const lastTypingSentRef = useRef(0);
  const typingClearTimerRef = useRef<number | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const isFirebase = Boolean(token?.startsWith('fb:'));
  const defaultGroupId = 'region-plaza-1';
  const currentIslandGroupId = currentRegion?.id || defaultGroupId;
  const activeGroupId =
    selectedGroupId ||
    (fbRoot[currentIslandGroupId] && Object.keys(fbRoot[currentIslandGroupId]).length > 0
      ? currentIslandGroupId
      : defaultGroupId);
  const activeConvId = dmTarget && user ? dmConversationId(user.id, dmTarget.id) : activeGroupId;
  const activeTypingPath =
    dmTarget && user
      ? `typing_dms/${[user.id, dmTarget.id].sort().join(':')}`
      : `typing_chat/${activeGroupId}`;

  // Clear local typing state helper
  function clearMyTyping(path = activeTypingPath) {
    if (typingClearTimerRef.current !== null) {
      window.clearTimeout(typingClearTimerRef.current);
      typingClearTimerRef.current = null;
    }
    lastTypingSentRef.current = 0;
    if (isFirebase && user?.id) {
      remove(ref(rtdb, `${path}/${user.id}`)).catch(() => {});
    }
  }

  // Subscribe to live WhatsApp-style typing indicators for the active thread!
  useEffect(() => {
    if (!isFirebase || !user?.id || view !== 'thread') {
      setTypingUsers([]);
      return;
    }
    const flushTyping = () => {
      const val = rawTypingRef.current || {};
      const now = Date.now();
      const active: Array<{ uid: string; name: string }> = [];
      for (const uid of Object.keys(val)) {
        if (uid === user.id) continue;
        const entry = val[uid];
        if (entry && typeof entry.ts === 'number' && now - entry.ts < 5500) {
          active.push({ uid, name: String(entry.name || 'Someone') });
        }
      }
      setTypingUsers(active);
    };
    const tRef = ref(rtdb, activeTypingPath);
    const unsub = onValue(
      tRef,
      (snap) => {
        rawTypingRef.current = snap.val() || {};
        flushTyping();
      },
      () => {
        rawTypingRef.current = {};
        setTypingUsers([]);
      }
    );
    const prune = window.setInterval(flushTyping, 1500);
    return () => {
      unsub();
      window.clearInterval(prune);
      rawTypingRef.current = {};
      clearMyTyping(activeTypingPath);
    };
  }, [isFirebase, user?.id, view, activeTypingPath]);

  function handleDraftChange(next: string) {
    setDraft(next);
    if (!isFirebase || !user?.id || view !== 'thread') return;
    if (!next.trim()) {
      clearMyTyping();
      return;
    }
    const now = Date.now();
    if (now - lastTypingSentRef.current > 1600) {
      lastTypingSentRef.current = now;
      const myTRef = ref(rtdb, `${activeTypingPath}/${user.id}`);
      set(myTRef, { name: user.display_name || 'Guest', ts: now }).catch(() => {});
      onDisconnect(myTRef).remove().catch(() => {});
    }
    if (typingClearTimerRef.current !== null) window.clearTimeout(typingClearTimerRef.current);
    typingClearTimerRef.current = window.setTimeout(() => {
      clearMyTyping();
    }, 3200);
  }

  // Whenever user picks a specific DM target (from PeoplePanel or Chats list), switch cleanly into thread view
  useEffect(() => {
    if (dmTarget) setView('thread');
  }, [dmTarget?.id]);

  // Tell World.tsx which exact conversation is currently visible on screen (so unread counts never get wiped blindly!)
  useEffect(() => {
    onActiveConvChange?.(view === 'thread' ? activeConvId : null);
    if (view === 'thread') markConvRead(activeConvId);
    return () => onActiveConvChange?.(null);
  }, [view, activeConvId]);

  // Subscribe to group chats (/chat) & STRICTLY this user's own DM index (/user_dms/${user.id})!
  useEffect(() => {
    if (!isFirebase || !user?.id) return;
    const rootRef = ref(rtdb, 'chat');
    const unsubGroups = onValue(
      rootRef,
      (snap) => setFbRoot(snap.val() || {}),
      () => {}
    );
    const myDmsRef = ref(rtdb, `user_dms/${user.id}`);
    const unsubDms = onValue(
      myDmsRef,
      (snap) => setFbUserDms(snap.val() || {}),
      () => {}
    );
    return () => {
      unsubGroups();
      unsubDms();
    };
  }, [isFirebase, user?.id]);

  // Subscribe to messages for the currently open thread:
  // - Personal DMs live strictly at /dms/<sortedA:B> (private Firebase RTDB rule!)
  // - Group chats live at /chat/<regionId>
  useEffect(() => {
    if (isFirebase) {
      setFbError('');
      const path =
        dmTarget && user
          ? `dms/${[user.id, dmTarget.id].sort().join(':')}`
          : `chat/${activeGroupId}`;
      const chatRef = ref(rtdb, path);
      const unsub = onValue(
        chatRef,
        (snap) => {
          const val = snap.val() || {};
          const rows = Object.keys(val)
            .map((k) => ({ id: k, ...val[k] }))
            .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
            .slice(-500);
          setFbMessages(rows);
        },
        () => setFbError('Could not connect to live chat right now.')
      );
      return () => unsub();
    }

    fetch(`/api/messages/${encodeURIComponent(activeConvId)}`, { credentials: 'include' })
      .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : {}) as Promise<{ messages?: any[] }>)
      .then((d) => {
        if (Array.isArray(d.messages)) setChatMessages(d.messages);
      })
      .catch(() => {});
  }, [activeConvId, isFirebase]);

  // Mark currently open thread read whenever new messages arrive inside it
  const visibleMessages = isFirebase
    ? fbMessages
    : chatMessages.filter((m) => m.conversation_id === activeConvId);

  useEffect(() => {
    if (view === 'thread' && unreadByConv[activeConvId]) {
      markConvRead(activeConvId);
    }
  }, [visibleMessages.length, view, activeConvId, unreadByConv]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, typingUsers.length, view]);

  // Build WhatsApp-style sorted conversation list: all personal DMs + current Group Chat
  const conversations = useMemo<ConvSummary[]>(() => {
    const list: ConvSummary[] = [];
    const onlineOthers = wm?.getState().others || [];
    const onlineById = new Map<string, string>();
    for (const o of onlineOthers) {
      if (o.userId) onlineById.set(o.userId, o.display_name || 'Explorer');
    }

    if (isFirebase && user?.id) {
      const seenConvs = new Set<string>();
      // Personal DMs strictly from /user_dms/${user.id} (nobody else can see these!)
      for (const otherId of Object.keys(fbUserDms)) {
        const meta = fbUserDms[otherId];
        if (!meta?.pairKey) continue;
        const convId = `dm:${meta.pairKey}`;
        seenConvs.add(convId);
        list.push({
          convId,
          isDm: true,
          title: onlineById.get(otherId) || String(meta.otherName || 'Direct Message'),
          otherUserId: otherId,
          lastBody: meta.lastBody ? String(meta.lastBody) : '',
          lastSenderId: meta.lastSenderId,
          lastSenderName: meta.lastSenderName,
          lastTime: meta.lastTime ? new Date(meta.lastTime).toISOString() : undefined,
          unread: unreadByConv[convId] || 0,
          online: onlineById.has(otherId),
        });
      }

      // Always include Main Group ('region-plaza-1') AND any other group chat that has messages!
      const groupIds = new Set<string>([defaultGroupId, currentIslandGroupId]);
      for (const convId of Object.keys(fbRoot)) {
        if (!convId.startsWith('dm:') && fbRoot[convId]) groupIds.add(convId);
      }
      for (const gid of groupIds) {
        const gObj = fbRoot[gid] || {};
        const gMsgs = Object.keys(gObj)
          .map((k) => gObj[k])
          .filter(Boolean)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        if (gMsgs.length === 0 && gid !== defaultGroupId && !unreadByConv[gid]) continue;
        const lastG = gMsgs[gMsgs.length - 1];
        const prettyTitle =
          gid === 'region-plaza-1'
            ? 'Welcome Plaza · Main Group'
            : gid === currentRegion?.id
            ? `${currentRegion?.name || 'Island'} Group`
            : gid
                .replace(/^region-/, '')
                .replace(/-\d+$/, '')
                .replace(/^\w/, (ch) => ch.toUpperCase()) + ' Group';
        seenConvs.add(gid);
        list.push({
          convId: gid,
          isDm: false,
          title: prettyTitle,
          lastBody: lastG ? String(lastG.body || '') : '',
          lastSenderId: lastG?.sender_id,
          lastSenderName: lastG?.sender_name,
          lastTime: lastG?.created_at ? new Date(lastG.created_at).toISOString() : undefined,
          unread: unreadByConv[gid] || 0,
        });
      }

      // Also include any unread convs not in the list yet
      for (const convId of Object.keys(unreadByConv)) {
        if (seenConvs.has(convId) || convId.startsWith('dm:')) continue;
        if (!unreadByConv[convId]) continue;
        const oObj = fbRoot[convId] || {};
        const oMsgs = Object.keys(oObj)
          .map((k) => oObj[k])
          .filter(Boolean)
          .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        const lastO = oMsgs[oMsgs.length - 1];
        list.push({
          convId,
          isDm: false,
          title: 'Island Group',
          lastBody: lastO ? String(lastO.body || '') : '',
          lastSenderId: lastO?.sender_id,
          lastSenderName: lastO?.sender_name,
          lastTime: lastO?.created_at ? new Date(lastO.created_at).toISOString() : undefined,
          unread: unreadByConv[convId] || 0,
        });
      }
    } else {
      const grpMsgs = chatMessages.filter((m) => m.conversation_id === activeGroupId);
      const lastGrp = grpMsgs[grpMsgs.length - 1];
      list.push({
        convId: activeGroupId,
        isDm: false,
        title: `${currentRegion?.name || 'The Solarium'} Group`,
        lastBody: lastGrp ? String(lastGrp.body || '') : '',
        lastSenderId: lastGrp?.sender_id,
        lastSenderName: lastGrp?.sender_name,
        lastTime: lastGrp?.created_at ? new Date(lastGrp.created_at).toISOString() : undefined,
        unread: unreadByConv[activeGroupId] || 0,
      });
    }

    // Sort like WhatsApp: most recent message on top, unread DMs stand out cleanly!
    list.sort((a, b) => {
      const ta = a.lastTime ? Date.parse(a.lastTime) || 0 : 0;
      const tb = b.lastTime ? Date.parse(b.lastTime) || 0 : 0;
      return tb - ta;
    });
    return list;
  }, [fbRoot, fbUserDms, chatMessages, activeGroupId, currentIslandGroupId, currentRegion?.id, currentRegion?.name, user?.id, isFirebase, unreadByConv, wm]);

  const otherUnreadCount = useMemo(() => {
    let total = 0;
    for (const [cid, count] of Object.entries(unreadByConv)) {
      if (cid !== activeConvId) total += count;
    }
    return total;
  }, [unreadByConv, activeConvId]);

  const totalListUnread = useMemo(
    () => Object.values(unreadByConv).reduce((a, b) => a + b, 0),
    [unreadByConv]
  );

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setShowEmoji(false);
    clearMyTyping();

    if (isFirebase && user) {
      const createdAt = new Date().toISOString();
      if (dmTarget) {
        const pairKey = [user.id, dmTarget.id].sort().join(':');
        const msgRef = push(ref(rtdb, `dms/${pairKey}`));
        const msgPayload = {
          id: msgRef.key || `m-${Date.now()}`,
          conversation_id: `dm:${pairKey}`,
          sender_id: user.id,
          sender_name: user.display_name || 'Guest',
          recipient_id: dmTarget.id,
          recipient_name: dmTarget.display_name,
          body: text,
          created_at: createdAt,
          type: 'dm',
        };
        const metaBase = {
          pairKey,
          lastBody: text,
          lastSenderId: user.id,
          lastSenderName: user.display_name || 'Guest',
          lastTime: createdAt,
        };
        const metaA = { ...metaBase, otherId: dmTarget.id, otherName: dmTarget.display_name };
        const metaB = { ...metaBase, otherId: user.id, otherName: user.display_name || 'Guest' };
        set(msgRef, msgPayload)
          .then(() =>
            Promise.all([
              set(ref(rtdb, `user_dms/${user.id}/${dmTarget.id}`), metaA),
              set(ref(rtdb, `user_dms/${dmTarget.id}/${user.id}`), metaB),
            ])
          )
          .catch((err: any) => {
            const code = String(err?.code || err?.message || '');
            console.warn('[Chat DM send failed]', code, err);
            setFbError(
              code.includes('PERMISSION_DENIED') || code.includes('permission')
                ? 'Please refresh the page once to re-sync private chat.'
                : `Failed to send message${code ? ` (${code})` : '.'}`
            );
          });
        return;
      }

      const msgRef = push(ref(rtdb, `chat/${activeGroupId}`));
      set(msgRef, {
        id: msgRef.key || `m-${Date.now()}`,
        conversation_id: activeGroupId,
        sender_id: user.id,
        sender_name: user.display_name || 'Guest',
        body: text,
        created_at: createdAt,
        type: 'group',
      }).catch((err: any) => {
        const code = String(err?.code || err?.message || '');
        console.warn('[Chat group send failed]', code, err);
        setFbError(
          code.includes('PERMISSION_DENIED') || code.includes('permission')
            ? 'Please refresh the page once to re-sync chat.'
            : `Failed to send message${code ? ` (${code})` : '.'}`
        );
      });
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

  const chatTitle = dmTarget
    ? dmTarget.display_name
    : activeGroupId === 'region-plaza-1'
    ? 'Welcome Plaza · Main Group'
    : activeGroupId === currentRegion?.id
    ? `${currentRegion?.name || 'The Solarium'} Group`
    : activeGroupId
        .replace(/^region-/, '')
        .replace(/-\d+$/, '')
        .replace(/^\w/, (ch) => ch.toUpperCase()) + ' Group';
  const dmCount = conversations.filter((c) => c.isDm).length;

  function openConversation(c: ConvSummary) {
    if (c.isDm && c.otherUserId) {
      onSelectDm({ id: c.otherUserId, display_name: c.title });
      setView('thread');
    } else {
      setSelectedGroupId(c.convId);
      onClearDm();
      setView('thread');
    }
    markConvRead(c.convId);
  }

  const typingLabel =
    typingUsers.length === 0
      ? null
      : dmTarget
      ? 'typing…'
      : typingUsers.length === 1
      ? `${typingUsers[0].name} is typing…`
      : `${typingUsers.length} people typing…`;

  return (
    <div className="fixed left-2 right-2 top-[96px] bottom-[78px] sm:left-auto sm:right-5 sm:top-20 sm:bottom-24 z-30 sm:w-[340px] rounded-2xl border border-[#2a3942] bg-[#0b141a] shadow-[0_20px_70px_rgba(0,0,0,0.65)] flex flex-col overflow-hidden pointer-events-auto">
      <style>{`
        @keyframes nwWaTypingBounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.45; }
          30% { transform: translateY(-4px); opacity: 1; }
        }
        .nw-wa-dot-1 { animation: nwWaTypingBounce 1.25s infinite ease-in-out 0ms; }
        .nw-wa-dot-2 { animation: nwWaTypingBounce 1.25s infinite ease-in-out 180ms; }
        .nw-wa-dot-3 { animation: nwWaTypingBounce 1.25s infinite ease-in-out 360ms; }
      `}</style>
      {/* WhatsApp-style Header */}
      <div className="flex items-center gap-2.5 px-3 py-2.5 bg-[#202c33] border-b border-[#2a3942]">
        {view === 'thread' && (
          <button
            onClick={() => setView('list')}
            title="All chats"
            className="relative p-1.5 rounded-full text-[#aebac1] hover:text-white hover:bg-white/10 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            {otherUnreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[#25d366] text-[#111b21] text-[9.5px] font-bold flex items-center justify-center shadow">
                {otherUnreadCount > 99 ? '99+' : otherUnreadCount}
              </span>
            )}
          </button>
        )}
        <div
          className={`relative w-9 h-9 rounded-full bg-gradient-to-br ${
            view === 'list' || !dmTarget
              ? 'from-[#00a884] to-[#005c4b]'
              : avatarGradientForName(dmTarget.display_name)
          } flex items-center justify-center text-white font-bold text-sm shrink-0`}
        >
          {view === 'thread' && dmTarget ? (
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
          <div className={`text-[10.5px] truncate ${view === 'thread' && typingLabel ? 'text-[#25d366] font-medium' : 'text-[#8696a0]'}`}>
            {view === 'list'
              ? totalListUnread > 0
                ? `${totalListUnread} unread · ${dmCount} personal chat${dmCount === 1 ? '' : 's'}`
                : `${dmCount > 0 ? `${dmCount} personal · ` : ''}group & direct messages`
              : typingLabel
              ? typingLabel
              : dmTarget
              ? 'personal chat'
              : 'group chat · everyone in this island'}
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-full text-[#aebac1] hover:text-white hover:bg-white/10 transition">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* WhatsApp-style Chats List View (ALL Personal DMs + Group Chat!) */}
      {view === 'list' ? (
        <div className="flex-1 overflow-y-auto bg-[#111b21] divide-y divide-[#202c33]/70">
          {conversations.map((c) => {
            const preview = !c.lastBody
              ? c.isDm
                ? 'Start a conversation'
                : 'No messages yet — say hi!'
              : c.lastSenderId === user?.id
              ? `You: ${c.lastBody}`
              : c.isDm
              ? c.lastBody
              : `${c.lastSenderName || 'Guest'}: ${c.lastBody}`;
            return (
              <button
                key={c.convId}
                type="button"
                onClick={() => openConversation(c)}
                className="w-full flex items-center gap-3 px-3.5 py-3 hover:bg-[#202c33] text-left transition"
              >
                <div
                  className={`relative w-11 h-11 rounded-full bg-gradient-to-br ${
                    c.isDm ? avatarGradientForName(c.title) : 'from-[#00a884] to-[#005c4b]'
                  } flex items-center justify-center text-white font-bold text-sm shrink-0`}
                >
                  {c.isDm ? c.title[0]?.toUpperCase() || '?' : <Users className="w-5 h-5" />}
                  {c.isDm && c.online && (
                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#25d366] ring-2 ring-[#111b21]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#e9edef] truncate flex items-center gap-1.5">
                      <span className="truncate">{c.title}</span>
                      {c.isDm && (
                        <span className="px-1.5 py-px rounded bg-[#2a3942] text-[9px] font-medium text-[#aebac1] shrink-0">
                          DM
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[10px] shrink-0 ${
                        c.unread > 0 ? 'text-[#25d366] font-semibold' : 'text-[#8696a0]'
                      }`}
                    >
                      {fmtTime(c.lastTime)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span
                      className={`text-[11.5px] truncate flex items-center gap-1 ${
                        c.unread > 0 ? 'text-[#e9edef] font-medium' : 'text-[#8696a0]'
                      }`}
                    >
                      {c.lastSenderId === user?.id && (
                        <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb] shrink-0" />
                      )}
                      <span className="truncate">{preview}</span>
                    </span>
                    {c.unread > 0 && (
                      <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#25d366] text-[#111b21] text-[10.5px] font-bold flex items-center justify-center shrink-0 shadow">
                        {c.unread > 99 ? '99+' : c.unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
          {dmCount === 0 && (
            <div className="px-4 py-5 text-center text-[11px] text-[#8696a0]">
              To start a personal chat, open <span className="text-[#e9edef] font-medium">People</span> and tap the message icon next to anyone.
            </div>
          )}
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
                  {dmTarget
                    ? `Send a personal message to ${dmTarget.display_name}!`
                    : `Say hello to everyone on ${currentRegion?.name || 'this island'}!`}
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
            {typingUsers.length > 0 && (
              <div className="flex justify-start mt-2">
                <div className="bg-[#202c33] text-[#e9edef] rounded-2xl rounded-tl-none px-3.5 py-2.5 shadow-sm flex items-center gap-2">
                  {!dmTarget && (
                    <span
                      className="text-[10.5px] font-semibold"
                      style={{ color: colorForName(typingUsers[0].name) }}
                    >
                      {typingUsers[0].name}
                    </span>
                  )}
                  <span className="flex items-center gap-1" aria-label="typing">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#aebac1] nw-wa-dot-1" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#aebac1] nw-wa-dot-2" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#aebac1] nw-wa-dot-3" />
                  </span>
                </div>
              </div>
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
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder={dmTarget ? `Message ${dmTarget.display_name}` : 'Type a message'}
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
