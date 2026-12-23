import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Box,
  Check,
  Clapperboard,
  Copy,
  Crown,
  Globe,
  Hash,
  Headphones,
  HeadphoneOff,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Plus,
  Send,
  Server as ServerIcon,
  Settings,
  Shield,
  Smile,
  Sparkles,
  Trash2,
  User as UserIcon,
  UserPlus,
  Users,
  UserX,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { LiveKitVoiceEngine } from './audio/livekitVoice.ts';
import { MusicBotEngine } from './audio/musicBotEngine.ts';
import { SpatialAudioEngine } from './audio/spatialAudio.ts';
import {
  boostLevel,
  BOT_COMMANDS,
  dmThreadKey,
  NITRO_BADGES,
  RING_STYLES,
  ROOM_THEMES,
} from './catalog.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { AvatarStudio } from './components/AvatarStudio.tsx';
import { CinemaRoom } from './components/CinemaRoom.tsx';
import { ContextMenu, type ContextMenuItem } from './components/ContextMenu.tsx';
import { AnimatedEmoji, EmojiPicker, RichMessageText } from './components/EmojiText.tsx';
import { HostingGuideModal } from './components/HostingGuideModal.tsx';
import { MemberSidebar, getUserHighestRole, getUserRolesForServer } from './components/MemberSidebar.tsx';
import { MusicBotPanel } from './components/MusicBotPanel.tsx';
import { NitroLocker } from './components/NitroLocker.tsx';
import { RolesModal } from './components/RolesModal.tsx';
import { RoomViewport3D } from './components/RoomViewport3D.tsx';
import { SalonGamesModal, type GameSyncPayload, type SalonGameTab } from './components/SalonGamesModal.tsx';
import { ServerSettingsModal } from './components/ServerSettingsModal.tsx';
import type {
  AppBootstrap,
  AvatarConfig,
  Channel,
  ChannelType,
  ChatMessage,
  CinemaState,
  CustomEmoji,
  DirectMessage,
  EmojiAnimation,
  EmoteType,
  FriendRequest,
  MusicState,
  ProposalEvent,
  ProposalResult,
  RoomPresence,
  RoomState,
  RoomStudioBundle,
  RoomTheme,
  Server,
  UserProfile,
  WeddingState,
} from './types.ts';

type MainView = 'channel' | 'dm' | 'nitro' | 'studio';

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getRingClass(style: string): string {
  return RING_STYLES.find((r) => r.id === style)?.className ?? 'bg-[#303744]';
}

