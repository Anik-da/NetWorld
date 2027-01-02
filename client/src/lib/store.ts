import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User {
  id: string;
  email: string;
  display_name: string;
  headline?: string;
  bio?: string;
  location?: string;
  profession?: string;
  skills?: string;
  interests?: string;
  linkedin_url?: string;
  instagram_url?: string;
  avatar_style?: string;
  avatar_colors?: string;
  profile_picture?: string;
  status?: string;
  status_message?: string;
}

export interface VoiceCircle {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  x: number;
  z: number;
  radius: number;
  members: string[];
  isPrivate?: boolean;
  invited?: string[];
}

export interface RemoteUser {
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
  updated_at: number;
  muted?: boolean;
  speaking?: boolean;
}

export interface RegionInfo {
  id: string;
  name: string;
  type: string;
  capacity: number;
  population: number;
  occupancy: number;
  worldX: number;
  worldZ: number;
  isActive?: boolean;
  hasCapacity: boolean;
  isBusy?: boolean;
}

export interface ChatMsg {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name?: string;
  recipient_id?: string | null;
  body: string;
  type: string;
  created_at: number;
}

export interface ActiveEvent {
  id: string;
  title: string;
  description?: string;
  host_id: string;
  host_name?: string;
  room_id: string;
  start_time: number;
  end_time?: number | null;
  is_live: number;
  slide_title?: string;
  slide_body?: string;
  audience_mic_enabled?: number;
  participant_count?: number;
}

interface AppState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  remoteUsers: RemoteUser[];
  roomId: string | null;
  currentRegion: RegionInfo | null;
  regions: RegionInfo[];
  onlineCount: number;
  worldConnected: boolean;
  muted: boolean;
  speaking: boolean;
  nearbyVoiceCount: number;
  chatMessages: ChatMsg[];
  unreadChat: number;
  unreadByConv: Record<string, number>;
  notifications: any[];
  activeEvent: ActiveEvent | null;
  incomingCall: { from: string; fromUserId: string; fromName: string } | null;
  circles: VoiceCircle[];
  activeCircleId: string | null;

  setAuth: (user: User, token: string) => void;
  clearAuth: () => void;
  setLoading: (loading: boolean) => void;
  setRemoteUsers: (users: RemoteUser[]) => void;
  addRemoteUser: (user: RemoteUser) => void;
  updateRemoteUser: (id: string, partial: Partial<RemoteUser>) => void;
  removeRemoteUser: (id: string) => void;
  setRoom: (roomId: string | null) => void;
  setCurrentRegion: (r: RegionInfo | null) => void;
  setRegions: (regions: RegionInfo[]) => void;
  setOnlineCount: (n: number) => void;
  setWorldConnected: (v: boolean) => void;
  setMuted: (v: boolean) => void;
  setSpeaking: (v: boolean) => void;
  setNearbyVoiceCount: (n: number) => void;
  addChatMessage: (m: ChatMsg) => void;
  setChatMessages: (m: ChatMsg[]) => void;
  clearUnreadChat: () => void;
  addUnreadConv: (convId: string, delta?: number) => void;
  markConvRead: (convId: string) => void;
  setNotifications: (n: any[]) => void;
  addNotification: (n: any) => void;
  setActiveEvent: (ev: ActiveEvent | null) => void;
  setIncomingCall: (c: { from: string; fromUserId: string; fromName: string } | null) => void;
  setCircles: (circles: VoiceCircle[]) => void;
  setActiveCircleId: (id: string | null) => void;
  getRemoteUser: (socketId: string) => RemoteUser | undefined;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      user: null,
      token: null,
      isAuthenticated: false,
      isLoading: true,
      remoteUsers: [],
      roomId: null,
      currentRegion: null,
      regions: [],
      onlineCount: 0,
      worldConnected: false,
      muted: true,
      speaking: false,
      nearbyVoiceCount: 0,
      chatMessages: [],
      unreadChat: 0,
  unreadByConv: {},
      notifications: [],
      activeEvent: null,
      incomingCall: null,
      circles: [],
      activeCircleId: null,

      setAuth: (user, token) => set({ user, token, isAuthenticated: true, isLoading: false }),
      clearAuth: () =>
        set({
          user: null,
          token: null,
          isAuthenticated: false,
          isLoading: false,
          remoteUsers: [],
          roomId: null,
          currentRegion: null,
          worldConnected: false,
          incomingCall: null,
        }),
      setLoading: (loading) => set({ isLoading: loading }),
      setRemoteUsers: (users) => set({ remoteUsers: users }),
      addRemoteUser: (user) =>
        set({ remoteUsers: [...get().remoteUsers.filter((u) => u.socketId !== user.socketId), user] }),
      updateRemoteUser: (id, partial) =>
        set({
          remoteUsers: get().remoteUsers.map((u) => (u.socketId === id ? { ...u, ...partial } : u)),
        }),
      removeRemoteUser: (id) => set({ remoteUsers: get().remoteUsers.filter((u) => u.socketId !== id) }),
      setRoom: (roomId) => set({ roomId }),
      setCurrentRegion: (currentRegion) => set({ currentRegion }),
      setRegions: (regions) => set({ regions }),
      setOnlineCount: (n) => set({ onlineCount: n }),
      setWorldConnected: (worldConnected) => set({ worldConnected }),
      setMuted: (muted) => set({ muted }),
      setSpeaking: (speaking) => set({ speaking }),
      setNearbyVoiceCount: (nearbyVoiceCount) => set({ nearbyVoiceCount }),
      addChatMessage: (m) =>
        set((s) => {
          const exists = s.chatMessages.some((x) => x.id === m.id);
          if (exists) return s;
          const convId = m.conversation_id || 'region-plaza-1';
          const nextMap = { ...s.unreadByConv, [convId]: (s.unreadByConv[convId] || 0) + 1 };
          const total = Object.values(nextMap).reduce((a, b) => a + b, 0);
          return {
            chatMessages: [...s.chatMessages.slice(-199), m],
            unreadByConv: nextMap,
            unreadChat: total,
          };
        }),
      setChatMessages: (chatMessages) => set({ chatMessages }),
      clearUnreadChat: () => set({ unreadChat: 0, unreadByConv: {} }),
      addUnreadConv: (convId, delta = 1) =>
        set((s) => {
          const nextMap = { ...s.unreadByConv, [convId]: (s.unreadByConv[convId] || 0) + delta };
          const total = Object.values(nextMap).reduce((a, b) => a + b, 0);
          return { unreadByConv: nextMap, unreadChat: total };
        }),
      markConvRead: (convId) =>
        set((s) => {
          if (!s.unreadByConv[convId]) return s;
          const nextMap = { ...s.unreadByConv };
          delete nextMap[convId];
          const total = Object.values(nextMap).reduce((a, b) => a + b, 0);
          return { unreadByConv: nextMap, unreadChat: total };
        }),
      setNotifications: (notifications) => set({ notifications }),
      addNotification: (n) => set((s) => ({ notifications: [n, ...s.notifications].slice(0, 50) })),
      setActiveEvent: (activeEvent) => set({ activeEvent }),
      setIncomingCall: (incomingCall) => set({ incomingCall }),
      setCircles: (circles) => set({ circles }),
      setActiveCircleId: (activeCircleId) => set({ activeCircleId }),
      getRemoteUser: (socketId) => get().remoteUsers.find((u) => u.socketId === socketId),
    }),
    {
      name: 'networld-storage',
      partialize: (state) => ({
        user: state.user,
        token: state.token,
        isAuthenticated: state.isAuthenticated,
      }),
    }
  )
);
