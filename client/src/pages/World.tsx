import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Users,
  MessageSquare,
  Calendar,
  MonitorUp,
  Smile,
  Settings,
  PhoneOff,
  Volume2,
  VolumeX,
  Eye,
  Presentation,
  Shirt,
  CircleDot,
  Lock,
  Globe,
  Megaphone,
  ShieldCheck,
  Plus,
  Minus,
  Zap,
  Maximize2,
  X,
  MessageSquareText,
  HelpCircle,
  ChevronDown,
  LocateFixed,
  MapPin,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/lib/store';
import { useToast } from '@/components/ui/Toast';
import World3D, { type CameraMode } from '@/components/3d/World3D';
import PeoplePanel from '@/components/ui/PeoplePanel';
import ChatPanel from '@/components/ui/ChatPanel';
import EventsPanel from '@/components/ui/EventsPanel';
import CharacterPicker from '@/components/ui/CharacterPicker';
import DJQueueModal from '@/components/ui/DJQueueModal';
import MobileJoystick from '@/components/ui/MobileJoystick';
import FeedbackModal from '@/components/ui/FeedbackModal';
import FeedbackDashboardModal from '@/components/ui/FeedbackDashboardModal';
import WelcomeTutorialModal from '@/components/ui/WelcomeTutorialModal';
import RotatePhonePrompt from '@/components/ui/RotatePhonePrompt';
import PreLaunchEventUI from '@/components/ui/PreLaunchEventUI';
import {
  DEFAULT_EVENT_STATE,
  DEFAULT_HOST_CONTROLS,
  DEFAULT_TREASURE_HUNT,
  TREASURE_CLUES,
  subscribeEventState,
  subscribeHostControls,
  setMembersMuted,
  setHostBroadcast,
  setScreenShareAllowed,
  subscribeTreasureHunt,
  activateScheduledHuntIfDue,
  subscribeLeaderboard,
  updatePlayerProgress,
  subscribeFireworkBursts,
  triggerFireworkBurst,
  playEventSFX,
  formatElapsed,
  type EventState,
  type HostControlsState,
  type TreasureHuntState,
  type LeaderboardEntry,
} from '@/lib/eventSystem';
import { CAMPUS_ISLANDS, getIslandHalf } from '@/components/3d/chunks/RegionChunk';
import { subscribeDJState, advanceDJQueue, type DJState } from '@/lib/djQueue';
import { canUserUseCharacter, resolveExclusiveGroup, type CharacterPreset } from '@/lib/characters';
import { getCharacterPowers, findCharacterPower, type CharacterPower } from '@/lib/characterPowers';
import { triggerPowerAudio, prewarmPowerAudio, playDomainShatterSFX } from '@/lib/powerAudio';
import type { ActiveDomainInfo } from '@/components/3d/PowerVFX';
import type { WorldManager } from '@/world/WorldManager';
import type { ProximityVoiceManager } from '@/lib/proximityVoice';
import { StageBroadcastManager, type StagePresenterInfo } from '@/lib/stageBroadcast';
import { LiveKitCircleClient, LiveKitStageClient, isLiveKitConfigured } from '@/lib/livekitVoice';
import { AmbientAudio, type IslandAudioType } from '@/lib/ambientAudio';
import { ref as rtdbRef, onValue as rtdbOnValue, off as rtdbOff } from 'firebase/database';
import { firebaseUpdateProfile, rtdb } from '@/lib/firebase';

type PanelId = null | 'people' | 'chat' | 'events';

interface HuddleMember {
  socketId: string;
  userId: string;
  display_name: string;
  speaking?: boolean;
  muted?: boolean;
}