function canManageServer(srv: Server | null, user: UserProfile | null): boolean {
  if (!srv || !user) return false;
  if (srv.id === 'srv-mingle' && user.username.toLowerCase() === 'djhac') return true;
  if (srv.ownerId === user.id) return true;
  const assignedIds = srv.memberRoles?.[user.id] ?? [];
  const roles = srv.roles ?? [];
  return roles.some(
    (r) =>
      assignedIds.includes(r.id) &&
      (r.id === 'role-owner' ||
        r.id === 'role-admin' ||
        ['owner', 'admin', 'administrator'].includes(r.name.trim().toLowerCase()))
  );
}

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [me, setMe] = useState<UserProfile | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [servers, setServers] = useState<Server[]>([]);
  const [customEmojis, setCustomEmojis] = useState<CustomEmoji[]>([]);
  const [messages, setMessages] = useState<Record<string, ChatMessage[]>>({});
  const [directMessages, setDirectMessages] = useState<Record<string, DirectMessage[]>>({});
  const [roomPresence, setRoomPresence] = useState<Record<string, RoomPresence[]>>({});
  const [onlineIds, setOnlineIds] = useState<string[]>([]);
  const [friends, setFriends] = useState<string[]>([]);
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [weddingStates, setWeddingStates] = useState<Record<string, WeddingState>>({});
  const [weddingPronouncedAt, setWeddingPronouncedAt] = useState<number>(0);
  const [musicStates, setMusicStates] = useState<Record<string, MusicState>>({});
  const [cinemaStates, setCinemaStates] = useState<Record<string, CinemaState>>({});
  const [studioBundles, setStudioBundles] = useState<Record<string, RoomStudioBundle>>({});
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);
  const [authChecking, setAuthChecking] = useState(true);
  const [showMembers, setShowMembers] = useState(true);
  const [showMusicDrawer, setShowMusicDrawer] = useState(false);

  const [view, setView] = useState<MainView>('channel');
  const [selectedServerId, setSelectedServerId] = useState<string>('srv-mingle');
  const [selectedChannelId, setSelectedChannelId] = useState<string>('ch-general');
  const [selectedDmUserId, setSelectedDmUserId] = useState<string | null>(null);
  const [joinedVoiceChannelId, setJoinedVoiceChannelId] = useState<string | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [reactTargetId, setReactTargetId] = useState<string | null>(null);
  const [typingUsers, setTypingUsers] = useState<Record<string, number>>({});
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Audio state
  const [micActive, setMicActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [spatialEnabled, setSpatialEnabled] = useState(true);

  // Modals
  const [showHostGuide, setShowHostGuide] = useState(false);
  const [showServerModal, setShowServerModal] = useState(false);
  const [newServerName, setNewServerName] = useState('');
  const [newServerTheme, setNewServerTheme] = useState<RoomTheme>('rooftop');
  const [joinInviteCode, setJoinInviteCode] = useState('');
  const [serverModalErr, setServerModalErr] = useState<string | null>(null);

  const [showChannelModal, setShowChannelModal] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState<ChannelType>('room');
  const [newChannelTheme, setNewChannelTheme] = useState<RoomTheme>('rooftop');

  const [profileCardUser, setProfileCardUser] = useState<UserProfile | null>(null);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [activeGameTab, setActiveGameTab] = useState<SalonGameTab | null>(null);
  const [lastGameEvent, setLastGameEvent] = useState<GameSyncPayload | null>(null);
  const [incomingProposal, setIncomingProposal] = useState<ProposalEvent | null>(null);
  const [proposalResult, setProposalResult] = useState<ProposalResult | null>(null);

  // Friends & Right-click context menu & Edit/Delete modals
  const [friendInput, setFriendInput] = useState('');
  const [friendFeedback, setFriendFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [showRolesModal, setShowRolesModal] = useState(false);
  const [contextMenuUser, setContextMenuUser] = useState<{
    x: number;
    y: number;
    user: UserProfile;
  } | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    title?: string;
    items: ContextMenuItem[];
  } | null>(null);
  const [editChannelModal, setEditChannelModal] = useState<{
    serverId: string;
    channel: Channel;
    name: string;
    topic: string;
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    kind: 'server' | 'channel';
    serverId: string;
    channelId?: string;
    label: string;
  } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioRef = useRef<SpatialAudioEngine | null>(null);
  const livekitRef = useRef<LiveKitVoiceEngine | null>(null);
  const livekitEnabledRef = useRef<boolean>(false);
  const musicEngineRef = useRef<MusicBotEngine | null>(null);
  const tokenRef = useRef<string | null>(null);
  const meRef = useRef<UserProfile | null>(null);
  const joinedChannelRef = useRef<string | null>(null);
  const roomPresenceRef = useRef<Record<string, RoomPresence[]>>({});
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const lastTypingEmitRef = useRef(0);

  useEffect(() => {
    tokenRef.current = token;
  }, [token]);
  useEffect(() => {
    meRef.current = me;
    if (me?.id) {
      audioRef.current?.setLocalUserId(me.id);
    }
  }, [me]);
  useEffect(() => {
    joinedChannelRef.current = joinedVoiceChannelId;
  }, [joinedVoiceChannelId]);
  useEffect(() => {
    roomPresenceRef.current = roomPresence;
  }, [roomPresence]);

  const sendWs = useCallback((event: string, payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event, payload }));
    }
  }, []);

  // Initialize spatial audio, LiveKit SFU, & Music Bot engines once
  useEffect(() => {
    const engine = new SpatialAudioEngine((event, targetUserId, data) => {
      sendWs(event, { targetUserId, data });
    });
    const livekit = new LiveKitVoiceEngine();
    const music = new MusicBotEngine();
    audioRef.current = engine;
    livekitRef.current = livekit;
    musicEngineRef.current = music;
    return () => {
      engine.destroy();
      livekit.destroy();
      music.destroy();
      audioRef.current = null;
      livekitRef.current = null;
      musicEngineRef.current = null;
    };
  }, [sendWs]);

  // WebSocket lifecycle with auto-reconnect
  useEffect(() => {
    if (!token) return;
    let closedByUser = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            event: 'auth',
            payload: token && token !== '__cookie__' ? { token } : {},
          })
        );
        if (joinedChannelRef.current) {
          ws.send(JSON.stringify({ event: 'room:join', payload: { channelId: joinedChannelRef.current } }));
        }
      };

      ws.onmessage = (evt) => {
        let parsed: { event?: string; payload?: unknown };
        try {
          parsed = JSON.parse(evt.data);
        } catch {
          return;
        }
        const { event, payload } = parsed;
        if (!event) return;

        if (event === 'auth:ok') {
          const p = payload as { onlineUserIds: string[] };
          setOnlineIds(p.onlineUserIds);
        } else if (event === 'user:upserted') {
          const u = payload as UserProfile;
          setUsers((prev) => {
            const exists = prev.some((x) => x.id === u.id);
            return exists ? prev.map((x) => (x.id === u.id ? u : x)) : [...prev, u];
          });
          setOnlineIds((prev) => {
            if (u.online && !prev.includes(u.id)) return [...prev, u.id];
            if (!u.online && prev.includes(u.id)) return prev.filter((id) => id !== u.id);
            return prev;
          });
          if (meRef.current?.id === u.id) setMe(u);
        } else if (event === 'server:upserted') {
          const s = payload as Server;
          setServers((prev) => {
            const exists = prev.some((x) => x.id === s.id);
            return exists ? prev.map((x) => (x.id === s.id ? s : x)) : [...prev, s];
          });
        } else if (event === 'server:deleted') {
          const { serverId } = payload as { serverId: string };
          setServers((prev) => {
            const next = prev.filter((x) => x.id !== serverId);
            setSelectedServerId((curr) => (curr === serverId ? next[0]?.id ?? 'srv-mingle' : curr));
            return next;
          });
        } else if (event === 'friend:request') {
          const fr = payload as FriendRequest;
          setFriendRequests((prev) => (prev.some((x) => x.id === fr.id) ? prev : [...prev, fr]));
        } else if (event === 'friend:updated') {
          const data = payload as { friends: string[]; friendRequests: FriendRequest[] };
          setFriends(data.friends ?? []);
          setFriendRequests(data.friendRequests ?? []);
        } else if (event === 'wedding:updated') {
          const st = payload as WeddingState;
          setWeddingStates((prev) => ({ ...prev, [st.channelId]: st }));
        } else if (event === 'wedding:pronounced') {
          setWeddingPronouncedAt(Date.now());
        } else if (event === 'music:updated') {
          const ms = payload as MusicState;
          setMusicStates((prev) => ({ ...prev, [ms.channelId]: ms }));
        } else if (event === 'cinema:state') {
          const { state, serverNow } = payload as { state: CinemaState; serverNow?: number };
          if (typeof serverNow === 'number') {
            setClockOffsetMs(serverNow - Date.now());
          }
          setCinemaStates((prev) => ({ ...prev, [state.channelId]: state }));
        } else if (event === 'studio:update') {
          const { channelId, bundle } = payload as { channelId: string; bundle: RoomStudioBundle };
          if (channelId && bundle) {
            setStudioBundles((prev) => ({ ...prev, [channelId]: bundle }));
          }
        } else if (event === 'emoji:created') {
          const em = payload as CustomEmoji;
          setCustomEmojis((prev) => (prev.some((x) => x.id === em.id) ? prev : [...prev, em]));
        } else if (event === 'emoji:deleted') {
          const { id } = payload as { id: string };
          setCustomEmojis((prev) => prev.filter((x) => x.id !== id));
        } else if (event === 'message:created') {
          const msg = payload as ChatMessage;
          setMessages((prev) => {
            const list = prev[msg.channelId] ?? [];
            if (list.some((m) => m.id === msg.id)) return prev;
            return { ...prev, [msg.channelId]: [...list, msg] };
          });
        } else if (event === 'message:updated') {
          const msg = payload as ChatMessage;
          setMessages((prev) => ({
            ...prev,
            [msg.channelId]: (prev[msg.channelId] ?? []).map((m) => (m.id === msg.id ? msg : m)),
          }));
        } else if (event === 'message:deleted') {
          const { channelId, messageId } = payload as { channelId: string; messageId: string };
          setMessages((prev) => ({
            ...prev,
            [channelId]: (prev[channelId] ?? []).filter((m) => m.id !== messageId),
          }));
        } else if (event === 'dm:created') {
          const dm = payload as DirectMessage;
          setDirectMessages((prev) => {
            const list = prev[dm.threadKey] ?? [];
            if (list.some((m) => m.id === dm.id)) return prev;
            return { ...prev, [dm.threadKey]: [...list, dm] };
          });
        } else if (event === 'dm:updated') {
          const dm = payload as DirectMessage;
          setDirectMessages((prev) => ({
            ...prev,
            [dm.threadKey]: (prev[dm.threadKey] ?? []).map((m) => (m.id === dm.id ? dm : m)),
          }));
        } else if (event === 'typing:channel') {
          const { channelId, userId } = payload as { channelId: string; userId: string };
          setTypingUsers((prev) => ({ ...prev, [`ch:${channelId}:${userId}`]: Date.now() }));
        } else if (event === 'typing:dm') {
          const { fromUserId } = payload as { fromUserId: string };
          setTypingUsers((prev) => ({ ...prev, [`dm:${fromUserId}`]: Date.now() }));
        } else if (event === 'room:joined') {
          const pres = payload as RoomPresence;
          const prevList = roomPresenceRef.current[pres.channelId] ?? [];
          const nextList = [...prevList.filter((x) => x.userId !== pres.userId), pres];
          roomPresenceRef.current = { ...roomPresenceRef.current, [pres.channelId]: nextList };
          setRoomPresence((prev) => ({
            ...prev,
            [pres.channelId]: [...(prev[pres.channelId] ?? []).filter((x) => x.userId !== pres.userId), pres],
          }));
          // Initiate WebRTC P2P offer only when LiveKit SFU is not active
          const myId = meRef.current?.id;
          if (!livekitEnabledRef.current && myId && joinedChannelRef.current === pres.channelId) {
            if (pres.userId === myId) {
              for (const peer of nextList) {
                if (peer.userId !== myId && myId > peer.userId) {
                  void audioRef.current?.connectToPeer(peer.userId);
                }
              }
            } else if (myId > pres.userId) {
              void audioRef.current?.connectToPeer(pres.userId);
            }
          }
        } else if (event === 'room:left') {
          const { channelId, userId } = payload as { channelId: string; userId: string };
          setRoomPresence((prev) => ({
            ...prev,
            [channelId]: (prev[channelId] ?? []).filter((x) => x.userId !== userId),
          }));
          if (!livekitEnabledRef.current && joinedChannelRef.current === channelId) {
            audioRef.current?.disconnectPeer(userId);
          }
        } else if (event === 'room:moved') {
          const pres = payload as RoomPresence;
          setRoomPresence((prev) => {
            const list = prev[pres.channelId] ?? [];
            const exists = list.some((x) => x.userId === pres.userId);
            return {
              ...prev,
              [pres.channelId]: exists
                ? list.map((x) => (x.userId === pres.userId ? { ...x, ...pres } : x))
                : [...list, pres],
            };
          });
        } else if (event === 'room:emote') {
          const { channelId, userId, emote, emoteAt } = payload as {
            channelId: string;
            userId: string;
            emote: EmoteType | null;
            emoteAt: number;
          };
          setRoomPresence((prev) => ({
            ...prev,
            [channelId]: (prev[channelId] ?? []).map((x) =>
              x.userId === userId
                ? { ...x, emote, emoteAt, playingGuitar: emote === 'guitar' }
                : x
            ),
          }));
        } else if (event === 'room:proposal') {
          const prop = payload as ProposalEvent;
          setIncomingProposal(prop);
        } else if (event === 'room:proposal_result') {
          const res = payload as ProposalResult;
          setProposalResult(res);
          setIncomingProposal((curr) => (curr && curr.id === res.id ? null : curr));
        } else if (event === 'game:event') {
          const pkt = payload as {
            channelId: string;
            kind: string;
            fromUserId: string;
            data: Record<string, unknown> | null;
          };
          const game: SalonGameTab =
            pkt.kind === 'pingpong' || pkt.kind === 'tictactoe' ? pkt.kind : 'chess';
          const rawData = (pkt.data && typeof pkt.data === 'object' ? pkt.data : {}) as Record<
            string,
            unknown
          >;
          const action = typeof rawData.action === 'string' ? rawData.action : '';
          setLastGameEvent({
            game,
            channelId: pkt.channelId,
            fromUserId: pkt.fromUserId,
            action,
            data: rawData,
          });
        } else if (event === 'room:bubble') {
          const { channelId, userId, text, at } = payload as {
            channelId: string;
            userId: string;
            text: string;
            at: number;
          };
          setRoomPresence((prev) => ({
            ...prev,
            [channelId]: (prev[channelId] ?? []).map((x) =>
              x.userId === userId ? { ...x, bubbleText: text, bubbleAt: at } : x
            ),
          }));
        } else if (event === 'room:updated') {
          const { serverId, channelId, roomState } = payload as {
            serverId: string;
            channelId: string;
            roomState: RoomState;
          };
          setServers((prev) =>
            prev.map((s) =>
              s.id !== serverId
                ? s
                : {
                    ...s,
                    channels: s.channels.map((c) => (c.id === channelId ? { ...c, roomState } : c)),
                  }
            )
          );
        } else if (event === 'rtc:offer' || event === 'rtc:answer' || event === 'rtc:ice') {
          if (!livekitEnabledRef.current) {
            const { fromUserId, data } = payload as { fromUserId: string; data: unknown };
            void audioRef.current?.handleSignal(event, fromUserId, data);
          }
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 2200);
        }
      };
    };

    connect();
    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [token]);

  // Poll real mic level to drive speaking indicators & 3D avatar lip-sync
  useEffect(() => {
    if (!joinedVoiceChannelId || !micActive) return;
    let lastSpeaking = false;
    const id = window.setInterval(() => {
      const level = livekitEnabledRef.current && livekitRef.current?.isConnected
        ? livekitRef.current.getMicLevel()
        : audioRef.current?.getMicLevel() ?? 0;
      const speaking = !muted && level > 0.08;
      if (speaking || lastSpeaking) {
        lastSpeaking = speaking;
        const myId = meRef.current?.id;
        if (myId) {
          setRoomPresence((prev) => ({
            ...prev,
            [joinedVoiceChannelId]: (prev[joinedVoiceChannelId] ?? []).map((p) =>
              p.userId === myId ? { ...p, speaking, audioLevel: level } : p
            ),
          }));
        }
        sendWs('room:move', { speaking, audioLevel: level, muted, deafened });
      }
    }, 110);
    return () => clearInterval(id);
  }, [joinedVoiceChannelId, micActive, muted, deafened, sendWs]);

  const handleAuthenticated = useCallback((newToken: string, boot: AppBootstrap) => {
    setToken(newToken);
    setMe(boot.me);
    setUsers(boot.users);
    setServers(boot.servers);
    setCustomEmojis(boot.customEmojis);
    setMessages(boot.messages);
    setDirectMessages(boot.directMessages);
    setRoomPresence(boot.roomPresence);
    setOnlineIds(boot.onlineUserIds);
    setFriends(boot.friends ?? []);
    setFriendRequests(boot.friendRequests ?? []);
    setWeddingStates(boot.weddingStates ?? {});
    setMusicStates(boot.musicStates ?? {});
    setCinemaStates(boot.cinemaStates ?? {});
    const defaultSrv = boot.servers.find((s) => s.id === 'srv-mingle') ?? boot.servers[0];
    if (defaultSrv) {
      setSelectedServerId(defaultSrv.id);
      setSelectedChannelId(defaultSrv.channels[0]?.id ?? '');
    }
    // Check whether LiveKit SFU is configured on the server
    const headers: Record<string, string> = { 'X-Requested-With': 'Mingle' };
    if (newToken && newToken !== '__cookie__') {
      headers.Authorization = `Bearer ${newToken}`;
    }
    void fetch('/api/livekit/config', {
      credentials: 'include',
      headers,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg: { enabled?: boolean } | null) => {
        livekitEnabledRef.current = Boolean(cfg?.enabled);
      })
      .catch(() => {
        livekitEnabledRef.current = false;
      });
  }, []);

  // Automatically restore active database-backed session after page refresh or server restart
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/bootstrap', {
      credentials: 'include',
      headers: { 'X-Requested-With': 'Mingle' },
    })
      .then(async (res) => {
        if (!cancelled && res.ok) {
          const boot = (await res.json()) as AppBootstrap;
          if (boot?.me) {
            handleAuthenticated('__cookie__', boot);
          }
        }
      })
      .catch(() => {
        // user is not signed in yet
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [handleAuthenticated]);

  const authFetch = useCallback(
    async (url: string, opts: RequestInit = {}) => {
      const authHeader: Record<string, string> =
        tokenRef.current && tokenRef.current !== '__cookie__'
          ? { Authorization: `Bearer ${tokenRef.current}` }
          : {};
      return fetch(url, {
        ...opts,
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'Mingle',
          ...authHeader,
          ...(opts.headers ?? {}),
        },
      });
    },
    []
  );

  const selectedServer = useMemo(
    () => servers.find((s) => s.id === selectedServerId) ?? servers[0] ?? null,
    [servers, selectedServerId]
  );

  const selectedChannel = useMemo(
    () => selectedServer?.channels.find((c) => c.id === selectedChannelId) ?? null,
    [selectedServer, selectedChannelId]
  );

  const canManageSelected = useMemo(
    () => canManageServer(selectedServer, me),
    [selectedServer, me]
  );

  const activeRoomPresence = useMemo(
    () => (selectedChannel ? roomPresence[selectedChannel.id] ?? [] : []),
    [roomPresence, selectedChannel]
  );

  // Sync ambient breeze & spatial distance mode when inside a 3D room
  useEffect(() => {
    const engine = audioRef.current;
    if (!engine) return;
    if (view === 'channel' && selectedChannel?.type === 'room' && selectedChannel.roomState) {
      engine.setSpatialMode(spatialEnabled, selectedChannel.roomState.spatialRadius);
      livekitRef.current?.setSpatialMode(spatialEnabled, selectedChannel.roomState.spatialRadius);
      engine.toggleAmbientPad(selectedChannel.roomState.ambientAudio);
    } else {
      engine.toggleAmbientPad(false);
    }
  }, [view, selectedChannel, spatialEnabled]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, directMessages, selectedChannelId, selectedDmUserId, view]);

  const joinVoiceOrRoom = useCallback(
    (ch: Channel) => {
      audioRef.current?.unlockAudio();
      livekitRef.current?.unlockAudio();
      setSelectedChannelId(ch.id);
      setView('channel');
      if (joinedVoiceChannelId === ch.id) return;
      // Clean up previous channel voice connections
      audioRef.current?.disconnectAllPeers();
      void livekitRef.current?.disconnect();
      setJoinedVoiceChannelId(ch.id);
      joinedChannelRef.current = ch.id;
      sendWs('room:join', { channelId: ch.id, muted, deafened });

      if (livekitEnabledRef.current) {
        void (async () => {
          const res = await authFetch('/api/livekit/token', {
            method: 'POST',
            body: JSON.stringify({ channelId: ch.id }),
          });
          if (!res.ok) return;
          const data = (await res.json()) as { token?: string; url?: string };
          if (!data.token || !data.url || joinedChannelRef.current !== ch.id) return;
          const ok = await livekitRef.current?.connect(ch.id, data.url, data.token, muted);
          if (ok) {
            livekitRef.current?.setDeafened(deafened);
            if (!muted) setMicActive(true);
          }
        })();
        return;
      }

      // P2P WebRTC fallback: auto-request mic access on join if not already active
      if (!micActive) {
        void audioRef.current?.enableMicrophone().then((ok) => {
          if (ok) {
            setMicActive(true);
            audioRef.current?.setMuted(muted);
          }
        });
      }
    },
    [joinedVoiceChannelId, muted, deafened, micActive, sendWs, authFetch]
  );

  const leaveVoiceOrRoom = () => {
    if (!joinedVoiceChannelId) return;
    sendWs('room:leave', {});
    audioRef.current?.disconnectAllPeers();
    void livekitRef.current?.disconnect();
    audioRef.current?.toggleAmbientPad(false);
    joinedChannelRef.current = null;
    setJoinedVoiceChannelId(null);
  };

  const handleEnableMic = async () => {
    let ok = false;
    if (livekitEnabledRef.current && livekitRef.current?.isConnected) {
      ok = Boolean(await livekitRef.current.enableMicrophone());
    } else {
      ok = Boolean(await audioRef.current?.enableMicrophone());
    }
    setMicActive(ok);
    if (ok) {
      setMuted(false);
      sendWs('room:move', { muted: false });
    }
  };

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (livekitEnabledRef.current && livekitRef.current?.isConnected) {
      void livekitRef.current.setMuted(next);
    } else {
      audioRef.current?.setMuted(next);
    }
    sendWs('room:move', { muted: next, speaking: false });
  };

  const handleToggleDeafen = () => {
    const next = !deafened;
    setDeafened(next);
    audioRef.current?.setDeafened(next);
    livekitRef.current?.setDeafened(next);
    sendWs('room:move', { deafened: next });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const content = chatInput.trim();
    if (!content) return;
    if (view === 'dm' && selectedDmUserId) {
      sendWs('dm:send', { toUserId: selectedDmUserId, content });
    } else if (view === 'channel' && selectedChannel?.type === 'text') {
      sendWs('message:send', { channelId: selectedChannel.id, content });
    }
    setChatInput('');
    setShowEmojiPicker(false);
  };

  const handleChatTyping = (value: string) => {
    setChatInput(value);
    const now = Date.now();
    if (now - lastTypingEmitRef.current < 1600) return;
    lastTypingEmitRef.current = now;
    if (view === 'dm' && selectedDmUserId) {
      sendWs('typing:dm', { toUserId: selectedDmUserId });
    } else if (view === 'channel' && selectedChannel?.type === 'text') {
      sendWs('typing:channel', { channelId: selectedChannel.id });
    }
  };

  const handleSaveAvatar = async (avatar: AvatarConfig) => {
    const res = await authFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify({ avatar }),
    });
    if (res.ok) {
      const data = await res.json();
      setMe(data.user);
    }
  };

  const handleUpdateProfile = async (patch: Partial<UserProfile>) => {
    const res = await authFetch('/api/profile', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setMe(data.user);
    }
  };

  const handleBoostServer = async (serverId: string) => {
    await authFetch(`/api/servers/${serverId}/boost`, { method: 'POST' });
  };

  const handleSaveServerSettings = async (
    serverId: string,
    patch: {
      name?: string;
      description?: string;
      iconText?: string;
      iconColor?: string;
      iconUrl?: string;
      bannerTint?: string;
      regenerateInvite?: boolean;
    }
  ): Promise<string | null> => {
    const res = await authFetch(`/api/servers/${serverId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return data.error || 'Could not update server profile.';
    }
    const data = await res.json();
    if (data.server) {
      setServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
    }
    return null;
  };

  const handlePropose = useCallback(() => {
    sendWs('room:propose', {});
  }, [sendWs]);

  const handleProposalRespond = useCallback(
    (proposal: ProposalEvent, accepted: boolean) => {
      sendWs('room:proposal_respond', {
        id: proposal.id,
        fromUserId: proposal.fromUserId,
        accepted,
      });
      setIncomingProposal(null);
    },
    [sendWs]
  );

  const handleDismissProposalResult = useCallback(() => {
    setProposalResult(null);
  }, []);

  const handleSendGameEvent = useCallback(
    (game: SalonGameTab, action: string, data: Record<string, unknown>) => {
      const cid = selectedChannelId || joinedChannelRef.current || 'ch-salon';
      sendWs('game:event', {
        channelId: cid,
        kind: game,
        data: { action, ...data },
      });
    },
    [sendWs, selectedChannelId]
  );

  const handleWeddingAction = useCallback(
    (action: string, data?: Record<string, unknown>) => {
      const cid = selectedChannelId || joinedChannelRef.current || '';
      if (!cid) return;
      sendWs('wedding:action', { channelId: cid, action, ...(data ?? {}) });
    },
    [sendWs, selectedChannelId]
  );

  const handleWeddingRespond = useCallback(
    (accepted: boolean) => {
      const cid = selectedChannelId || joinedChannelRef.current || '';
      if (!cid) return;
      sendWs('wedding:respond', { channelId: cid, accepted });
    },
    [sendWs, selectedChannelId]
  );

  const handleCreateRole = async (payload: {
    name: string;
    color: string;
    hoist: boolean;
  }): Promise<string | null> => {
    if (!selectedServer) return 'No server selected.';
    const res = await authFetch(`/api/servers/${selectedServer.id}/roles`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error || 'Could not create role.';
    if (data.server) {
      setServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
    }
    return null;
  };

  const handleUpdateRole = async (
    roleId: string,
    patch: { name?: string; color?: string; hoist?: boolean }
  ): Promise<string | null> => {
    if (!selectedServer) return 'No server selected.';
    const res = await authFetch(`/api/servers/${selectedServer.id}/roles/${roleId}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.error || 'Could not update role.';
    if (data.server) {
      setServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
    }
    return null;
  };

  const handleDeleteRole = async (roleId: string): Promise<void> => {
    if (!selectedServer) return;
    const res = await authFetch(`/api/servers/${selectedServer.id}/roles/${roleId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.server) {
        setServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
      }
    }
  };

  const handleToggleMemberRole = async (targetUserId: string, roleId: string): Promise<void> => {
    if (!selectedServer) return;
    const res = await authFetch(
      `/api/servers/${selectedServer.id}/members/${targetUserId}/roles`,
      {
        method: 'POST',
        body: JSON.stringify({ roleId }),
      }
    );
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data.server) {
        setServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
      }
    }
  };

  const handleMusicAction = useCallback(
    (action: string, data?: Record<string, unknown>) => {
      const targetChannel =
        (typeof data?.channelId === 'string' && data.channelId) ||
        joinedChannelRef.current ||
        (selectedChannelId && (servers.flatMap((s) => s.channels).find((c) => c.id === selectedChannelId)?.type !== 'text')
          ? selectedChannelId
          : 'ch-voice-chill');
      sendWs('music:action', { ...(data ?? {}), channelId: targetChannel, action });
    },
    [sendWs, selectedChannelId, servers]
  );

  const handleSetVoiceVolume = useCallback((vol: number) => {
    audioRef.current?.setVoiceVolume(vol);
    livekitRef.current?.setVoiceVolume(vol);
  }, []);

  const handleCinemaControl = useCallback(
    (payload: {
      action: 'play' | 'pause' | 'seek' | 'heartbeat' | 'duration';
      currentTime?: number;
      isPlaying?: boolean;
      duration?: number;
    }) => {
      if (!selectedChannelId) return;
      sendWs('cinema:control', { channelId: selectedChannelId, ...payload });
    },
    [sendWs, selectedChannelId]
  );

  const handleRequestCinemaSync = useCallback(() => {
    if (!selectedChannelId) return;
    sendWs('cinema:request', { channelId: selectedChannelId });
  }, [sendWs, selectedChannelId]);

  const handleCinemaStateUpdate = useCallback((st: CinemaState, serverNow?: number) => {
    if (typeof serverNow === 'number') {
      setClockOffsetMs(serverNow - Date.now());
    }
    setCinemaStates((prev) => ({ ...prev, [st.channelId]: st }));
  }, []);

  const handleJoinSelectedCinemaVoice = useCallback(() => {
    if (selectedChannel && selectedChannel.type === 'cinema') {
      joinVoiceOrRoom(selectedChannel);
    }
  }, [selectedChannel, joinVoiceOrRoom]);

  const handleSendFriendRequest = async (target: { username?: string; userId?: string }) => {
    setFriendFeedback(null);
    const res = await authFetch('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify(target),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFriendFeedback({ text: data.error || 'Could not send request.', ok: false });
      return;
    }
    setFriendInput('');
    setFriendFeedback({
      text: data.status === 'accepted' ? 'Friend added!' : 'Friend request sent!',
      ok: true,
    });
    window.setTimeout(() => setFriendFeedback(null), 3500);
  };

  const handleRespondFriend = async (requestId: string, accept: boolean) => {
    await authFetch('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ requestId, accept }),
    });
  };

  const handleRemoveFriend = async (userId: string) => {
    await authFetch(`/api/friends/${userId}`, { method: 'DELETE' });
  };

  const handleEditChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editChannelModal) return;
    const res = await authFetch(
      `/api/servers/${editChannelModal.serverId}/channels/${editChannelModal.channel.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          name: editChannelModal.name.trim(),
          topic: editChannelModal.topic.trim(),
        }),
      }
    );
    if (res.ok) {
      setEditChannelModal(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    if (confirmDelete.kind === 'server') {
      const res = await authFetch(`/api/servers/${confirmDelete.serverId}`, { method: 'DELETE' });
      if (res.ok) {
        setConfirmDelete(null);
      }
    } else if (confirmDelete.channelId) {
      const res = await authFetch(
        `/api/servers/${confirmDelete.serverId}/channels/${confirmDelete.channelId}`,
        { method: 'DELETE' }
      );
      if (res.ok) {
        if (selectedChannelId === confirmDelete.channelId) {
          const srv = servers.find((s) => s.id === confirmDelete.serverId);
          const fallback = srv?.channels.find((c) => c.id !== confirmDelete.channelId);
          if (fallback) setSelectedChannelId(fallback.id);
        }
        setConfirmDelete(null);
      }
    }
  };

  const handleCreateEmoji = async (payload: {
    code: string;
    label: string;
    glyph: string;
    color: string;
    bgColor: string;
    animation: EmojiAnimation;
  }): Promise<string | null> => {
    const res = await authFetch('/api/emojis', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json();
      return data.error || 'Could not create emoji.';
    }
    return null;
  };

  const handleDeleteEmoji = async (id: string) => {
    await authFetch(`/api/emojis/${id}`, { method: 'DELETE' });
  };

  const handleCreateServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerModalErr(null);
    const res = await authFetch('/api/servers', {
      method: 'POST',
      body: JSON.stringify({ name: newServerName, theme: newServerTheme }),
    });
    const data = await res.json();
    if (!res.ok) {
      setServerModalErr(data.error || 'Could not create server.');
      return;
    }
    setSelectedServerId(data.server.id);
    setSelectedChannelId(data.server.channels[0]?.id ?? '');
    setView('channel');
    setNewServerName('');
    setShowServerModal(false);
  };

  const handleJoinServer = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerModalErr(null);
    const res = await authFetch('/api/servers/join', {
      method: 'POST',
      body: JSON.stringify({ inviteCode: joinInviteCode }),
    });
    const data = await res.json();
    if (!res.ok) {
      setServerModalErr(data.error || 'Invite code not found.');
      return;
    }
    setSelectedServerId(data.server.id);
    setSelectedChannelId(data.server.channels[0]?.id ?? '');
    setView('channel');
    setJoinInviteCode('');
    setShowServerModal(false);
  };

  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServer || !newChannelName.trim()) return;
    const res = await authFetch(`/api/servers/${selectedServer.id}/channels`, {
      method: 'POST',
      body: JSON.stringify({
        name: newChannelName,
        type: newChannelType,
        theme: newChannelTheme,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setSelectedChannelId(data.channel.id);
      setView('channel');
      if (data.channel.type === 'room' || data.channel.type === 'voice' || data.channel.type === 'cinema') {
        joinVoiceOrRoom(data.channel);
      }
      setNewChannelName('');
      setShowChannelModal(false);
    }
  };

  const handleLogout = async () => {
    leaveVoiceOrRoom();
    audioRef.current?.stopMicrophone();
    void livekitRef.current?.disconnect();
    setMicActive(false);
    await authFetch('/api/auth/logout', { method: 'POST' });
    setToken(null);
    setMe(null);
  };

  const getUser = useCallback(
    (id: string): UserProfile | undefined => {
      if (id === 'system' || id === 'music-bot') {
        const isMusic = id === 'music-bot';
        return {
          id,
          username: isMusic ? 'minglemusic' : 'minglebot',
          displayName: isMusic ? 'Mingle Music' : 'Mingle Bot',
          bio: isMusic ? 'Synced voice & room music player bot' : 'Official Discord-style server bot',
          statusText: isMusic ? 'Type /play <song>' : 'Type /help',
          avatar: me?.avatar ?? {
            skinColor: '#eac09d',
            shirtColor: isMusic ? '#7c5cfa' : '#5b7cfa',
            accentColor: '#e8b84b',
            hairColor: '#221c18',
            hatColor: '#e8b84b',
            hairStyle: 'sidepart',
            eyeStyle: 'friendly',
            hat: 'headphones',
            eyewear: 'none',
            neckwear: 'scarf',
            backItem: 'none',
          },
          badges: ['nitro', 'verified'],
          ringStyle: isMusic ? 'emerald' : 'gold',
          bannerGradient: isMusic
            ? 'linear-gradient(135deg, #2b6f60 0%, #1d2138 100%)'
            : 'linear-gradient(135deg, #2a427a 0%, #1a2338 100%)',
          nameColor: isMusic ? '#66e0ab' : '#e8b84b',
          createdAt: 0,
        };
      }
      if (me && id === me.id) return me;
      return users.find((u) => u.id === id);
    },
    [me, users]
  );

  // Sync Music Bot audio playback to the user's active voice/room channel (or fallback 'ch-voice')
  const musicChannelId =
    joinedVoiceChannelId ||
    (selectedChannelId &&
    servers.flatMap((s) => s.channels).find((c) => c.id === selectedChannelId)?.type !== 'text'
      ? selectedChannelId
      : 'ch-voice-chill');
  const currentMusicState =
    musicStates[musicChannelId] ??
    Object.values(musicStates).find((ms) => ms.isPlaying && !ms.isPaused) ??
    null;

  useEffect(() => {
    musicEngineRef.current?.syncState(currentMusicState, deafened);
  }, [currentMusicState, deafened]);

  if (authChecking) {
    return (
      <div className="min-h-screen w-full bg-[#14161a] flex items-center justify-center">
        <div className="text-xs text-[#98a2b3] font-medium">Restoring session…</div>
      </div>
    );
  }

  if (!token || !me) {
    return <AuthGate onAuthenticated={handleAuthenticated} />;
  }

  const textChannels = selectedServer?.channels.filter((c) => c.type === 'text') ?? [];
  const voiceChannels = selectedServer?.channels.filter((c) => c.type === 'voice') ?? [];
  const roomChannels = selectedServer?.channels.filter((c) => c.type === 'room') ?? [];
  const cinemaChannels = selectedServer?.channels.filter((c) => c.type === 'cinema') ?? [];

  const dmPartner = selectedDmUserId ? getUser(selectedDmUserId) : null;
  const activeMessages: (ChatMessage | DirectMessage)[] =
    view === 'dm' && selectedDmUserId
      ? directMessages[dmThreadKey(me.id, selectedDmUserId)] ?? []
      : selectedChannel
        ? messages[selectedChannel.id] ?? []
        : [];

  const activeTypingText = (() => {
    const now = Date.now();
    if (view === 'dm' && selectedDmUserId) {
      const t = typingUsers[`dm:${selectedDmUserId}`];
      if (t && now - t < 3500 && dmPartner) return `${dmPartner.displayName} is typing...`;
    } else if (view === 'channel' && selectedChannel) {
      const names: string[] = [];
      for (const [key, ts] of Object.entries(typingUsers)) {
        if (key.startsWith(`ch:${selectedChannel.id}:`) && now - ts < 3500) {
          const uid = key.split(':')[2];
          if (uid !== me.id) {
            const u = getUser(uid);
            if (u) names.push(u.displayName);
          }
        }
      }
      if (names.length > 0) return `${names.join(', ')} typing...`;
    }
    return null;
  })();

  return (
    <div className="h-screen w-screen flex bg-[#14161a] text-[#eef1f6] overflow-hidden">
      {/* 1. Slim Server Rail */}
      <aside className="w-[68px] shrink-0 bg-[#181b21] border-r border-[#252a34] flex flex-col items-center py-3 gap-2.5 overflow-y-auto">
        <button
          type="button"
          onClick={() => {
            setView('nitro');
          }}
          title="Free Nitro Locker"
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            view === 'nitro'
              ? 'bg-[#e8b84b] text-[#14161a]'
              : 'bg-[#232833] text-[#e8b84b] hover:bg-[#2c3342]'
          }`}
        >
          <Crown className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setView('studio')}
          title="3D Avatar Studio"
          className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
            view === 'studio'
              ? 'bg-[#5b7cfa] text-white'
              : 'bg-[#232833] text-[#a8c4ff] hover:bg-[#2c3342]'
          }`}
        >
          <UserIcon className="w-5 h-5" />
        </button>

        {(() => {
          const worldSrv = servers.find((s) =>
            s.channels.some((c) => c.id === 'ch-world' || c.roomState?.theme === 'world')
          );
          const worldCh = worldSrv?.channels.find(
            (c) => c.id === 'ch-world' || c.roomState?.theme === 'world'
          );
          if (!worldSrv || !worldCh) return null;
          const active = view === 'channel' && selectedChannelId === worldCh.id;
          return (
            <button
              type="button"
              onClick={() => {
                setSelectedServerId(worldSrv.id);
                setSelectedChannelId(worldCh.id);
                setView('channel');
                joinVoiceOrRoom(worldCh);
              }}
              title="Mingle World"
              className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'bg-[#2ba89a] text-white ring-2 ring-[#66e0ab]/50'
                  : 'bg-[#232833] text-[#5eead4] hover:bg-[#2c3342]'
              }`}
            >
              <Globe className="w-5 h-5" />
            </button>
          );
        })()}

        <div className="w-8 h-px bg-[#2b313e] my-0.5" />

        {servers.map((srv) => {
          const active = view === 'channel' && selectedServerId === srv.id;
          return (
            <button
              key={srv.id}
              type="button"
              onClick={() => {
                setSelectedServerId(srv.id);
                setSelectedChannelId(srv.channels[0]?.id ?? '');
                setView('channel');
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                const canManageThis = canManageServer(srv, me);
                setContextMenu({
                  x: e.clientX,
                  y: e.clientY,
                  title: srv.name,
                  items: [
                    ...(canManageThis
                      ? [
                          {
                            label: 'Server Settings',
                            onClick: () => {
                              setSelectedServerId(srv.id);
                              setShowServerSettings(true);
                            },
                          },
                          {
                            label: 'Manage / Create Roles',
                            onClick: () => {
                              setSelectedServerId(srv.id);
                              setShowRolesModal(true);
                            },
                          },
                          {
                            label: 'New Channel / Room',
                            onClick: () => {
                              setSelectedServerId(srv.id);
                              setShowChannelModal(true);
                            },
                          },
                        ]
                      : []),
                    {
                      label: `Copy Invite (${srv.inviteCode})`,
                      dividerBefore: canManageThis,
                      onClick: () => {
                        void navigator.clipboard?.writeText(srv.inviteCode);
                        setCopiedInvite(true);
                        setTimeout(() => setCopiedInvite(false), 1600);
                      },
                    },
                    {
                      label: 'Boost Server (Free)',
                      onClick: () => void handleBoostServer(srv.id),
                    },
                    ...(canManageThis
                      ? [
                          {
                            label: 'Delete Server',
                            danger: true,
                            dividerBefore: true,
                            disabled: srv.id === 'srv-mingle',
                            onClick: () =>
                              setConfirmDelete({ kind: 'server', serverId: srv.id, label: srv.name }),
                          },
                        ]
                      : []),
                  ],
                });
              }}
              title={`${srv.name} (Right-click for options)`}
              style={{ backgroundColor: active ? srv.iconColor : '#252a34' }}
              className={`w-11 h-11 rounded-xl overflow-hidden flex items-center justify-center font-display text-sm font-bold text-white transition-all cursor-pointer ${
                active ? 'ring-2 ring-white/40' : 'hover:opacity-90'
              }`}
            >
              {srv.iconUrl ? (
                <img
                  src={srv.iconUrl}
                  alt={srv.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                srv.iconText
              )}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowServerModal(true)}
          title="Create or join server"
          className="w-11 h-11 rounded-xl bg-[#232833] hover:bg-[#2d3442] text-[#66e0ab] flex items-center justify-center cursor-pointer"
        >
          <Plus className="w-5 h-5" />
        </button>

        <div className="mt-auto pt-2 flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHostGuide(true)}
            title="Free self-hosting guide (non-Google)"
            className="w-10 h-10 rounded-lg bg-[#232833] hover:bg-[#2c3342] text-[#98a2b3] hover:text-white flex items-center justify-center cursor-pointer"
          >
            <ServerIcon className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* 2. Channels & Direct Messages Sidebar */}
      <aside className="w-64 shrink-0 bg-[#1e222a] border-r border-[#252a34] flex flex-col min-h-0">
        {/* Server Header */}
        <div className="h-14 px-4 border-b border-[#282e39] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedServer?.iconUrl && (
              <img
                src={selectedServer.iconUrl}
                alt={selectedServer.name}
                referrerPolicy="no-referrer"
                className="w-7 h-7 rounded-lg object-cover shrink-0 border border-white/10"
              />
            )}
            <div className="min-w-0">
              <div className="font-display text-sm font-semibold text-[#eef1f6] truncate">
                {selectedServer?.name ?? 'Mingle'}
              </div>
            {selectedServer && (
              <div className="text-[11px] text-[#98a2b3] flex items-center gap-1.5">
                <span className="text-[#e8b84b] tabular-nums">
                  Boost Lv.{boostLevel(selectedServer.boostCount)}
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(selectedServer.inviteCode);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 1600);
                  }}
                  className="hover:text-white inline-flex items-center gap-1 font-mono cursor-pointer"
                >
                  {copiedInvite ? 'Copied' : selectedServer.inviteCode}
                  <Copy className="w-2.5 h-2.5" />
                </button>
              </div>
            )}
            </div>
          </div>
          {canManageSelected && selectedServer && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowRolesModal(true)}
                title="Manage & create server roles"
                className="p-1.5 rounded-md text-[#98a2b3] hover:text-[#e8b84b] hover:bg-[#282e39] cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowServerSettings(true)}
                title="Server profile settings"
                className="p-1.5 rounded-md text-[#98a2b3] hover:text-white hover:bg-[#282e39] cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowChannelModal(true)}
                title="Create channel or 3D room"
                className="p-1.5 rounded-md text-[#98a2b3] hover:text-white hover:bg-[#282e39] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Channel & DM Lists */}
        <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {/* Text Channels */}
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-medium text-[#7f8899]">Text Channels</div>
            {textChannels.map((ch) => {
              const active = view === 'channel' && selectedChannelId === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setSelectedChannelId(ch.id);
                    setView('channel');
                  }}
                  onContextMenu={(e) => {
                    if (!selectedServer) return;
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      title: `#${ch.name}`,
                      items: [
                        {
                          label: 'Open Channel',
                          onClick: () => {
                            setSelectedChannelId(ch.id);
                            setView('channel');
                          },
                        },
                        ...(canManageSelected
                          ? [
                              {
                                label: 'Edit / Rename Channel',
                                onClick: () =>
                                  setEditChannelModal({
                                    serverId: selectedServer.id,
                                    channel: ch,
                                    name: ch.name,
                                    topic: ch.topic,
                                  }),
                              },
                            ]
                          : []),
                        {
                          label: 'Copy Channel Name',
                          onClick: () => void navigator.clipboard?.writeText(`#${ch.name}`),
                        },
                        ...(canManageSelected
                          ? [
                              {
                                label: 'Delete Channel',
                                danger: true,
                                dividerBefore: true,
                                disabled: selectedServer.channels.length <= 1,
                                onClick: () =>
                                  setConfirmDelete({
                                    kind: 'channel',
                                    serverId: selectedServer.id,
                                    channelId: ch.id,
                                    label: `#${ch.name}`,
                                  }),
                              },
                            ]
                          : []),
                      ],
                    });
                  }}
                  className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active ? 'bg-[#2c3342] text-white' : 'text-[#9aa4b5] hover:bg-[#252a34] hover:text-[#eef1f6]'
                  }`}
                >
                  <Hash className="w-3.5 h-3.5 text-[#7f8899] shrink-0" />
                  <span className="truncate">{ch.name}</span>
                </button>
              );
            })}
          </div>

          {/* Cinema Rooms */}
          {cinemaChannels.length > 0 && (
            <div className="space-y-0.5">
              <div className="px-2 pb-1 text-[11px] font-medium text-[#7f8899]">Cinema Rooms</div>
              {cinemaChannels.map((ch) => {
                const active = view === 'channel' && selectedChannelId === ch.id;
                const members = roomPresence[ch.id] ?? [];
                return (
                  <div key={ch.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => joinVoiceOrRoom(ch)}
                      onContextMenu={(e) => {
                        if (!selectedServer) return;
                        e.preventDefault();
                        setContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          title: ch.name,
                          items: [
                            { label: 'Enter Cinema Room', onClick: () => joinVoiceOrRoom(ch) },
                            ...(canManageSelected
                              ? [
                                  {
                                    label: 'Edit / Rename Room',
                                    onClick: () =>
                                      setEditChannelModal({
                                        serverId: selectedServer.id,
                                        channel: ch,
                                        name: ch.name,
                                        topic: ch.topic,
                                      }),
                                  },
                                ]
                              : []),
                            {
                              label: 'Copy Room Name',
                              onClick: () => void navigator.clipboard?.writeText(ch.name),
                            },
                            ...(canManageSelected
                              ? [
                                  {
                                    label: 'Delete Room',
                                    danger: true,
                                    dividerBefore: true,
                                    disabled: selectedServer.channels.length <= 1,
                                    onClick: () =>
                                      setConfirmDelete({
                                        kind: 'channel',
                                        serverId: selectedServer.id,
                                        channelId: ch.id,
                                        label: ch.name,
                                      }),
                                  },
                                ]
                              : []),
                          ],
                        });
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'bg-[#2c3342] text-white' : 'text-[#9aa4b5] hover:bg-[#252a34] hover:text-[#eef1f6]'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Clapperboard className="w-3.5 h-3.5 text-[#e8b84b] shrink-0" />
                        <span className="truncate">{ch.name}</span>
                      </span>
                      {members.length > 0 && (
                        <span className="text-[10px] font-mono tabular-nums text-[#e8b84b] shrink-0">
                          {members.length}
                        </span>
                      )}
                    </button>
                    {members.length > 0 && (
                      <div className="pl-7 space-y-1 py-0.5">
                        {members.map((m) => {
                          const u = getUser(m.userId);
                          if (!u) return null;
                          return (
                            <div key={m.userId} className="flex items-center gap-2 text-[11px] text-[#b4bccb]">
                              <span
                                className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white ${
                                  m.speaking ? 'ring-2 ring-[#4cd997]' : ''
                                }`}
                                style={{ backgroundColor: u.avatar.shirtColor }}
                              >
                                {u.displayName[0]}
                              </span>
                              <span className="truncate">{u.displayName}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* 3D Virtual Rooms */}
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-medium text-[#7f8899]">3D Hangout Rooms</div>
            {roomChannels.map((ch) => {
              const active = view === 'channel' && selectedChannelId === ch.id;
              const members = roomPresence[ch.id] ?? [];
              return (
                <div key={ch.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => joinVoiceOrRoom(ch)}
                    onContextMenu={(e) => {
                      if (!selectedServer) return;
                      e.preventDefault();
                      setContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        title: ch.name,
                        items: [
                          { label: 'Enter 3D Room', onClick: () => joinVoiceOrRoom(ch) },
                          ...(canManageSelected
                            ? [
                                {
                                  label: 'Edit / Rename Room',
                                  onClick: () =>
                                    setEditChannelModal({
                                      serverId: selectedServer.id,
                                      channel: ch,
                                      name: ch.name,
                                      topic: ch.topic,
                                    }),
                                },
                              ]
                            : []),
                          {
                            label: 'Copy Room Name',
                            onClick: () => void navigator.clipboard?.writeText(ch.name),
                          },
                          ...(canManageSelected
                            ? [
                                {
                                  label: 'Delete Room',
                                  danger: true,
                                  dividerBefore: true,
                                  disabled: selectedServer.channels.length <= 1,
                                  onClick: () =>
                                    setConfirmDelete({
                                      kind: 'channel',
                                      serverId: selectedServer.id,
                                      channelId: ch.id,
                                      label: ch.name,
                                    }),
                                },
                              ]
                            : []),
                        ],
                      });
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active ? 'bg-[#2c3342] text-white' : 'text-[#9aa4b5] hover:bg-[#252a34] hover:text-[#eef1f6]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Box className="w-3.5 h-3.5 text-[#5b7cfa] shrink-0" />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    {members.length > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-[#66e0ab] shrink-0">
                        {members.length}
                      </span>
                    )}
                  </button>
                  {members.length > 0 && (
                    <div className="pl-7 space-y-1 py-0.5">
                      {members.map((m) => {
                        const u = getUser(m.userId);
                        if (!u) return null;
                        return (
                          <div key={m.userId} className="flex items-center gap-2 text-[11px] text-[#b4bccb]">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white ${
                                m.speaking ? 'ring-2 ring-[#4cd997]' : ''
                              }`}
                              style={{ backgroundColor: u.avatar.shirtColor }}
                            >
                              {u.displayName[0]}
                            </span>
                            <span className="truncate">{u.displayName}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Voice Channels */}
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-medium text-[#7f8899]">Voice Channels</div>
            {voiceChannels.map((ch) => {
              const active = view === 'channel' && selectedChannelId === ch.id;
              const members = roomPresence[ch.id] ?? [];
              return (
                <div key={ch.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => joinVoiceOrRoom(ch)}
                    onContextMenu={(e) => {
                      if (!selectedServer) return;
                      e.preventDefault();
                      setContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        title: ch.name,
                        items: [
                          { label: 'Join Voice', onClick: () => joinVoiceOrRoom(ch) },
                          {
                            label: 'Copy Channel Name',
                            onClick: () => void navigator.clipboard?.writeText(ch.name),
                          },
                          ...(canManageSelected
                            ? [
                                {
                                  label: 'Edit / Rename Channel',
                                  onClick: () =>
                                    setEditChannelModal({
                                      serverId: selectedServer.id,
                                      channel: ch,
                                      name: ch.name,
                                      topic: ch.topic,
                                    }),
                                },
                                {
                                  label: 'Delete Channel',
                                  danger: true,
                                  dividerBefore: true,
                                  disabled: selectedServer.channels.length <= 1,
                                  onClick: () =>
                                    setConfirmDelete({
                                      kind: 'channel',
                                      serverId: selectedServer.id,
                                      channelId: ch.id,
                                      label: ch.name,
                                    }),
                                },
                              ]
                            : []),
                        ],
                      });
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      active ? 'bg-[#2c3342] text-white' : 'text-[#9aa4b5] hover:bg-[#252a34] hover:text-[#eef1f6]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Volume2 className="w-3.5 h-3.5 text-[#4cd997] shrink-0" />
                      <span className="truncate">{ch.name}</span>
                    </span>
                    {members.length > 0 && (
                      <span className="text-[10px] font-mono tabular-nums text-[#66e0ab] shrink-0">
                        {members.length}
                      </span>
                    )}
                  </button>
                  {members.length > 0 && (
                    <div className="pl-7 space-y-1 py-0.5">
                      {members.map((m) => {
                        const u = getUser(m.userId);
                        if (!u) return null;
                        return (
                          <div key={m.userId} className="flex items-center gap-2 text-[11px] text-[#b4bccb]">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold text-white ${
                                m.speaking ? 'ring-2 ring-[#4cd997]' : ''
                              }`}
                              style={{ backgroundColor: u.avatar.shirtColor }}
                            >
                              {u.displayName[0]}
                            </span>
                            <span className="truncate">{u.displayName}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Friends & Add by @username */}
          <div className="space-y-2 border-t border-[#282e39] pt-3">
            <div className="px-2 text-[11px] font-medium text-[#7f8899] flex items-center justify-between">
              <span>Friends</span>
              <span className="font-mono text-[10px] tabular-nums text-[#66e0ab]">{friends.length}</span>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (friendInput.trim()) void handleSendFriendRequest({ username: friendInput.trim() });
              }}
              className="flex items-center gap-1 px-1"
            >
              <input
                value={friendInput}
                onChange={(e) => setFriendInput(e.target.value)}
                placeholder="@username"
                className="flex-1 min-w-0 bg-[#14161a] border border-[#2c3342] rounded-md px-2 py-1 text-[11px] text-[#eef1f6] placeholder-[#687285] focus:outline-none focus:border-[#5b7cfa]"
              />
              <button
                type="submit"
                title="Add friend by @username"
                className="p-1.5 rounded-md bg-[#5b7cfa] hover:bg-[#4969ea] text-white cursor-pointer shrink-0"
              >
                <UserPlus className="w-3 h-3" />
              </button>
            </form>
            {friendFeedback && (
              <div
                className={`px-2 text-[10px] ${friendFeedback.ok ? 'text-[#66e0ab]' : 'text-[#f28b6b]'}`}
              >
                {friendFeedback.text}
              </div>
            )}
            {friendRequests.filter((r) => r.toUserId === me.id).length > 0 && (
              <div className="space-y-1 px-1">
                <div className="text-[10px] font-medium text-[#e8b84b] px-1">Pending Requests</div>
                {friendRequests
                  .filter((r) => r.toUserId === me.id)
                  .map((r) => {
                    const sender = getUser(r.fromUserId);
                    return (
                      <div
                        key={r.id}
                        className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-md bg-[#232732] border border-[#e8b84b]/30 text-[11px]"
                      >
                        <span className="truncate text-[#eef1f6]">
                          {sender ? `@${sender.username}` : 'Someone'}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleRespondFriend(r.id, true)}
                            title="Accept"
                            className="p-1 rounded bg-[#2fb880]/25 text-[#66e0ab] hover:bg-[#2fb880]/40 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRespondFriend(r.id, false)}
                            title="Decline"
                            className="p-1 rounded bg-[#f07148]/20 text-[#f29577] hover:bg-[#f07148]/35 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {/* Direct Messages */}
          <div className="space-y-0.5 border-t border-[#282e39] pt-3">
            <div className="px-2 pb-1 text-[11px] font-medium text-[#7f8899]">Direct Messages</div>
            {users.filter((u) => u.id !== me.id).length === 0 ? (
              <div className="px-2 py-1.5 text-[11px] text-[#6d7687]">
                Share invite code <span className="font-mono text-[#c2cad6]">{selectedServer?.inviteCode}</span> so friends appear here.
              </div>
            ) : (
              users
                .filter((u) => u.id !== me.id)
                .map((u) => {
                  const isOnline = onlineIds.includes(u.id);
                  const isFriend = friends.includes(u.id);
                  const active = view === 'dm' && selectedDmUserId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedDmUserId(u.id);
                        setView('dm');
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setContextMenu(null);
                        setContextMenuUser({ x: e.clientX, y: e.clientY, user: u });
                      }}
                      className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                        active ? 'bg-[#2c3342] text-white' : 'text-[#9aa4b5] hover:bg-[#252a34] hover:text-[#eef1f6]'
                      }`}
                    >
                      <div className={`w-6 h-6 rounded-full p-[1.5px] shrink-0 ${getRingClass(u.ringStyle)}`}>
                        <div
                          className="w-full h-full rounded-full flex items-center justify-center text-[10px] font-bold text-white"
                          style={{ backgroundColor: u.avatar.shirtColor }}
                        >
                          {u.displayName[0]}
                        </div>
                      </div>
                      <div className="min-w-0 text-left flex-1">
                        <div className="truncate font-medium flex items-center gap-1" style={{ color: active ? '#fff' : u.nameColor }}>
                          <span className="truncate">{u.displayName}</span>
                          {isFriend && <span className="text-[9px] text-[#66e0ab]" title="Friend">★</span>}
                        </div>
                        <div className="text-[10px] text-[#7f8899] truncate">
                          @{u.username} · {isOnline ? 'Online' : 'Offline'}
                        </div>
                      </div>
                    </button>
                  );
                })
            )}
          </div>
        </div>

        {/* Active Voice Connection Strip */}
        {joinedVoiceChannelId && (
          <div className="px-3 py-2 bg-[#161b22] border-t border-[#282e39] flex items-center justify-between gap-1.5 text-xs shrink-0">
            <div className="min-w-0 flex-1">
              <div className="text-[#4cd997] font-medium truncate">Voice Connected</div>
              <div className="text-[10px] text-[#8d96a8] truncate">
                {servers.flatMap((s) => s.channels).find((c) => c.id === joinedVoiceChannelId)?.name}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMusicDrawer((v) => !v)}
              title="Open Music Player Bot"
              className={`p-1.5 rounded cursor-pointer shrink-0 ${
                showMusicDrawer || (currentMusicState?.isPlaying && !currentMusicState?.isPaused)
                  ? 'bg-[#2fb880]/20 text-[#66e0ab]'
                  : 'bg-[#232833] text-[#9aa4b5] hover:text-white'
              }`}
            >
              <Music className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={leaveVoiceOrRoom}
              className="px-2 py-1 rounded bg-[#f07148]/15 text-[#f29577] hover:bg-[#f07148]/25 text-[11px] font-medium cursor-pointer shrink-0"
            >
              Leave
            </button>
          </div>
        )}

        {/* User Footer Bar */}
        <div className="h-14 px-2.5 bg-[#181b21] border-t border-[#252a34] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setView('nitro')}
            className={`w-8 h-8 rounded-full p-[2px] shrink-0 cursor-pointer ${getRingClass(me.ringStyle)}`}
            title="Open Free Nitro Locker"
          >
            <div
              className="w-full h-full rounded-full flex items-center justify-center text-xs font-bold text-white"
              style={{ backgroundColor: me.avatar.shirtColor }}
            >
              {me.displayName[0]}
            </div>
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold truncate flex items-center gap-1" style={{ color: me.nameColor }}>
              <span className="truncate">{me.displayName}</span>
              {me.badges.slice(0, 1).map((b) => {
                const def = NITRO_BADGES.find((x) => x.id === b);
                return def ? (
                  <span key={b} style={{ color: def.color }} className="text-[10px]">
                    {def.glyph}
                  </span>
                ) : null;
              })}
            </div>
            <div className="text-[10px] text-[#7f8899] truncate">{me.statusText || 'Free Nitro'}</div>
          </div>
          <button
            type="button"
            onClick={handleToggleMute}
            title={muted ? 'Unmute' : 'Mute'}
            className={`p-1.5 rounded-md cursor-pointer ${
              muted ? 'text-[#f28b6b] bg-[#f07148]/15' : 'text-[#98a2b3] hover:text-white hover:bg-[#252a34]'
            }`}
          >
            {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleToggleDeafen}
            title={deafened ? 'Undeafen' : 'Deafen'}
            className={`p-1.5 rounded-md cursor-pointer ${
              deafened ? 'text-[#f28b6b] bg-[#f07148]/15' : 'text-[#98a2b3] hover:text-white hover:bg-[#252a34]'
            }`}
          >
            {deafened ? <HeadphoneOff className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="p-1.5 rounded-md text-[#98a2b3] hover:text-white hover:bg-[#252a34] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* 3. Main Content Surface */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#14161a]">
        {view === 'studio' && <AvatarStudio initialAvatar={me.avatar} onSave={handleSaveAvatar} />}

        {view === 'nitro' && (
          <NitroLocker
            me={me}
            servers={servers}
            customEmojis={customEmojis}
            onUpdateProfile={handleUpdateProfile}
            onBoostServer={handleBoostServer}
            onCreateEmoji={handleCreateEmoji}
            onDeleteEmoji={handleDeleteEmoji}
          />
        )}

        {view === 'channel' && selectedChannel?.type === 'room' && (
          <RoomViewport3D
            channel={selectedChannel}
            me={me}
            users={users}
            presenceList={activeRoomPresence}
            customEmojis={customEmojis}
            muted={muted}
            deafened={deafened}
            micActive={micActive}
            spatialEnabled={spatialEnabled}
            onToggleMute={handleToggleMute}
            onToggleDeafen={handleToggleDeafen}
            onEnableMic={handleEnableMic}
            onToggleSpatial={() => {
              const next = !spatialEnabled;
              setSpatialEnabled(next);
              const radius = selectedChannel.roomState?.spatialRadius ?? 10;
              audioRef.current?.setSpatialMode(next, radius);
              livekitRef.current?.setSpatialMode(next, radius);
            }}
            onTestSpatialPing={() => audioRef.current?.playSpatialPing(2.8, -1.2)}
            onSendMove={(payload) => {
              const cid = selectedChannel.id;
              setRoomPresence((prev) => ({
                ...prev,
                [cid]: (prev[cid] ?? []).map((p) =>
                  p.userId === me.id
                    ? {
                        ...p,
                        playingGuitar:
                          payload.playingGuitar !== undefined
                            ? payload.playingGuitar
                            : p.playingGuitar,
                        sitting: payload.sitting !== undefined ? payload.sitting : p.sitting,
                      }
                    : p
                ),
              }));
              sendWs('room:move', { ...payload, muted, deafened });
            }}
            onSendEmote={(emote) => {
              const cid = selectedChannel.id;
              setRoomPresence((prev) => ({
                ...prev,
                [cid]: (prev[cid] ?? []).map((p) =>
                  p.userId === me.id
                    ? { ...p, emote, emoteAt: Date.now(), playingGuitar: emote === 'guitar' }
                    : p
                ),
              }));
              sendWs('room:emote', { emote });
            }}
            onSendBubble={(text) => sendWs('room:bubble', { text })}
            onUpdateRoom={(patch) =>
              sendWs('room:update', { channelId: selectedChannel.id, ...patch })
            }
            onUpdateListener={(x, y, z, yaw) => {
              audioRef.current?.updateListener(x, y, z, yaw);
              livekitRef.current?.updateListener(x, y, z, yaw);
            }}
            onUpdatePeerAudioPos={(uid, x, y, z) => {
              audioRef.current?.updatePeerPosition(uid, { x, y, z });
              livekitRef.current?.updatePeerPosition(uid, { x, y, z });
            }}
            incomingProposal={incomingProposal}
            proposalResult={proposalResult}
            onPropose={handlePropose}
            onProposalRespond={handleProposalRespond}
            onDismissProposalResult={handleDismissProposalResult}
            onOpenGame={(tab) => setActiveGameTab(tab)}
            onOpenCinema={() => {
              const cinemaCh = selectedServer?.channels.find((c) => c.type === 'cinema');
              if (cinemaCh) joinVoiceOrRoom(cinemaCh);
            }}
            cinemaState={(() => {
              const cinemaCh = selectedServer?.channels.find((c) => c.type === 'cinema');
              return cinemaCh ? (cinemaStates[cinemaCh.id] ?? null) : null;
            })()}
            weddingState={weddingStates[selectedChannel.id] ?? null}
            onWeddingAction={handleWeddingAction}
            onWeddingRespond={handleWeddingRespond}
            weddingPronouncedAt={weddingPronouncedAt}
            authToken={token}
            studioBundle={studioBundles[selectedChannel.id] ?? null}
          />
        )}

        {view === 'channel' && selectedChannel?.type === 'cinema' && (
          <CinemaRoom
            channel={selectedChannel}
            me={me}
            users={users}
            presenceList={activeRoomPresence}
            cinemaState={cinemaStates[selectedChannel.id] ?? null}
            clockOffsetMs={clockOffsetMs}
            authToken={token}
            joinedVoice={joinedVoiceChannelId === selectedChannel.id}
            micActive={micActive}
            muted={muted}
            deafened={deafened}
            onJoinVoice={handleJoinSelectedCinemaVoice}
            onEnableMic={handleEnableMic}
            onToggleMute={handleToggleMute}
            onToggleDeafen={handleToggleDeafen}
            onSetVoiceVolume={handleSetVoiceVolume}
            onCinemaControl={handleCinemaControl}
            onRequestSync={handleRequestCinemaSync}
            onCinemaStateUpdate={handleCinemaStateUpdate}
          />
        )}

        {view === 'channel' && selectedChannel?.type === 'voice' && (
          <div className="flex-1 flex flex-col min-h-0">
            <header className="h-14 px-6 border-b border-[#252a34] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 text-[#4cd997]" />
                <span className="font-display text-sm font-semibold">{selectedChannel.name}</span>
                <span className="text-xs text-[#7f8899]">· {selectedChannel.topic}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-[#98a2b3] tabular-nums">{activeRoomPresence.length} connected</span>
                <button
                  type="button"
                  onClick={() => setShowMembers((v) => !v)}
                  title="Toggle Member List"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    showMembers ? 'bg-[#2c3342] text-white' : 'text-[#98a2b3] hover:text-white hover:bg-[#252a34]'
                  }`}
                >
                  <Users className="w-4 h-4" />
                </button>
              </div>
            </header>
            <div className="flex-1 flex flex-col items-center justify-center p-8 gap-6 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-center gap-5 max-w-3xl">
                {activeRoomPresence.map((p) => {
                  const u = getUser(p.userId);
                  if (!u) return null;
                  return (
                    <div
                      key={p.userId}
                      className={`w-44 p-5 rounded-xl bg-[#1a1d24] border flex flex-col items-center gap-3 ${
                        p.speaking ? 'border-[#4cd997]' : 'border-[#2d3442]'
                      }`}
                    >
                      <div className={`w-16 h-16 rounded-full p-[3px] ${getRingClass(u.ringStyle)}`}>
                        <div
                          className="w-full h-full rounded-full flex items-center justify-center font-display text-xl font-bold text-white border-2 border-[#1a1d24]"
                          style={{ backgroundColor: u.avatar.shirtColor }}
                        >
                          {u.displayName[0]}
                        </div>
                      </div>
                      <div className="text-center min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: u.nameColor }}>
                          {u.displayName}
                        </div>
                        <div className="text-[11px] text-[#8d96a8]">
                          {p.muted ? 'Muted' : p.speaking ? 'Speaking' : 'Listening'}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {activeRoomPresence.length === 0 && (
                  <p className="text-sm text-[#8d96a8]">
                    Join this channel to start peer-to-peer WebRTC voice chat.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                {!micActive ? (
                  <button
                    type="button"
                    onClick={handleEnableMic}
                    className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
                  >
                    <Mic className="w-4 h-4" /> Enable Microphone
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleToggleMute}
                    className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 cursor-pointer ${
                      muted ? 'bg-[#f07148]/20 text-[#f29577] border border-[#f07148]/40' : 'bg-[#252a34] text-white border border-[#303744]'
                    }`}
                  >
                    {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    {muted ? 'Unmute' : 'Mute'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => audioRef.current?.playSpatialPing(0, -1)}
                  className="px-4 py-2 rounded-lg bg-[#252a34] hover:bg-[#2d333f] border border-[#303744] text-sm text-[#eef1f6] cursor-pointer"
                >
                  Test Audio
                </button>
                <button
                  type="button"
                  onClick={leaveVoiceOrRoom}
                  className="px-4 py-2 rounded-lg bg-[#f07148]/15 hover:bg-[#f07148]/25 border border-[#f07148]/30 text-sm text-[#f29577] cursor-pointer"
                >
                  Disconnect
                </button>
              </div>

              <div className="w-full max-w-xl pt-2">
                <MusicBotPanel
                  musicState={musicStates[selectedChannel.id] ?? null}
                  channelId={selectedChannel.id}
                  onAction={handleMusicAction}
                />
              </div>
            </div>
          </div>
        )}

        {((view === 'channel' && selectedChannel?.type === 'text') || (view === 'dm' && dmPartner)) && (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Chat Header */}
            <header className="h-14 px-6 border-b border-[#252a34] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {view === 'dm' && dmPartner ? (
                  <>
                    <MessageSquare className="w-4 h-4 text-[#5b7cfa] shrink-0" />
                    <span className="font-display text-sm font-semibold truncate" style={{ color: dmPartner.nameColor }}>
                      {dmPartner.displayName}
                    </span>
                    <span className="text-xs text-[#7f8899] truncate">
                      · {onlineIds.includes(dmPartner.id) ? 'Online' : 'Offline'}
                    </span>
                  </>
                ) : (
                  <>
                    <Hash className="w-4 h-4 text-[#7f8899] shrink-0" />
                    <span className="font-display text-sm font-semibold truncate">{selectedChannel?.name}</span>
                    {selectedChannel?.topic && (
                      <span className="hidden md:inline text-xs text-[#7f8899] truncate">
                        · {selectedChannel.topic}
                      </span>
                    )}
                  </>
                )}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowMusicDrawer((v) => !v)}
                  title="Open Mingle Music Bot"
                  className={`px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 cursor-pointer ${
                    showMusicDrawer || (currentMusicState?.isPlaying && !currentMusicState?.isPaused)
                      ? 'bg-[#2fb880]/20 text-[#66e0ab] border border-[#2fb880]/40'
                      : 'bg-[#232833] text-[#9aa4b5] hover:text-white'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Music</span>
                </button>
                {view === 'channel' && selectedServer && (
                  <button
                    type="button"
                    onClick={() => handleBoostServer(selectedServer.id)}
                    className="px-2.5 py-1 rounded-md bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 text-[#f5d061] text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    <Zap className="w-3 h-3" /> Boost Free
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowMembers((v) => !v)}
                  title="Toggle Member List"
                  className={`p-1.5 rounded-md cursor-pointer ${
                    showMembers ? 'bg-[#2c3342] text-white' : 'text-[#98a2b3] hover:text-white hover:bg-[#252a34]'
                  }`}
                >
                  <Users className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Messages Scroll Area */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {activeMessages.length === 0 && (
                <div className="py-16 text-center space-y-2">
                  <Sparkles className="w-7 h-7 text-[#5b7cfa] mx-auto" />
                  <div className="font-display text-base font-semibold text-[#eef1f6]">
                    {view === 'dm' && dmPartner
                      ? `Start chatting with ${dmPartner.displayName}`
                      : `Welcome to #${selectedChannel?.name}`}
                  </div>
                  <p className="text-xs text-[#7f8899]">
                    Send a message or click the emoji button to try free animated emojis.
                  </p>
                </div>
              )}

              {activeMessages.map((msg) => {
                const authorId = 'authorId' in msg ? msg.authorId : msg.fromUserId;
                const author = getUser(authorId);
                const isBot = authorId === 'system' || authorId === 'music-bot';
                const isMusicBot = authorId === 'music-bot';
                const isMine = authorId === me.id;
                return (
                  <div
                    key={msg.id}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setContextMenuUser(null);
                      const canDel = (isMine || canManageSelected) && view === 'channel' && Boolean(selectedChannel);
                      setContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        title: 'Message',
                        items: [
                          {
                            label: 'Add Reaction',
                            onClick: () => setReactTargetId(msg.id),
                          },
                          {
                            label: 'Copy Text',
                            onClick: () => void navigator.clipboard?.writeText(msg.content),
                          },
                          ...(canDel && selectedChannel
                            ? [
                                {
                                  label: 'Delete Message',
                                  danger: true,
                                  dividerBefore: true,
                                  onClick: () =>
                                    sendWs('message:delete', {
                                      channelId: selectedChannel.id,
                                      messageId: msg.id,
                                    }),
                                },
                              ]
                            : []),
                        ],
                      });
                    }}
                    className={`group flex items-start gap-3.5 relative ${
                      isBot
                        ? `pl-3 py-2 rounded-lg border-l-2 ${
                            isMusicBot
                              ? 'bg-[#1a2221]/80 border-[#4cd997]'
                              : 'bg-[#1c202c]/80 border-[#5b7cfa]'
                          }`
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => author && !isBot && setProfileCardUser(author)}
                      className={`w-9 h-9 rounded-full p-[2px] shrink-0 cursor-pointer ${getRingClass(author?.ringStyle ?? 'none')}`}
                    >
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{
                          backgroundColor: isMusicBot
                            ? '#2fb880'
                            : authorId === 'system'
                              ? '#5b7cfa'
                              : author?.avatar.shirtColor ?? '#5b7cfa',
                        }}
                      >
                        {isMusicBot ? (
                          <Music className="w-4 h-4" />
                        ) : authorId === 'system' ? (
                          <Bot className="w-4 h-4" />
                        ) : (
                          author?.displayName?.[0]?.toUpperCase() ?? '?'
                        )}
                      </div>
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => author && !isBot && setProfileCardUser(author)}
                          onContextMenu={(e) => {
                            if (!author || isBot) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu(null);
                            setContextMenuUser({ x: e.clientX, y: e.clientY, user: author });
                          }}
                          className="text-sm font-semibold hover:underline cursor-pointer"
                          style={{
                            color:
                              (!isBot && author ? getUserHighestRole(selectedServer, author.id)?.color : null) ||
                              author?.nameColor ||
                              '#eef1f6',
                          }}
                        >
                          {author?.displayName ?? 'Member'}
                        </button>
                        {isBot && (
                          <span className="px-1.5 py-0.5 rounded bg-[#5b7cfa] text-[9px] font-bold text-white leading-none uppercase">
                            BOT
                          </span>
                        )}
                        {!isBot &&
                          author?.badges.slice(0, 3).map((bid) => {
                            const def = NITRO_BADGES.find((b) => b.id === bid);
                            return def ? (
                              <span
                                key={bid}
                                title={def.label}
                                style={{ color: def.color }}
                                className="text-xs leading-none"
                              >
                                {def.glyph}
                              </span>
                            ) : null;
                          })}
                        <span className="text-[11px] font-mono text-[#6e7787] ml-1 tabular-nums">
                          {formatTime(msg.createdAt)}
                        </span>
                      </div>
                      <div className="text-sm text-[#dce2ec] mt-0.5 whitespace-pre-line">
                        <RichMessageText content={msg.content} emojis={customEmojis} />
                      </div>

                      {msg.reactions.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                          {msg.reactions.map((r) => {
                            const em = customEmojis.find((e) => e.code === r.code);
                            const mine = r.userIds.includes(me.id);
                            return (
                              <button
                                key={r.code}
                                type="button"
                                onClick={() => {
                                  if (view === 'dm' && selectedDmUserId) {
                                    sendWs('dm:react', {
                                      threadKey: dmThreadKey(me.id, selectedDmUserId),
                                      messageId: msg.id,
                                      code: r.code,
                                    });
                                  } else if (selectedChannel) {
                                    sendWs('message:react', {
                                      channelId: selectedChannel.id,
                                      messageId: msg.id,
                                      code: r.code,
                                    });
                                  }
                                }}
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-xs cursor-pointer ${
                                  mine
                                    ? 'bg-[#5b7cfa]/20 border-[#5b7cfa]/50 text-white'
                                    : 'bg-[#1e222a] border-[#2d3442] text-[#b4bccb]'
                                }`}
                              >
                                {em ? <AnimatedEmoji emoji={em} size="xs" /> : <span>:{r.code}:</span>}
                                <span className="font-mono text-[11px] tabular-nums">{r.userIds.length}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Hover actions */}
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 bg-[#1e222a] border border-[#2d3442] rounded-lg px-1 py-0.5 absolute right-0 top-0">
                      <button
                        type="button"
                        onClick={() => setReactTargetId(reactTargetId === msg.id ? null : msg.id)}
                        title="Add animated reaction"
                        className="p-1 text-[#98a2b3] hover:text-white cursor-pointer"
                      >
                        <Smile className="w-3.5 h-3.5" />
                      </button>
                      {(isMine || canManageSelected) && view === 'channel' && selectedChannel && (
                        <button
                          type="button"
                          onClick={() =>
                            sendWs('message:delete', { channelId: selectedChannel.id, messageId: msg.id })
                          }
                          title="Delete message"
                          className="p-1 text-[#98a2b3] hover:text-[#f07148] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {reactTargetId === msg.id && (
                      <div className="absolute right-0 top-8 z-30">
                        <EmojiPicker
                          emojis={customEmojis}
                          onClose={() => setReactTargetId(null)}
                          onPick={(code) => {
                            if (view === 'dm' && selectedDmUserId) {
                              sendWs('dm:react', {
                                threadKey: dmThreadKey(me.id, selectedDmUserId),
                                messageId: msg.id,
                                code,
                              });
                            } else if (selectedChannel) {
                              sendWs('message:react', {
                                channelId: selectedChannel.id,
                                messageId: msg.id,
                                code,
                              });
                            }
                            setReactTargetId(null);
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {/* Message Input Bar + Discord-style Slash Command Autocomplete */}
            <div className="px-6 pb-5 pt-2 shrink-0 relative">
              {view === 'channel' && chatInput.startsWith('/') && !chatInput.includes(' ') && (() => {
                const q = chatInput.slice(1).toLowerCase();
                const matches = BOT_COMMANDS.filter((c) => c.name.startsWith(q)).slice(0, 9);
                if (matches.length === 0) return null;
                return (
                  <div className="absolute bottom-20 left-6 right-6 max-w-lg rounded-xl bg-[#181b22] border border-[#2f3644] shadow-2xl overflow-hidden z-30">
                    <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#7f8899] border-b border-[#252a34] flex items-center justify-between">
                      <span>Slash Commands</span>
                      <span>Click to insert</span>
                    </div>
                    <div className="max-h-64 overflow-y-auto py-1">
                      {matches.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            const needsArgs = c.usage.includes('<') || c.usage.includes('[');
                            setChatInput(`/${c.name}${needsArgs ? ' ' : ''}`);
                          }}
                          className="w-full px-3 py-2 flex items-center justify-between gap-3 hover:bg-[#252b38] text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase text-white shrink-0 ${
                                c.bot === 'music' ? 'bg-[#2fb880]' : 'bg-[#5b7cfa]'
                              }`}
                            >
                              {c.bot === 'music' ? 'MUSIC' : 'BOT'}
                            </span>
                            <span className="text-xs font-mono font-semibold text-[#eef1f6] truncate">
                              {c.usage}
                            </span>
                          </div>
                          <span className="text-[11px] text-[#8d96a8] truncate">{c.description}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })()}
              {showEmojiPicker && (
                <div className="absolute bottom-20 right-6 z-30">
                  <EmojiPicker
                    emojis={customEmojis}
                    onClose={() => setShowEmojiPicker(false)}
                    onPick={(code) => {
                      setChatInput((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}:${code}: `);
                    }}
                  />
                </div>
              )}
              {activeTypingText && (
                <div className="text-[11px] text-[#8d96a8] mb-1 px-1">{activeTypingText}</div>
              )}
              <form
                onSubmit={handleSendChat}
                className="flex items-center gap-2 bg-[#1e222a] border border-[#2f3644] rounded-xl px-3 py-2"
              >
                <input
                  value={chatInput}
                  onChange={(e) => handleChatTyping(e.target.value)}
                  placeholder={
                    view === 'dm' && dmPartner
                      ? `Message @${dmPartner.displayName}`
                      : `Message #${selectedChannel?.name ?? 'general'}  (type / for bot & music commands)`
                  }
                  maxLength={1500}
                  className="flex-1 bg-transparent text-sm text-[#eef1f6] placeholder-[#737d8f] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setChatInput('/')}
                  title="Bot & Music Slash Commands"
                  className="px-2 py-1 rounded-lg text-[11px] font-mono font-bold text-[#98a2b3] hover:text-[#66e0ab] hover:bg-[#282e39] cursor-pointer"
                >
                  /
                </button>
                <button
                  type="button"
                  onClick={() => setShowEmojiPicker((v) => !v)}
                  title="Insert animated emoji"
                  className="p-1.5 rounded-lg text-[#98a2b3] hover:text-[#e8b84b] hover:bg-[#282e39] cursor-pointer"
                >
                  <Smile className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  aria-label="Send message"
                  className="px-3 py-1.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </div>
        )}
      </main>

      {/* Discord-style Right-hand Member List Panel */}
      {showMembers &&
        (view === 'channel' || view === 'dm') &&
        selectedChannel?.type !== 'room' &&
        selectedChannel?.type !== 'cinema' && (
        <MemberSidebar
          server={selectedServer}
          users={users}
          onlineIds={onlineIds}
          meId={me.id}
          channels={selectedServer?.channels ?? []}
          activeMusic={currentMusicState}
          onSelectUser={(u) => setProfileCardUser(u)}
          onContextUser={(e, u) => {
            e.preventDefault();
            setContextMenu(null);
            setContextMenuUser({ x: e.clientX, y: e.clientY, user: u });
          }}
        />
      )}

      {/* Floating Compact Music Bot Drawer (accessible from Text Chat & 3D Rooms) */}
      {showMusicDrawer && (
        <div className="fixed bottom-20 right-6 z-40">
          <MusicBotPanel
            musicState={currentMusicState}
            channelId={musicChannelId}
            onAction={handleMusicAction}
            compact
            onClose={() => setShowMusicDrawer(false)}
          />
        </div>
      )}

      {/* Modals */}
      {showHostGuide && <HostingGuideModal onClose={() => setShowHostGuide(false)} />}

      {showServerSettings && selectedServer && canManageSelected && (
        <ServerSettingsModal
          server={selectedServer}
          onSave={handleSaveServerSettings}
          onClose={() => setShowServerSettings(false)}
        />
      )}

      {activeGameTab && (
        <SalonGamesModal
          initialTab={activeGameTab}
          channelId={selectedChannel?.id ?? joinedVoiceChannelId ?? 'ch-salon'}
          me={me}
          users={users}
          lastGameEvent={lastGameEvent}
          onSendGameEvent={handleSendGameEvent}
          onClose={() => setActiveGameTab(null)}
        />
      )}

      {showServerModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#1a1d24] border border-[#303744] rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold">Create or Join a Server</h2>
              <button type="button" onClick={() => setShowServerModal(false)} className="text-[#98a2b3] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateServer} className="space-y-3">
              <input
                value={newServerName}
                onChange={(e) => setNewServerName(e.target.value)}
                placeholder="New server name (e.g. Friday Hangout)"
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6]"
              />
              <select
                value={newServerTheme}
                onChange={(e) => setNewServerTheme(e.target.value as RoomTheme)}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-xs text-[#eef1f6]"
              >
                {ROOM_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    Default 3D Room: {t.label}
                  </option>
                ))}
              </select>
              <button type="submit" className="w-full py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer">
                Create Server
              </button>
            </form>
            <div className="border-t border-[#2a3140] pt-4 space-y-2">
              <form onSubmit={handleJoinServer} className="flex gap-2">
                <input
                  value={joinInviteCode}
                  onChange={(e) => setJoinInviteCode(e.target.value)}
                  placeholder="Invite code (e.g. MINGLE1)"
                  className="flex-1 bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-xs font-mono text-[#eef1f6]"
                />
                <button type="submit" className="px-4 py-2 rounded-lg bg-[#252a34] hover:bg-[#2f3644] text-xs font-medium cursor-pointer">
                  Join
                </button>
              </form>
            </div>
            {serverModalErr && <div className="text-xs text-[#f28b6b]">{serverModalErr}</div>}
          </div>
        </div>
      )}

      {showChannelModal && canManageSelected && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateChannel}
            className="w-full max-w-sm bg-[#1a1d24] border border-[#303744] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">New Channel</h2>
              <button type="button" onClick={() => setShowChannelModal(false)} className="text-[#98a2b3] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(['text', 'voice', 'room', 'cinema'] as ChannelType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewChannelType(t)}
                  className={`py-2 rounded-lg text-xs font-medium border capitalize cursor-pointer ${
                    newChannelType === t
                      ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                      : 'bg-[#14161a] border-[#303744] text-[#98a2b3]'
                  }`}
                >
                  {t === 'room' ? '3D Room' : t === 'cinema' ? 'Cinema' : t}
                </button>
              ))}
            </div>
            <input
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              placeholder={
                newChannelType === 'room'
                  ? 'Sunset Deck'
                  : newChannelType === 'cinema'
                    ? 'Movie Night'
                    : 'late-night'
              }
              required
              className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6]"
            />
            {newChannelType === 'room' && (
              <select
                value={newChannelTheme}
                onChange={(e) => setNewChannelTheme(e.target.value as RoomTheme)}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-xs text-[#eef1f6]"
              >
                {ROOM_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            )}
            <button type="submit" className="w-full py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer">
              Create Channel
            </button>
          </form>
        </div>
      )}

      {profileCardUser && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setProfileCardUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-xl overflow-hidden bg-[#1a1d24] border border-[#303744] shadow-2xl"
          >
            <div className="h-20" style={{ background: profileCardUser.bannerGradient }} />
            <div className="px-5 pb-5">
              <div className="-mt-9 mb-2 flex items-end justify-between">
                <div className={`w-16 h-16 rounded-full p-[3px] ${getRingClass(profileCardUser.ringStyle)}`}>
                  <div
                    className="w-full h-full rounded-full flex items-center justify-center font-display text-xl font-bold text-white border-4 border-[#1a1d24]"
                    style={{ backgroundColor: profileCardUser.avatar.shirtColor }}
                  >
                    {profileCardUser.displayName[0]}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {profileCardUser.badges.map((b) => {
                    const def = NITRO_BADGES.find((x) => x.id === b);
                    return def ? (
                      <span key={b} title={def.label} style={{ color: def.color }} className="text-base">
                        {def.glyph}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
              <div className="font-display text-lg font-semibold" style={{ color: profileCardUser.nameColor }}>
                {profileCardUser.displayName}
              </div>
              <div className="text-xs text-[#8d96a8]">@{profileCardUser.username}</div>
              {profileCardUser.partnerName && (
                <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#e8b84b]/15 border border-[#e8b84b]/40 text-[11px] font-medium text-[#f5d061]">
                  {profileCardUser.badges.includes('married') ? '💞 Married to' : '💍 Engaged with'}{' '}
                  {profileCardUser.partnerName}
                </div>
              )}
              {profileCardUser.statusText && (
                <p className="text-xs text-[#cbd2de] mt-2">{profileCardUser.statusText}</p>
              )}
              {selectedServer && (canManageSelected || getUserRolesForServer(selectedServer, profileCardUser.id).length > 0) && (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
                      Roles
                    </span>
                    {canManageSelected && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileCardUser(null);
                          setShowRolesModal(true);
                        }}
                        className="text-[10px] font-medium text-[#5b7cfa] hover:underline cursor-pointer"
                      >
                        Manage
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {getUserRolesForServer(selectedServer, profileCardUser.id).map((r) =>
                      canManageSelected ? (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => void handleToggleMemberRole(profileCardUser.id, r.id)}
                          title="Click to remove role"
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#232833] border border-[#303744] text-[11px] font-medium text-[#e4e9f2] hover:border-[#f07148]/60 cursor-pointer"
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                          <span>{r.name}</span>
                        </button>
                      ) : (
                        <span
                          key={r.id}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#232833] border border-[#303744] text-[11px] font-medium text-[#e4e9f2]"
                        >
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: r.color }} />
                          <span>{r.name}</span>
                        </span>
                      )
                    )}
                    {canManageSelected &&
                      (selectedServer.roles ?? [])
                        .filter((r) => !(selectedServer.memberRoles?.[profileCardUser.id] ?? []).includes(r.id))
                        .slice(0, 4)
                        .map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => void handleToggleMemberRole(profileCardUser.id, r.id)}
                            title={`Give ${r.name} role`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#161920] border border-dashed border-[#343d4e] text-[10px] text-[#8d96a8] hover:text-white hover:border-[#5b7cfa] cursor-pointer"
                          >
                            + {r.name}
                          </button>
                        ))}
                  </div>
                </div>
              )}
              {profileCardUser.id !== me.id && (
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDmUserId(profileCardUser.id);
                      setView('dm');
                      setProfileCardUser(null);
                    }}
                    className="flex-1 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer"
                  >
                    Message
                  </button>
                  {friends.includes(profileCardUser.id) ? (
                    <button
                      type="button"
                      onClick={() => void handleRemoveFriend(profileCardUser.id)}
                      className="px-3 py-2 rounded-lg bg-[#2a2f3b] hover:bg-[#3a2a2e] text-[#f29577] text-xs font-medium flex items-center gap-1 cursor-pointer"
                      title="Remove Friend"
                    >
                      <UserX className="w-3.5 h-3.5" /> Remove
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSendFriendRequest({ userId: profileCardUser.id })}
                      className="px-3 py-2 rounded-lg bg-[#2fb880]/20 hover:bg-[#2fb880]/30 border border-[#2fb880]/40 text-[#66e0ab] text-xs font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Add Friend
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {contextMenuUser && (() => {
        const u = contextMenuUser.user;
        const isSelf = u.id === me.id;
        const isFriend = friends.includes(u.id);
        const srvRoles = [...(selectedServer?.roles ?? [])].sort((a, b) => a.position - b.position);
        const assignedIds = selectedServer?.memberRoles?.[u.id] ?? [];
        const items: ContextMenuItem[] = [
          { label: 'View Profile', onClick: () => setProfileCardUser(u) },
          ...(!isSelf
            ? [
                {
                  label: 'Send Direct Message',
                  onClick: () => {
                    setSelectedDmUserId(u.id);
                    setView('dm');
                  },
                },
              ]
            : []),
          ...(canManageSelected
            ? [
                ...srvRoles.map((role, idx) => ({
                  label: role.name,
                  swatch: role.color,
                  checked: assignedIds.includes(role.id),
                  keepOpen: true,
                  dividerBefore: idx === 0,
                  sectionLabel: idx === 0 ? 'Roles' : undefined,
                  onClick: () => void handleToggleMemberRole(u.id, role.id),
                })),
                {
                  label: 'Create / Manage Roles…',
                  dividerBefore: srvRoles.length === 0,
                  onClick: () => setShowRolesModal(true),
                },
              ]
            : []),
          ...(!isSelf
            ? [
                isFriend
                  ? {
                      label: 'Remove Friend',
                      danger: true,
                      dividerBefore: true,
                      onClick: () => void handleRemoveFriend(u.id),
                    }
                  : {
                      label: 'Add Friend',
                      dividerBefore: true,
                      onClick: () => void handleSendFriendRequest({ userId: u.id }),
                    },
              ]
            : []),
        ];
        return (
          <ContextMenu
            x={contextMenuUser.x}
            y={contextMenuUser.y}
            title={`${u.displayName} (@${u.username})`}
            items={items}
            onClose={() => setContextMenuUser(null)}
          />
        );
      })()}

      {showRolesModal && selectedServer && canManageSelected && (
        <RolesModal
          server={selectedServer}
          onCreateRole={handleCreateRole}
          onUpdateRole={handleUpdateRole}
          onDeleteRole={handleDeleteRole}
          onClose={() => setShowRolesModal(false)}
        />
      )}

      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          title={contextMenu.title}
          items={contextMenu.items}
          onClose={() => setContextMenu(null)}
        />
      )}

      {editChannelModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setEditChannelModal(null)}
        >
          <form
            onSubmit={handleEditChannelSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#1a1d24] border border-[#303744] rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Edit Channel</h2>
              <button
                type="button"
                onClick={() => setEditChannelModal(null)}
                className="text-[#98a2b3] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#98a2b3]">Name</label>
              <input
                value={editChannelModal.name}
                onChange={(e) =>
                  setEditChannelModal({ ...editChannelModal, name: e.target.value })
                }
                required
                maxLength={32}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#98a2b3]">Topic</label>
              <input
                value={editChannelModal.topic}
                onChange={(e) =>
                  setEditChannelModal({ ...editChannelModal, topic: e.target.value })
                }
                maxLength={140}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-xs text-[#eef1f6]"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditChannelModal(null)}
                className="flex-1 py-2 rounded-lg bg-[#252a34] hover:bg-[#2f3644] text-xs font-medium text-[#d0d7e2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-[#1a1d24] border border-[#f07148]/40 rounded-xl p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[#eef1f6]">
              Delete {confirmDelete.kind === 'server' ? 'Server' : 'Channel'}?
            </h2>
            <p className="text-xs text-[#a5aebf]">
              Are you sure you want to permanently delete{' '}
              <span className="font-semibold text-white">{confirmDelete.label}</span>? This cannot
              be undone.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 py-2 rounded-lg bg-[#252a34] hover:bg-[#2f3644] text-xs font-medium text-[#d0d7e2] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="flex-1 py-2 rounded-lg bg-[#f07148] hover:bg-[#e16036] text-white text-xs font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
