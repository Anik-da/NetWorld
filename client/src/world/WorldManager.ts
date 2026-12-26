import { RegionClient, type RegionUser } from './RegionClient';
import { ChunkLoader, type ChunkSpec } from './ChunkLoader';

export interface WorldPosition {
  x: number;
  y: number;
  z: number;
}

export interface WorldState {
  regionId: string;
  region: any;
  me: RegionUser | null;
  others: RegionUser[];
  chunks: ChunkSpec[];
  onlineCount: number;
}

interface WorldManagerCallbacks {
  onStateChange?: (state: WorldState) => void;
  onChunkChange?: (toLoad: ChunkSpec[], toUnload: string[]) => void;
  onRegionJoined?: (regionId: string, region: any, redirectedFrom?: string | null) => void;
  onRegionsUpdated?: (stats: any) => void;
  onRegionExpanded?: (data: any) => void;
  onChatMessage?: (msg: any) => void;
  onNotification?: (notif: any) => void;
  onEventUpdated?: (ev: any) => void;
  onCallInvite?: (data: { from: string; fromUserId: string; fromName: string }) => void;
  onCirclesUpdated?: (circles: any[]) => void;
  onConnectionChange?: (connected: boolean) => void;
  onError?: (msg: string) => void;
}

const MOVE_SEND_INTERVAL_MS = 65; // ~15 Hz smooth network updates

export class WorldManager {
  private regionClient: RegionClient;
  private chunkLoader: ChunkLoader;
  private token: string | null = null;
  private user: any = null;
  private cb: WorldManagerCallbacks;

  private position: WorldPosition = { x: 0, y: 0, z: 12 };
  private rotation = { x: 0, y: Math.PI, z: 0 };
  private animation = 'idle';
  private others: RegionUser[] = [];
  private me: RegionUser | null = null;
  private region: any = null;
  private lastSentAt = 0;
  private lastSentKey = '';
  private desiredRegionId = 'region-plaza-1';

  constructor(cb: WorldManagerCallbacks) {
    this.cb = cb;
    this.chunkLoader = new ChunkLoader();
    this.regionClient = new RegionClient({
      onConnect: () => this.cb.onConnectionChange?.(true),
      onDisconnect: () => this.cb.onConnectionChange?.(false),
      onAuthOk: (user) => {
        this.user = { ...this.user, ...user };
        this.joinRegion({ regionId: this.desiredRegionId });
      },
      onAuthError: (msg) => this.cb.onError?.(msg),
      onRegionJoined: (payload) => {
        this.region = payload.region;
        this.desiredRegionId = payload.regionId;
        this.me = payload.me;
        this.position = { ...payload.me.position };
        this.rotation = { ...payload.me.rotation };
        this.animation = payload.me.animation;
        this.others = payload.others;
        if (Array.isArray((payload as any).circles)) this.cb.onCirclesUpdated?.((payload as any).circles);

        // Unload old chunks cleanly so new region's architecture rebuilds fresh
        const oldKeys = this.chunkLoader.getLoaded().map((c) => `${c.cx},${c.cz}`);
        this.chunkLoader.clear();
        if (oldKeys.length) this.cb.onChunkChange?.([], oldKeys);

        const { toLoad } = this.chunkLoader.update(this.position.x, this.position.z, payload.regionId);
        if (toLoad.length) this.cb.onChunkChange?.(toLoad, []);

        this._emitState();
        this.cb.onRegionJoined?.(payload.regionId, payload.region, payload.redirectedFrom);
      },
      onUserJoined: (user) => {
        this.others = [...this.others.filter((o) => o.socketId !== user.socketId), user];
        this._emitState();
      },
      onUserLeft: ({ socketId }) => {
        this.others = this.others.filter((o) => o.socketId !== socketId);
        this._emitState();
      },
      onUserMoved: (data) => {
        const target = this.others.find((o) => o.socketId === data.socketId);
        if (target) {
          target.position = data.position;
          target.rotation = data.rotation;
          if (data.animation) target.animation = data.animation;
          target.updated_at = Date.now();
        }
      },
      onUserGesture: (data) => {
        const target = this.others.find((o) => o.socketId === data.socketId);
        if (target) target.animation = data.animation;
      },
      onUserAvatarUpdated: (data) => {
        this.others = this.others.map((o) =>
          o.socketId === data.socketId ? { ...o, avatar_style: data.avatar_style, avatar_colors: data.avatar_colors } : o
        );
        this._emitState();
      },
      onUserVoiceState: (data) => {
        this.others = this.others.map((o) =>
          o.socketId === data.socketId ? { ...o, muted: data.muted, speaking: data.speaking } : o
        );
        this._emitState();
      },
      onInterestUpdate: ({ users }) => {
        this.others = users.map((u) => ({ ...u, updated_at: Date.now() }));
        this._emitState();
      },
      onRegionsUpdated: (stats) => this.cb.onRegionsUpdated?.(stats),
      onRegionExpanded: (data) => this.cb.onRegionExpanded?.(data),
      onChatMessage: (msg) => this.cb.onChatMessage?.(msg),
      onNotification: (notif) => this.cb.onNotification?.(notif),
      onEventUpdated: (ev) => this.cb.onEventUpdated?.(ev),
      onCallInvite: (data) => this.cb.onCallInvite?.(data),
      onCirclesUpdated: (circles) => this.cb.onCirclesUpdated?.(circles),
    });
  }