export default function World() {
  const { user, token, isLoading } = useAuth();
  const navigate = useNavigate();
  const { add: toast } = useToast();

  const {
    currentRegion,
    onlineCount,
    worldConnected,
    muted,
    speaking,
    nearbyVoiceCount,
    unreadChat,
    activeEvent,
    circles,
    activeCircleId,
    setMuted,
  } = useStore();

  const wmRef = useRef<WorldManager | null>(null);
  const voiceRef = useRef<ProximityVoiceManager | null>(null);
  const stageMgrRef = useRef<StageBroadcastManager | null>(null);
  const lkCircleRef = useRef<LiveKitCircleClient | null>(null);
  const lkStageRef = useRef<LiveKitStageClient | null>(null);
  const lkActiveRef = useRef(false);
  const lkConnectingRef = useRef(false);
  const lkUnavailableRef = useRef(false);
  const ambientRef = useRef<AmbientAudio | null>(null);

  const [activePanel, setActivePanel] = useState<PanelId>(null);
  const activePanelRef = useRef<PanelId>(null);
  activePanelRef.current = activePanel;
  const seenChatIdsRef = useRef<Set<string>>(new Set());
  const seededChatRef = useRef(false);

  // Google Meet–style real-time unread chat counter for ALL group & DM messages on Firebase RTDB!
  useEffect(() => {
    if (!token?.startsWith('fb:') || !user?.id) return;
    const chatRoot = rtdbRef(rtdb, 'chat');
    const handler = (snap: any) => {
      const root = snap.val() || {};
      let addedUnread = 0;
      const allNow = new Set<string>();
      for (const convId of Object.keys(root)) {
        const isDm = convId.startsWith('dm:');
        if (isDm && !convId.includes(user.id)) continue;
        const msgs = root[convId] || {};
        for (const msgKey of Object.keys(msgs)) {
          const fullId = `${convId}/${msgKey}`;
          allNow.add(fullId);
          if (!seededChatRef.current) continue;
          if (!seenChatIdsRef.current.has(fullId)) {
            const m = msgs[msgKey];
            if (m && m.sender_id !== user.id && activePanelRef.current !== 'chat') {
              addedUnread++;
            }
          }
        }
      }
      seenChatIdsRef.current = allNow;
      if (!seededChatRef.current) {
        seededChatRef.current = true;
        return;
      }
      if (addedUnread > 0) {
        useStore.setState((s) => ({ unreadChat: s.unreadChat + addedUnread }));
      }
    };
    rtdbOnValue(chatRoot, handler);
    return () => rtdbOff(chatRoot);
  }, [token, user?.id]);
  const [showEmotes, setShowEmotes] = useState(false);
  const [showPowers, setShowPowers] = useState(false);
  const [activeDialogue, setActiveDialogue] = useState<{ name: string; icon: string; text: string; color: string } | null>(null);
  const [activeDomains, setActiveDomains] = useState<ActiveDomainInfo[]>([]);
  const dialogueTimerRef = useRef<number | null>(null);
  const myPowers = getCharacterPowers(user?.avatar_style);
  const [showCircleMenu, setShowCircleMenu] = useState(false);
  const [showCircleInvite, setShowCircleInvite] = useState(false);
  const [showFeedbackExit, setShowFeedbackExit] = useState(false);
  const [showFeedbackDashboard, setShowFeedbackDashboard] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const tutorialCheckedForRef = useRef<string | null>(null);
  const exclusiveGroup = resolveExclusiveGroup(user?.email, user?.exclusive_role);
  const userRole: 'Founder' | 'Co-Founder' | 'Explorer' =
    exclusiveGroup?.badgeLabel === 'Founder'
      ? 'Founder'
      : exclusiveGroup?.badgeLabel === 'Co-Founder'
      ? 'Co-Founder'
      : 'Explorer';
  const canViewFeedback = userRole === 'Founder' || userRole === 'Co-Founder';
  const isFounder = userRole === 'Founder';
  const isHost = userRole === 'Founder' || userRole === 'Co-Founder';

  // Host Voice & Screen-Share Access Controls (Founder & Co-Founders)
  const [hostControls, setHostControls] = useState<HostControlsState>(DEFAULT_HOST_CONTROLS);
  const hostControlsRef = useRef<HostControlsState>(DEFAULT_HOST_CONTROLS);
  const [showHostMenu, setShowHostMenu] = useState(false);
  const isBroadcasting = Boolean(user?.id && hostControls.speakerUserIds[user.id]);
  const isMutedByHost = Boolean(hostControls.membersMuted && !isHost && !isBroadcasting);
  const hasScreenSharePermission = isHost || Boolean(user?.id && hostControls.screenShareAllowedIds[user.id]);
  const stageStreamRef = useRef<MediaStream | null>(null);
  const userRef = useRef(user);
  userRef.current = user;

  // Pre-Launch Event State (Celebration Theme, Scheduled/Live Treasure Hunt, Live Leaderboard, Side-of-Island Fireworks)
  const [eventState, setEventState] = useState<EventState>(DEFAULT_EVENT_STATE);

  // Auto-close Events panel if Founder hides it while another member has it open
  useEffect(() => {
    if (!isFounder && !eventState.eventsTabVisible && activePanel === 'events') {
      setActivePanel(null);
    }
  }, [isFounder, eventState.eventsTabVisible, activePanel]);

  const canUsePowers = myPowers.length > 0 && (isFounder || eventState.coFounderPowersAllowed);

  // Auto-close Powers menu if Founder locks Co-Founder powers
  useEffect(() => {
    if (!canUsePowers && showPowers) {
      setShowPowers(false);
    }
  }, [canUsePowers, showPowers]);
  const [huntState, setHuntState] = useState<TreasureHuntState>(DEFAULT_TREASURE_HUNT);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [foundCount, setFoundCount] = useState(0);
  const [myCompletedMs, setMyCompletedMs] = useState<number | null>(null);
  const [nearClueDist, setNearClueDist] = useState(Infinity);
  const [fireworkCooldownSec, setFireworkCooldownSec] = useState(0);
  const lastRoundRef = useRef<string>('');
  const lastHuntActiveRef = useRef(false);

  // Subscribe to global Event State (Celebration theme + Fireworks permission) & Host Controls
  useEffect(() => {
    const unsubEvent = subscribeEventState((st) => {
      setEventState(st);
      (window as any).__nwCelebrationTheme = st.celebrationTheme;
    });
    const unsubHost = subscribeHostControls((hc) => {
      hostControlsRef.current = hc;
      setHostControls(hc);
      const bSet = new Set<string>();
      for (const uid of Object.keys(hc.speakerUserIds || {})) {
        if (hc.speakerUserIds[uid]) bSet.add(uid);
      }
      (window as any).__nwBroadcastUserIds = bSet;
    });
    const unsubHunt = subscribeTreasureHunt((ht) => {
      setHuntState(ht);
      if (ht.roundId !== lastRoundRef.current) {
        lastRoundRef.current = ht.roundId;
        setFoundCount(0);
        setMyCompletedMs(null);
      }
      if (ht.active && !lastHuntActiveRef.current) {
        toast({
          title: `🏆 ${ht.title} is LIVE!`,
          description: `Follow the golden beacon to find all ${TREASURE_CLUES.length} clues across every island!`,
          variant: 'success',
        });
        playEventSFX('clue');
      }
      lastHuntActiveRef.current = ht.active;
    });
    const unsubFw = subscribeFireworkBursts((ev) => {
      window.dispatchEvent(
        new CustomEvent('nw-launch-fireworks', {
          detail: { centerX: ev.centerX, centerZ: ev.centerZ, half: ev.half },
        })
      );
      playEventSFX('firework');
    });
    const onClueDist = (e: Event) => {
      const d = (e as CustomEvent<number>).detail;
      if (typeof d === 'number') setNearClueDist(d);
    };
    window.addEventListener('nw-clue-dist', onClueDist);
    return () => {
      unsubEvent();
      unsubHost();
      unsubHunt();
      unsubFw();
      window.removeEventListener('nw-clue-dist', onClueDist);
      (window as any).__nwCelebrationTheme = false;
      (window as any).__nwBroadcastUserIds = new Set();
    };
  }, []);

  // Immediately enforce Host "Mute All Members" on Explorers (Founders, Co-Founders & granted Speakers speak freely!)
  useEffect(() => {
    if (!hostControls.membersMuted || isHost || isBroadcasting) return;
    if (!muted) {
      void lkCircleRef.current?.setMicEnabled(false);
      voiceRef.current?.mute();
      setMuted(true);
      wmRef.current?.setVoiceState(true, false);
      toast({ title: 'Host muted all microphones', variant: 'default' });
    }
  }, [hostControls.membersMuted, isHost, isBroadcasting, muted]);

  // Auto-start scheduled Treasure Hunt the exact second the countdown reaches 0!
  useEffect(() => {
    if (huntState.active || !huntState.scheduledAt) return;
    const check = () => {
      if (huntState.scheduledAt && Date.now() >= huntState.scheduledAt) {
        void activateScheduledHuntIfDue(huntState);
      }
    };
    check();
    const id = window.setInterval(check, 1000);
    return () => window.clearInterval(id);
  }, [huntState.active, huntState.scheduledAt, huntState.roundId]);

  // Subscribe to live Completion-Time Leaderboard for the current round
  useEffect(() => {
    const unsub = subscribeLeaderboard(huntState.roundId, (rows) => {
      setLeaderboard(rows);
      if (user?.id) {
        const mine = rows.find((r) => r.userId === user.id);
        if (mine) {
          setFoundCount((prev) => Math.max(prev, mine.foundCount));
          if (typeof mine.elapsedMs === 'number' && mine.foundCount >= mine.totalClues) {
            setMyCompletedMs(mine.elapsedMs);
          }
        } else if (rows.length === 0) {
          setFoundCount(0);
          setMyCompletedMs(null);
        }
      }
    });
    return () => unsub();
  }, [huntState.roundId, user?.id]);

  // Sync the active golden 3D clue beacon inside World3D
  useEffect(() => {
    const clue = huntState.active && foundCount < TREASURE_CLUES.length ? TREASURE_CLUES[foundCount] : null;
    window.dispatchEvent(new CustomEvent('nw-set-active-clue', { detail: clue }));
  }, [huntState.active, foundCount]);

  // Fireworks cooldown ticker
  useEffect(() => {
    if (fireworkCooldownSec <= 0) return;
    const t = window.setTimeout(() => setFireworkCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [fireworkCooldownSec]);

  const handleCollectClue = useCallback(() => {
    if (!huntState.active || !user?.id || foundCount >= TREASURE_CLUES.length) return;
    if (nearClueDist > 4.6) return;
    const nextCount = foundCount + 1;
    const total = TREASURE_CLUES.length;
    const finished = nextCount >= total;
    const elapsedMs = finished && huntState.startedAt ? Math.max(0, Date.now() - huntState.startedAt) : null;
    setFoundCount(nextCount);
    if (finished && elapsedMs !== null) {
      setMyCompletedMs(elapsedMs);
      playEventSFX('victory');
      window.dispatchEvent(new CustomEvent('nw-firework-salvo'));
      toast({
        title: `🎉 Treasure Hunt Complete!`,
        description: `Time: ${formatElapsed(elapsedMs)} — You're on the Leaderboard!`,
        variant: 'success',
      });
    } else {
      playEventSFX('clue');
      toast({
        title: `✨ Clue ${nextCount}/${total} Found!`,
        description: `Next hint: ${TREASURE_CLUES[nextCount].islandName}`,
        variant: 'success',
      });
    }
    void updatePlayerProgress(huntState.roundId, {
      userId: user.id,
      displayName: user.display_name || 'Explorer',
      email: user.email,
      role: userRole,
      foundCount: nextCount,
      totalClues: total,
      completedAt: finished ? Date.now() : null,
      elapsedMs,
    });
  }, [huntState.active, huntState.roundId, huntState.startedAt, user?.id, user?.display_name, user?.email, userRole, foundCount, nearClueDist, toast]);

  // Allow pressing [E] to collect a nearby Treasure Hunt clue too!
  useEffect(() => {
    if (!huntState.active || nearClueDist > 4.2 || foundCount >= TREASURE_CLUES.length) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'e' || e.key === 'E') {
        handleCollectClue();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [huntState.active, nearClueDist, foundCount, handleCollectClue]);

  const handleLaunchFireworks = useCallback(() => {
    if (fireworkCooldownSec > 0) return;
    if (!isFounder && !eventState.fireworksAllowed) return;
    const isl = CAMPUS_ISLANDS.find((i) => i.id === currentRegion?.id) || CAMPUS_ISLANDS[0];
    setFireworkCooldownSec(3);
    void triggerFireworkBurst(user?.display_name || 'Explorer', isl.cx, isl.cz, getIslandHalf(isl));
  }, [fireworkCooldownSec, isFounder, eventState.fireworksAllowed, currentRegion?.id, user?.display_name]);
  const [circleInviteIn, setCircleInviteIn] = useState<{ circleId: string; circleName: string; fromName: string } | null>(null);
  const [circleName, setCircleName] = useState('');
  const [showCharacterPicker, setShowCharacterPicker] = useState(
    () => sessionStorage.getItem('nw_pick_character') === '1'
  );
  const tutorialStorageKey = `nw_tutorial_done_v1:${user?.id || 'guest'}`;
  const closeTutorial = useCallback(() => {
    try {
      localStorage.setItem(tutorialStorageKey, '1');
    } catch {
      // ignore storage quota / privacy mode errors
    }
    setShowTutorial(false);
  }, [tutorialStorageKey]);

  const [cameraMode, setCameraMode] = useState<CameraMode>('follow');
  const [pointerLocked, setPointerLocked] = useState(false);
  const [interactPrompt, setInteractPrompt] = useState<{ kind: 'seat' | 'pet' | 'holding' | 'seated' | 'dj'; label: string } | null>(null);
  const [djState, setDjState] = useState<DJState>({ nowPlaying: null, queue: [] });
  const [showDJModal, setShowDJModal] = useState(false);

  // Show the quick button/controls guide once automatically on a user's first login (after character picker closes)
  useEffect(() => {
    if (!user?.id || showCharacterPicker || showFeedbackExit || showFeedbackDashboard || showDJModal) return;
    if (tutorialCheckedForRef.current === user.id) return;
    tutorialCheckedForRef.current = user.id;
    try {
      if (localStorage.getItem(tutorialStorageKey) !== '1') {
        setShowTutorial(true);
      }
    } catch {
      setShowTutorial(true);
    }
  }, [user?.id, showCharacterPicker, showFeedbackExit, showFeedbackDashboard, showDJModal, tutorialStorageKey]);
  const [partyAudioBlocked, setPartyAudioBlocked] = useState(false);
  const [ambientOn, setAmbientOn] = useState(false);
  const [audioHardMuted, setAudioHardMuted] = useState(false);
  const [showTeleportMenu, setShowTeleportMenu] = useState(false);
  const teleportMenuRef = useRef<HTMLDivElement | null>(null);
  const [huddle, setHuddle] = useState<HuddleMember[]>([]);
  const [dmTarget, setDmTarget] = useState<{ id: string; display_name: string } | null>(null);
  const [stageStream, setStageStream] = useState<MediaStream | null>(null);

  const hasEventChips =
    isFounder ||
    eventState.fireworksAllowed ||
    huntState.active ||
    Boolean(huntState.scheduledAt) ||
    leaderboard.length > 0;
  const secondaryTopLeftClass = hasEventChips
    ? 'top-[116px] sm:top-[120px] left-3 sm:left-5'
    : 'top-[74px] sm:top-[76px] left-3 sm:left-5';

  // Keep stageStreamRef synced & auto-stop screen share if a host revokes an Explorer's permission
  useEffect(() => {
    stageStreamRef.current = stageStream;
  }, [stageStream]);

  useEffect(() => {
    if (!stageStream || isHost || !user?.id) return;
    if (!hostControls.screenShareAllowedIds[user.id]) {
      stageStream.getTracks().forEach((t) => t.stop());
      setStageStream(null);
      void lkStageRef.current?.setScreenShareEnabled(false);
      void lkStageRef.current?.disconnect();
      stageMgrRef.current?.stopPresenting();
      wmRef.current?.getSocket()?.emit('screen_share_state', { sharing: false });
      toast({ title: 'Screen sharing permission revoked by host', variant: 'default' });
    }
  }, [hostControls.screenShareAllowedIds, isHost, stageStream, user?.id]);
  const [remoteStageStream, setRemoteStageStream] = useState<MediaStream | null>(null);
  const [stagePresenter, setStagePresenter] = useState<StagePresenterInfo | null>(null);
  const [stageFullscreen, setStageFullscreen] = useState(false);
  const [stageCrispOverlay, setStageCrispOverlay] = useState(true);
  const [stageAudioMuted, setStageAudioMuted] = useState(false);
  // Private Circle-only screen share state (100% isolated inside circle:<id> room!)
  const [circleShareStream, setCircleShareStream] = useState<MediaStream | null>(null);
  const [remoteCircleShareStream, setRemoteCircleShareStream] = useState<MediaStream | null>(null);
  const [remoteCircleShareName, setRemoteCircleShareName] = useState<string | null>(null);
  const [circleShareFullscreen, setCircleShareFullscreen] = useState(false);
  const [circleShareAudioMuted, setCircleShareAudioMuted] = useState(false);
  const circleShareVideoRef = useRef<HTMLVideoElement | null>(null);
  const circleShareHdVideoRef = useRef<HTMLVideoElement | null>(null);
  const circleShareStreamRef = useRef<MediaStream | null>(null);
  const activeCircleShareStream = circleShareStream || remoteCircleShareStream;
  const hostStageActive = Boolean(stagePresenter?.active && stagePresenter.isHost);
  const myActiveCircle = activeCircleId ? circles.find((c) => c.id === activeCircleId) : null;
  const inPrivateCircle = Boolean(myActiveCircle?.isPrivate);

  useEffect(() => {
    circleShareStreamRef.current = circleShareStream;
  }, [circleShareStream]);

  // Preempt rule: if a Founder or Co-Founder starts sharing on Stage, stop any non-host private circle share immediately!
  useEffect(() => {
    if (!hostStageActive || isHost) return;
    if (circleShareStream) {
      circleShareStream.getTracks().forEach((t) => t.stop());
      setCircleShareStream(null);
      void lkCircleRef.current?.setScreenShareEnabled(false);
      toast({
        title: 'Circle screen share stopped',
        description: `${stagePresenter?.name || 'Host'} is now sharing on Stage.`,
        variant: 'default',
      });
    }
    if (stageStream) {
      stageStream.getTracks().forEach((t) => t.stop());
      setStageStream(null);
      void lkStageRef.current?.setScreenShareEnabled(false);
      stageMgrRef.current?.stopPresenting();
      toast({
        title: 'Screen share stopped',
        description: `${stagePresenter?.name || 'Host'} is now sharing on Stage.`,
        variant: 'default',
      });
    }
  }, [hostStageActive, isHost, circleShareStream, stageStream, stagePresenter?.name]);

  // Auto-stop local private circle screen share if user leaves or closes the private circle
  useEffect(() => {
    if (!inPrivateCircle && circleShareStream) {
      circleShareStream.getTracks().forEach((t) => t.stop());
      setCircleShareStream(null);
      void lkCircleRef.current?.setScreenShareEnabled(false);
    }
    if (!inPrivateCircle && remoteCircleShareStream) {
      setRemoteCircleShareStream(null);
      setRemoteCircleShareName(null);
      setCircleShareFullscreen(false);
    }
  }, [inPrivateCircle, circleShareStream, remoteCircleShareStream]);

  useEffect(() => {
    lkCircleRef.current?.setCircleScreenAudioMuted(circleShareAudioMuted || Boolean(circleShareStream));
    if (circleShareVideoRef.current && activeCircleShareStream) {
      circleShareVideoRef.current.srcObject = activeCircleShareStream;
      void circleShareVideoRef.current.play().catch(() => {});
    }
    if (circleShareHdVideoRef.current && circleShareFullscreen && activeCircleShareStream) {
      circleShareHdVideoRef.current.srcObject = activeCircleShareStream;
      void circleShareHdVideoRef.current.play().catch(() => {});
    }
    if (!activeCircleShareStream) setCircleShareFullscreen(false);
  }, [activeCircleShareStream, circleShareFullscreen, circleShareAudioMuted, circleShareStream]);
  const detectMobilePhone = () => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    if (/Android|iPhone|iPod|Mobile/i.test(ua)) return true;
    return window.matchMedia('(hover: none) and (pointer: coarse)').matches && window.innerWidth < 1024;
  };
  const [isMobileDevice, setIsMobileDevice] = useState(detectMobilePhone);
  const canScreenShare =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
  useEffect(() => {
    const check = () => setIsMobileDevice(detectMobilePhone());
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  const hdVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageInlineVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageInlineBoxRef = useRef<HTMLDivElement | null>(null);
  const stageRemoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeStageStream = stageStream || remoteStageStream;

  // Keep viewer screen-share audio unmuted & synced (never echo the presenter's own screen back to them!)
  useEffect(() => {
    lkStageRef.current?.setRemoteAudioMuted(stageAudioMuted || Boolean(stageStream));
    const el = stageRemoteAudioRef.current;
    if (!el) return;
    const audioTracks = !stageStream && remoteStageStream ? remoteStageStream.getAudioTracks() : [];
    if (audioTracks.length > 0) {
      el.srcObject = new MediaStream(audioTracks);
      el.muted = stageAudioMuted;
      el.volume = 1.0;
      if (!stageAudioMuted) el.play().catch(() => {});
    } else {
      el.srcObject = null;
    }
  }, [remoteStageStream, stageStream, stageAudioMuted]);

  useEffect(() => {
    if (hdVideoRef.current && stageFullscreen && activeStageStream) {
      hdVideoRef.current.srcObject = activeStageStream;
      hdVideoRef.current.play().catch(() => {});
    }
    if (stageInlineVideoRef.current && cameraMode === 'stage' && stageCrispOverlay && !stageFullscreen && activeStageStream) {
      stageInlineVideoRef.current.srcObject = activeStageStream;
      stageInlineVideoRef.current.play().catch(() => {});
    }
    if (!activeStageStream) setStageFullscreen(false);
  }, [stageFullscreen, stageCrispOverlay, cameraMode, activeStageStream]);
  const [voiceStats, setVoiceStats] = useState<{ connectedPeers: number; failedPeers: number; nearbyCount: number }>({
    connectedPeers: 0,
    failedPeers: 0,
    nearbyCount: 0,
  });

  useEffect(() => {
    ambientRef.current = new AmbientAudio();
    prewarmPowerAudio();
    const onLock = (e: Event) => setPointerLocked(Boolean((e as CustomEvent<boolean>).detail));
    const onIsland = (e: Event) => {
      const type = (e as CustomEvent<IslandAudioType>).detail;
      if (type) ambientRef.current?.setIsland(type);
    };
    const onOcean = (e: Event) => {
      const prox = (e as CustomEvent<number>).detail;
      if (typeof prox === 'number') ambientRef.current?.setOceanProximity(prox);
    };
    const onPrompt = (e: Event) => {
      setInteractPrompt((e as CustomEvent<any>).detail || null);
    };
    const onVoiceStats = (e: Event) => {
      const st = (e as CustomEvent<any>).detail;
      if (st) setVoiceStats(st);
    };
    const onProxUpdate = (e: Event) => {
      const detail = (e as CustomEvent<{ pos: { x: number; y: number; z: number }; others: any[] }>).detail;
      if (detail && lkActiveRef.current && lkCircleRef.current) {
        const bUids: Set<string> = (window as any).__nwBroadcastUserIds || new Set<string>();
        const audible = lkCircleRef.current.updateProximityVolumes(detail.pos, detail.others || [], bUids);
        useStore.getState().setNearbyVoiceCount(audible);
      }
    };
    const onFirstGesture = () => {
      ambientRef.current?.unlockOceanAmbience();
      // Unlock Safari / macOS WebKit audio playback for BOTH voice & shared screen sound!
      void lkCircleRef.current?.unlockAudio();
      void lkStageRef.current?.unlockAudio();
      if (stageRemoteAudioRef.current && !stageRemoteAudioRef.current.muted && stageRemoteAudioRef.current.srcObject) {
        void stageRemoteAudioRef.current.play().catch(() => {});
      }
    };
    const onOpenDJ = () => {
      ambientRef.current?.forcePlayPartyAudio(false);
      setShowDJModal(true);
    };
    const onAudioMuteChange = (e: Event) => {
      const m = Boolean((e as CustomEvent<{ muted?: boolean }>).detail?.muted);
      setAudioHardMuted(m);
      if (!m) setAmbientOn(true);
    };
    const onDJError = (e: Event) => {
      const msg = (e as CustomEvent<string>).detail;
      if (msg) toast({ title: msg, variant: 'destructive' });
    };
    const onPartyAudioState = (e: Event) => {
      const blocked = Boolean((e as CustomEvent<{ blocked?: boolean }>).detail?.blocked);
      setPartyAudioBlocked(blocked);
    };
    window.addEventListener('nw-pointerlock', onLock);
    window.addEventListener('nw-island', onIsland);
    window.addEventListener('nw-ocean', onOcean);
    window.addEventListener('nw-prompt', onPrompt);
    window.addEventListener('nw-voice-stats', onVoiceStats);
    window.addEventListener('nw-prox-update', onProxUpdate);
    window.addEventListener('nw-open-dj', onOpenDJ);
    window.addEventListener('nw-audio-mute-change', onAudioMuteChange);
    window.addEventListener('nw-dj-error', onDJError);
    window.addEventListener('nw-party-audio-state', onPartyAudioState);
    const unsubDJ = subscribeDJState((st) => {
      setDjState(st);
      // Share live song metadata with 3D loop so ALL dancers, DJ Solaris & stage lights sync to the exact song!
      (window as any).__nwPartySong = st.nowPlaying
        ? { videoId: st.nowPlaying.videoId, startedAt: st.nowPlaying.startedAt || Date.now() }
        : { videoId: null, startedAt: 0 };
      ambientRef.current?.setPartyQueueTrack(
        st.nowPlaying ? { videoId: st.nowPlaying.videoId, startedAt: st.nowPlaying.startedAt } : null,
        (endedId) => {
          void advanceDJQueue(endedId);
        }
      );
    });
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    // Initialize LiveKit SFU clients (Google Meet-grade voice circles & HD stage screen share!)
    if (isLiveKitConfigured()) {
      lkCircleRef.current = new LiveKitCircleClient(
        ({ connected, participantCount, speaking: lkSpeak }) => {
          lkActiveRef.current = connected;
          (window as any).__nwLkConnected = connected;
          if (connected) {
            lkUnavailableRef.current = false;
            const st = useStore.getState();
            if (st.speaking !== lkSpeak) {
              st.setSpeaking(lkSpeak);
              wmRef.current?.setVoiceState(st.muted, lkSpeak);
            }
            setVoiceStats({
              connectedPeers: Math.max(0, participantCount - 1),
              failedPeers: 0,
              nearbyCount: Math.max(0, participantCount - 1),
            });
          }
        },
        (stream, presenterName) => {
          setRemoteCircleShareStream(stream);
          setRemoteCircleShareName(presenterName);
          if (stream && presenterName) {
            toast({
              title: `${presenterName} is sharing in this private circle`,
              description: 'Visible only to members inside your circle.',
              variant: 'success',
            });
          }
        }
      );
      lkStageRef.current = new LiveKitStageClient((stream, presenterName) => {
        setRemoteStageStream(stream);
        if (stream && presenterName) {
          setStagePresenter((prev) =>
            prev?.active
              ? prev
              : { socketId: 'livekit', userId: 'livekit', name: presenterName, active: true, mode: 'livekit' }
          );
          toast({ title: `${presenterName} is sharing their screen`, description: 'Click Stage view to watch in HD!', variant: 'success' });
        } else if (!stream) {
          setStagePresenter((prev) => (prev?.socketId === 'livekit' ? null : prev));
        }
      });
    }

    return () => {
      ambientRef.current?.dispose();
      stageMgrRef.current?.destroy();
      lkCircleRef.current?.destroy();
      void lkStageRef.current?.destroy();
      window.removeEventListener('nw-pointerlock', onLock);
      window.removeEventListener('nw-island', onIsland);
      window.removeEventListener('nw-ocean', onOcean);
      window.removeEventListener('nw-prompt', onPrompt);
      window.removeEventListener('nw-voice-stats', onVoiceStats);
      window.removeEventListener('nw-prox-update', onProxUpdate);
      window.removeEventListener('nw-open-dj', onOpenDJ);
      window.removeEventListener('nw-audio-mute-change', onAudioMuteChange);
      window.removeEventListener('nw-dj-error', onDJError);
      window.removeEventListener('nw-party-audio-state', onPartyAudioState);
      unsubDJ();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
  }, []);

  useEffect(() => {
    // Duck music ONLY while someone is actually speaking — NOT just because the mic button is Live!
    // (Prevents MacBook / CoreAudio from crushing the song to inaudible volume when mic turns on.)
    const talking =
      speaking ||
      huddle.some((m) => m.speaking && !m.muted);
    ambientRef.current?.setVoiceActive(talking);
  }, [speaking, huddle]);

  const handleManagerReady = useCallback((wm: WorldManager, voice: ProximityVoiceManager | null) => {
    wmRef.current = wm;
    voiceRef.current = voice;
    const sock = wm.getSocket();
    if (sock) {
      sock.off('circle_invite');
      sock.on('circle_invite', (data: { circleId: string; circleName: string; fromName: string }) => {
        setCircleInviteIn(data);
        toast({ title: `${data.fromName} invited you`, description: `Join "${data.circleName}" circle!`, variant: 'default' });
      });
      sock.off('domains_updated');
      sock.on('domains_updated', (list: ActiveDomainInfo[]) => {
        const clean = Array.isArray(list) ? list : [];
        setActiveDomains((prev) => {
          if (prev.length > clean.length) playDomainShatterSFX();
          return clean;
        });
        window.dispatchEvent(new CustomEvent('nw-domains-updated', { detail: clean }));
      });
      sock.off('power_action');
      sock.on('power_action', (p: { from?: string; fromName?: string; powerId: string; x: number; y: number; z: number; yaw: number }) => {
        const entry = findCharacterPower(p.powerId);
        if (!entry) return;
        const { power } = entry;
        const myPos = wmRef.current?.getState().position;
        const dist = myPos ? Math.hypot(p.x - myPos.x, p.z - myPos.z) : 0;
        // Fire remote VFX & dialogue banner THE EXACT MILLISECOND the real YouTube audio begins playing!
        triggerPowerAudio(power, dist, () => {
          window.dispatchEvent(
            new CustomEvent('nw-power-action', {
              detail: {
                powerId: p.powerId,
                x: p.x,
                y: p.y,
                z: p.z,
                yaw: p.yaw,
                socketId: p.from,
                fromName: p.fromName || 'Hero',
                isLocal: false,
              },
            })
          );
          if (dist < 42) {
            setActiveDialogue({ name: p.fromName || 'Hero', icon: power.icon, text: power.dialogue, color: power.color });
            if (dialogueTimerRef.current) window.clearTimeout(dialogueTimerRef.current);
            dialogueTimerRef.current = window.setTimeout(() => setActiveDialogue(null), Math.min(5600, power.durationMs));
          }
        });
      });
      stageMgrRef.current?.destroy();
      stageMgrRef.current = new StageBroadcastManager(sock, {
        onRemoteStream: (stream, presenter) => {
          setRemoteStageStream(stream);
          if (stream && presenter) {
            toast({
              title: `${presenter.name} is sharing their screen`,
              description: 'Click Stage view to watch in HD!',
              variant: 'success',
            });
          }
        },
        onPresenterChange: (presenter) => {
          setStagePresenter(presenter);
          const me = userRef.current;
          // Dynamically connect LiveKit viewer room ONLY while someone is actively sharing via LiveKit!
          if (presenter?.active && presenter.mode === 'livekit' && presenter.userId !== me?.id) {
            if (isLiveKitConfigured() && lkStageRef.current && me) {
              void lkStageRef.current.connect(me.id || 'guest', me.display_name || 'Guest');
            }
          } else if (!presenter?.active && !stageStreamRef.current) {
            setRemoteStageStream(null);
            void lkStageRef.current?.disconnect();
          }
        },
      });
    }
  }, []);

  // Automatically switch LiveKit SFU between soundproof circle:<id> & open roaming proximity room!
  useEffect(() => {
    const lk = lkCircleRef.current;
    if (!lk || !user || lkUnavailableRef.current) return;
    const run = async () => {
      const ok = activeCircleId
        ? await lk.joinCircle(activeCircleId, user.id || 'guest', user.display_name || 'Guest', !muted)
        : await lk.joinOpenWorld(user.id || 'guest', user.display_name || 'Guest', !muted);
      if (!ok && lk.isQuotaExceeded()) {
        lkUnavailableRef.current = true;
        (window as any).__nwLkConnected = false;
      }
    };
    void run();
  }, [activeCircleId, user?.id, user?.display_name]);

  // Ensure viewers connect to solarium-stage whenever a LiveKit Stage share is active
  // (covers late joiners & avoids any race condition between mount and RTDB stage/presenter!)
  useEffect(() => {
    if (!stagePresenter?.active || stagePresenter.mode !== 'livekit' || !user?.id) return;
    if (stagePresenter.userId === user.id || stageStream) return;
    if (isLiveKitConfigured() && lkStageRef.current) {
      void lkStageRef.current.connect(user.id || 'guest', user.display_name || 'Guest');
    }
  }, [stagePresenter?.active, stagePresenter?.mode, stagePresenter?.userId, user?.id, user?.display_name, stageStream]);

  // Stage LiveKit room connects on-demand ONLY when presenting or viewing an active share
  // (saves 50% of LiveKit minutes & keeps concurrent slots free for voice!)

  async function toggleMic() {
    if (isMutedByHost) {
      toast({
        title: 'Host muted all microphones',
        description: 'You can unmute again once the host re-enables member mics.',
        variant: 'default',
      });
      return;
    }
    void lkCircleRef.current?.unlockAudio();
    void lkStageRef.current?.unlockAudio();
    const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.userAgent);
    const lk = lkCircleRef.current;
    if (lk && !lkUnavailableRef.current && !lk.isQuotaExceeded()) {
      const nextUnmuted = muted;
      if (!lk.isConnected()) {
        // Prevent stacked duplicate "Connecting voice…" toasts when clicking rapidly!
        if (lkConnectingRef.current) return;
        lkConnectingRef.current = true;
        toast({ title: 'Connecting voice…', variant: 'default' });
        try {
          const ok = activeCircleId
            ? await lk.joinCircle(activeCircleId, user?.id || 'guest', user?.display_name || 'Guest', false)
            : await lk.joinOpenWorld(user?.id || 'guest', user?.display_name || 'Guest', false);
          if (!ok || !lk.isConnected()) {
            lkUnavailableRef.current = true;
            (window as any).__nwLkConnected = false;
          } else {
            lkActiveRef.current = true;
            (window as any).__nwLkConnected = true;
          }
        } finally {
          lkConnectingRef.current = false;
        }
      }
      if (lk.isConnected()) {
        const res = await lk.setMicEnabled(nextUnmuted);
        if (!res.ok) {
          toast({
            title: 'Microphone blocked',
            description: isMac
              ? 'On Mac: allow Microphone in browser site settings AND System Settings → Privacy & Security → Microphone.'
              : 'Allow microphone permission in your browser to speak.',
            variant: 'destructive',
          });
          return;
        }
        setMuted(!nextUnmuted);
        wmRef.current?.setVoiceState(!nextUnmuted, false);
        if (nextUnmuted) {
          window.setTimeout(() => ambientRef.current?.resumeAfterMicToggle(), 350);
          window.setTimeout(() => ambientRef.current?.resumeAfterMicToggle(), 1100);
        }
        return;
      }
    }
    // Seamless FREE WebRTC P2P proximity voice fallback (Firebase RTDB signaling — zero monthly minute limits!)
    if (!voiceRef.current) {
      toast({ title: 'Audio still connecting…', variant: 'default' });
      return;
    }
    const enabled = await voiceRef.current.toggleMute();
    setMuted(!enabled);
    wmRef.current?.setVoiceState(!enabled, false);
    if (enabled) {
      window.setTimeout(() => ambientRef.current?.resumeAfterMicToggle(), 350);
      window.setTimeout(() => ambientRef.current?.resumeAfterMicToggle(), 1100);
      if (lkUnavailableRef.current) {
        toast({
          title: 'Mic Live (P2P Mode)',
          description: 'Using free direct proximity voice (LiveKit monthly minutes reached).',
          variant: 'success',
        });
      }
    }
    if (muted && !enabled) {
      toast({
        title: 'Microphone access denied',
        description: isMac
          ? 'On Mac: allow Microphone in browser site settings AND System Settings → Privacy & Security → Microphone.'
          : 'Allow mic permission to speak in huddles.',
        variant: 'destructive',
      });
    }
  }

  function toggleAmbient() {
    if (!ambientRef.current) return;
    const nowOn = ambientRef.current.toggle();
    setAmbientOn(nowOn);
    setAudioHardMuted(!nowOn);
  }

  const speakerLooksOn = !audioHardMuted && (ambientOn || currentRegion?.type === 'party');

  useEffect(() => {
    if (!showTeleportMenu) return;
    const onDown = (e: MouseEvent) => {
      if (teleportMenuRef.current && !teleportMenuRef.current.contains(e.target as Node)) {
        setShowTeleportMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowTeleportMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [showTeleportMenu]);

  function teleportToIsland(islandId: string) {
    const isl = CAMPUS_ISLANDS.find((i) => i.id === islandId);
    if (!isl) return;
    const safeSpot = TREASURE_CLUES.find((c) => c.islandId === islandId);
    const x = safeSpot ? safeSpot.x : isl.cx;
    const z = safeSpot ? safeSpot.z : isl.cz + 14;
    setShowTeleportMenu(false);
    setCameraMode('follow');
    window.dispatchEvent(new CustomEvent('nw-teleport', { detail: { x, z } }));
    toast({ title: `Teleported to ${isl.name}`, variant: 'success' });
  }

  function returnToCharacter() {
    setShowTeleportMenu(false);
    setCameraMode('follow');
    window.dispatchEvent(new CustomEvent('nw-camera-reset'));
    toast({ title: 'Back to your character', variant: 'default' });
  }

  async function toggleStageShare() {
    const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.userAgent);
    if (stageStream) {
      stageStream.getTracks().forEach((t) => t.stop());
      setStageStream(null);
      if (lkStageRef.current) {
        await lkStageRef.current.setScreenShareEnabled(false).catch(() => {});
        await lkStageRef.current.disconnect().catch(() => {});
      }
      stageMgrRef.current?.stopPresenting();
      wmRef.current?.getSocket()?.emit('screen_share_state', { sharing: false });
      return;
    }
    if (!hasScreenSharePermission) {
      toast({
        title: 'Screen sharing is host-controlled',
        description: 'Ask the Founder or a Co-Founder to grant you screen share access from People.',
        variant: 'destructive',
      });
      return;
    }
    if (hostStageActive && !isHost) {
      toast({
        title: 'Host is currently presenting',
        description: 'Wait until the Founder or Co-Founder stops sharing on Stage.',
        variant: 'default',
      });
      return;
    }
    // Prefer LiveKit SFU 1080p HD broadcast when configured (scales to hundreds of viewers!)
    if (isLiveKitConfigured() && lkStageRef.current && user) {
      const ok = await lkStageRef.current.connect(user.id || 'guest', user.display_name || 'Guest');
      if (ok) {
        const res = await lkStageRef.current.setScreenShareEnabled(true);
        if (res.stream) {
          const mst = res.stream.getVideoTracks()[0];
          if (mst) {
            mst.onended = () => {
              setStageStream(null);
              void lkStageRef.current?.setScreenShareEnabled(false);
              void lkStageRef.current?.disconnect();
              wmRef.current?.getSocket()?.emit('screen_share_state', { sharing: false });
            };
          }
          setStageStream(res.stream);
          // Broadcast active LiveKit share to ALL viewers via RTDB so everyone immediately connects & sees it!
          wmRef.current?.getSocket()?.emit('screen_share_state', { sharing: true, mode: 'livekit', isHost });
          toast({
            title: res.hasAudio ? 'Broadcasting HD Screen + Sound!' : 'Broadcasting HD Screen (No Audio)',
            description: res.hasAudio
              ? 'Everyone can watch and hear your shared screen!'
              : isMac
              ? 'On Mac: use Chrome, pick a "Chrome Tab", tick "Share tab audio" (or enable System Audio Recording in System Settings).'
              : 'Tip: tick "Share tab/system audio" in the picker so everyone hears it.',
            variant: 'success',
          });
          return;
        }
        await lkStageRef.current.disconnect().catch(() => {});
        // User pressed Cancel in picker — do NOT pop up a second screen-share dialog!
        if (res.cancelled) {
          if (isMac) {
            toast({
              title: 'Screen share cancelled or blocked',
              description: 'On Mac: allow Screen & System Audio Recording for your browser in System Settings → Privacy & Security.',
              variant: 'default',
            });
          }
          return;
        }
      }
    }
    // Progressive P2P fallback (never throws hard on Safari / macOS audio constraints!)
    const audioTries: Array<boolean | MediaTrackConstraints> = [
      { autoGainControl: false, echoCancellation: false, noiseSuppression: false },
      true,
      false,
    ];
    let ds: MediaStream | null = null;
    for (const aOpt of audioTries) {
      try {
        ds = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            frameRate: { ideal: 30, max: 60 },
          },
          audio: aOpt,
        });
        break;
      } catch (err: any) {
        if (err?.name === 'NotAllowedError' || err?.name === 'AbortError') return;
      }
    }
    if (!ds) return;
    const track = ds.getVideoTracks()[0];
    if ('contentHint' in track) track.contentHint = 'motion';
    const hasAudio = ds.getAudioTracks().length > 0;
    track.onended = () => {
      setStageStream(null);
      stageMgrRef.current?.stopPresenting();
    };
    setStageStream(ds);
    const viewers = (useStore.getState().remoteUsers || []).map((u) => u.socketId);
    void stageMgrRef.current?.startPresenting(ds, viewers, isHost);
    toast({
      title: hasAudio ? 'Broadcasting HD Screen + Sound!' : 'Broadcasting HD Screen (No Audio)',
      description: hasAudio
        ? 'Everyone can watch and hear your shared screen!'
        : isMac
        ? 'On Mac: use Chrome, pick a "Chrome Tab", and tick "Share tab audio".'
        : 'Tip: tick "Share tab/system audio" in the picker so everyone hears it.',
      variant: 'success',
    });
  }

  function triggerEmote(anim: string) {
    wmRef.current?.triggerGesture(anim);
    setShowEmotes(false);
    // Keep 'sit' held until the player walks or chooses another action!
    if (anim !== 'sit') {
      setTimeout(() => {
        if (wmRef.current?.getState().animation === anim) {
          wmRef.current?.triggerGesture('idle');
        }
      }, 3600);
    }
  }

  function releaseMyDomain() {
    wmRef.current?.getSocket()?.emit('domain_release');
    playDomainShatterSFX();
  }

  function triggerPower(power: CharacterPower) {
    if (!isFounder && !eventState.coFounderPowersAllowed) {
      toast({
        title: 'Powers are locked by Founder',
        description: 'Ask the Founder to enable Co-Founder Powers from Event Control.',
        variant: 'default',
      });
      return;
    }
    const wm = wmRef.current;
    const st = wm?.getState();
    const pos = st?.position || { x: 0, y: 0, z: 14 };
    const yaw = st?.rotation?.y ?? Math.PI;
    const mySockId = st?.me?.socketId || 'local-me';
    setShowPowers(false);
    setShowEmotes(false);

    const launchVisualsAndSync = () => {
      wm?.triggerGesture(power.anim);
      setTimeout(() => {
        if (wmRef.current?.getState().animation === power.anim) {
          wmRef.current?.triggerGesture('idle');
        }
      }, power.durationMs);
      window.dispatchEvent(
        new CustomEvent('nw-power-action', {
          detail: {
            powerId: power.id,
            x: pos.x,
            y: pos.y,
            z: pos.z,
            yaw,
            socketId: mySockId,
            fromName: user?.display_name || 'You',
            isLocal: true,
          },
        })
      );
      setActiveDialogue({ name: user?.display_name || 'You', icon: power.icon, text: power.dialogue, color: power.color });
      if (dialogueTimerRef.current) window.clearTimeout(dialogueTimerRef.current);
      dialogueTimerRef.current = window.setTimeout(() => setActiveDialogue(null), power.durationMs);
      // Persistent dimension-trapping Domain Expansion until the caster releases it!
      if (power.vfx === 'domain' || power.vfx === 'shrine') {
        const camYaw = Number.isFinite((window as any).__nwCamForwardYaw)
          ? Number((window as any).__nwCamForwardYaw)
          : yaw;
        wm?.getSocket()?.emit('domain_open', {
          styleId: user?.avatar_style || '',
          powerId: power.id,
          x: pos.x,
          y: pos.y,
          z: pos.z,
          yaw: camYaw,
          radius: 16,
          color: power.color,
          secondaryColor: power.secondaryColor || power.color,
        });
      }
      // Broadcast in real time to ALL friends in the world!
      wm?.getSocket()?.emit('power_action', {
        styleId: user?.avatar_style || '',
        powerId: power.id,
        x: pos.x,
        y: pos.y,
        z: pos.z,
        yaw,
      });
    };

    // Frame-synced: fires VFX, Domain Expansion & animation THE EXACT MILLISECOND the real audio starts!
    triggerPowerAudio(power, 0, launchVisualsAndSync);
  }

  // Instant hotkeys 1–4 for unique character signature powers + X to release your Domain!
  useEffect(() => {
    const onPowerHotkey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement | null)?.isContentEditable) return;
      if (!e.key || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'x') {
        const mySock = wmRef.current?.getSocket()?.id;
        if (mySock && activeDomains.some((d) => d.casterId === mySock)) {
          releaseMyDomain();
        }
        return;
      }
      const idx = ['1', '2', '3', '4'].indexOf(e.key);
      if (idx === -1) return;
      const list = getCharacterPowers(useStore.getState().user?.avatar_style);
      if (list[idx]) {
        triggerPower(list[idx]);
      }
    };
    window.addEventListener('keydown', onPowerHotkey);
    return () => window.removeEventListener('keydown', onPowerHotkey);
  });

  async function handleSelectCharacter(preset: CharacterPreset) {
    if (!canUserUseCharacter(preset.id, user)) {
      toast({ title: 'Exclusive Character', description: 'This character is reserved for its assigned founder / co-founder only.', variant: 'destructive' });
      return;
    }
    const colorsJson = JSON.stringify(preset.colors);
    try {
      if (token?.startsWith('fb:') && user?.id) {
        firebaseUpdateProfile(user.id, { avatar_style: preset.id, avatar_colors: colorsJson });
        useStore.getState().setAuth({ ...user, avatar_style: preset.id, avatar_colors: colorsJson }, token);
      } else {
        const res = await fetch('/api/users/me', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            avatar_style: preset.id,
            avatar_colors: colorsJson,
          }),
        });
        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          const data = await res.json();
          useStore.getState().setAuth(data.user, token ?? '');
        } else {
          useStore.getState().setAuth({ ...user, avatar_style: preset.id, avatar_colors: colorsJson }, token ?? '');
        }
      }
      wmRef.current?.updateLocalAvatar(preset.id, colorsJson);
      sessionStorage.removeItem('nw_pick_character');
      setShowCharacterPicker(false);
      toast({ title: `Playing as ${preset.name}`, description: preset.role, variant: 'success' });
    } catch {
      toast({ title: 'Could not save character', variant: 'destructive' });
    }
  }

  function createVoiceCircle() {
    const wm = wmRef.current;
    if (!wm) return;
    const name = circleName.trim() || `${user?.display_name?.split(' ')[0] || 'Open'}'s Circle`;
    const pos = wm.getState().position || { x: 0, z: 14 };
    wm.getRegionClient().createCircle(name, pos.x, pos.z, undefined, false, (res) => {
      if (res?.ok) {
        setCircleName('');
        setShowCircleMenu(false);
        toast({
          title: `Open circle "${name}" active`,
          description: '∞ Unlimited members — make it Private anytime from the huddle box!',
          variant: 'success',
        });
      }
    });
  }

  function handleToggleHuddlePrivate() {
    const wm = wmRef.current;
    if (!wm) return;
    const huddleUserIds = Array.from(
      new Set(
        [user?.id, ...huddle.map((m) => m.userId)].filter((id): id is string => Boolean(id))
      )
    );
    // Already inside a circle: toggle Private ↔ Open (keep everyone currently in the huddle invited!)
    if (myActiveCircle) {
      const nextPriv = !myActiveCircle.isPrivate;
      wm.getSocket()?.emit('circle_set_private', {
        circleId: myActiveCircle.id,
        isPrivate: nextPriv,
        invitedUserIds: huddleUserIds,
      });
      toast({
        title: nextPriv ? '🔒 Circle is now Private' : '🌐 Circle is now Open',
        description: nextPriv
          ? 'Only current group members & people you invite can enter.'
          : 'Anyone can walk in again.',
        variant: 'success',
      });
      return;
    }
    // Not in a circle yet: wrap this entire huddle group straight into a Private Circle!
    const name = `${user?.display_name?.split(' ')[0] || 'Group'}'s Private`;
    const pos = wm.getState().position || { x: 0, z: 14 };
    wm.getRegionClient().createCircle(
      name,
      pos.x,
      pos.z,
      undefined,
      true,
      (res) => {
        if (res?.ok) {
          toast({
            title: '🔒 Private Circle created for your group',
            description: 'Only you and the members here can enter — outsiders cannot walk in!',
            variant: 'success',
          });
        }
      },
      huddleUserIds
    );
  }

  function copyCircleLink(circleId: string) {
    const url = `${window.location.origin}/world?circle=${encodeURIComponent(circleId)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast({ title: 'Invite link copied!', description: 'Share it in WhatsApp or your friends group.', variant: 'success' });
  }

  function inviteMemberToCircle(toSocketId: string, toUserId: string, circleId: string, circleNameStr: string, memberName: string) {
    wmRef.current?.getSocket()?.emit('circle_invite', {
      toSocketId,
      toUserId,
      circleId,
      circleName: circleNameStr,
    });
    toast({ title: `Invited ${memberName}`, description: 'They received a 1-click Join button!', variant: 'success' });
  }

  async function toggleBroadcastVoice() {
    if (!isHost || !user?.id) return;
    const next = !isBroadcasting;
    await setHostBroadcast(user.id, next);
    if (next && muted) {
      await toggleMic();
    }
    toast({
      title: next ? '📢 Broadcasting voice to everyone!' : 'Broadcast voice turned off',
      description: next ? 'All members hear you at full volume across the world.' : 'Back to normal proximity voice.',
      variant: next ? 'success' : 'default',
    });
  }

  async function toggleMuteAllMembers() {
    if (!isHost) return;
    const next = !hostControls.membersMuted;
    await setMembersMuted(next);
    toast({
      title: next ? '🔇 All member microphones muted' : '🎤 Member microphones re-enabled',
      description: next
        ? 'Explorers cannot unmute until you turn this off. Founders & Co-Founders can still speak.'
        : 'All members can speak again.',
      variant: next ? 'default' : 'success',
    });
  }

  async function handleToggleUserScreenShare(targetUserId: string, targetName: string, allow: boolean) {
    if (!isHost || !targetUserId) return;
    await setScreenShareAllowed(targetUserId, allow);
    toast({
      title: allow ? `Allowed ${targetName} to share screen` : `Revoked screen share for ${targetName}`,
      variant: allow ? 'success' : 'default',
    });
  }

  async function handleToggleUserSpeaker(targetUserId: string, targetName: string, allow: boolean) {
    if (!isFounder || !targetUserId) return;
    await setHostBroadcast(targetUserId, allow);
    toast({
      title: allow ? `📢 ${targetName} can speak to everyone!` : `Revoked global mic for ${targetName}`,
      description: allow
        ? 'Everyone in the world hears them at full volume (even if Mute All is ON).'
        : 'Back to normal proximity voice.',
      variant: allow ? 'success' : 'default',
    });
  }

  function travel(regionId: string) {
    wmRef.current?.travelToRegion(regionId);
    setCameraMode('follow');
    setActivePanel(null);
  }

  function requestLeave() {
    // Only ask Explorers (normal users) for quick 20-sec feedback; Founder & Co-Founders exit directly
    if (userRole === 'Founder' || userRole === 'Co-Founder') {
      handleLeaveWorld();
      return;
    }
    setShowFeedbackExit(true);
  }

  async function toggleCircleScreenShare() {
    if (circleShareStream) {
      circleShareStream.getTracks().forEach((t) => t.stop());
      setCircleShareStream(null);
      await lkCircleRef.current?.setScreenShareEnabled(false).catch(() => {});
      return;
    }
    if (!inPrivateCircle || !myActiveCircle || !user) {
      toast({ title: 'Join a private circle to share privately', variant: 'default' });
      return;
    }
    if (hostStageActive && !isHost) {
      toast({
        title: 'Host is currently presenting',
        description: 'Private circle screen share is paused while a Founder or Co-Founder shares on Stage.',
        variant: 'destructive',
      });
      return;
    }
    const lk = lkCircleRef.current;
    if (!lk || lkUnavailableRef.current) {
      toast({ title: 'Circle screen sharing needs LiveKit voice room', variant: 'destructive' });
      return;
    }
    if (!lk.isConnected()) {
      const ok = await lk.joinCircle(myActiveCircle.id, user.id || 'guest', user.display_name || 'Guest', !muted);
      if (!ok) {
        toast({ title: 'Could not connect to private circle room', variant: 'destructive' });
        return;
      }
    }
    const res = await lk.setScreenShareEnabled(true);
    if (res.stream) {
      const mst = res.stream.getVideoTracks()[0];
      if (mst) {
        mst.onended = () => {
          setCircleShareStream(null);
          void lkCircleRef.current?.setScreenShareEnabled(false);
        };
      }
      setCircleShareStream(res.stream);
      toast({
        title: res.hasAudio ? 'Sharing screen + audio inside circle' : 'Sharing screen inside circle',
        description: 'Only members inside this private circle can see it.',
        variant: 'success',
      });
    } else if (!res.cancelled) {
      toast({ title: res.error || 'Could not start circle screen share', variant: 'destructive' });
    }
  }

  function handleLeaveWorld() {
    // Keep the user signed into Google/Firebase so they NEVER have to log in again!
    // Unmounting World cleanly frees WebGL/GPU, stops audio & mic, and removes RTDB presence.
    if (circleShareStreamRef.current) {
      circleShareStreamRef.current.getTracks().forEach((t) => t.stop());
      setCircleShareStream(null);
      void lkCircleRef.current?.setScreenShareEnabled(false);
    }
    if (stageStreamRef.current) {
      stageStreamRef.current.getTracks().forEach((t) => t.stop());
      setStageStream(null);
      wmRef.current?.getSocket()?.emit('screen_share_state', { sharing: false });
    }
    if (isBroadcasting && user?.id) {
      void setHostBroadcast(user.id, false);
    }
    setShowFeedbackExit(false);
    setMuted(true);
    useStore.getState().setActiveCircleId(null);
    sessionStorage.removeItem('nw_pick_character');
    navigate('/lobby');
  }

  function togglePanel(id: Exclude<PanelId, null>) {
    setActivePanel((cur) => (cur === id ? null : id));
  }

  if (isLoading) return null;

  return (
    <div className="fixed inset-0 bg-[#1a3a5e] overflow-hidden">
      <World3D
        token={token ?? ''}
        user={user}
        cameraMode={cameraMode}
        onManagerReady={handleManagerReady}
        onHuddleChange={setHuddle}
        stageStream={stageStream || remoteStageStream}
        stageVideoBoxRef={stageInlineBoxRef}
        celebrationTheme={eventState.celebrationTheme}
      />

      {/* Top-Left Clickable Teleport Station Pill + Camera Mode Switcher (safe-area aware on phones!) */}
      <div
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}
        className="fixed left-3 sm:left-5 z-20 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 pointer-events-auto max-w-[calc(100vw-150px)] sm:max-w-none"
      >
        <div ref={teleportMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setShowTeleportMenu((v) => !v)}
            title="Click to open Teleport Station & jump to any island"
            aria-expanded={showTeleportMenu}
            className={`flex items-center gap-2 sm:gap-3 px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-2xl border backdrop-blur-xl shadow-xl text-left transition ${
              showTeleportMenu
                ? 'border-[#d4a373]/75 bg-slate-900/95'
                : 'border-[#d4a373]/30 bg-slate-950/75 hover:border-[#d4a373]/60 hover:bg-slate-900/85'
            }`}
          >
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-gradient-to-br from-[#d4a373] to-[#9b6b3e] flex items-center justify-center text-slate-950 font-bold text-[11px] sm:text-xs shadow shrink-0">
              S
            </div>
            <div className="leading-tight min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold text-[#f8f5ef]">
                <span className="truncate max-w-[105px] sm:max-w-none">{currentRegion?.name || 'The Solarium'}</span>
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${worldConnected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
                <ChevronDown className={`w-3.5 h-3.5 text-[#d4a373] shrink-0 transition-transform ${showTeleportMenu ? 'rotate-180' : ''}`} />
              </div>
              <div className="text-[10px] text-slate-300/80 whitespace-nowrap">
                {onlineCount} here<span className="hidden sm:inline"> · Tap to teleport</span>
                {currentRegion?.isBusy ? ' · Busy' : ''}
              </div>
            </div>
          </button>

          {showTeleportMenu && (
            <div className="absolute left-0 top-full mt-2 w-[272px] sm:w-[300px] max-h-[68vh] overflow-y-auto rounded-2xl border border-[#d4a373]/40 bg-slate-950/95 backdrop-blur-2xl shadow-2xl p-2.5 z-50">
              <div className="flex items-center justify-between px-1.5 pb-2 mb-2 border-b border-white/10">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#f3dfb8]">
                  <MapPin className="w-3.5 h-3.5 text-[#d4a373]" />
                  Teleport Station · {CAMPUS_ISLANDS.length} Islands
                </div>
                <button
                  type="button"
                  onClick={() => setShowTeleportMenu(false)}
                  aria-label="Close teleport menu"
                  className="p-0.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={returnToCharacter}
                  className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  My Character
                </button>
                <button
                  type="button"
                  onClick={() => teleportToIsland('region-plaza-1')}
                  className="px-2.5 py-2 rounded-xl bg-[#d4a373]/15 hover:bg-[#d4a373]/25 border border-[#d4a373]/35 text-[#f3dfb8] text-[11px] font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  Welcome Plaza
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {CAMPUS_ISLANDS.map((isl) => {
                  const isHere = currentRegion?.id === isl.id;
                  return (
                    <button
                      key={isl.id}
                      type="button"
                      onClick={() => teleportToIsland(isl.id)}
                      className={`w-full px-2.5 py-1.5 rounded-xl text-left text-xs flex items-center justify-between transition ${
                        isHere
                          ? 'bg-[#d4a373]/20 text-[#f8f5ef] border border-[#d4a373]/45 font-semibold'
                          : 'text-slate-200 hover:bg-white/10 border border-transparent'
                      }`}
                    >
                      <span className="truncate">{isl.name}</span>
                      {isHere ? (
                        <span className="text-[10px] font-bold text-emerald-300 shrink-0 ml-2">Here</span>
                      ) : (
                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">Go →</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Camera Perspective Switcher (visible on BOTH desktop & mobile!) */}
        <div data-tour="camera" className="flex items-center p-0.5 sm:p-1 rounded-2xl border border-white/15 bg-slate-950/75 backdrop-blur-xl shadow-xl w-fit">
          {(
            [
              { id: 'follow', label: 'Explore' },
              { id: 'aerial', label: 'Eagle' },
              { id: 'stage', label: 'Stage' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              onClick={() => setCameraMode(m.id)}
              className={`px-2 sm:px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium flex items-center gap-1 transition ${
                cameraMode === m.id ? 'bg-[#d4a373] text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {m.id === 'aerial' ? <Eye className="w-3 h-3" /> : m.id === 'stage' ? <Presentation className="w-3 h-3" /> : null}
              {m.label}
            </button>
          ))}
        </div>
        {cameraMode === 'aerial' && (
          <button
            type="button"
            onClick={returnToCharacter}
            title="Locate and return to your character"
            className="px-2.5 sm:px-3 py-1.5 rounded-2xl border border-emerald-400/50 bg-slate-950/88 hover:bg-emerald-500/25 text-emerald-200 text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-xl shadow-xl w-fit transition"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>Find Me</span>
          </button>
        )}
        <div className="hidden sm:flex items-center p-1 gap-0.5 rounded-2xl border border-white/15 bg-slate-950/70 backdrop-blur-xl shadow-xl">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('nw-zoom', { detail: -1.6 }))}
            title="Zoom in"
            aria-label="Zoom in"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('nw-zoom', { detail: 1.6 }))}
            title="Zoom out"
            aria-label="Zoom out"
            className="w-7 h-7 rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle center crosshair when free-look cursor lock is active */}
      {pointerLocked && (
        <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-10">
          <div className="relative w-4 h-4 opacity-70">
            <div className="absolute left-1/2 top-0 bottom-0 w-px -translate-x-1/2 bg-white shadow" />
            <div className="absolute top-1/2 left-0 right-0 h-px -translate-y-1/2 bg-white shadow" />
          </div>
        </div>
      )}

      {/* Top-Right Minimal User + Ambient Soundscape Pill */}
      <div
        style={{ top: 'max(12px, env(safe-area-inset-top))' }}
        className="fixed right-3 sm:right-5 z-20 flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-2xl border border-white/15 bg-slate-950/75 backdrop-blur-xl shadow-xl pointer-events-auto"
      >
        <button
          onClick={toggleAmbient}
          title={speakerLooksOn ? 'Mute all music & world audio' : 'Play world music & coastal ambience'}
          aria-label={speakerLooksOn ? 'Mute all audio' : 'Play world audio'}
          className={`p-1.5 rounded-xl transition ${speakerLooksOn ? 'text-[#e6be82] bg-[#d4a373]/15' : 'text-slate-300 hover:text-white hover:bg-white/10'}`}
        >
          {speakerLooksOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
        {canViewFeedback && (
          <button
            data-tour="feedback"
            onClick={() => setShowFeedbackDashboard(true)}
            title="View User Feedback (Founder & Co-Founder)"
            className="px-2 py-1 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-xs font-medium flex items-center gap-1 transition"
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Feedback</span>
          </button>
        )}
        <Link
          to={`/profile/${user?.id}`}
          className="hidden sm:inline-block px-2.5 py-1 rounded-xl hover:bg-white/10 text-xs font-medium text-[#f8f5ef] transition"
        >
          {user?.display_name}
        </Link>
        <button
          data-tour="help"
          onClick={() => setShowTutorial(true)}
          title="Controls & Button Guide"
          aria-label="Open quick tutorial"
          className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
        >
          <HelpCircle className="w-4 h-4" />
        </button>
        <Link
          to="/settings"
          title="Settings"
          className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition"
        >
          <Settings className="w-4 h-4" />
        </Link>
      </div>

      {/* Live Event Takeover Chip */}
      {activeEvent?.is_live && cameraMode !== 'stage' ? (
        <button
          onClick={() => {
            if (currentRegion?.type !== 'conference') travel('region-conference-1');
            setTimeout(() => setCameraMode('stage'), 250);
          }}
          className={`fixed ${secondaryTopLeftClass} z-20 px-3.5 py-2 rounded-2xl border border-emerald-400/40 bg-slate-950/85 backdrop-blur-xl shadow-xl flex items-center gap-2 text-xs text-emerald-200 hover:bg-emerald-500/15 transition pointer-events-auto`}
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-medium">Live on Stage:</span> {activeEvent.title}
        </button>
      ) : null}

      {/* Dynamic Proximity Huddle Floating Pill (Bottom-Left) — includes 1-click Make Private! */}
      {huddle.length >= 2 && (
        <div className="fixed bottom-20 left-5 z-20 p-3 rounded-2xl border border-[#d4a373]/40 bg-slate-950/88 backdrop-blur-xl shadow-2xl min-w-[240px] pointer-events-auto">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#f3dfb8]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Active Huddle · {huddle.length}
            </div>
            {(!myActiveCircle || myActiveCircle.ownerId === user?.id) ? (
              <button
                type="button"
                onClick={handleToggleHuddlePrivate}
                title={myActiveCircle?.isPrivate ? 'Make circle open again' : 'Lock this group into a private invite-only circle'}
                className={`px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition ${
                  myActiveCircle?.isPrivate
                    ? 'bg-amber-400/25 border-amber-400/60 text-amber-100 hover:bg-amber-400/35'
                    : 'bg-white/10 border-white/20 text-slate-200 hover:bg-amber-400/25 hover:border-amber-400/50 hover:text-amber-100'
                }`}
              >
                {myActiveCircle?.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                {myActiveCircle?.isPrivate ? 'Private' : 'Make Private'}
              </button>
            ) : myActiveCircle?.isPrivate ? (
              <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/45 text-[10px] font-bold text-amber-200 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Private
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            {huddle.map((m) => (
              <span
                key={m.socketId}
                className={`px-2 py-0.5 rounded-full text-[10px] border ${
                  m.speaking ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100' : 'border-white/15 bg-white/10 text-slate-200'
                }`}
              >
                {m.display_name.split(' ')[0]}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Floating Interactive Prompt: Sit on Sofa/Chair/Bench · Pet/Hold Bunny/Puppy/Duck (tappable on mobile!) */}
      {interactPrompt && (
        <div
          style={{ bottom: 'max(86px, calc(env(safe-area-inset-bottom) + 76px))' }}
          className="fixed left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 pointer-events-auto max-w-[calc(100vw-24px)]"
        >
          {interactPrompt.kind === 'pet' ? (
            <>
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('nw-interact', { detail: 'primary' }))}
                className="px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-2xl bg-slate-950/90 hover:bg-emerald-600 border border-emerald-400/50 text-white text-xs font-semibold shadow-2xl backdrop-blur-xl transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">E</span>
                Pet {interactPrompt.label} ❤️
              </button>
              <button
                onClick={() => window.dispatchEvent(new CustomEvent('nw-interact', { detail: 'hold' }))}
                className="px-3.5 sm:px-4 py-2.5 sm:py-2 rounded-2xl bg-slate-950/90 hover:bg-[#d4a373] hover:text-slate-950 border border-[#d4a373]/50 text-white text-xs font-semibold shadow-2xl backdrop-blur-xl transition flex items-center gap-1.5 whitespace-nowrap"
              >
                <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">F</span>
                Hold {interactPrompt.label}
              </button>
            </>
          ) : interactPrompt.kind === 'holding' ? (
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('nw-interact', { detail: 'hold' }))}
              className="px-4 py-2.5 sm:py-2 rounded-2xl bg-slate-950/90 hover:bg-[#d4a373] hover:text-slate-950 border border-[#d4a373]/60 text-white text-xs font-semibold shadow-2xl backdrop-blur-xl transition flex items-center gap-2 whitespace-nowrap"
            >
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">F</span>
              {interactPrompt.label}
            </button>
          ) : interactPrompt.kind === 'dj' ? (
            <button
              onClick={() => setShowDJModal(true)}
              className="px-4 py-2.5 sm:py-2 rounded-full bg-slate-950/90 hover:bg-fuchsia-950/90 border border-fuchsia-400/50 text-xs font-semibold text-fuchsia-200 backdrop-blur-xl shadow-2xl transition flex items-center gap-2 whitespace-nowrap"
            >
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-fuchsia-400/20 text-fuchsia-200 font-bold text-[10px]">E</span>
              🎧 {interactPrompt.label}
            </button>
          ) : (
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('nw-interact', { detail: 'primary' }))}
              className="px-4 py-2.5 sm:py-2 rounded-2xl bg-slate-950/90 hover:bg-[#d4a373] hover:text-slate-950 border border-[#d4a373]/50 text-white text-xs font-semibold shadow-2xl backdrop-blur-xl transition flex items-center gap-2 whitespace-nowrap"
            >
              <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-white/15 text-[10px] font-bold">E</span>
              {interactPrompt.kind === 'seated' ? interactPrompt.label : `Sit on ${interactPrompt.label}`}
            </button>
          )}
        </div>
      )}

      {/* Virtual Thumb Joystick (mobile/touch only, hidden in Aerial/Stage or when panels/modals are open) */}
      {isMobileDevice &&
        cameraMode === 'follow' &&
        !activePanel &&
        !showEmotes &&
        !showPowers &&
        !showCharacterPicker &&
        !showTutorial &&
        !showDJModal &&
        !showCircleMenu &&
        !stageFullscreen && <MobileJoystick />}

      {/* Subtle Navigation Hint (trackpad/mouse gestures only — no floating buttons) */}
      <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-10 pointer-events-none hidden md:block">
        <span className="px-3 py-1 rounded-full bg-slate-950/55 backdrop-blur text-[10px] text-[#f4ede2]/90 border border-white/10">
          {cameraMode === 'aerial'
            ? 'Drag to pan · 2-finger swipe ↔ rotate · Pinch / scroll zoom · Find Me to return'
            : 'WASD / Arrows move · Shift run · Click floor to walk · Drag / Dbl-click to look · Scroll or +/- zoom'}
        </span>
      </div>

      {/* Razor-Sharp Native Full-HD Screen Share Overlay (zero 3D WebGL blur / pixelation!) */}
      {stageFullscreen && activeStageStream && (
        <div className="fixed inset-0 z-50 bg-black/96 flex flex-col items-center justify-center p-2 sm:p-4 pointer-events-auto">
          <div className="w-full max-w-[98vw] flex items-center justify-between mb-2 px-1">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              {stagePresenter?.name || 'Your Screen'} · Full HD Stream
            </span>
            <button
              onClick={() => setStageFullscreen(false)}
              className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <X className="w-3.5 h-3.5" /> Back to 3D Stage
            </button>
          </div>
          <video
            ref={hdVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-w-[98vw] h-[88vh] object-contain rounded-xl bg-black shadow-2xl border border-white/10"
          />
        </div>
      )}

      {/* Razor-Sharp Native Display locked pixel-for-pixel INSIDE the 3D Stage wall bezel by World3D */}
      {cameraMode === 'stage' && activeStageStream && stageCrispOverlay && !stageFullscreen && (
        <div
          ref={stageInlineBoxRef}
          style={{
            position: 'fixed',
            left: 0,
            top: 0,
            width: 0,
            height: 0,
            opacity: 0,
            visibility: 'hidden',
            transformOrigin: '0 0',
          }}
          className="z-10 overflow-hidden bg-[#0a0c10] pointer-events-none"
        >
          <video
            ref={stageInlineVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-contain bg-[#0a0c10]"
          />
        </div>
      )}

      {/* Dedicated P2P viewer audio element (LiveKit screen-share audio plays through LiveKitStageClient) */}
      <audio ref={stageRemoteAudioRef} autoPlay playsInline className="hidden" />

      {/* Quick Full-HD, Crisp-Display & Screen Sound controls whenever a screen share is active! */}
      {activeStageStream && !stageFullscreen && (
        <div className="fixed top-20 right-5 z-30 flex items-center gap-2 pointer-events-auto">
          {remoteStageStream && !stageStream && (
            <button
              onClick={() => {
                void lkStageRef.current?.unlockAudio();
                setStageAudioMuted((v) => !v);
              }}
              title={stageAudioMuted ? 'Unmute screen audio' : 'Mute screen audio'}
              className={`px-3 py-2 rounded-2xl border backdrop-blur-xl shadow-2xl flex items-center gap-1.5 text-xs font-medium transition ${
                stageAudioMuted
                  ? 'border-white/15 bg-slate-950/92 text-slate-300 hover:bg-white/15'
                  : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
              }`}
            >
              {stageAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{stageAudioMuted ? 'Sound Off' : 'Sound On'}</span>
            </button>
          )}
          {cameraMode === 'stage' && (
            <button
              onClick={() => setStageCrispOverlay((v) => !v)}
              className="px-3 py-2 rounded-2xl border border-white/15 bg-slate-950/92 backdrop-blur-xl shadow-2xl text-xs font-medium text-slate-200 hover:bg-white/15 transition"
            >
              {stageCrispOverlay ? '3D Wall' : 'Crisp Display'}
            </button>
          )}
          <button
            onClick={() => setStageFullscreen(true)}
            className="px-3.5 py-2 rounded-2xl border border-sky-400/50 bg-slate-950/92 backdrop-blur-xl shadow-2xl flex items-center gap-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/20 transition"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Full HD View
          </button>
        </div>
      )}

      {/* Live Remote Screen Share Banner (Click to watch anyone's live screen on Stage!) */}
      {stagePresenter?.active && !stageStream && cameraMode !== 'stage' && (
        <button
          onClick={() => {
            if (stagePresenter.mode === 'livekit' && !remoteStageStream && user?.id) {
              void lkStageRef.current?.connect(user.id, user.display_name || 'Guest');
            }
            setCameraMode('stage');
          }}
          className={`fixed ${secondaryTopLeftClass} z-20 px-3.5 py-2 rounded-2xl border border-[#d4a373]/50 bg-slate-950/90 backdrop-blur-xl shadow-2xl flex items-center gap-2 text-xs text-[#f8e7c8] hover:bg-[#d4a373]/20 transition pointer-events-auto`}
        >
          <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
          <span className="font-semibold">{stagePresenter.name}</span> is sharing their screen · <span className="underline">Watch Stage</span>
        </button>
      )}

      {/* Incoming Circle Invite Banner */}
      {circleInviteIn && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl border border-emerald-400/50 bg-slate-950/95 backdrop-blur-xl shadow-2xl flex items-center gap-4 pointer-events-auto">
          <CircleDot className="w-5 h-5 text-emerald-400 animate-pulse shrink-0" />
          <div className="text-xs leading-tight">
            <div className="font-semibold text-white">{circleInviteIn.fromName} invited you</div>
            <div className="text-emerald-300">Circle: {circleInviteIn.circleName}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                const tgt = useStore.getState().circles.find((c) => c.id === circleInviteIn.circleId);
                if (tgt) {
                  // Teleport cleanly INSIDE the circle ring so auto-leave doesn't bounce them back out!
                  window.dispatchEvent(new CustomEvent('nw-teleport', {
                    detail: { x: tgt.x + (Math.random() - 0.5) * 1.4, z: tgt.z + (Math.random() - 0.5) * 1.4 },
                  }));
                }
                wmRef.current?.getRegionClient().joinCircle(circleInviteIn.circleId);
                setCircleInviteIn(null);
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
            >
              Join
            </button>
            <button
              onClick={() => setCircleInviteIn(null)}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Open-Access Soundproof Voice Circle Status Pill (Unlimited Members + Invite Anyone!) */}
      {(() => {
        const myCircle = activeCircleId ? circles.find((c) => c.id === activeCircleId) : null;
        if (!myCircle) return null;
        const isOwner = myCircle.ownerId === user?.id;
        const othersList = useStore.getState().remoteUsers || [];
        return (
          <div className="fixed top-20 right-5 z-20 flex flex-col items-end gap-2 pointer-events-auto">
            <div className={`px-3.5 py-2.5 rounded-2xl border ${myCircle.isPrivate ? 'border-amber-400/60' : 'border-emerald-400/50'} bg-slate-950/90 backdrop-blur-xl shadow-2xl flex items-center gap-3`}>
              {myCircle.isPrivate ? (
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              ) : (
                <Globe className="w-4 h-4 text-emerald-400 shrink-0" />
              )}
              <div className="text-xs leading-tight">
                <div className="font-semibold text-white">{myCircle.name}</div>
                <div className={`text-[10px] ${myCircle.isPrivate ? 'text-amber-300' : 'text-emerald-300'}`}>
                  {myCircle.isPrivate ? 'Private · Invite only · ' : ''}
                  {myCircle.members.length} / ∞ inside ·{' '}
                  {voiceStats.nearbyCount === 0
                    ? 'Waiting for friends'
                    : voiceStats.connectedPeers > 0
                    ? `🔊 Audio live (${voiceStats.connectedPeers})`
                    : voiceStats.failedPeers > 0
                    ? '⚠️ Network retrying…'
                    : '⏳ Connecting audio…'}
                </div>
              </div>
              <div className="flex items-center gap-1.5 ml-1">
                {myCircle.isPrivate && canScreenShare && (!hostStageActive || isHost) && (
                  <button
                    onClick={() => void toggleCircleScreenShare()}
                    title={circleShareStream ? 'Stop circle screen share' : 'Share screen privately inside this circle'}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                      circleShareStream
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-sky-500/25 hover:bg-sky-500/40 text-sky-100 border border-sky-400/40'
                    }`}
                  >
                    <MonitorUp className="w-3 h-3" />
                    {circleShareStream ? 'Stop' : 'Share'}
                  </button>
                )}
                <button
                  onClick={() => setShowCircleInvite((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold"
                >
                  Invite
                </button>
                <button
                  onClick={() => {
                    wmRef.current?.getRegionClient().leaveCircle();
                    setShowCircleInvite(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium"
                >
                  Leave
                </button>
                {isOwner && (
                  <button
                    onClick={() => {
                      wmRef.current?.getRegionClient().closeCircle(myCircle.id);
                      setShowCircleInvite(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-red-500/25 hover:bg-red-500/40 text-red-200 text-[11px] font-medium"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>

            {showCircleInvite && (
              <div className="w-72 p-3 rounded-2xl border border-emerald-400/40 bg-slate-950/95 backdrop-blur-xl shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-200">
                  <span>Invite anyone (No limit)</span>
                  <button
                    onClick={() => copyCircleLink(myCircle.id)}
                    className="px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[10px]"
                  >
                    Copy Link
                  </button>
                </div>
                <div className="max-h-44 overflow-y-auto space-y-1">
                  {othersList.length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-2 text-center">
                      No other players nearby yet — share the invite link!
                    </div>
                  ) : (
                    othersList.map((m) => (
                      <div key={m.socketId} className="flex items-center justify-between px-2 py-1.5 rounded-xl bg-white/5 hover:bg-white/10">
                        <span className="text-xs text-white truncate">{m.display_name}</span>
                        <button
                          onClick={() => inviteMemberToCircle(m.socketId, m.userId, myCircle.id, myCircle.name, m.display_name)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold shrink-0"
                        >
                          Invite
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Private Circle-Only Screen Share Floating Viewer Card (never visible outside the circle!) */}
      {inPrivateCircle && activeCircleShareStream && !circleShareFullscreen && (
        <div className="fixed bottom-24 right-5 z-30 w-80 sm:w-96 rounded-2xl border border-amber-400/55 bg-slate-950/95 backdrop-blur-xl shadow-2xl overflow-hidden pointer-events-auto">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5 truncate">
              <Lock className="w-3 h-3 shrink-0" />
              {circleShareStream ? 'Your Screen · Circle Only' : `${remoteCircleShareName || 'Member'} · Circle Only`}
            </span>
            <div className="flex items-center gap-1">
              {remoteCircleShareStream && !circleShareStream && (
                <button
                  onClick={() => {
                    void lkCircleRef.current?.unlockAudio();
                    setCircleShareAudioMuted((v) => !v);
                  }}
                  title={circleShareAudioMuted ? 'Unmute circle screen audio' : 'Mute circle screen audio'}
                  className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                >
                  {circleShareAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                </button>
              )}
              <button
                onClick={() => setCircleShareFullscreen(true)}
                title="Expand Full HD"
                className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              {circleShareStream && (
                <button
                  onClick={() => void toggleCircleScreenShare()}
                  className="px-2 py-0.5 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white text-[10px] font-bold"
                >
                  Stop
                </button>
              )}
            </div>
          </div>
          <video
            ref={circleShareVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full aspect-video bg-black object-contain"
          />
        </div>
      )}

      {/* Full-HD Expanded Private Circle Screen Share Overlay */}
      {inPrivateCircle && circleShareFullscreen && activeCircleShareStream && (
        <div className="fixed inset-0 z-50 bg-black/96 flex flex-col items-center justify-center p-2 sm:p-4 pointer-events-auto">
          <div className="w-full max-w-[98vw] flex items-center justify-between mb-2 px-1">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-200">
              <Lock className="w-3.5 h-3.5" />
              {circleShareStream ? 'Your Screen' : remoteCircleShareName || 'Member'} · Private Circle Only
            </span>
            <button
              onClick={() => setCircleShareFullscreen(false)}
              className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 transition"
            >
              <X className="w-3.5 h-3.5" /> Close Fullscreen
            </button>
          </div>
          <video
            ref={circleShareHdVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-w-[98vw] h-[88vh] object-contain rounded-xl bg-black shadow-2xl border border-amber-400/25"
          />
        </div>
      )}

      {/* Create Open Voice Circle Popover (clean as before — Make Private lives in bottom-left Active Huddle!) */}
      {showCircleMenu && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-72 p-4 rounded-2xl border border-emerald-400/35 bg-slate-950/90 backdrop-blur-xl shadow-2xl space-y-3 pointer-events-auto">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-200">
            <CircleDot className="w-3.5 h-3.5" /> Open Voice Circle · ∞ Members
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            No member limit! The circle automatically grows as more friends join. Voices stay isolated inside the ring.
          </p>
          <input
            id="circle-name"
            name="circleName"
            aria-label="Circle name"
            value={circleName}
            onChange={(e) => setCircleName(e.target.value)}
            placeholder="Circle name (e.g. Design Sync)"
            className="w-full h-9 px-3 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/50"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setShowCircleMenu(false)}
              className="flex-1 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 text-xs font-medium"
            >
              Cancel
            </button>
            <button
              onClick={createVoiceCircle}
              className="flex-1 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
            >
              Start Circle
            </button>
          </div>
        </div>
      )}

      {/* Host Voice & Moderation Status Banners */}
      {(isMutedByHost || isBroadcasting) && (
        <div className="fixed top-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 pointer-events-none max-sm:top-[116px]">
          {isBroadcasting && (
            <span className="px-3.5 py-1.5 rounded-full border border-amber-400/60 bg-amber-500/20 backdrop-blur-xl text-amber-100 text-[11px] font-semibold flex items-center gap-1.5 shadow-xl">
              <Megaphone className="w-3.5 h-3.5 animate-pulse" /> Broadcasting to all members
            </span>
          )}
          {isMutedByHost && (
            <span className="px-3.5 py-1.5 rounded-full border border-rose-400/60 bg-rose-950/90 backdrop-blur-xl text-rose-100 text-[11px] font-semibold flex items-center gap-1.5 shadow-xl">
              <MicOff className="w-3.5 h-3.5" /> Host has muted microphones
            </span>
          )}
        </div>
      )}

      {/* Host Controls Popover (Founder & Co-Founders ONLY) */}
      {showHostMenu && isHost && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-80 p-4 rounded-2xl border border-amber-400/45 bg-slate-950/94 backdrop-blur-xl shadow-2xl space-y-2.5 pointer-events-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" /> Host Controls · {userRole}
            </span>
            <button onClick={() => setShowHostMenu(false)} className="text-[11px] text-slate-400 hover:text-white">Close</button>
          </div>
          <button
            onClick={toggleBroadcastVoice}
            className={`w-full p-3 rounded-xl border text-left transition flex items-center justify-between ${
              isBroadcasting
                ? 'bg-amber-400/25 border-amber-400/70 text-amber-100'
                : 'bg-white/6 border-white/12 text-slate-200 hover:bg-white/12'
            }`}
          >
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Megaphone className="w-3.5 h-3.5" /> Broadcast Voice (All Hear)
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Everyone hears you at 100% volume anywhere</div>
            </div>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isBroadcasting ? 'bg-amber-400 text-slate-950' : 'bg-white/15 text-slate-300'}`}>
              {isBroadcasting ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            onClick={toggleMuteAllMembers}
            className={`w-full p-3 rounded-xl border text-left transition flex items-center justify-between ${
              hostControls.membersMuted
                ? 'bg-rose-500/25 border-rose-400/70 text-rose-100'
                : 'bg-white/6 border-white/12 text-slate-200 hover:bg-white/12'
            }`}
          >
            <div>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <MicOff className="w-3.5 h-3.5" /> Mute All Members
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Stops Explorers&apos; mics (Hosts can still speak)</div>
            </div>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${hostControls.membersMuted ? 'bg-rose-500 text-white' : 'bg-white/15 text-slate-300'}`}>
              {hostControls.membersMuted ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            onClick={() => {
              setShowHostMenu(false);
              setActivePanel('people');
            }}
            className="w-full py-2 px-3 rounded-xl bg-sky-500/18 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-medium flex items-center justify-center gap-1.5 transition"
          >
            <MonitorUp className="w-3.5 h-3.5" /> Allow / Revoke Member Screen Share
          </button>
        </div>
      )}

      {/* Active Floating Side Drawer */}
      {activePanel === 'people' && (
        <PeoplePanel
          onClose={() => setActivePanel(null)}
          onMessageUser={(u) => {
            setDmTarget(u);
            setActivePanel('chat');
          }}
          onTravelToRegion={travel}
          onWatchInEagle={(p) => {
            setCameraMode('aerial');
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent('nw-eagle-focus', { detail: p }));
            }, 60);
          }}
          isHost={isHost}
          isFounder={isFounder}
          screenShareAllowedIds={hostControls.screenShareAllowedIds}
          broadcastUserIds={hostControls.speakerUserIds}
          onToggleScreenShare={handleToggleUserScreenShare}
          onToggleSpeaker={handleToggleUserSpeaker}
        />
      )}
      {activePanel === 'chat' && (
        <ChatPanel
          wm={wmRef.current}
          dmTarget={dmTarget}
          onClearDm={() => setDmTarget(null)}
          onClose={() => setActivePanel(null)}
        />
      )}
      {activePanel === 'events' && (
        <EventsPanel
          onTravelToConference={() => {
            travel('region-conference-1');
            setTimeout(() => setCameraMode('stage'), 250);
          }}
          onClose={() => setActivePanel(null)}
        />
      )}

      {/* DJ Solaris Song Queue Pill when on Solaris Party Arena */}
      {currentRegion?.type === 'party' && (
        <div className={`fixed ${secondaryTopLeftClass} z-20 flex flex-wrap items-center gap-2 max-w-[calc(100vw-24px)] pointer-events-auto`}>
          <button
            onClick={() => {
              ambientRef.current?.forcePlayPartyAudio(false);
              setShowDJModal(true);
            }}
            className="px-4 py-2 rounded-2xl border border-fuchsia-400/45 bg-slate-950/88 hover:bg-fuchsia-950/70 backdrop-blur-xl shadow-2xl flex items-center gap-2.5 text-xs text-white transition"
          >
            <span className="w-2 h-2 rounded-full bg-fuchsia-400 animate-pulse" />
            <span className="font-semibold">
              {djState.nowPlaying ? djState.nowPlaying.title.slice(0, 26) : '🎧 DJ Solaris · Request Song'}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 text-fuchsia-200 text-[10px] font-bold">
              {djState.queue.length > 0 ? `${djState.queue.length} queued` : 'Queue'}
            </span>
          </button>
          <button
            onClick={() => {
              ambientRef.current?.forcePlayPartyAudio(false);
              window.dispatchEvent(new CustomEvent('nw-party-burst'));
            }}
            title="Launch fireworks & confetti burst on Party Island"
            className="px-3 py-2 rounded-2xl border border-cyan-400/45 bg-slate-950/88 hover:bg-cyan-950/70 backdrop-blur-xl shadow-2xl flex items-center gap-1.5 text-xs font-semibold text-cyan-200 transition"
          >
            <span>🎆</span>
            <span>Burst FX</span>
          </button>
          {partyAudioBlocked && !audioHardMuted && (
            <button
              onClick={() => ambientRef.current?.forcePlayPartyAudio(true)}
              className="px-3 py-2 rounded-2xl border border-amber-400/60 bg-amber-500/20 hover:bg-amber-500/35 backdrop-blur-xl shadow-2xl flex items-center gap-1.5 text-xs font-bold text-amber-200 animate-pulse transition"
            >
              <span>🔊</span>
              <span>Tap to Hear DJ</span>
            </button>
          )}
        </div>
      )}

      {/* DJ Solaris YouTube-Only Song Request Queue Modal */}
      {showDJModal && user && (
        <DJQueueModal
          djState={djState}
          user={{ id: user.id, display_name: user.display_name, email: user.email }}
          onClose={() => setShowDJModal(false)}
          onSuccess={(msg) => {
            ambientRef.current?.forcePlayPartyAudio(true);
            toast({ title: msg, variant: 'success' });
          }}
        />
      )}

      {/* Character Selection Modal (shown after every login & from dock) */}
      {showCharacterPicker && (
        <CharacterPicker
          currentStyle={user?.avatar_style}
          userEmail={user?.email}
          exclusiveRole={(user as any)?.exclusive_role}
          onSelect={handleSelectCharacter}
          onClose={() => {
            sessionStorage.removeItem('nw_pick_character');
            setShowCharacterPicker(false);
          }}
        />
      )}

      {/* Active Domain Expansion Dimension Banner & Caster Release Control! */}
      {(() => {
        const mySock = wmRef.current?.getSocket()?.id;
        const myPos = wmRef.current?.getState().position;
        const myDom = activeDomains.find((d) => d.casterId === mySock);
        const trappedDom = !myDom && myPos
          ? activeDomains.find((d) => Math.hypot(myPos.x - d.x, myPos.z - d.z) <= (d.radius || 16))
          : undefined;
        if (myDom) {
          return (
            <div className="fixed top-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-2xl border border-red-400/70 bg-slate-950/95 backdrop-blur-xl shadow-2xl pointer-events-auto">
              <span className="text-xs font-semibold text-white">
                🌌 Your Domain Expansion is Active ({myDom.powerId.replace(/_/g, ' ')})
              </span>
              <button
                onClick={releaseMyDomain}
                className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow transition"
              >
                ⛔ Release Domain [X]
              </button>
            </div>
          );
        }
        if (trappedDom) {
          return (
            <div className="fixed top-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-4 py-2 rounded-2xl border border-purple-400/60 bg-slate-950/92 backdrop-blur-xl shadow-2xl pointer-events-none">
              <span className="text-xs font-semibold text-purple-200">
                🌀 Trapped in {trappedDom.casterName}&apos;s Domain — cannot leave until released
              </span>
            </div>
          );
        }
        return null;
      })()}

      {/* Live Signature Power Dialogue Subtitle Banner (positioned cleanly above dock, zero toast overlap!) */}
      {activeDialogue && (
        <div
          style={{
            borderColor: `${activeDialogue.color}88`,
            bottom: 'max(108px, calc(env(safe-area-inset-bottom) + 98px))',
          }}
          className="fixed left-1/2 -translate-x-1/2 z-40 max-w-[90vw] px-5 py-2.5 rounded-2xl border bg-slate-950/90 backdrop-blur-xl shadow-2xl pointer-events-none flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <span className="text-xl shrink-0">{activeDialogue.icon}</span>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: activeDialogue.color }}>
              {activeDialogue.name}
            </div>
            <div className="text-sm font-medium text-white italic truncate">“{activeDialogue.text}”</div>
          </div>
        </div>
      )}

      {/* Signature Character Powers Popover (Founder always; Co-Founders only when Founder allows!) */}
      {showPowers && canUsePowers && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[min(94vw,520px)] p-2.5 rounded-2xl border border-amber-400/40 bg-slate-950/92 backdrop-blur-xl shadow-2xl pointer-events-auto">
          <div className="flex items-center justify-between px-1.5 pb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" /> Signature Powers · Keys 1–{myPowers.length}
            </span>
            <button onClick={() => setShowPowers(false)} className="text-[11px] text-slate-400 hover:text-white">Close</button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-2 gap-1.5">
            {myPowers.map((pw, idx) => (
              <button
                key={pw.id}
                onClick={() => triggerPower(pw)}
                className="group text-left px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 hover:border-amber-300/40 transition flex items-start gap-2.5"
              >
                <span className="text-lg leading-none mt-0.5">{pw.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-white truncate">{pw.label}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-amber-200 font-mono shrink-0">{idx + 1}</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate mt-0.5">“{pw.dialogue}”</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Character Actions & Emotes Popover */}
      {showEmotes && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 grid grid-cols-4 gap-1.5 p-2 rounded-2xl border border-[#d4a373]/30 bg-slate-950/90 backdrop-blur-xl shadow-2xl pointer-events-auto">
          {[
            { id: 'wave', label: '👋 Wave' },
            { id: 'clap', label: '👏 Clap' },
            { id: 'cheer', label: '🙌 Cheer' },
            { id: 'dance', label: '💃 Dance' },
            { id: 'sit', label: '🪑 Sit' },
            { id: 'bow', label: '🙇 Bow' },
            { id: 'spin', label: '🌀 Spin' },
            { id: 'nod', label: '😊 Nod' },
          ].map((e) => (
            <button
              key={e.id}
              onClick={() => triggerEmote(e.id)}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-xs text-white whitespace-nowrap transition"
            >
              {e.label}
            </button>
          ))}
        </div>
      )}

      {/* Bottom Floating Glass Action Dock (horizontally scrollable & safe-area aware on phones!) */}
      <div
        style={{ bottom: 'max(12px, env(safe-area-inset-bottom))' }}
        className="fixed left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 sm:gap-1.5 p-1.5 sm:p-2 max-w-[calc(100vw-16px)] overflow-x-auto no-scrollbar rounded-2xl border border-[#d4a373]/30 bg-slate-950/88 backdrop-blur-xl shadow-2xl pointer-events-auto"
      >
        <button
          data-tour="mic"
          onClick={toggleMic}
          title={isMutedByHost ? 'Muted by host' : muted ? 'Enable spatial mic' : 'Mute mic'}
          className={`relative px-3 sm:px-3.5 h-10 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition ${
            isMutedByHost
              ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-not-allowed'
              : muted
              ? 'bg-white/10 text-slate-200 hover:bg-white/20'
              : speaking
              ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/30'
              : 'bg-emerald-500/25 border border-emerald-400/40 text-emerald-100'
          }`}
        >
          {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span className="hidden sm:inline">{isMutedByHost ? 'Muted' : muted ? 'Mic Off' : 'Live'}</span>
          {nearbyVoiceCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-black/30 text-[10px]">{nearbyVoiceCount}</span>
          )}
        </button>

        {canScreenShare &&
          (hasScreenSharePermission ? (
            <button
              data-tour="share"
              onClick={toggleStageShare}
              title={
                hostStageActive && !isHost
                  ? 'Host is currently presenting on Stage'
                  : 'Broadcast screen to Amphitheater Stage'
              }
              disabled={hostStageActive && !isHost}
              className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition disabled:opacity-45 disabled:cursor-not-allowed ${
                stageStream ? 'bg-[#d4a373] text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              <MonitorUp className="w-4 h-4" />
              <span className="hidden md:inline">{stageStream ? 'Sharing' : 'Share'}</span>
            </button>
          ) : inPrivateCircle && !hostStageActive ? (
            <button
              data-tour="share"
              onClick={() => void toggleCircleScreenShare()}
              title="Share screen privately inside this circle only"
              className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition ${
                circleShareStream ? 'bg-amber-400 text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
              }`}
            >
              <MonitorUp className="w-4 h-4" />
              <span className="hidden md:inline">{circleShareStream ? 'Sharing' : 'Circle Share'}</span>
            </button>
          ) : null)}

        {isHost && (
          <button
            onClick={() => {
              setShowHostMenu((v) => !v);
              setShowCircleMenu(false);
              setShowEmotes(false);
              setShowPowers(false);
            }}
            title="Host Controls (Broadcast Voice, Mute All, Screen Share Access)"
            className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold shrink-0 transition ${
              showHostMenu || isBroadcasting || hostControls.membersMuted
                ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/30'
                : 'bg-amber-400/18 border border-amber-400/45 text-amber-200 hover:bg-amber-400/28'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span className="hidden sm:inline">Host</span>
          </button>
        )}

        <button
          data-tour="emotes"
          onClick={() => {
            setShowEmotes((v) => !v);
            setShowPowers(false);
          }}
          title="Character Actions & Emotes"
          className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition ${
            showEmotes ? 'bg-[#d4a373] text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
          }`}
        >
          <Smile className="w-4 h-4" />
        </button>

        {canUsePowers && (
          <button
            data-tour="powers"
            onClick={() => {
              setShowPowers((v) => !v);
              setShowEmotes(false);
            }}
            title="Unique Character Powers (Hotkeys 1–4)"
            className={`h-10 px-3 rounded-xl flex items-center gap-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
              showPowers
                ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/30'
                : 'bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30'
            }`}
          >
            <Zap className="w-4 h-4" />
            <span className="hidden sm:inline">Powers</span>
          </button>
        )}

        <button
          data-tour="character"
          onClick={() => setShowCharacterPicker(true)}
          title="Change Character"
          className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition ${
            showCharacterPicker ? 'bg-[#d4a373] text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
          }`}
        >
          <Shirt className="w-4 h-4" />
          <span className="hidden md:inline">Character</span>
        </button>

        <div className="w-px h-6 bg-white/15 mx-0.5" />

        <button
          data-tour="people"
          onClick={() => togglePanel('people')}
          className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition ${
            activePanel === 'people' ? 'bg-[#d4a373] text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
          }`}
        >
          <Users className="w-4 h-4" />
          <span className="hidden sm:inline">People</span>
        </button>

        <button
          data-tour="chat"
          onClick={() => togglePanel('chat')}
          className={`relative h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition ${
            activePanel === 'chat' ? 'bg-[#d4a373] text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span className="hidden sm:inline">Chat</span>
          {unreadChat > 0 && activePanel !== 'chat' && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] leading-none flex items-center justify-center font-bold shadow-lg ring-2 ring-slate-950">
              {unreadChat > 99 ? '99+' : unreadChat}
            </span>
          )}
        </button>

        <button
          data-tour="circle"
          onClick={() => setShowCircleMenu((v) => !v)}
          title="Create a soundproof private voice circle"
          className={`h-10 px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition ${
            activeCircleId
              ? 'bg-emerald-500 text-slate-950 font-semibold'
              : showCircleMenu
              ? 'bg-emerald-500/30 border border-emerald-400/50 text-emerald-100'
              : 'bg-white/8 text-slate-200 hover:bg-white/15'
          }`}
        >
          <CircleDot className="w-4 h-4" />
          <span className="hidden sm:inline">{activeCircleId ? 'In Circle' : 'Circle'}</span>
        </button>

        {(isFounder || eventState.eventsTabVisible) && (
          <button
            onClick={() => togglePanel('events')}
            className={`h-10 px-2.5 sm:px-3 rounded-xl flex items-center gap-1.5 text-xs font-medium shrink-0 transition ${
              activePanel === 'events' ? 'bg-[#d4a373] text-slate-950' : 'bg-white/8 text-slate-200 hover:bg-white/15'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span className="hidden sm:inline">Events</span>
          </button>
        )}

        <div className="w-px h-6 bg-white/15 mx-0.5 shrink-0" />

        <button
          data-tour="leave"
          onClick={requestLeave}
          title="Leave NetWorld"
          aria-label="Leave NetWorld"
          className="h-10 px-4 sm:px-5 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center gap-1.5 shadow-lg shadow-rose-900/40 shrink-0 transition"
        >
          <PhoneOff className="w-4 h-4" />
          <span className="hidden md:inline text-xs font-semibold">Leave</span>
        </button>
      </div>

      {/* Short 20-sec Exit Feedback Modal (for Explorers & Co-Founders on Leave) */}
      {showFeedbackExit && (
        <FeedbackModal
          user={user}
          userRole={userRole}
          onFinishLeave={handleLeaveWorld}
          onCancel={() => setShowFeedbackExit(false)}
        />
      )}

      {/* Feedback Dashboard (Founder & Co-Founders Only) */}
      {showFeedbackDashboard && canViewFeedback && (
        <FeedbackDashboardModal onClose={() => setShowFeedbackDashboard(false)} />
      )}

      {/* Pre-Launch Celebration Event Controls, Fireworks Button, Treasure Hunt Tracker & Live Leaderboard */}
      {user?.id && (
        <PreLaunchEventUI
          isFounder={isFounder}
          userId={user.id}
          eventState={eventState}
          huntState={huntState}
          leaderboard={leaderboard}
          foundCount={foundCount}
          myCompletedMs={myCompletedMs}
          nearClueDist={nearClueDist}
          onCollectClue={handleCollectClue}
          onLaunchFireworks={handleLaunchFireworks}
          fireworkCooldownSec={fireworkCooldownSec}
          onToast={(msg, variant = 'default') => toast({ title: msg, variant })}
        />
      )}

      {/* First-Time Login Quick Tutorial (re-openable anytime from top-right ? button) */}
      {showTutorial && (
        <WelcomeTutorialModal
          userName={user?.display_name}
          hasPowers={canUsePowers}
          isMobile={isMobileDevice}
          onClose={closeTutorial}
        />
      )}

      {!showFeedbackExit && <RotatePhonePrompt />}
    </div>
  );
}
