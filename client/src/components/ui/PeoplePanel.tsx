import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserPlus, Check, MessageSquare, Compass, X, MapPin, Navigation, Eye, MonitorUp, Megaphone } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import { detectCurrentIsland } from '@/components/3d/chunks/RegionChunk';

interface PeoplePanelProps {
  onClose: () => void;
  onMessageUser: (user: { id: string; display_name: string }) => void;
  onTravelToRegion: (regionId: string) => void;
  onWatchInEagle?: (pos: { x: number; z: number }, name: string) => void;
  isHost?: boolean;
  isFounder?: boolean;
  screenShareAllowedIds?: Record<string, boolean>;
  broadcastUserIds?: Record<string, boolean>;
  onToggleScreenShare?: (userId: string, name: string, allow: boolean) => void;
  onToggleSpeaker?: (userId: string, name: string, allow: boolean) => void;
}

export default function PeoplePanel({
  onClose,
  onMessageUser,
  onTravelToRegion,
  onWatchInEagle,
  isHost = false,
  isFounder = false,
  screenShareAllowedIds = {},
  broadcastUserIds = {},
  onToggleScreenShare,
  onToggleSpeaker,
}: PeoplePanelProps) {
  const { user, remoteUsers } = useStore();
  const [tab, setTab] = useState<'nearby' | 'directory'>('nearby');
  const [query, setQuery] = useState('');
  const [directory, setDirectory] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const { add: toast } = useToast();

  function loadConnections() {
    fetch('/api/connections', { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => Array.isArray(d.connections) && setConnections(d.connections))
      .catch(() => {});
  }

  function loadDirectory(q = '') {
    fetch(`/api/users?q=${encodeURIComponent(q)}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((d) => Array.isArray(d.users) && setDirectory(d.users.filter((u: any) => u.id !== user?.id)))
      .catch(() => {});
  }

  useEffect(() => {
    loadConnections();
    loadDirectory();
  }, [user?.id]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === 'directory') loadDirectory(query);
    }, 180);
    return () => clearTimeout(t);
  }, [query, tab]);

  function getConn(otherId: string) {
    return connections.find((c) => c.user_id === otherId || c.friend_id === otherId);
  }

  async function sendConnect(friendId: string) {
    const res = await fetch('/api/connections', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ friendId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: data.error || 'Request failed', variant: 'destructive' });
      return;
    }
    setConnections((prev) => [...prev, data.connection]);
    toast({ title: 'Connection request sent', variant: 'success' });
  }

  async function respondConn(connId: string, status: 'accepted' | 'declined') {
    const res = await fetch(`/api/connections/${connId}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setConnections((prev) => prev.map((c) => (c.id === connId ? { ...c, status } : c)));
      toast({ title: status === 'accepted' ? 'Connected!' : 'Request declined', variant: 'success' });
    }
  }

  const nearby = remoteUsers.filter((u) => u.userId !== user?.id);

  return (
    <div className="fixed left-2 right-2 top-[96px] bottom-[78px] sm:left-auto sm:right-5 sm:top-20 sm:bottom-24 z-30 sm:w-80 rounded-2xl border border-white/15 bg-slate-950/90 backdrop-blur-xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <span className="text-sm font-semibold text-white">People</span>
        <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-4 h-4" /></button>
      </div>

      <div className="grid grid-cols-2 gap-1 p-2 border-b border-white/10">
        <button
          onClick={() => setTab('nearby')}
          className={`py-1.5 rounded-lg text-xs font-medium transition ${tab === 'nearby' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}`}
        >
          Nearby ({nearby.length})
        </button>
        <button
          onClick={() => setTab('directory')}
          className={`py-1.5 rounded-lg text-xs font-medium transition ${tab === 'directory' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'}`}
        >
          Discover ({directory.length})
        </button>
      </div>

      {tab === 'directory' && (
        <div className="p-2.5 border-b border-white/10">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, role, skills…"
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-white/8 border border-white/10 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-400/50"
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === 'nearby' ? (
          nearby.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-xs text-slate-300 font-medium">No one else in this district yet</p>
              <p className="text-[11px] text-slate-500 mt-1">Switch to Discover to find people across NetWorld or open a second tab to test live multiplayer.</p>
            </div>
          ) : (
            nearby.map((p) => {
              const conn = getConn(p.userId);
              const px = p.position?.x ?? 0;
              const pz = p.position?.z ?? 0;
              const loc = detectCurrentIsland(px, pz);
              return (
                <div key={p.socketId} className="p-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/8 transition">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                      {p.display_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                        {p.display_name}
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.speaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500/70'}`} />
                        {broadcastUserIds[p.userId] && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-[9px] font-bold shrink-0">
                            <Megaphone className="w-2.5 h-2.5" /> Live
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{p.profession || p.headline || 'Explorer'}</div>
                      <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#d4a373]/15 border border-[#d4a373]/30 text-[10px] font-medium text-[#f3d4aa] max-w-full">
                        <MapPin className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{loc.name}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('nw-teleport', { detail: { x: px + 1.6, z: pz + 1.6 } }));
                        toast({ title: `Meeting ${p.display_name}`, description: `Teleported to ${loc.name}`, variant: 'success' });
                        onClose();
                      }}
                      title={`Go meet ${p.display_name} at ${loc.name}`}
                      className="flex-1 py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <Navigation className="w-3 h-3" /> Meet
                    </button>
                    {onWatchInEagle && (
                      <button
                        onClick={() => {
                          onWatchInEagle({ x: px, z: pz }, p.display_name);
                          onClose();
                        }}
                        title={`Spot ${p.display_name} in Eagle View`}
                        className="py-1.5 px-2 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      onClick={() => onMessageUser({ id: p.userId, display_name: p.display_name })}
                      title="Chat"
                      className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                    </button>
                    {!conn && (
                      <button
                        onClick={() => sendConnect(p.userId)}
                        title="Connect"
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {conn?.status === 'accepted' && (
                      <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300" title="Connected"><Check className="w-3.5 h-3.5" /></span>
                    )}
                  </div>
                  {(isHost && onToggleScreenShare || isFounder && onToggleSpeaker) && (
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-1.5">
                      {isHost && onToggleScreenShare && (
                        <button
                          onClick={() => {
                            const currentlyAllowed = Boolean(screenShareAllowedIds[p.userId]);
                            onToggleScreenShare(p.userId, p.display_name, !currentlyAllowed);
                          }}
                          title={
                            screenShareAllowedIds[p.userId]
                              ? `Revoke screen share for ${p.display_name}`
                              : `Allow ${p.display_name} to share screen`
                          }
                          className={`flex-1 py-1.5 px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition ${
                            screenShareAllowedIds[p.userId]
                              ? 'bg-sky-500/30 border-sky-400/60 text-sky-100 hover:bg-sky-500/45'
                              : 'bg-white/8 border-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          <MonitorUp className="w-3 h-3" />
                          <span>{screenShareAllowedIds[p.userId] ? 'Can Share' : 'Share'}</span>
                        </button>
                      )}
                      {isFounder && onToggleSpeaker && (
                        <button
                          onClick={() => {
                            const currentlyOnAir = Boolean(broadcastUserIds[p.userId]);
                            onToggleSpeaker(p.userId, p.display_name, !currentlyOnAir);
                          }}
                          title={
                            broadcastUserIds[p.userId]
                              ? `Revoke global mic (everyone hears) for ${p.display_name}`
                              : `Allow ${p.display_name} to speak so everyone hears them`
                          }
                          className={`flex-1 py-1.5 px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 transition ${
                            broadcastUserIds[p.userId]
                              ? 'bg-amber-400/30 border-amber-400/70 text-amber-100 hover:bg-amber-400/45'
                              : 'bg-white/8 border-white/10 text-slate-300 hover:bg-white/15'
                          }`}
                        >
                          <Megaphone className="w-3 h-3" />
                          <span>{broadcastUserIds[p.userId] ? 'Mic: All Hear' : 'Allow Mic'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )
        ) : (
          directory.map((u) => {
            const conn = getConn(u.id);
            const incomingPending = conn && conn.status === 'pending' && conn.friend_id === user?.id;
            return (
              <div key={u.id} className="p-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/8 transition">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 border border-white/10 flex items-center justify-center text-xs font-bold text-white shrink-0">
                    {u.display_name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={`/profile/${u.id}`} className="text-xs font-semibold text-white hover:text-sky-300 truncate">{u.display_name}</Link>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${u.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>
                        {u.online ? u.current_region_name || 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{u.profession || u.headline || 'NetWorld Member'}</div>
                    {u.skills && <div className="text-[10px] text-sky-300/80 truncate mt-0.5">{u.skills}</div>}
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  {u.online && u.current_region_id && (
                    <button
                      onClick={() => onTravelToRegion(u.current_region_id)}
                      className="py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-200 text-[11px] font-medium flex items-center gap-1"
                    >
                      <Compass className="w-3 h-3" /> Visit
                    </button>
                  )}
                  <button
                    onClick={() => onMessageUser({ id: u.id, display_name: u.display_name })}
                    className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-medium flex items-center gap-1"
                  >
                    <MessageSquare className="w-3 h-3" /> DM
                  </button>
                  {incomingPending ? (
                    <button
                      onClick={() => respondConn(conn.id, 'accepted')}
                      className="ml-auto py-1.5 px-2 rounded-lg bg-sky-500 text-white text-[11px] font-medium"
                    >
                      Accept
                    </button>
                  ) : !conn ? (
                    <button
                      onClick={() => sendConnect(u.id)}
                      className="ml-auto py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" /> Connect
                    </button>
                  ) : (
                    <span className="ml-auto text-[10px] text-slate-400 capitalize">{conn.status}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
