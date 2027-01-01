import {
  ref,
  set,
  update,
  push,
  remove,
  onValue,
  onChildAdded,
  onDisconnect,
  off,
  type DatabaseReference,
} from 'firebase/database';
import { rtdb } from '@/lib/firebase';

export interface RTSocketLike {
  id: string;
  connected: boolean;
  on: (event: string, fn: (...args: any[]) => void) => void;
  off: (event: string, fn?: (...args: any[]) => void) => void;
  emit: (event: string, data?: any, cb?: (res?: any) => void) => void;
  disconnect: () => void;
}

/**
 * Zero-server real-time multiplayer transport backed by Firebase Realtime Database!
 * Provides a Socket.IO-compatible interface so avatars, animations, Voice Circles,
 * circle invites, WebRTC spatial audio/video signaling & WhatsApp chat ALL work
 * seamlessly across devices on https://networld-virtual.web.app with zero extra server!
 */
export class RealtimeSyncSocket implements RTSocketLike {
  public id: string;
  public connected = true;

  private user: any;
  private listeners = new Map<string, Set<(...args: any[]) => void>>();
  private pendingSignals: Array<{ event: string; payload: any }> = [];
  private refs: DatabaseReference[] = [];
  private myCircleId: string | null = null;
  private lastMoveSent = 0;
  private circleMemberCache = new Map<string, Set<string>>(); // circleId -> Set<socketId>
  private circleMetaCache = new Map<string, { isPrivate: boolean; ownerId: string; invited: Set<string> }>();
  private socketCircleCache = new Map<string, string>(); // socketId -> circleId
  private heartbeatTimer: number | null = null;
  private otherOnlineCount = 0;
  private clearedEmptyChatOnJoin = false;
  private stateSnapshot = {
    position: { x: 0, y: 0, z: 14 },
    rotation: { x: 0, y: Math.PI, z: 0 },
    animation: 'idle',
    muted: true,
    speaking: false,
  };

  constructor(user: any) {
    this.user = user;
    this.id = `rt-${user?.id?.slice(0, 8) || 'guest'}-${Math.random().toString(36).slice(2, 7)}`;
    this.start();
  }

