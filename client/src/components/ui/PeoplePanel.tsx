import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  MessageSquare,
  X,
  MapPin,
  Navigation,
  Eye,
  MonitorUp,
  Megaphone,
} from 'lucide-react';
import { LinkedInIcon } from '@/components/ui/LinkedInIcon';
import { InstagramIcon } from '@/components/ui/InstagramIcon';
import { ref as rtdbRef, onValue as rtdbOnValue } from 'firebase/database';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import { detectCurrentIsland } from '@/components/3d/chunks/RegionChunk';
import { normalizeInstagramUrl, normalizeLinkedInUrl, rtdb } from '@/lib/firebase';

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
  onWatchInEagle,
  isHost = false,
  isFounder = false,
  screenShareAllowedIds = {},
  broadcastUserIds = {},
  onToggleScreenShare,
  onToggleSpeaker,
}: PeoplePanelProps) {
  const { user, token, remoteUsers } = useStore();
  const [tab, setTab] = useState<'nearby' | 'directory'>('nearby');
  const [query, setQuery] = useState('');
  const [fbProfiles, setFbProfiles] = useState<Record<string, any>>({});
  const [apiDirectory, setApiDirectory] = useState<any[]>([]);
  const { add: toast } = useToast();

  const isFirebase = Boolean(token?.startsWith('fb:'));

  // Live Firebase RTDB profiles so Discover & LinkedIn Connect work 100% publicly on networld-virtual.web.app!
  useEffect(() => {
    if (isFirebase) {
      const pRef = rtdbRef(rtdb, 'profiles');
      const unsub = rtdbOnValue(
        pRef,
        (snap) => setFbProfiles(snap.val() || {}),
        () => {}
      );
      return () => unsub();
    }
    fetch('/api/users', { credentials: 'include' })
      .then((r) => (r.headers.get('content-type')?.includes('application/json') ? r.json() : null))
      .then((d) => Array.isArray(d?.users) && setApiDirectory(d.users.filter((u: any) => u.id !== user?.id)))
      .catch(() => {});
  }, [isFirebase, user?.id]);

  const nearby = remoteUsers.filter((u) => u.userId !== user?.id);
  const onlineIds = new Set(nearby.map((u) => u.userId));

  const directory = isFirebase
    ? Object.keys(fbProfiles)
        .filter((uid) => uid !== user?.id)
        .map((uid) => ({
          id: uid,
          ...fbProfiles[uid],
          online: onlineIds.has(uid),
        }))
        .filter((u) => {
          const q = query.trim().toLowerCase();
          if (!q) return true;
          return (
            String(u.display_name || '').toLowerCase().includes(q) ||
            String(u.profession || '').toLowerCase().includes(q)
          );
        })
        .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)))
    : apiDirectory.filter((u) => {
        const q = query.trim().toLowerCase();
        if (!q) return true;
        return String(u.display_name || '').toLowerCase().includes(q);
      });

  const getLinkedIn = (uid: string, fallback?: string) =>
    normalizeLinkedInUrl(fbProfiles[uid]?.linkedin_url || fallback || '');
  const getInstagram = (uid: string, fallback?: string) =>
    normalizeInstagramUrl(fbProfiles[uid]?.instagram_url || fallback || '');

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
              placeholder="Search name or role…"
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-slate-900 border border-white/15 text-xs text-slate-100 placeholder:text-slate-400 caret-[#d4a373] focus:outline-none focus:ring-2 focus:ring-[#d4a373]/50"
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {tab === 'nearby' ? (
          nearby.length === 0 ? (
            <div className="text-center py-10 px-4">
              <p className="text-xs text-slate-300 font-medium">No one else online right now</p>
              <p className="text-[11px] text-slate-500 mt-1">Switch to Discover to browse members and connect on LinkedIn.</p>
            </div>
          ) : (
            nearby.map((p) => {
              const px = p.position?.x ?? 0;
              const pz = p.position?.z ?? 0;
              const loc = detectCurrentIsland(px, pz);
              const linkedInUrl = getLinkedIn(p.userId);
              const instagramUrl = getInstagram(p.userId);
              return (
                <div key={p.socketId} className="p-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">
                      {p.display_name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate flex items-center gap-1.5">
                        <Link to={`/profile/${p.userId}`} className="hover:text-[#e6be82] truncate transition">
                          {p.display_name}
                        </Link>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${p.speaking ? 'bg-emerald-400 animate-pulse' : 'bg-emerald-500/70'}`} />
                        {broadcastUserIds[p.userId] && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-200 text-[9px] font-bold shrink-0">
                            <Megaphone className="w-2.5 h-2.5" /> Live
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{fbProfiles[p.userId]?.profession || p.profession || 'Explorer'}</div>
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
                      title="Personal DM"
                      className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/10 text-slate-200 text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <MessageSquare className="w-3 h-3" />
                    </button>
                    {linkedInUrl && (
                      <a
                        href={linkedInUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Connect with ${p.display_name} on LinkedIn`}
                        className="py-1.5 px-2 rounded-lg bg-[#0a66c2]/25 hover:bg-[#0a66c2]/40 border border-[#0a66c2]/55 text-[#7cc4ff] text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <LinkedInIcon className="w-3 h-3" />
                      </a>
                    )}
                    {instagramUrl && (
                      <a
                        href={instagramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Follow ${p.display_name} on Instagram`}
                        className="py-1.5 px-2 rounded-lg bg-[#e1306c]/25 hover:bg-[#e1306c]/40 border border-[#e1306c]/55 text-[#fda4af] text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                      >
                        <InstagramIcon className="w-3 h-3" />
                      </a>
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
                              : 'bg-white/10 border-white/10 text-slate-300 hover:bg-white/15'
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
                              : 'bg-white/10 border-white/10 text-slate-300 hover:bg-white/15'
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
        ) : directory.length === 0 ? (
          <div className="text-center py-10 px-4">
            <p className="text-xs text-slate-400">No members found.</p>
          </div>
        ) : (
          directory.map((u) => {
            const linkedInUrl = getLinkedIn(u.id, u.linkedin_url);
            const instagramUrl = getInstagram(u.id, u.instagram_url);
            return (
              <div key={u.id} className="p-3 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 border border-white/10 flex items-center justify-center text-xs font-bold text-white shrink-0">
                    {(u.display_name || '?').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <Link to={`/profile/${u.id}`} className="text-xs font-semibold text-white hover:text-[#e6be82] truncate transition">
                        {u.display_name || 'Explorer'}
                      </Link>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${u.online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-400'}`}>
                        {u.online ? 'Online' : 'Offline'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{u.profession || 'Explorer'}</div>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                  <button
                    onClick={() => onMessageUser({ id: u.id, display_name: u.display_name || 'Explorer' })}
                    className="py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-medium flex items-center gap-1 transition"
                  >
                    <MessageSquare className="w-3 h-3" /> DM
                  </button>
                  {linkedInUrl && (
                    <a
                      href={linkedInUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-1.5 px-2 rounded-lg bg-[#0a66c2] hover:bg-[#0b74de] text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                    >
                      <LinkedInIcon className="w-3 h-3" /> LinkedIn
                    </a>
                  )}
                  {instagramUrl && (
                    <a
                      href={instagramUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-1.5 px-2 rounded-lg bg-gradient-to-r from-[#833ab4] via-[#e1306c] to-[#f77737] hover:opacity-95 text-white text-[11px] font-semibold flex items-center justify-center gap-1 transition"
                    >
                      <InstagramIcon className="w-3 h-3" /> Instagram
                    </a>
                  )}
                  {!linkedInUrl && !instagramUrl && (
                    <Link
                      to={`/profile/${u.id}`}
                      className="ml-auto py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-slate-200 text-[10.5px] transition"
                    >
                      View profile
                    </Link>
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
