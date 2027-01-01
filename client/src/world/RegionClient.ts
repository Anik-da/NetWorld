import { io, type Socket } from 'socket.io-client';
import { RealtimeSyncSocket } from './RealtimeSync';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:4000';

export interface RegionUser {
  socketId: string;
  userId: string;
  display_name: string;
  headline?: string;
  profession?: string;
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  animation: string;
  avatar_style?: string;
  avatar_colors?: string;
  profile_picture?: string;
  muted?: boolean;
  speaking?: boolean;
  updated_at: number;
}

export interface RegionJoinedPayload {
  regionId: string;
  redirectedFrom?: string | null;
  region: {
    id: string;
    name: string;
    type: string;
    capacity: number;
    population: number;
    occupancy: number;
    worldX: number;
    worldZ: number;
    hasCapacity: boolean;
    isBusy?: boolean;
  };
  me: RegionUser;
  others: RegionUser[];
  interestList: RegionUser[];
}

interface RegionClientCallbacks {
  onAuthOk?: (user: any) => void;
  onAuthError?: (error: string) => void;
  onRegionJoined?: (payload: RegionJoinedPayload) => void;
  onUserJoined?: (user: RegionUser) => void;
  onUserLeft?: (data: { socketId: string; userId: string }) => void;
  onUserMoved?: (data: { socketId: string; userId: string; position: any; rotation: any; animation: string }) => void;
  onUserGesture?: (data: { socketId: string; userId: string; animation: string }) => void;
  onUserAvatarUpdated?: (data: { socketId: string; userId: string; avatar_style: string; avatar_colors: string }) => void;
  onCirclesUpdated?: (circles: any[]) => void;
  onUserVoiceState?: (data: { socketId: string; userId: string; muted: boolean; speaking: boolean }) => void;
  onInterestUpdate?: (data: { users: RegionUser[] }) => void;
  onRegionsUpdated?: (stats: any) => void;
  onRegionExpanded?: (data: any) => void;
  onChatMessage?: (msg: any) => void;
  onNotification?: (notif: any) => void;
  onEventUpdated?: (ev: any) => void;
  onCallInvite?: (data: { from: string; fromUserId: string; fromName: string }) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

/**
 * RegionClient: single authenticated Socket.IO connection for multiplayer
 * state, region transitions, chat, events, proximity voice & video signaling.
 */
export class RegionClient {
  private socket: Socket | null = null;
  private regionId: string | null = null;
  private authenticated = false;
  private cb: RegionClientCallbacks;

  constructor(cb: RegionClientCallbacks) {
    this.cb = cb;
  }

  connect(token: string, user?: any) {
    if (this.socket) this.disconnectClient();
    if (token.startsWith('fb:')) {
      this.socket = new RealtimeSyncSocket(user) as unknown as Socket;
    } else {
      this.socket = io(SOCKET_URL, {
        auth: { token },
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
      });
    }
    const s = this.socket;

    s.on('connect', () => {
      if (!token.startsWith('fb:')) s.emit('auth', { token });
      this.cb.onConnect?.();
    });
    s.on('connect_error', (err: any) => {
      this.cb.onAuthError?.(err.message || 'Connection failed');
    });
    s.on('auth_ok', (data: any) => {
      this.authenticated = true;
      this.cb.onAuthOk?.(data?.user || data);
    });
    s.on('auth_error', (data: any) => {
      this.authenticated = false;
      this.cb.onAuthError?.(data.error || 'Invalid token');
    });
    s.on('disconnect', () => {
      this.authenticated = false;
      this.cb.onDisconnect?.();
    });
    s.on('region_joined', (payload: RegionJoinedPayload) => {
      this.regionId = payload.regionId;
      this.cb.onRegionJoined?.(payload);
    });
    s.on('user_joined', (user: RegionUser) => this.cb.onUserJoined?.(user));
    s.on('user_left', (data) => this.cb.onUserLeft?.(data));
    s.on('user_moved', (data) => this.cb.onUserMoved?.(data));
    s.on('user_gesture', (data) => this.cb.onUserGesture?.(data));
    s.on('user_avatar_updated', (data) => this.cb.onUserAvatarUpdated?.(data));
    s.on('circles_updated', (data: any) => this.cb.onCirclesUpdated?.(Array.isArray(data) ? data : data?.circles || []));
    s.on('user_voice_state', (data) => this.cb.onUserVoiceState?.(data));
    s.on('interest_update', (data) => this.cb.onInterestUpdate?.(data));
    s.on('regions_updated', (stats) => this.cb.onRegionsUpdated?.(stats));
    s.on('region_expanded', (data) => this.cb.onRegionExpanded?.(data));
    s.on('chat_message', (msg) => this.cb.onChatMessage?.(msg));
    s.on('notification', (notif) => this.cb.onNotification?.(notif));
    s.on('event_updated', (ev) => this.cb.onEventUpdated?.(ev));
    s.on('call_invite', (data) => this.cb.onCallInvite?.(data));
  }

  joinRegion({
    regionId,
    position,
    rotation,
    animation,
    forceFreshPosition,
  }: {
    regionId: string;
    position?: { x: number; y: number; z: number };
    rotation?: { x: number; y: number; z: number };
    animation?: string;
    forceFreshPosition?: boolean;
  }) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('join_region', { regionId, position, rotation, animation, forceFreshPosition });
  }

  move(position: { x: number; y: number; z: number }, rotation: { x: number; y: number; z: number }, animation: string) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('move', { position, rotation, animation });
  }

  gesture(animation: string) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('gesture', { animation });
  }

  updateAvatar(avatar_style: string, avatar_colors: string) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('update_avatar', { avatar_style, avatar_colors });
  }

  createCircle(
    name: string,
    x: number,
    z: number,
    radius = 5.5,
    isPrivate = false,
    cb?: (res: any) => void,
    invitedUserIds?: string[]
  ) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('circle_create', { name, x, z, radius, isPrivate, invitedUserIds }, cb);
  }

  joinCircle(circleId: string, cb?: (res: any) => void) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('circle_join', { circleId }, cb);
  }

  leaveCircle() {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('circle_leave');
  }

  closeCircle(circleId: string) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('circle_close', { circleId });
  }

  voiceState(muted: boolean, speaking: boolean) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('voice_state', { muted, speaking });
  }

  sendChatMessage(payload: { conversationId: string; body: string; type: 'group' | 'dm'; recipientId?: string }) {
    if (!this.socket || !this.authenticated) return;
    this.socket.emit('chat_message', payload);
  }

  leaveRegion() {
    if (this.socket && this.regionId) {
      this.socket.emit('leave_region');
      this.regionId = null;
    }
  }

  disconnectClient() {
    this.leaveRegion();
    if (this.socket) {
      this.socket.removeAllListeners?.();
      this.socket.disconnect?.();
      this.socket = null;
    }
    this.authenticated = false;
    this.regionId = null;
  }

  getCurrentRegionId() {
    return this.regionId;
  }

  getSocket() {
    return this.socket;
  }

  isAuthenticated() {
    return this.authenticated;
  }
}