  setToken(token: string, user: any) {
    this.token = token;
    this.user = user;
  }

  connect() {
    if (!this.token) throw new Error('No auth token');
    this.regionClient.connect(this.token, this.user);
  }

  disconnect() {
    this.regionClient.disconnectClient();
  }

  joinRegion({ regionId, position, rotation, animation, forceFreshPosition }: {
    regionId: string;
    position?: WorldPosition;
    rotation?: { x: number; y: number; z: number };
    animation?: string;
    forceFreshPosition?: boolean;
  }) {
    this.desiredRegionId = regionId;
    this.regionClient.joinRegion({ regionId, position, rotation, animation, forceFreshPosition });
  }

  travelToRegion(regionId: string, spawnPosition?: WorldPosition) {
    // All 5 core Solarium islands live physically inside the same unified archipelago:
    // move straight onto that island's welcome walkway with ZERO disconnect or reload!
    const coreSpawns: Record<string, WorldPosition> = {
      'region-plaza-1': { x: 0, y: 0, z: 14 },
      'region-conference-1': { x: 0, y: 0, z: -84 + 16 },
      'region-lounge-1': { x: 84 - 16, y: 0, z: 0 },
      'region-hub-1': { x: -84 + 16, y: 0, z: 0 },
      'region-outdoor-1': { x: 0, y: 0, z: 84 - 16 },
    };
    const coreTarget = coreSpawns[regionId];
    if (coreTarget) {
      const targetPos = spawnPosition ?? coreTarget;
      this.position = { ...targetPos };
      if (this.me) this.me = { ...this.me, position: { ...targetPos } };
      this.regionClient.move(targetPos, this.rotation, 'idle');
      return;
    }
    this.joinRegion({
      regionId,
      position: spawnPosition ?? { x: 0, y: 0, z: 12 },
      rotation: { x: 0, y: Math.PI, z: 0 },
      animation: 'idle',
      forceFreshPosition: true,
    });
  }

  updatePosition(position: WorldPosition, rotation: { x: number; y: number; z: number }, animation: string) {
    this.position = position;
    this.rotation = rotation;
    this.animation = animation;
    const regionId = this.regionClient.getCurrentRegionId() || '';
    if (regionId) {
      const { toLoad, toUnload } = this.chunkLoader.update(position.x, position.z, regionId);
      if (toLoad.length || toUnload.length) {
        this.cb.onChunkChange?.(toLoad, toUnload);
      }
    }
    this.me = this.me ? { ...this.me, position, rotation, animation } : this.me;

    // Throttle network updates & skip redundant idle broadcasts
    const now = performance.now();
    const key = `${position.x.toFixed(2)},${position.z.toFixed(2)},${rotation.y.toFixed(2)},${animation}`;
    if (key !== this.lastSentKey && now - this.lastSentAt >= MOVE_SEND_INTERVAL_MS) {
      this.regionClient.move(position, rotation, animation);
      this.lastSentAt = now;
      this.lastSentKey = key;
    }
  }

  triggerGesture(animation: string) {
    this.animation = animation;
    if (this.me) this.me = { ...this.me, animation };
    this.regionClient.gesture(animation);
  }

  updateLocalAvatar(avatar_style: string, avatar_colors: string) {
    if (this.me) this.me = { ...this.me, avatar_style, avatar_colors };
    if (this.user) this.user = { ...this.user, avatar_style, avatar_colors };
    this.regionClient.updateAvatar(avatar_style, avatar_colors);
    this._emitState();
  }

  setVoiceState(muted: boolean, speaking: boolean) {
    if (this.me) this.me = { ...this.me, muted, speaking };
    this.regionClient.voiceState(muted, speaking);
  }

  private _emitState() {
    const state: WorldState = {
      regionId: this.regionClient.getCurrentRegionId() || '',
      region: this.region,
      me: this.me,
      others: this.others,
      chunks: this.chunkLoader.getLoaded(),
      onlineCount: this.others.length + (this.me ? 1 : 0),
    };
    this.cb.onStateChange?.(state);
  }

  getState() {
    return {
      regionId: this.regionClient.getCurrentRegionId() || '',
      region: this.region,
      position: this.position,
      rotation: this.rotation,
      animation: this.animation,
      me: this.me,
      others: this.others,
      chunks: this.chunkLoader.getLoaded(),
    };
  }

  getRegionClient() {
    return this.regionClient;
  }

  getSocket() {
    return this.regionClient.getSocket();
  }
}