  on(event: string, fn: (...args: any[]) => void) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(fn);
    if (event === 'prox_offer' || event === 'prox_answer' || event === 'prox_ice') {
      const remaining: Array<{ event: string; payload: any }> = [];
      for (const sig of this.pendingSignals) {
        if (sig.event === event) {
          try {
            fn(sig.payload);
          } catch (e) {
            console.error(`[RealtimeSync:${event}]`, e);
          }
        } else {
          remaining.push(sig);
        }
      }
      this.pendingSignals = remaining;
    }
  }

  off(event: string, fn?: (...args: any[]) => void) {
    if (!fn) this.listeners.delete(event);
    else this.listeners.get(event)?.delete(fn);
  }

  private fire(event: string, ...args: any[]) {
    const fns = this.listeners.get(event);
    if ((!fns || fns.size === 0) && (event === 'prox_offer' || event === 'prox_answer' || event === 'prox_ice')) {
      this.pendingSignals.push({ event, payload: args[0] });
      if (this.pendingSignals.length > 60) this.pendingSignals.shift();
      return;
    }
    fns?.forEach((fn) => {
      try {
        fn(...args);
      } catch (e) {
        console.error(`[RealtimeSync:${event}]`, e);
      }
    });
  }

  private start() {
    const myRef = ref(rtdb, `presence/${this.id}`);
    const payload = {
      socketId: this.id,
      userId: this.user?.id || this.id,
      display_name: this.user?.display_name || 'Guest',
      profession: this.user?.profession || 'Explorer',
      avatar_style: this.user?.avatar_style || 'architect',
      avatar_colors: this.user?.avatar_colors || JSON.stringify(['#283645', '#d4a373']),
      position: this.stateSnapshot.position,
      rotation: this.stateSnapshot.rotation,
      animation: this.stateSnapshot.animation,
      muted: true,
      speaking: false,
      circleId: null,
      updatedAt: Date.now(),
    };

    // Automatic cleanup when friend closes tab or disconnects!
    onDisconnect(myRef).remove().catch(() => {});
    set(myRef, payload).catch((e) => console.warn('[RTDB presence]', e));

    // Gentle heartbeat so active idle players stay fresh while ghost sessions expire cleanly
    this.heartbeatTimer = window.setInterval(() => {
      if (!this.connected) return;
      update(myRef, { updatedAt: Date.now() }).catch(() => {});
    }, 60_000);

    // Fire virtual region_joined immediately so World3D & HUD hydrate cleanly
    setTimeout(() => {
      if (!this.connected) return;
      this.fire('connect');
      this.fire('auth_ok', this.user);
    }, 0);

    // 1) Watch ALL online players across the world — DEDUPLICATED BY userId & DIFF-BASED!
    const presenceRef = ref(rtdb, 'presence');
    this.refs.push(presenceRef);
    let known = new Set<string>();
    const peerCache = new Map<string, { moveKey: string; avatarKey: string; voiceKey: string }>();
    const myUserId = this.user?.id || this.id;
    onValue(presenceRef, (snap) => {
      const val = snap.val() || {};
      const nowMs = Date.now();
      // Step A: keep ONLY the single freshest presence record per userId (prevents duplicate avatars on refresh/2nd tab!)
      const freshestByUid = new Map<string, any>();
      for (const sid of Object.keys(val)) {
        const u = val[sid];
        if (!u || !u.socketId) {
          // Clean up malformed orphan nodes
          if (sid !== this.id && u?.updatedAt && nowMs - u.updatedAt > 60_000) {
            remove(ref(rtdb, `presence/${sid}`)).catch(() => {});
          }
          continue;
        }
        // Remove stale ghosts (> 25 minutes without heartbeat)
        if (u.updatedAt && nowMs - u.updatedAt > 1_500_000) continue;
        // Remove older duplicate tabs belonging to ME immediately!
        if (u.userId && u.userId === myUserId && sid !== this.id) {
          remove(ref(rtdb, `presence/${sid}`)).catch(() => {});
          continue;
        }
        const uidKey = u.userId || sid;
        const prevFresh = freshestByUid.get(uidKey);
        if (!prevFresh || (u.updatedAt || 0) >= (prevFresh.updatedAt || 0)) {
          freshestByUid.set(uidKey, u);
        }
      }

      const nextIds = new Set<string>();
      const othersCount = Array.from(freshestByUid.values()).filter((u) => u.socketId !== this.id).length;
      this.otherOnlineCount = othersCount;
      // Auto-delete stale chat when entering an empty world (no other users present!)
      if (!this.clearedEmptyChatOnJoin) {
        this.clearedEmptyChatOnJoin = true;
        if (othersCount === 0) {
          remove(ref(rtdb, 'chat')).catch(() => {});
        }
      }
      for (const u of freshestByUid.values()) {
        const sid = u.socketId;
        nextIds.add(sid);
        if (sid === this.id) continue;
        const moveKey = `${u.position?.x?.toFixed?.(2) ?? u.position?.x}|${u.position?.y?.toFixed?.(2) ?? u.position?.y}|${u.position?.z?.toFixed?.(2) ?? u.position?.z}|${u.rotation?.y?.toFixed?.(2) ?? u.rotation?.y}|${u.animation}`;
        const avatarKey = `${u.avatar_style}|${u.avatar_colors}`;
        const voiceKey = `${u.muted ? 1 : 0}|${u.speaking ? 1 : 0}`;
        if (!known.has(sid)) {
          peerCache.set(sid, { moveKey, avatarKey, voiceKey });
          this.fire('user_joined', u);
        } else {
          const prev = peerCache.get(sid);
          if (!prev || prev.moveKey !== moveKey) {
            this.fire('user_moved', {
              socketId: sid,
              userId: u.userId,
              position: u.position,
              rotation: u.rotation,
              animation: u.animation,
            });
          }
          if (!prev || prev.avatarKey !== avatarKey) {
            this.fire('user_avatar_updated', {
              socketId: sid,
              userId: u.userId,
              avatar_style: u.avatar_style,
              avatar_colors: u.avatar_colors,
            });
          }
          if (!prev || prev.voiceKey !== voiceKey) {
            this.fire('user_voice_state', {
              socketId: sid,
              userId: u.userId,
              muted: Boolean(u.muted),
              speaking: Boolean(u.speaking),
            });
          }
          peerCache.set(sid, { moveKey, avatarKey, voiceKey });
        }
      }
      // Notify departures
      for (const oldId of known) {
        if (oldId !== this.id && !nextIds.has(oldId)) {
          peerCache.delete(oldId);
          this.fire('user_left', { socketId: oldId });
        }
      }
      known = nextIds;
    });

    // 2) Watch ALL Open Unlimited Voice Circles live!
    const circlesRef = ref(rtdb, 'circles');
    this.refs.push(circlesRef);
    onValue(circlesRef, (snap) => {
      const val = snap.val() || {};
      const list: any[] = [];
      this.circleMemberCache.clear();
      this.circleMetaCache.clear();
      this.socketCircleCache.clear();
      for (const cid of Object.keys(val)) {
        const c = val[cid];
        if (!c || !c.id) continue;
        const membersObj = c.members || {};
        const membersArr = Object.keys(membersObj).filter((k) => Boolean(membersObj[k]));
        const invitedObj = c.invited || {};
        const invitedArr = Object.keys(invitedObj).filter((k) => Boolean(invitedObj[k]));
        const isPrivate = Boolean(c.isPrivate);
        // Auto-delete empty circles (after 3s creation grace) so empty rings never pile up!
        if (membersArr.length === 0) {
          const ageMs = Date.now() - (Number(c.createdAt) || 0);
          if (ageMs > 3000) {
            remove(ref(rtdb, `circles/${cid}`)).catch(() => {});
            continue;
          }
        }
        const mSet = new Set(membersArr);
        this.circleMemberCache.set(cid, mSet);
        this.circleMetaCache.set(cid, {
          isPrivate,
          ownerId: String(c.ownerId || ''),
          invited: new Set(invitedArr),
        });
        membersArr.forEach((sid) => this.socketCircleCache.set(sid, cid));
        const dynamicRadius = Math.round(Math.max(3.2, 2.2 + 1.35 * Math.sqrt(Math.max(1, membersArr.length))) * 10) / 10;
        list.push({
          id: c.id,
          name: c.name,
          ownerId: c.ownerId,
          ownerName: c.ownerName,
          x: Number(c.x) || 0,
          z: Number(c.z) || 0,
          radius: dynamicRadius,
          members: membersArr,
          isPrivate,
          invited: invitedArr,
        });
      }
      this.fire('circles_updated', list);
    });

    // 3) Watch incoming circle invites for ME
    const myInvitesRef = ref(rtdb, `invites/${this.id}`);
    this.refs.push(myInvitesRef);
    onDisconnect(myInvitesRef).remove().catch(() => {});
    onChildAdded(myInvitesRef, (snap) => {
      const inv = snap.val();
      if (inv?.circleId) {
        this.fire('circle_invite', inv);
      }
      remove(snap.ref).catch(() => {});
    });

    // 4) Watch incoming WebRTC signaling (voice circles + video calls!)
    const mySignalsRef = ref(rtdb, `signals/${this.id}`);
    this.refs.push(mySignalsRef);
    onDisconnect(mySignalsRef).remove().catch(() => {});
    onChildAdded(mySignalsRef, (snap) => {
      const sig = snap.val();
      if (sig?.event) {
        const { event, ...rest } = sig;
        // Let ProximityVoiceManager handle circle isolation cleanly (avoids race drops during circle join/leave!)
        this.fire(event, rest);
      }
      remove(snap.ref).catch(() => {});
    });

    // 5) Watch live Stage Screen-Share presenter across ALL users!
    const stageRef = ref(rtdb, 'stage/presenter');
    this.refs.push(stageRef);
    onValue(stageRef, (snap) => {
      const info = snap.val();
      this.fire('stage_presenter', info && info.active ? info : null);
    });

    // 6) Watch real-time Character Signature Power Actions (ignore stale history!)
    const powersStartedAt = Date.now();
    const powerRef = ref(rtdb, 'powerActions');
    this.refs.push(powerRef);
    onChildAdded(powerRef, (snap) => {
      const p = snap.val();
      if (!p || !p.powerId) return;
      if (p.ts && p.ts < powersStartedAt - 1500) return;
      if (p.from === this.id) return; // already played instantaneously locally
      this.fire('power_action', p);
    });

    // 7) Watch active Domain Expansion dimensions across the world!
    const domainsRef = ref(rtdb, 'domains');
    this.refs.push(domainsRef);
    onValue(domainsRef, (snap) => {
      const val = snap.val() || {};
      const list = Object.values(val).filter((d: any) => d && d.casterId && d.powerId);
      this.fire('domains_updated', list);
    });
  }

  emit(event: string, data: any = {}, cb?: (res?: any) => void) {
    if (!this.connected) return;

    if (event === 'join_region') {
      const region = {
        id: 'region-plaza-1',
        name: 'Welcome Plaza',
        type: 'plaza',
        capacity: 500,
        population: 1,
        occupancy: 0.01,
        worldX: 0,
        worldZ: 0,
        hasCapacity: true,
      };
      this.fire('region_joined', {
        regionId: region.id,
        region,
        me: {
          socketId: this.id,
          userId: this.user?.id || this.id,
          display_name: this.user?.display_name || 'Guest',
          profession: this.user?.profession || 'Explorer',
          avatar_style: this.user?.avatar_style || 'architect',
          avatar_colors: this.user?.avatar_colors || JSON.stringify(['#283645', '#d4a373']),
          position: this.stateSnapshot.position,
          rotation: this.stateSnapshot.rotation,
          animation: this.stateSnapshot.animation,
          muted: this.stateSnapshot.muted,
          speaking: this.stateSnapshot.speaking,
        },
        others: [],
        circles: [],
      });
      return;
    }

    if (event === 'move') {
      const now = Date.now();
      this.stateSnapshot.position = data.position || this.stateSnapshot.position;
      this.stateSnapshot.rotation = data.rotation || this.stateSnapshot.rotation;
      this.stateSnapshot.animation = data.animation || 'idle';
      if (now - this.lastMoveSent < 85) return; // Smooth ~12 Hz RTDB throttle
      this.lastMoveSent = now;
      update(ref(rtdb, `presence/${this.id}`), {
        position: this.stateSnapshot.position,
        rotation: this.stateSnapshot.rotation,
        animation: this.stateSnapshot.animation,
        updatedAt: now,
      }).catch(() => {});
      return;
    }

    if (event === 'gesture') {
      this.stateSnapshot.animation = data.animation || 'idle';
      update(ref(rtdb, `presence/${this.id}`), {
        animation: this.stateSnapshot.animation,
        updatedAt: Date.now(),
      }).catch(() => {});
      return;
    }

    if (event === 'update_avatar') {
      this.user = { ...this.user, avatar_style: data.avatar_style, avatar_colors: data.avatar_colors };
      update(ref(rtdb, `presence/${this.id}`), {
        avatar_style: data.avatar_style,
        avatar_colors: data.avatar_colors,
        updatedAt: Date.now(),
      }).catch(() => {});
      return;
    }

    if (event === 'voice_state') {
      this.stateSnapshot.muted = Boolean(data.muted);
      this.stateSnapshot.speaking = Boolean(data.speaking);
      update(ref(rtdb, `presence/${this.id}`), {
        muted: this.stateSnapshot.muted,
        speaking: this.stateSnapshot.speaking,
        updatedAt: Date.now(),
      }).catch(() => {});
      return;
    }

    if (event === 'circle_create') {
      const id = `circle-${Math.random().toString(36).slice(2, 9)}`;
      const name = String(data.name || `${this.user?.display_name || 'Open'}'s Circle`).slice(0, 40);
      const radius = Math.round(Math.max(3.2, 2.2 + 1.35 * Math.sqrt(1)) * 10) / 10;
      const x = Number.isFinite(data.x) ? data.x : this.stateSnapshot.position.x;
      const z = Number.isFinite(data.z) ? data.z : this.stateSnapshot.position.z;
      const ownerId = this.user?.id || this.id;
      const isPrivate = Boolean(data.isPrivate);
      const invitedMap: Record<string, boolean> = { [ownerId]: true };
      if (Array.isArray(data.invitedUserIds)) {
        for (const uid of data.invitedUserIds) {
          if (uid) invitedMap[String(uid)] = true;
        }
      }

      if (this.myCircleId) {
        remove(ref(rtdb, `circles/${this.myCircleId}/members/${this.id}`)).catch(() => {});
      }
      this.myCircleId = id;
      const circleRef = ref(rtdb, `circles/${id}`);
      set(circleRef, {
        id,
        name,
        ownerId,
        ownerName: this.user?.display_name || 'Guest',
        x,
        z,
        radius,
        isPrivate,
        invited: invitedMap,
        members: { [this.id]: true },
        createdAt: Date.now(),
      }).catch(() => {});
      onDisconnect(ref(rtdb, `circles/${id}/members/${this.id}`)).remove().catch(() => {});
      update(ref(rtdb, `presence/${this.id}`), { circleId: id }).catch(() => {});
      cb?.({ ok: true, circleId: id, isPrivate });
      return;
    }

    if (event === 'circle_join') {
      const cid = data.circleId;
      if (!cid) return cb?.({ ok: false });
      const meta = this.circleMetaCache.get(cid);
      const myUid = this.user?.id || this.id;
      // Enforce Private (Invite-Only) circles!
      if (meta?.isPrivate && meta.ownerId !== myUid && !meta.invited.has(myUid)) {
        cb?.({ ok: false, error: 'This circle is private — invite required.' });
        return;
      }
      if (this.myCircleId && this.myCircleId !== cid) {
        remove(ref(rtdb, `circles/${this.myCircleId}/members/${this.id}`)).catch(() => {});
      }
      this.myCircleId = cid;
      set(ref(rtdb, `circles/${cid}/members/${this.id}`), true).catch(() => {});
      onDisconnect(ref(rtdb, `circles/${cid}/members/${this.id}`)).remove().catch(() => {});
      update(ref(rtdb, `presence/${this.id}`), { circleId: cid }).catch(() => {});
      cb?.({ ok: true, circleId: cid });
      return;
    }

    if (event === 'circle_leave') {
      if (this.myCircleId) {
        const cid = this.myCircleId;
        const mSet = this.circleMemberCache.get(cid);
        this.myCircleId = null;
        remove(ref(rtdb, `circles/${cid}/members/${this.id}`))
          .then(() => {
            if (!mSet || (mSet.size <= 1 && mSet.has(this.id))) {
              remove(ref(rtdb, `circles/${cid}`)).catch(() => {});
            }
          })
          .catch(() => {});
        update(ref(rtdb, `presence/${this.id}`), { circleId: null }).catch(() => {});
      }
      return;
    }

    if (event === 'circle_set_private') {
      const cid = data.circleId;
      if (!cid) return cb?.({ ok: false });
      const nextPriv = Boolean(data.isPrivate);
      const patch: Record<string, any> = { isPrivate: nextPriv };
      const myUid = this.user?.id || this.id;
      if (nextPriv) {
        patch[`invited/${myUid}`] = true;
        if (Array.isArray(data.invitedUserIds)) {
          for (const uid of data.invitedUserIds) {
            if (uid) patch[`invited/${String(uid)}`] = true;
          }
        }
      }
      update(ref(rtdb, `circles/${cid}`), patch).catch(() => {});
      cb?.({ ok: true, isPrivate: nextPriv });
      return;
    }

    if (event === 'circle_close') {
      const cid = data.circleId;
      if (!cid) return;
      remove(ref(rtdb, `circles/${cid}`)).catch(() => {});
      if (this.myCircleId === cid) this.myCircleId = null;
      return;
    }

    if (event === 'circle_invite') {
      const { toSocketId, toUserId, circleId } = data;
      if (!toSocketId || !circleId) return;
      // Grant persistent entry permission so the invited friend can click Join or walk straight in!
      if (toUserId) {
        set(ref(rtdb, `circles/${circleId}/invited/${toUserId}`), true).catch(() => {});
      }
      push(ref(rtdb, `invites/${toSocketId}`), {
        circleId,
        circleName: data.circleName || 'Private Circle',
        fromName: this.user?.display_name || 'A friend',
        createdAt: Date.now(),
      }).catch(() => {});
      return;
    }

    // Live Stage Screen-Share presenter state (auto-cleared on tab close!)
    if (event === 'screen_share_state') {
      const stageRef = ref(rtdb, 'stage/presenter');
      if (data.sharing) {
        set(stageRef, {
          socketId: this.id,
          userId: this.user?.id || this.id,
          name: this.user?.display_name || 'Presenter',
          mode: data.mode === 'livekit' ? 'livekit' : 'p2p',
          isHost: Boolean(data.isHost),
          active: true,
          ts: Date.now(),
        }).catch(() => {});
        onDisconnect(stageRef).remove().catch(() => {});
      } else {
        remove(stageRef).catch(() => {});
      }
      return;
    }

    // Forward WebRTC signals cleanly (voice circles + video calls + stage screen share!)
    if (
      event === 'prox_offer' ||
      event === 'prox_answer' ||
      event === 'prox_ice' ||
      event === 'call_invite' ||
      event === 'call_accept' ||
      event === 'call_decline' ||
      event === 'call_offer' ||
      event === 'call_answer' ||
      event === 'call_ice' ||
      event === 'call_end' ||
      event === 'stage_request' ||
      event === 'stage_offer' ||
      event === 'stage_answer' ||
      event === 'stage_ice'
    ) {
      if (!data.to) return;
      push(ref(rtdb, `signals/${data.to}`), {
        ...data,
        event,
        from: this.id,
        fromUserId: this.user?.id || this.id,
        fromName: this.user?.display_name || 'Guest',
        ts: Date.now(),
      }).catch(() => {});
      return;
    }

    // Real-time Character Signature Power Action broadcast to ALL nearby players!
    if (event === 'power_action') {
      const pRef = push(ref(rtdb, 'powerActions'));
      const payload = {
        id: pRef.key || `pw-${Date.now()}`,
        from: this.id,
        fromUserId: this.user?.id || this.id,
        fromName: this.user?.display_name || 'Guest',
        styleId: String(data.styleId || ''),
        powerId: String(data.powerId || ''),
        x: Number(data.x) || 0,
        y: Number(data.y) || 0,
        z: Number(data.z) || 0,
        yaw: Number(data.yaw) || 0,
        ts: Date.now(),
      };
      set(pRef, payload).catch(() => {});
      window.setTimeout(() => {
        remove(pRef).catch(() => {});
      }, 9000);
      return;
    }

    // Active Domain Expansion dimension open / release (auto-cleared on caster disconnect!)
    if (event === 'domain_open') {
      const domRef = ref(rtdb, `domains/${this.id}`);
      const payload = {
        casterId: this.id,
        casterName: this.user?.display_name || 'Caster',
        styleId: String(data.styleId || ''),
        powerId: String(data.powerId || ''),
        x: Number(data.x) || 0,
        y: Number(data.y) || 0,
        z: Number(data.z) || 0,
        yaw: Number.isFinite(Number(data.yaw)) ? Number(data.yaw) : Math.PI,
        radius: Number(data.radius) || 16,
        color: String(data.color || '#38bdf8'),
        secondaryColor: String(data.secondaryColor || '#6366f1'),
        startedAt: Date.now(),
      };
      set(domRef, payload).catch(() => {});
      onDisconnect(domRef).remove().catch(() => {});
      return;
    }

    if (event === 'domain_release') {
      remove(ref(rtdb, `domains/${this.id}`)).catch(() => {});
      return;
    }

    // Real-time WhatsApp chat messages over RTDB!
    if (event === 'chat_message') {
      const convId = data.conversationId || 'region-plaza-1';
      const msgRef = push(ref(rtdb, `chat/${convId}`));
      const msg = {
        id: msgRef.key || `m-${Date.now()}`,
        conversation_id: convId,
        sender_id: this.user?.id || this.id,
        sender_name: this.user?.display_name || 'Guest',
        body: String(data.body || '').slice(0, 1200),
        created_at: new Date().toISOString(),
        type: data.type || 'group',
      };
      set(msgRef, msg).catch(() => {});
    }
  }

  removeAllListeners(event?: string) {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
    return this;
  }

  disconnect() {
    this.connected = false;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.myCircleId) {
      const cid = this.myCircleId;
      const mSet = this.circleMemberCache.get(cid);
      remove(ref(rtdb, `circles/${cid}/members/${this.id}`)).catch(() => {});
      if (!mSet || (mSet.size <= 1 && mSet.has(this.id))) {
        remove(ref(rtdb, `circles/${cid}`)).catch(() => {});
      }
    }
    remove(ref(rtdb, `presence/${this.id}`)).catch(() => {});
    remove(ref(rtdb, `domains/${this.id}`)).catch(() => {});
    remove(ref(rtdb, `invites/${this.id}`)).catch(() => {});
    remove(ref(rtdb, `signals/${this.id}`)).catch(() => {});
    // When the last member leaves the world, wipe global chat cleanly!
    if (this.otherOnlineCount === 0) {
      remove(ref(rtdb, 'chat')).catch(() => {});
    }
    this.refs.forEach((r) => off(r));
    this.refs = [];
    this.fire('disconnect');
  }
}
