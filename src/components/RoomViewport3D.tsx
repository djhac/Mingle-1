import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Gamepad2,
  Guitar,
  Headphones,
  HeadphoneOff,
  Heart,
  Mic,
  MicOff,
  Music,
  Plus,
  Radio,
  RotateCw,
  Send,
  SlidersHorizontal,
  Smile,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { CampfireGuitarSynth } from '../audio/campfireGuitar.ts';
import {
  defaultPropsForTheme,
  LIGHTING_MOODS,
  NITRO_BADGES,
  PROP_CATALOG,
  ROOM_THEMES,
} from '../catalog.ts';
import { animateRecRoomAvatar, buildRecRoomAvatar, type AvatarRig } from '../three/avatarBuilder.ts';
import {
  findNearestInteractable,
  findSeatTransform,
  getRoomBoundary,
  resolveAvatarCollisions,
} from '../three/collision.ts';
import { buildRoomEnvironment, buildRoomProp, getMoodPalette } from '../three/roomBuilder.ts';
import { CITY_CINEMA_PORTAL, type CityCollider, type CityFountainDrop } from '../three/cityBuilder.ts';
import { updateMountainMood, type MountainBuildResult } from '../three/mountainBuilder.ts';
import {
  WORLD_CINEMA_PORTAL,
  WORLD_INTERACT_SPOTS,
  WORLD_TELEPORT_SPOTS,
  type WorldTeleportSpot,
} from '../three/worldBuilder.ts';
import { updateOceanMood, updateSkyDomeMood } from '../three/oceanShader.ts';
import type {
  Channel,
  CinemaState,
  CustomEmoji,
  EmoteType,
  LightingMood,
  ProjectedTag,
  ProposalEvent,
  ProposalResult,
  PropType,
  RoomPresence,
  RoomProp,
  RoomState,
  RoomStudioBundle,
  RoomTheme,
  StudioBindingTrigger,
  StudioObject,
  StudioPrefabType,
  StudioSceneOverride,
  StudioScriptFile,
  UserProfile,
  WeddingState,
} from '../types.ts';
import { RichMessageText } from './EmojiText.tsx';
import type { SalonGameTab } from './SalonGamesModal.tsx';
import {
  applyStudioVisualState,
  buildStudioObjectMesh,
  STUDIO_PREFAB_CATALOG,
  type StudioObjectHandle,
} from '../three/studioPrefabs.ts';
import { sanitizeClientBundle } from '../three/studioRuntime.ts';
import {
  compileMflow,
  createMflowStateMap,
  DEFAULT_MFLOW_SCRIPT,
  executeMflowBody,
  playMflowSound,
  resolveMflowObjectRef,
  toMflowSlug,
  type MflowHost,
  type MflowProgram,
  type MflowRoomObjectRef,
  type MflowValue,
} from '../three/mingleflow.ts';
import { loadCommittedStudioBundle } from '../world/sourceLoader.ts';
import {
  WorldStudioPanel,
  type StudioBuiltinObjectInfo,
  type StudioConsoleEntry,
  type StudioTransformMode,
} from './WorldStudioPanel.tsx';

import {
  configureSoftShadows,
  createPostProcessPipeline,
  createSceneParticleSystem,
  detectSoftwareGl,
  upgradeObject3DToStandard,
  type PostProcessPipeline,
  type SceneParticleSystem,
} from '../three/graphicsPipeline.ts';

const isSoftwareGl = detectSoftwareGl();

const EMOTES: { id: EmoteType; label: string; glyph: string }[] = [
  { id: 'wave', label: 'Wave', glyph: '👋' },
  { id: 'dance', label: 'Dance', glyph: '💃' },
  { id: 'clap', label: 'Clap', glyph: '👏' },
  { id: 'laugh', label: 'Laugh', glyph: '😂' },
  { id: 'jump', label: 'Jump', glyph: '🙌' },
  { id: 'heart', label: 'Heart', glyph: '❤️' },
  { id: 'guitar', label: 'Guitar', glyph: '🎸' },
  { id: 'propose', label: 'Propose', glyph: '💍' },
];

const _projVec = new THREE.Vector3();

interface CelebrationParticle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

interface PeerVisual {
  rig: AvatarRig;
  avatarKey: string;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  currentX: number;
  currentY: number;
  currentZ: number;
  currentYaw: number;
}

export function RoomViewport3D({
  channel,
  me,
  users,
  presenceList,
  customEmojis,
  muted,
  deafened,
  micActive,
  spatialEnabled,
  onToggleMute,
  onToggleDeafen,
  onEnableMic,
  onToggleSpatial,
  onTestSpatialPing,
  onSendMove,
  onSendEmote,
  onSendBubble,
  onUpdateRoom,
  onUpdateListener,
  onUpdatePeerAudioPos,
  incomingProposal,
  proposalResult,
  onPropose,
  onProposalRespond,
  onDismissProposalResult,
  onOpenGame,
  onOpenCinema,
  cinemaState,
  weddingState,
  onWeddingAction,
  onWeddingRespond,
  weddingPronouncedAt,
  authToken,
  studioBundle: incomingStudioBundle,
}: {
  channel: Channel;
  me: UserProfile;
  users: UserProfile[];
  presenceList: RoomPresence[];
  customEmojis: CustomEmoji[];
  muted: boolean;
  deafened: boolean;
  micActive: boolean;
  spatialEnabled: boolean;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onEnableMic: () => void;
  onToggleSpatial: () => void;
  onTestSpatialPing: () => void;
  onSendMove: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speaking: boolean;
    audioLevel: number;
    sitting?: boolean;
    seatPropId?: string | null;
    playingGuitar?: boolean;
  }) => void;
  onSendEmote: (emote: EmoteType | null) => void;
  onSendBubble: (text: string) => void;
  onUpdateRoom: (next: Partial<RoomState>) => void;
  onUpdateListener: (x: number, y: number, z: number, yaw: number) => void;
  onUpdatePeerAudioPos: (userId: string, x: number, y: number, z: number) => void;
  incomingProposal: ProposalEvent | null;
  proposalResult: ProposalResult | null;
  onPropose: () => void;
  onProposalRespond: (proposal: ProposalEvent, accepted: boolean) => void;
  onDismissProposalResult: () => void;
  onOpenGame: (tab: SalonGameTab) => void;
  onOpenCinema?: () => void;
  cinemaState?: CinemaState | null;
  weddingState: WeddingState | null;
  onWeddingAction: (action: string, data?: Record<string, unknown>) => void;
  onWeddingRespond: (accepted: boolean) => void;
  weddingPronouncedAt?: number;
  authToken?: string | null;
  studioBundle?: RoomStudioBundle | null;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const isDjhac = me.username.toLowerCase() === 'djhac';
  const [hudOpen, setHudOpen] = useState(true);
  const [showEmotes, setShowEmotes] = useState(false);
  const [showTravelMenu, setShowTravelMenu] = useState(false);
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [firstPerson, setFirstPerson] = useState(false);
  const [isSitting, setIsSitting] = useState(false);
  const [isPlayingGuitar, setIsPlayingGuitar] = useState(false);
  const [showGuitarMenu, setShowGuitarMenu] = useState(false);
  const [customGuitarLabel, setCustomGuitarLabel] = useState<string | null>(() => {
    try {
      return localStorage.getItem('mingle_guitar_track_url') ? 'Custom audio URL' : null;
    } catch {
      return null;
    }
  });
  const [customGuitarUrlInput, setCustomGuitarUrlInput] = useState<string>(() => {
    try {
      return localStorage.getItem('mingle_guitar_track_url') ?? '';
    } catch {
      return '';
    }
  });
  const guitarFileInputRef = useRef<HTMLInputElement>(null);
  const customGuitarBlobRef = useRef<string | null>(null);
  const [activeLocalEmote, setActiveLocalEmote] = useState<EmoteType | null>(null);
  const [showWeddingPanel, setShowWeddingPanel] = useState(true);
  const [nearInteract, setNearInteract] = useState<{
    kind: 'sit' | 'guitar' | 'chess' | 'pingpong' | 'podium' | 'cinema' | 'ride';
    prop?: RoomProp;
    label: string;
  } | null>(null);
  const [bubbleInput, setBubbleInput] = useState('');
  const [selectedPropType, setSelectedPropType] = useState<PropType>('sofa');
  const [selectedPropColor, setSelectedPropColor] = useState('#5b7cfa');
  const [tags, setTags] = useState<ProjectedTag[]>([]);
  const [webglError, setWebglError] = useState(false);

  // World Studio state (strictly djhac-only UI & mutations)
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioBundle, setStudioBundle] = useState<RoomStudioBundle>(() => {
    const committed = loadCommittedStudioBundle(channel.id);
    if (committed) return committed;
    return {
      version: 1,
      channelId: channel.id,
      objects: [],
      overrides: [],
      scripts: [],
      bindings: [],
      updatedAt: 0,
      updatedBy: null,
    };
  });
  const [builtinObjects, setBuiltinObjects] = useState<StudioBuiltinObjectInfo[]>([]);
  const [studioSelectedId, setStudioSelectedId] = useState<string | null>(null);
  const [studioTransformMode, setStudioTransformMode] = useState<StudioTransformMode>('translate');
  const [studioSnap, setStudioSnap] = useState(true);
  const [studioDirty, setStudioDirty] = useState(false);
  const [studioSaving, setStudioSaving] = useState(false);
  const [studioApplying, setStudioApplying] = useState(false);
  const [studioConsole, setStudioConsole] = useState<StudioConsoleEntry[]>([]);
  const [studioToast, setStudioToast] = useState<string | null>(null);
  const studioToastTimerRef = useRef<number | null>(null);

  const roomState: RoomState = useMemo(
    () =>
      channel.roomState ?? {
        theme: 'park',
        mood: 'twilight',
        spatialRadius: 12,
        ambientAudio: true,
        props: defaultPropsForTheme('park'),
      },
    [channel.roomState]
  );

  // Refs for frame loop (prevents tearing down WebGL on React updates)
  const meRef = useRef(me);
  const usersRef = useRef(users);
  const presenceRef = useRef(presenceList);
  const roomStateRef = useRef(roomState);
  const firstPersonRef = useRef(firstPerson);
  const guitarSynthRef = useRef<CampfireGuitarSynth | null>(null);
  const spawnCelebrationRef = useRef<((x: number, z: number) => void) | null>(null);
  const interactActionRef = useRef<(() => void) | null>(null);
  const emoteTrackRef = useRef<
    Map<string, { emote: EmoteType | null; serverAt: number; localStart: number }>
  >(new Map());
  const localEmoteRef = useRef<{ emote: EmoteType | null; localStart: number }>({
    emote: null,
    localStart: 0,
  });

  const weddingStateRef = useRef(weddingState);
  const callbacksRef = useRef({
    onSendMove,
    onUpdateListener,
    onUpdatePeerAudioPos,
    onOpenGame,
    onOpenCinema,
    onSendEmote,
    onWeddingAction,
  });
  const localPosRef = useRef({
    x: 0,
    y: 0,
    z: roomState.theme === 'world' ? 18.5 : 4.2,
    yaw: Math.PI,
    vy: 0,
    targetX: null as number | null,
    targetZ: null as number | null,
    speaking: false,
    audioLevel: 0,
    sitting: false,
    seatPropId: null as string | null,
    playingGuitar: false,
  });
  const rebuildEnvRef = useRef<((state: RoomState) => void) | null>(null);
  const rebuildPropsRef = useRef<((props: RoomProp[]) => void) | null>(null);
  const applyMoodRef = useRef<((theme: RoomTheme, mood: LightingMood) => void) | null>(null);
  const teleportToSpotRef = useRef<((spot: WorldTeleportSpot) => void) | null>(null);
  const syncCinemaScreenRef = useRef<((st: CinemaState | null) => void) | null>(null);
  const cinemaStateRef = useRef<CinemaState | null>(cinemaState ?? null);
  const groundYRef = useRef(0);

  // Studio refs for Three.js frame loop & gizmo synchronization
  const studioOpenRef = useRef(false);
  const studioBundleRef = useRef<RoomStudioBundle>(studioBundle);
  const studioSelectedIdRef = useRef<string | null>(null);
  const studioModeRef = useRef<StudioTransformMode>('translate');
  const studioSnapRef = useRef(true);
  const syncStudioObjectsRef = useRef<((b: RoomStudioBundle) => void) | null>(null);
  const syncStudioGizmoRef = useRef<(() => void) | null>(null);
  const applyBuiltinOverridesRef = useRef<((b: RoomStudioBundle) => void) | null>(null);
  const resetBuiltinObjectRef = useRef<((id: string) => void) | null>(null);
  const runStudioScriptRef = useRef<
    ((script: StudioScriptFile, objectId: string | null, trigger: StudioBindingTrigger) => void) | null
  >(null);
  const studioCompiledCacheRef = useRef<
    Map<
      string,
      {
        code: string;
        program: MflowProgram | null;
        state: Map<string, MflowValue>;
        timers: Map<number, number>;
      }
    >
  >(new Map());
  const studioNearInsideRef = useRef<Set<string>>(new Set());

  const pushStudioLog = (level: StudioConsoleEntry['level'], text: string) => {
    setStudioConsole((prev) => [
      ...prev.slice(-60),
      {
        id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        level,
        text,
        at: Date.now(),
      },
    ]);
  };

  const showStudioToast = (message: string) => {
    const clean = String(message || '').slice(0, 120);
    if (!clean) return;
    setStudioToast(clean);
    if (studioToastTimerRef.current) window.clearTimeout(studioToastTimerRef.current);
    studioToastTimerRef.current = window.setTimeout(() => setStudioToast(null), 3200);
  };

  useEffect(() => {
    studioOpenRef.current = isDjhac && studioOpen;
    syncStudioGizmoRef.current?.();
  }, [isDjhac, studioOpen]);

  useEffect(() => {
    studioBundleRef.current = studioBundle;
    syncStudioObjectsRef.current?.(studioBundle);
    applyBuiltinOverridesRef.current?.(studioBundle);
    syncStudioGizmoRef.current?.();
  }, [studioBundle]);

  useEffect(() => {
    studioSelectedIdRef.current = studioSelectedId;
    syncStudioGizmoRef.current?.();
  }, [studioSelectedId]);

  useEffect(() => {
    studioModeRef.current = studioTransformMode;
    syncStudioGizmoRef.current?.();
  }, [studioTransformMode]);

  useEffect(() => {
    studioSnapRef.current = studioSnap;
    syncStudioGizmoRef.current?.();
  }, [studioSnap]);

  // Load committed source-of-truth files first, then overlay newer server DB state if any.
  useEffect(() => {
    const committed = loadCommittedStudioBundle(channel.id);
    if (committed) {
      setStudioBundle(committed);
      setStudioDirty(false);
    } else {
      setStudioBundle({
        version: 1,
        channelId: channel.id,
        objects: [],
        scripts: [],
        bindings: [],
        updatedAt: 0,
        updatedBy: null,
      });
      setStudioDirty(false);
    }
    if (!authToken) return;
    let cancelled = false;
    const studioHeaders: Record<string, string> = { 'X-Requested-With': 'Mingle' };
    if (authToken !== '__cookie__') studioHeaders.Authorization = `Bearer ${authToken}`;
    fetch(`/api/studio/${encodeURIComponent(channel.id)}`, {
      credentials: 'include',
      headers: studioHeaders,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { bundle?: RoomStudioBundle } | null) => {
        if (!cancelled && data?.bundle) {
          const committedAt = committed?.updatedAt ?? 0;
          const serverHasData =
            data.bundle.objects.length > 0 ||
            data.bundle.scripts.length > 0 ||
            data.bundle.bindings.length > 0;
          if (serverHasData && data.bundle.updatedAt > committedAt) {
            setStudioBundle(data.bundle);
            setStudioDirty(false);
          }
        }
      })
      .catch(() => {
        // ignore transient network error
      });
    return () => {
      cancelled = true;
    };
  }, [channel.id, authToken]);

  // Zero data-loss safeguard: warn before refreshing/closing browser tab with unsaved World Studio edits
  useEffect(() => {
    if (!isDjhac || !studioDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDjhac, studioDirty]);

  // Apply live studio:update broadcasts from WebSocket when not editing unsaved local work
  useEffect(() => {
    if (
      incomingStudioBundle &&
      incomingStudioBundle.channelId === channel.id &&
      !studioDirty &&
      incomingStudioBundle.updatedAt >= studioBundle.updatedAt
    ) {
      setStudioBundle(incomingStudioBundle);
    }
  }, [incomingStudioBundle, channel.id, studioDirty, studioBundle.updatedAt]);

  useEffect(() => {
    cinemaStateRef.current = cinemaState ?? null;
    syncCinemaScreenRef.current?.(cinemaState ?? null);
  }, [cinemaState]);

  useEffect(() => {
    const synth = new CampfireGuitarSynth();
    try {
      const savedUrl = localStorage.getItem('mingle_guitar_track_url');
      if (savedUrl) synth.setCustomAudio(savedUrl);
    } catch {
      // Ignore storage errors
    }
    guitarSynthRef.current = synth;
    return () => {
      if (customGuitarBlobRef.current) {
        URL.revokeObjectURL(customGuitarBlobRef.current);
        customGuitarBlobRef.current = null;
      }
      synth.destroy();
      guitarSynthRef.current = null;
    };
  }, []);

  // Play cozy campfire guitar audio whenever local or any peer in the room plays guitar
  const someonePlayingGuitar = useMemo(
    () =>
      isPlayingGuitar ||
      activeLocalEmote === 'guitar' ||
      presenceList.some((p) => p.playingGuitar || p.emote === 'guitar'),
    [isPlayingGuitar, activeLocalEmote, presenceList]
  );

  useEffect(() => {
    if (someonePlayingGuitar) {
      guitarSynthRef.current?.start();
    } else {
      guitarSynthRef.current?.stop();
    }
  }, [someonePlayingGuitar]);

  // Trigger chime & golden 3D hearts strictly ONCE when a proposal receives an answer
  const lastProposalResultRef = useRef<ProposalResult | null>(null);
  const onDismissProposalResultRef = useRef(onDismissProposalResult);
  useEffect(() => {
    onDismissProposalResultRef.current = onDismissProposalResult;
  }, [onDismissProposalResult]);

  useEffect(() => {
    if (!proposalResult) {
      lastProposalResultRef.current = null;
      return;
    }
    if (lastProposalResultRef.current === proposalResult) return;
    lastProposalResultRef.current = proposalResult;
    guitarSynthRef.current?.playProposalChime(proposalResult.accepted);
    if (proposalResult.accepted) {
      spawnCelebrationRef.current?.(localPosRef.current.x, localPosRef.current.z);
    }
    const timer = window.setTimeout(() => {
      onDismissProposalResultRef.current();
    }, 6500);
    return () => clearTimeout(timer);
  }, [proposalResult]);

  // Trigger wedding chime & confetti burst when officiant pronounces couple married
  const lastPronouncedRef = useRef<number>(0);
  useEffect(() => {
    if (!weddingPronouncedAt || weddingPronouncedAt === lastPronouncedRef.current) return;
    lastPronouncedRef.current = weddingPronouncedAt;
    guitarSynthRef.current?.playWeddingChime();
    spawnCelebrationRef.current?.(localPosRef.current.x, localPosRef.current.z);
    spawnCelebrationRef.current?.(0, -1.8);
    window.setTimeout(() => {
      spawnCelebrationRef.current?.(0, -3.2);
    }, 320);
  }, [weddingPronouncedAt]);

  useEffect(() => {
    weddingStateRef.current = weddingState;
  }, [weddingState]);

  useEffect(() => {
    firstPersonRef.current = firstPerson;
  }, [firstPerson]);
  useEffect(() => {
    meRef.current = me;
  }, [me]);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);
  useEffect(() => {
    presenceRef.current = presenceList;
    const nowSec = performance.now() / 1000;
    for (const p of presenceList) {
      const em = p.emote ?? null;
      const sat = p.emoteAt ?? 0;
      const prev = emoteTrackRef.current.get(p.userId);
      if (!prev || prev.emote !== em || prev.serverAt !== sat) {
        emoteTrackRef.current.set(p.userId, { emote: em, serverAt: sat, localStart: nowSec });
      }
      if (p.userId === me.id) {
        localPosRef.current.speaking = p.speaking;
        localPosRef.current.audioLevel = p.audioLevel;
        if (em !== localEmoteRef.current.emote && (em !== null || p.emoteAt)) {
          localEmoteRef.current = { emote: em, localStart: nowSec };
          setActiveLocalEmote(em);
          if (em !== 'guitar' && localPosRef.current.playingGuitar && em !== null) {
            localPosRef.current.playingGuitar = false;
            setIsPlayingGuitar(false);
          }
        }
      }
    }
  }, [presenceList, me.id]);
  useEffect(() => {
    callbacksRef.current = {
      onSendMove,
      onUpdateListener,
      onUpdatePeerAudioPos,
      onOpenGame,
      onOpenCinema,
      onSendEmote,
      onWeddingAction,
    };
  }, [onSendMove, onUpdateListener, onUpdatePeerAudioPos, onOpenGame, onOpenCinema, onSendEmote, onWeddingAction]);

  const prevThemeRef = useRef<RoomTheme>(roomState.theme);
  const prevMoodRef = useRef<LightingMood>(roomState.mood);
  useEffect(() => {
    roomStateRef.current = roomState;
    if (prevThemeRef.current !== roomState.theme) {
      prevThemeRef.current = roomState.theme;
      rebuildEnvRef.current?.(roomState);
      // Reset sitting when room theme changes and ensure player stands in a safe open spot
      localPosRef.current.sitting = false;
      localPosRef.current.seatPropId = null;
      setIsSitting(false);
      const b = getRoomBoundary(roomState.theme);
      const spawnZ = roomState.theme === 'world' ? 18.5 : 4.2;
      const safe = resolveAvatarCollisions(0, spawnZ, 0.52, roomState.props, b);
      localPosRef.current.x = safe.x;
      localPosRef.current.z = safe.z;
      localPosRef.current.y = 0;
    }
    if (prevMoodRef.current !== roomState.mood) {
      prevMoodRef.current = roomState.mood;
      applyMoodRef.current?.(roomState.theme, roomState.mood);
    }
    rebuildPropsRef.current?.(roomState.props);
  }, [roomState]);

  const triggerEmote = (emote: EmoteType | null) => {
    const nowSec = performance.now() / 1000;
    localEmoteRef.current = { emote, localStart: nowSec };
    setActiveLocalEmote(emote);
    const playingGuitar = emote === 'guitar';
    localPosRef.current.playingGuitar = playingGuitar;
    setIsPlayingGuitar(playingGuitar);
    if (!playingGuitar) {
      guitarSynthRef.current?.stop();
    } else {
      guitarSynthRef.current?.start();
    }
    onSendEmote(emote);
    const lp = localPosRef.current;
    onSendMove({
      x: lp.x,
      y: lp.y,
      z: lp.z,
      yaw: lp.yaw,
      speaking: lp.speaking,
      audioLevel: lp.audioLevel,
      sitting: lp.sitting,
      seatPropId: lp.seatPropId,
      playingGuitar,
    });
  };

  const standUp = () => {
    const lp = localPosRef.current;
    if (!lp.sitting) return;
    lp.sitting = false;
    lp.seatPropId = null;
    lp.y = 0;
    // Step slightly forward away from chair/sofa backrest so avatar isn't inside prop collider
    const safe = resolveAvatarCollisions(
      lp.x + Math.sin(lp.yaw) * 0.72,
      lp.z + Math.cos(lp.yaw) * 0.72,
      0.52,
      roomStateRef.current.props,
      getRoomBoundary(roomStateRef.current.theme)
    );
    lp.x = safe.x;
    lp.z = safe.z;
    setIsSitting(false);
    callbacksRef.current.onSendMove({
      x: lp.x,
      y: lp.y,
      z: lp.z,
      yaw: lp.yaw,
      speaking: lp.speaking,
      audioLevel: lp.audioLevel,
      sitting: false,
      seatPropId: null,
      playingGuitar: lp.playingGuitar,
    });
  };

  const handleInteract = () => {
    const lp = localPosRef.current;
    if (lp.sitting) {
      standUp();
      return;
    }
    // Direct portal link from Sunset Harbor or Mingle World Cinema building to the synced Cinema Room
    if (
      (roomStateRef.current.theme === 'city' &&
        Math.hypot(lp.x - CITY_CINEMA_PORTAL.x, lp.z - CITY_CINEMA_PORTAL.z) <= CITY_CINEMA_PORTAL.radius) ||
      (roomStateRef.current.theme === 'world' &&
        Math.hypot(lp.x - WORLD_CINEMA_PORTAL.x, lp.z - WORLD_CINEMA_PORTAL.z) <= WORLD_CINEMA_PORTAL.radius)
    ) {
      callbacksRef.current.onOpenCinema?.();
      return;
    }
    if (roomStateRef.current.theme === 'world') {
      const rideSpot = WORLD_INTERACT_SPOTS.find((s) => Math.hypot(lp.x - s.x, lp.z - s.z) <= s.radius);
      if (rideSpot) {
        triggerEmote('jump');
        spawnCelebrationRef.current?.(lp.x, lp.z);
        return;
      }
    }
    const found = findNearestInteractable(lp.x, lp.z, roomStateRef.current.props);
    if (!found) return;
    if (found.kind === 'sit') {
      const seat = findSeatTransform(found.prop);
      lp.x = seat.x;
      lp.y = seat.y;
      lp.z = seat.z;
      lp.yaw = seat.yaw;
      lp.targetX = null;
      lp.targetZ = null;
      lp.sitting = true;
      lp.seatPropId = found.prop.id;
      setIsSitting(true);
      callbacksRef.current.onSendMove({
        x: lp.x,
        y: lp.y,
        z: lp.z,
        yaw: lp.yaw,
        speaking: lp.speaking,
        audioLevel: lp.audioLevel,
        sitting: true,
        seatPropId: found.prop.id,
        playingGuitar: lp.playingGuitar,
      });
    } else if (found.kind === 'guitar') {
      triggerEmote(lp.playingGuitar ? null : 'guitar');
    } else if (found.kind === 'chess') {
      callbacksRef.current.onOpenGame('chess');
    } else if (found.kind === 'pingpong') {
      callbacksRef.current.onOpenGame('pingpong');
    } else if (found.kind === 'podium') {
      setShowWeddingPanel(true);
      if (!weddingStateRef.current?.officiantUserId) {
        callbacksRef.current.onWeddingAction('claim_officiant');
      }
    }
  };
  interactActionRef.current = handleInteract;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'h') setHudOpen((v) => !v);
      else if (k === 'v') setFirstPerson((v) => !v);
      else if (k === 'e') interactActionRef.current?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    } catch {
      setWebglError(true);
      return;
    }

    const scene = new THREE.Scene();
    const initialPalette = getMoodPalette(roomStateRef.current.theme, roomStateRef.current.mood);
    scene.background = new THREE.Color(initialPalette.sky);
    scene.fog = new THREE.FogExp2(initialPalette.fog, initialPalette.fogDensity);

    const camera = new THREE.PerspectiveCamera(
      52,
      Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
      0.1,
      960
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = initialPalette.exposure;
    const initPixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
    const initW = Math.max(container.clientWidth || 800, 1);
    const initH = Math.max(container.clientHeight || 500, 1);
    renderer.setPixelRatio(initPixelRatio);
    renderer.setSize(initW, initH);
    container.appendChild(renderer.domElement);

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight(initialPalette.hemiSky, initialPalette.hemiGround, initialPalette.hemiIntensity);
    const sunLight = new THREE.DirectionalLight(initialPalette.sunColor, initialPalette.sunIntensity);
    sunLight.position.set(14, 24, 16);
    configureSoftShadows(renderer, sunLight, isSoftwareGl, { mapSize: 2048, radius: 3.6, frustum: 62 });

    const rimLight = new THREE.DirectionalLight(initialPalette.rimColor, initialPalette.rimIntensity);
    rimLight.position.set(-14, 10, -14);
    scene.add(hemiLight, sunLight, rimLight);

    const postProcess: PostProcessPipeline = createPostProcessPipeline({
      renderer,
      scene,
      camera,
      width: initW,
      height: initH,
      mood: roomStateRef.current.mood,
      theme: roomStateRef.current.theme,
      isSoftwareGl,
    });
    let ambientParticles: SceneParticleSystem | null = null;
    const rebuildParticles = (theme: RoomTheme, mood: LightingMood) => {
      if (ambientParticles) {
        scene.remove(ambientParticles.points);
        ambientParticles.dispose();
        ambientParticles = null;
      }
      const isLarge = theme === 'world' || theme === 'city' || theme === 'mountain';
      const spread = theme === 'world' ? 190 : theme === 'city' ? 120 : theme === 'mountain' ? 92 : 28;
      ambientParticles = createSceneParticleSystem({
        count: theme === 'world' ? 280 : isLarge ? 190 : 95,
        spreadX: spread,
        spreadZ: spread,
        minY: 0.45,
        maxY: isLarge ? 16 : 6.2,
        mood,
        theme,
      });
      scene.add(ambientParticles.points);
    };

    const envHolder = new THREE.Group();
    const propsHolder = new THREE.Group();
    const studioHolder = new THREE.Group();
    const avatarsHolder = new THREE.Group();
    const celebrationHolder = new THREE.Group();
    scene.add(envHolder, propsHolder, studioHolder, avatarsHolder, celebrationHolder);

    // Three.js r187 TransformControls — add getHelper() to scene (not controls itself)
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.85);
    const gizmoHelper = transformControls.getHelper();
    gizmoHelper.visible = false;
    scene.add(gizmoHelper);
    let gizmoDragging = false;
    const studioHandles = new Map<string, { sig: string; handle: StudioObjectHandle }>();

    interface BuiltinSceneEntry {
      id: string;
      name: string;
      category: 'landmark' | 'prop';
      object: THREE.Object3D;
      basePos: [number, number, number];
      baseRot: [number, number, number];
      baseScale: [number, number, number];
      baseVisible: boolean;
      appliedColor?: string;
      clonedMaterials?: Array<{ mesh: THREE.Mesh; origMat: THREE.Material | THREE.Material[]; mat: THREE.MeshStandardMaterial }>;
    }
    const builtinEntries = new Map<string, BuiltinSceneEntry>();

    const refreshBuiltinList = (bundle: RoomStudioBundle) => {
      const ovMap = new Map((bundle.overrides ?? []).map((ov) => [ov.id, ov]));
      const next: StudioBuiltinObjectInfo[] = [];
      for (const entry of builtinEntries.values()) {
        const ov = ovMap.get(entry.id);
        next.push({
          id: entry.id,
          name: ov?.name || entry.name,
          category: entry.category,
          position: [
            Number(entry.object.position.x.toFixed(2)),
            Number(entry.object.position.y.toFixed(2)),
            Number(entry.object.position.z.toFixed(2)),
          ],
          rotationDegY: THREE.MathUtils.radToDeg(entry.object.rotation.y),
          visible: entry.object.visible,
          color: ov?.color,
          modified: Boolean(ov),
        });
      }
      next.sort((a, b) => {
        if (a.category !== b.category) return a.category === 'landmark' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      setBuiltinObjects(next);
    };

    const restoreBuiltinColor = (entry: BuiltinSceneEntry) => {
      if (!entry.clonedMaterials) return;
      for (const cm of entry.clonedMaterials) {
        cm.mesh.material = cm.origMat;
        cm.mat.dispose();
      }
      entry.clonedMaterials = undefined;
      entry.appliedColor = undefined;
    };

    const applyBuiltinColor = (entry: BuiltinSceneEntry, hex: string | undefined) => {
      if (!hex) {
        if (entry.clonedMaterials) restoreBuiltinColor(entry);
        return;
      }
      if (entry.appliedColor === hex) return;
      const targetColor = new THREE.Color(hex);
      if (!entry.clonedMaterials) {
        const cloned: NonNullable<BuiltinSceneEntry['clonedMaterials']> = [];
        entry.object.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
          if (Array.isArray(mesh.material)) return;
          const std = mesh.material as THREE.MeshStandardMaterial;
          if (!std || !('color' in std) || std instanceof THREE.ShaderMaterial) return;
          const copy = std.clone();
          copy.color.copy(targetColor);
          mesh.material = copy;
          cloned.push({ mesh, origMat: std, mat: copy });
        });
        entry.clonedMaterials = cloned;
      } else {
        for (const cm of entry.clonedMaterials) {
          cm.mat.color.copy(targetColor);
        }
      }
      entry.appliedColor = hex;
    };

    const applyBuiltinOverrides = (bundle: RoomStudioBundle) => {
      const ovMap = new Map((bundle.overrides ?? []).map((ov) => [ov.id, ov]));
      for (const entry of builtinEntries.values()) {
        const ov = ovMap.get(entry.id);
        const isDraggingThis = gizmoDragging && studioSelectedIdRef.current === entry.id;
        if (!isDraggingThis) {
          if (ov?.position) entry.object.position.set(ov.position[0], ov.position[1], ov.position[2]);
          else entry.object.position.set(entry.basePos[0], entry.basePos[1], entry.basePos[2]);
          if (ov?.rotation) entry.object.rotation.set(ov.rotation[0], ov.rotation[1], ov.rotation[2]);
          else entry.object.rotation.set(entry.baseRot[0], entry.baseRot[1], entry.baseRot[2]);
          if (ov?.scale) entry.object.scale.set(ov.scale[0], ov.scale[1], ov.scale[2]);
          else entry.object.scale.set(entry.baseScale[0], entry.baseScale[1], entry.baseScale[2]);
        }
        entry.object.visible = ov?.visible !== undefined ? ov.visible : entry.baseVisible;
        applyBuiltinColor(entry, ov?.color);
      }
      refreshBuiltinList(bundle);
    };

    const resetBuiltinObject = (id: string) => {
      const entry = builtinEntries.get(id);
      if (!entry) return;
      entry.object.position.set(entry.basePos[0], entry.basePos[1], entry.basePos[2]);
      entry.object.rotation.set(entry.baseRot[0], entry.baseRot[1], entry.baseRot[2]);
      entry.object.scale.set(entry.baseScale[0], entry.baseScale[1], entry.baseScale[2]);
      entry.object.visible = entry.baseVisible;
      restoreBuiltinColor(entry);
    };

    const indexBuiltinSceneObjects = () => {
      for (const entry of builtinEntries.values()) {
        if (transformControls.object === entry.object) transformControls.detach();
        restoreBuiltinColor(entry);
      }
      builtinEntries.clear();

      const tmpBox = new THREE.Box3();
      const tmpSize = new THREE.Vector3();
      const registerEntry = (obj: THREE.Object3D, id: string, name: string, category: 'landmark' | 'prop') => {
        if (builtinEntries.has(id)) return;
        obj.userData.sceneObjectId = id;
        obj.userData.sceneObjectName = name;
        obj.traverse((child) => {
          if ((child as THREE.InstancedMesh).isInstancedMesh) return;
          child.userData.sceneObjectId = id;
        });
        builtinEntries.set(id, {
          id,
          name,
          category,
          object: obj,
          basePos: [obj.position.x, obj.position.y, obj.position.z],
          baseRot: [obj.rotation.x, obj.rotation.y, obj.rotation.z],
          baseScale: [obj.scale.x, obj.scale.y, obj.scale.z],
          baseVisible: obj.visible,
        });
      };

      const envRoot = envHolder.children[0];
      if (envRoot) {
        envRoot.children.forEach((child, idx) => {
          if (
            (child as THREE.Light).isLight ||
            (child as THREE.Points).isPoints ||
            (child as THREE.Line).isLine ||
            (child as THREE.Camera).isCamera ||
            (child as THREE.InstancedMesh).isInstancedMesh
          ) {
            return;
          }
          const explicitId = typeof child.userData?.studioBuiltinId === 'string' ? child.userData.studioBuiltinId : null;
          if (explicitId) {
            const label = (child.name && child.name.trim()) || explicitId.replace(/^env_/, '').replace(/_/g, ' ');
            registerEntry(child, explicitId, label, 'landmark');
            return;
          }
          // Skip raw ShaderMaterial meshes (sky dome, oceans) and flat terrain/plaza slabs
          let hasShader = false;
          let hasNonInstancedMesh = false;
          child.traverse((sub) => {
            const m = sub as THREE.Mesh;
            if ((m as THREE.InstancedMesh).isInstancedMesh) return;
            if (m.isMesh) {
              hasNonInstancedMesh = true;
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              if (mats.some((mt) => mt instanceof THREE.ShaderMaterial)) hasShader = true;
            }
          });
          if (!hasNonInstancedMesh || hasShader) return;
          tmpBox.setFromObject(child);
          if (tmpBox.isEmpty()) return;
          tmpBox.getSize(tmpSize);
          const maxHoriz = Math.max(tmpSize.x, tmpSize.z);
          if (tmpSize.y < 1.0 && maxHoriz > 20) return;
          if (Math.max(maxHoriz, tmpSize.y) < 1.3) return;
          const fallbackName = (child.name && child.name.trim()) || `Map Structure ${idx + 1}`;
          const fallbackSlug = fallbackName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28);
          registerEntry(child, `env_auto_${fallbackSlug}_${idx}`, fallbackName, 'landmark');
        });
      }

      const propsList = roomStateRef.current.props ?? [];
      propsHolder.children.forEach((child, idx) => {
        const propId = typeof child.userData?.propId === 'string' ? child.userData.propId : null;
        if (!propId) return;
        const meta = propsList.find((p) => p.id === propId);
        const typeLabel = meta ? meta.type.charAt(0).toUpperCase() + meta.type.slice(1) : `Prop ${idx + 1}`;
        registerEntry(child, `prop_${propId}`, `${typeLabel} #${idx + 1}`, 'prop');
      });

      applyBuiltinOverrides(studioBundleRef.current);
    };

    applyBuiltinOverridesRef.current = applyBuiltinOverrides;
    resetBuiltinObjectRef.current = resetBuiltinObject;

    const getRoomObjectRefs = (): MflowRoomObjectRef[] => [
      ...studioBundleRef.current.objects.map((o) => ({
        id: o.id,
        name: o.name,
        prefab: o.prefab,
        alias: toMflowSlug(o.name),
      })),
      ...Array.from(builtinEntries.values()).map((b) => ({
        id: b.id,
        name: b.name,
        prefab: b.category,
        alias: toMflowSlug(b.name),
      })),
    ];

    const resolveTargetObj = (
      targetRef: string | null,
      boundObjectId: string | null
    ):
      | { kind: 'studio'; obj: StudioObject; handle: StudioObjectHandle }
      | { kind: 'builtin'; entry: BuiltinSceneEntry }
      | null => {
      const refs = getRoomObjectRefs();
      const matched = resolveMflowObjectRef(targetRef, refs, boundObjectId);
      if (!matched) return null;
      const obj = studioBundleRef.current.objects.find((o) => o.id === matched.id);
      const entry = studioHandles.get(matched.id);
      if (obj && entry) return { kind: 'studio', obj, handle: entry.handle };
      const builtin = builtinEntries.get(matched.id);
      if (builtin) return { kind: 'builtin', entry: builtin };
      return null;
    };

    const makeMflowHost = (boundObjectId: string | null): MflowHost => ({
      toggleProp: (target, prop) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res) return;
        if (res.kind === 'builtin') {
          res.entry.object.visible = !res.entry.object.visible;
          return;
        }
        if (prop === 'visible') {
          res.obj.visible = res.obj.visible === false;
          applyStudioVisualState(res.handle, { visible: res.obj.visible });
        } else {
          const next = !(res.obj.lightOn ?? true);
          res.obj.lightOn = next;
          applyStudioVisualState(res.handle, { lightOn: next, emissiveIntensity: res.obj.emissiveIntensity ?? 1.8 });
        }
      },
      setProp: (target, prop, on) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res) return;
        if (res.kind === 'builtin') {
          if (prop === 'visible') res.entry.object.visible = on;
          return;
        }
        if (prop === 'visible') {
          res.obj.visible = on;
          applyStudioVisualState(res.handle, { visible: on });
        } else {
          res.obj.lightOn = on;
          applyStudioVisualState(res.handle, { lightOn: on, emissiveIntensity: res.obj.emissiveIntensity ?? 1.8 });
        }
      },
      doorAction: (target, action) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res) return;
        if (res.kind === 'builtin') {
          res.entry.object.visible = action === 'close';
          playMflowSound('door');
          return;
        }
        if (res.obj.prefab === 'door') {
          const targetRotY = action === 'open' ? Math.PI * 0.52 : 0;
          res.handle.group.rotation.y = targetRotY;
          res.obj.rotation = [res.obj.rotation[0], targetRotY, res.obj.rotation[2]];
        } else {
          const vis = action === 'close';
          res.obj.visible = vis;
          applyStudioVisualState(res.handle, { visible: vis });
        }
        playMflowSound('door');
      },
      spin: (target, radians) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res || !Number.isFinite(radians)) return;
        if (res.kind === 'builtin') {
          res.entry.object.rotation.y += radians;
          return;
        }
        res.handle.group.rotation.y += radians;
        res.obj.rotation = [res.handle.group.rotation.x, res.handle.group.rotation.y, res.handle.group.rotation.z];
      },
      move: (target, mode, x, y, z) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res || ![x, y, z].every(Number.isFinite)) return;
        const g = res.kind === 'builtin' ? res.entry.object : res.handle.group;
        const nx = mode === 'to' ? x : g.position.x + x;
        const ny = mode === 'to' ? y : g.position.y + y;
        const nz = mode === 'to' ? z : g.position.z + z;
        g.position.set(
          THREE.MathUtils.clamp(nx, -450, 450),
          THREE.MathUtils.clamp(ny, -120, 200),
          THREE.MathUtils.clamp(nz, -450, 450)
        );
        if (res.kind === 'studio') {
          res.obj.position = [g.position.x, g.position.y, g.position.z];
        }
      },
      scale: (target, x, y, z) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res) return;
        const ux = THREE.MathUtils.clamp(Number(x) || 1, 0.05, 25);
        const uy = THREE.MathUtils.clamp(Number(y) || ux, 0.05, 25);
        const uz = THREE.MathUtils.clamp(Number(z) || ux, 0.05, 25);
        if (res.kind === 'builtin') {
          res.entry.object.scale.set(ux, uy, uz);
          return;
        }
        res.obj.scale = [ux, uy, uz];
        res.handle.group.scale.set(ux, uy, uz);
      },
      color: (target, hex) => {
        const res = resolveTargetObj(target, boundObjectId);
        if (!res) return;
        if (res.kind === 'builtin') {
          applyBuiltinColor(res.entry, hex);
          return;
        }
        res.obj.color = hex;
        applyStudioVisualState(res.handle, { color: hex });
      },
      teleport: (district, x, z) => {
        if (district) {
          const spot = WORLD_TELEPORT_SPOTS.find((s) => s.id === district);
          if (spot) {
            teleportToSpotRef.current?.(spot);
            showStudioToast(`Teleported to ${spot.label}`);
          }
          return;
        }
        if (typeof x === 'number' && typeof z === 'number' && Number.isFinite(x) && Number.isFinite(z)) {
          const safeX = THREE.MathUtils.clamp(x, -340, 340);
          const safeZ = THREE.MathUtils.clamp(z, -340, 340);
          const gy = groundHeightAt ? groundHeightAt(safeX, safeZ) : 0;
          localPosRef.current.x = safeX;
          localPosRef.current.z = safeZ;
          localPosRef.current.y = gy;
          localPosRef.current.targetX = null;
          localPosRef.current.targetZ = null;
          walkMarker.visible = false;
        }
      },
      openCinema: () => callbacksRef.current.onOpenCinema?.(),
      sound: (name) => playMflowSound(name),
      say: (text) => showStudioToast(text),
      log: (val) => pushStudioLog('info', String(val)),
    });

    const getCompiledMflow = (sc: StudioScriptFile) => {
      const cached = studioCompiledCacheRef.current.get(sc.id);
      if (cached && cached.code === sc.code) return cached;
      // Silent compile inside frame loop — live errors appear in the editor status bar without spamming Console.
      const res = compileMflow(sc.code, getRoomObjectRefs(), { strictRefs: false });
      const entry = {
        code: sc.code,
        program: res.program,
        state: res.program ? createMflowStateMap(res.program) : new Map<string, MflowValue>(),
        timers: new Map<number, number>(),
      };
      studioCompiledCacheRef.current.set(sc.id, entry);
      return entry;
    };

    const execBinding = (
      sc: StudioScriptFile,
      objectId: string | null,
      trigger: StudioBindingTrigger
    ) => {
      const compiled = getCompiledMflow(sc);
      if (!compiled.program) return;
      const host = makeMflowHost(objectId);
      const wantKind = trigger === 'onClick' ? 'click' : trigger === 'onNear' ? 'near' : 'tick';
      for (const h of compiled.program.handlers) {
        if (h.trigger.kind === wantKind) {
          const out = executeMflowBody(h.body, compiled.state, host);
          if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
        }
      }
    };

    runStudioScriptRef.current = (sc, objectId, trigger) => {
      const compiled = getCompiledMflow(sc);
      if (!compiled.program) return;
      const host = makeMflowHost(objectId ?? null);
      const wantKind = trigger === 'onClick' ? 'click' : trigger === 'onNear' ? 'near' : 'tick';
      const matching = compiled.program.handlers.filter((h) => h.trigger.kind === wantKind);
      const list = matching.length > 0 ? matching : compiled.program.handlers.slice(0, 1);
      for (const h of list) {
        const out = executeMflowBody(h.body, compiled.state, host);
        if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
      }
    };

    const disposeObject3D = (root: THREE.Object3D) => {
      root.traverse((child) => {
        const mesh = child as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    };

    const syncStudioObjects = (bundle: RoomStudioBundle) => {
      const seen = new Set<string>();
      for (const obj of bundle.objects) {
        seen.add(obj.id);
        const sig = `${obj.prefab}|${obj.color}|${obj.emissive ?? ''}|${obj.lightOn ?? true}|${obj.emissiveIntensity ?? 1.6}`;
        const existing = studioHandles.get(obj.id);
        if (existing && existing.sig === sig) {
          if (!gizmoDragging || studioSelectedIdRef.current !== obj.id) {
            existing.handle.group.position.set(obj.position[0], obj.position[1], obj.position[2]);
            existing.handle.group.rotation.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
            existing.handle.group.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
          }
          existing.handle.group.visible = obj.visible !== false;
        } else {
          if (existing) {
            if (transformControls.object === existing.handle.group) transformControls.detach();
            studioHolder.remove(existing.handle.group);
            disposeObject3D(existing.handle.group);
          }
          const built = buildStudioObjectMesh(obj);
          studioHolder.add(built.group);
          studioHandles.set(obj.id, { sig, handle: built });
        }
      }
      for (const [id, entry] of studioHandles.entries()) {
        if (!seen.has(id)) {
          if (transformControls.object === entry.handle.group) transformControls.detach();
          studioHolder.remove(entry.handle.group);
          disposeObject3D(entry.handle.group);
          studioHandles.delete(id);
        }
      }
    };

    const syncStudioGizmo = () => {
      transformControls.setMode(studioModeRef.current);
      if (studioSnapRef.current) {
        transformControls.setTranslationSnap(0.5);
        transformControls.setRotationSnap(THREE.MathUtils.degToRad(15));
        transformControls.setScaleSnap(0.1);
      } else {
        transformControls.setTranslationSnap(null);
        transformControls.setRotationSnap(null);
        transformControls.setScaleSnap(null);
      }
      const selId = studioSelectedIdRef.current;
      const studioTarget = selId ? studioHandles.get(selId)?.handle.group : undefined;
      const builtinTarget = selId ? builtinEntries.get(selId)?.object : undefined;
      const attachTarget = studioTarget ?? builtinTarget;
      if (studioOpenRef.current && attachTarget) {
        if (transformControls.object !== attachTarget) {
          transformControls.attach(attachTarget);
        }
        gizmoHelper.visible = true;
      } else {
        if (transformControls.object) transformControls.detach();
        gizmoHelper.visible = false;
      }
    };

    syncStudioObjectsRef.current = syncStudioObjects;
    syncStudioGizmoRef.current = syncStudioGizmo;
    syncStudioObjects(studioBundleRef.current);
    syncStudioGizmo();

    transformControls.addEventListener('dragging-changed', (ev) => {
      gizmoDragging = Boolean((ev as { value?: unknown }).value);
      if (!gizmoDragging && studioSelectedIdRef.current) {
        const sid = studioSelectedIdRef.current;
        const entry = studioHandles.get(sid);
        if (entry) {
          const g = entry.handle.group;
          setStudioBundle((prev) => ({
            ...prev,
            objects: prev.objects.map((o) =>
              o.id === sid
                ? {
                    ...o,
                    position: [
                      Number(g.position.x.toFixed(2)),
                      Number(g.position.y.toFixed(2)),
                      Number(g.position.z.toFixed(2)),
                    ],
                    rotation: [
                      Number(g.rotation.x.toFixed(3)),
                      Number(g.rotation.y.toFixed(3)),
                      Number(g.rotation.z.toFixed(3)),
                    ],
                    scale: [
                      Number(THREE.MathUtils.clamp(g.scale.x, 0.1, 20).toFixed(2)),
                      Number(THREE.MathUtils.clamp(g.scale.y, 0.1, 20).toFixed(2)),
                      Number(THREE.MathUtils.clamp(g.scale.z, 0.1, 20).toFixed(2)),
                    ],
                  }
                : o
            ),
          }));
          setStudioDirty(true);
          return;
        }
        const bEntry = builtinEntries.get(sid);
        if (bEntry) {
          const g = bEntry.object;
          const pos: [number, number, number] = [
            Number(g.position.x.toFixed(2)),
            Number(g.position.y.toFixed(2)),
            Number(g.position.z.toFixed(2)),
          ];
          const rot: [number, number, number] = [
            Number(g.rotation.x.toFixed(3)),
            Number(g.rotation.y.toFixed(3)),
            Number(g.rotation.z.toFixed(3)),
          ];
          const scl: [number, number, number] = [
            Number(THREE.MathUtils.clamp(g.scale.x, 0.05, 25).toFixed(2)),
            Number(THREE.MathUtils.clamp(g.scale.y, 0.05, 25).toFixed(2)),
            Number(THREE.MathUtils.clamp(g.scale.z, 0.05, 25).toFixed(2)),
          ];
          setStudioBundle((prev) => {
            const list = prev.overrides ?? [];
            const idx = list.findIndex((ov) => ov.id === sid);
            const nextOv: StudioSceneOverride = {
              ...(idx >= 0 ? list[idx] : { id: sid, name: bEntry.name }),
              position: pos,
              rotation: rot,
              scale: scl,
            };
            return {
              ...prev,
              overrides: idx >= 0 ? list.map((ov, i) => (i === idx ? nextOv : ov)) : [...list, nextOv],
            };
          });
          setStudioDirty(true);
        }
      }
    });

    const celebrationParticles: CelebrationParticle[] = [];
    const spawnCelebration = (cx: number, cz: number) => {
      const palette = ['#f5d061', '#ff7aa2', '#fff0b3', '#ff99b8', '#ffffff'];
      for (let i = 0; i < 28; i++) {
        const geo = new THREE.OctahedronGeometry(0.11 + Math.random() * 0.07);
        const mat = new THREE.MeshStandardMaterial({
          color: palette[i % palette.length],
          emissive: palette[i % palette.length],
          emissiveIntensity: 0.55,
          roughness: 0.2,
          metalness: 0.5,
        });
        const mesh = new THREE.Mesh(geo, mat);
        const ang = Math.random() * Math.PI * 2;
        const dist = 0.4 + Math.random() * 2.1;
        mesh.position.set(cx + Math.cos(ang) * dist, 1.0 + Math.random() * 0.8, cz + Math.sin(ang) * dist);
        celebrationHolder.add(mesh);
        celebrationParticles.push({
          mesh,
          vx: Math.cos(ang) * (0.6 + Math.random() * 1.1),
          vy: 2.2 + Math.random() * 2.5,
          vz: Math.sin(ang) * (0.6 + Math.random() * 1.1),
          life: 0,
          maxLife: 2.8 + Math.random() * 1.4,
        });
      }
    };
    spawnCelebrationRef.current = spawnCelebration;

    // Subtle spatial radius ring on floor around local player
    const radiusRing = new THREE.Mesh(
      new THREE.RingGeometry(0.985, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: '#5b7cfa',
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    radiusRing.rotation.x = -Math.PI / 2;
    radiusRing.position.y = 0.03;
    scene.add(radiusRing);

    // Click-to-walk destination indicator
    const walkMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.34, 24),
      new THREE.MeshBasicMaterial({ color: '#e8b84b', transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false })
    );
    walkMarker.rotation.x = -Math.PI / 2;
    walkMarker.position.y = 0.04;
    walkMarker.visible = false;
    scene.add(walkMarker);

    let animatedWater: THREE.Mesh | undefined;
    let oceanMaterials: THREE.ShaderMaterial[] = [];
    let skyMaterial: THREE.ShaderMaterial | undefined;
    let mistMaterials: THREE.ShaderMaterial[] = [];
    let emissiveTargets: MountainBuildResult['emissiveTargets'] = [];
    let starsMaterial: THREE.PointsMaterial | undefined;
    let smokePuffs: MountainBuildResult['smokePuffs'] = [];
    let steamPuffs: MountainBuildResult['steamPuffs'] = [];
    let mountainFlame: THREE.Mesh | undefined;
    let cityColliders: CityCollider[] | undefined;
    let fountainDrops: CityFountainDrop[] = [];
    let cinemaDoorMesh: THREE.Object3D | undefined;
    let cinemaScreenMesh: THREE.Mesh | undefined;
    let cinemaDefaultScreenMat: THREE.Material | undefined;
    let worldVideoEl: HTMLVideoElement | null = null;
    let worldVideoTex: THREE.VideoTexture | null = null;
    let worldVideoSrc: string | null = null;
    let updateWorldMoodFn: ((mood: LightingMood) => void) | undefined;
    let updateCinemaBannerFn: ((state: CinemaState | null) => void) | undefined;
    let groundHeightAt: ((x: number, z: number) => number) | undefined;
    let flickerLights: { light: THREE.PointLight; base: number }[] = [];
    let flames: THREE.Mesh[] = [];
    let envTick: ((t: number) => void) | undefined;

    const disposeWorldVideo = () => {
      if (worldVideoEl) {
        worldVideoEl.pause();
        worldVideoEl.removeAttribute('src');
        worldVideoEl.load();
        worldVideoEl = null;
      }
      if (worldVideoTex) {
        worldVideoTex.dispose();
        worldVideoTex = null;
      }
      worldVideoSrc = null;
      if (cinemaScreenMesh && cinemaDefaultScreenMat) {
        cinemaScreenMesh.material = cinemaDefaultScreenMat;
      }
    };

    const syncCinemaScreen = (st: CinemaState | null) => {
      updateCinemaBannerFn?.(st);
      if (!cinemaScreenMesh || roomStateRef.current.theme !== 'world') return;
      if (!st || !st.src) {
        disposeWorldVideo();
        return;
      }
      if (worldVideoSrc !== st.src) {
        disposeWorldVideo();
        try {
          const vid = document.createElement('video');
          vid.src = st.src;
          vid.crossOrigin = 'anonymous';
          vid.muted = true;
          vid.playsInline = true;
          vid.loop = false;
          vid.preload = 'auto';
          const vTex = new THREE.VideoTexture(vid);
          vTex.colorSpace = THREE.SRGBColorSpace;
          vid.addEventListener('loadeddata', () => {
            if (worldVideoEl === vid && cinemaScreenMesh) {
              cinemaScreenMesh.material = new THREE.MeshBasicMaterial({ map: vTex });
            }
          });
          vid.addEventListener('error', () => {
            if (worldVideoEl === vid) disposeWorldVideo();
          });
          worldVideoEl = vid;
          worldVideoTex = vTex;
          worldVideoSrc = st.src;
        } catch {
          disposeWorldVideo();
        }
      }
      if (worldVideoEl) {
        const expectedTime = st.isPlaying
          ? Math.max(0, st.currentTime + (Date.now() - st.updatedAt) / 1000)
          : Math.max(0, st.currentTime);
        if (Math.abs(worldVideoEl.currentTime - expectedTime) > 1.8 && Number.isFinite(expectedTime)) {
          try {
            worldVideoEl.currentTime = expectedTime;
          } catch {
            // ignore seek errors before metadata loads
          }
        }
        if (st.isPlaying) {
          void worldVideoEl.play().catch(() => {
            // Keep title banner fallback if browser blocks autoplay
          });
        } else {
          worldVideoEl.pause();
        }
      }
    };
    syncCinemaScreenRef.current = syncCinemaScreen;

    const clearGroup = (grp: THREE.Group) => {
      while (grp.children.length > 0) {
        const child = grp.children[0];
        grp.remove(child);
        child.traverse((obj) => {
          if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
            obj.geometry.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) m.dispose();
          }
        });
      }
    };

    const applyMood = (theme: RoomTheme, mood: LightingMood) => {
      const p = getMoodPalette(theme, mood);
      scene.background = new THREE.Color(p.sky);
      scene.fog = new THREE.FogExp2(
        theme === 'world'
          ? mood === 'day'
            ? '#cbe3f8'
            : mood === 'sunset'
              ? '#e89d6d'
              : mood === 'twilight'
                ? '#363b5e'
                : '#11182c'
          : theme === 'city' && mood === 'sunset'
            ? '#c88163'
            : theme === 'mountain' && mood === 'sunset'
              ? '#d18e70'
              : theme === 'mountain' && mood === 'day'
                ? '#c9dff2'
                : p.fog,
        theme === 'world'
          ? mood === 'day'
            ? 0.0020
            : mood === 'sunset'
              ? 0.0025
              : 0.0029
          : theme === 'city'
            ? 0.0054
            : theme === 'mountain'
              ? 0.0038
              : p.fogDensity
      );
      hemiLight.color.set(p.hemiSky);
      hemiLight.groundColor.set(p.hemiGround);
      hemiLight.intensity = p.hemiIntensity;
      sunLight.color.set(p.sunColor);
      sunLight.intensity = p.sunIntensity;
      if (theme === 'mountain') {
        if (mood === 'day') sunLight.position.set(22, 34, 28);
        else if (mood === 'night') sunLight.position.set(-16, 26, 36);
        else sunLight.position.set(-24, 15, 38);
      } else if (theme === 'world') {
        if (mood === 'day') sunLight.position.set(35, 88, 65);
        else if (mood === 'night') sunLight.position.set(-38, 65, 90);
        else sunLight.position.set(-48, 34, 95);
      } else {
        sunLight.position.set(14, 24, 16);
      }
      rimLight.color.set(p.rimColor);
      rimLight.intensity = p.rimIntensity;
      scene.environmentIntensity =
        mood === 'day' ? 0.45 : mood === 'sunset' ? 0.28 : mood === 'twilight' ? 0.2 : 0.12;
      renderer.toneMappingExposure = p.exposure;
      for (const om of oceanMaterials) updateOceanMood(om, mood);
      if (skyMaterial) updateSkyDomeMood(skyMaterial, mood);
      if (mistMaterials.length > 0 || emissiveTargets.length > 0 || starsMaterial) {
        updateMountainMood(mood, mistMaterials, emissiveTargets, starsMaterial);
      }
      updateWorldMoodFn?.(mood);
      postProcess.applyMood(mood, theme);
      ambientParticles?.applyMood(mood, theme);
    };

    const rebuildEnv = (state: RoomState) => {
      disposeWorldVideo();
      clearGroup(envHolder);
      const built = buildRoomEnvironment(state.theme, maxAniso, state.mood);
      const skipSet = new Set<THREE.Object3D>();
      if (built.cinemaScreenMesh) skipSet.add(built.cinemaScreenMesh);
      if (built.cinemaDoorMesh) skipSet.add(built.cinemaDoorMesh);
      upgradeObject3DToStandard(built.group, {
        isSoftwareGl,
        maxAniso,
        skipObjects: skipSet,
        upgradeGeometry: true,
        upgradeMaterials: true,
        enableShadows: true,
      });
      envHolder.add(built.group);
      animatedWater = built.animatedWater;
      oceanMaterials = built.oceanMaterials ?? [];
      skyMaterial = built.skyMaterial;
      mistMaterials = built.mistMaterials ?? [];
      emissiveTargets = built.emissiveTargets ?? [];
      starsMaterial = built.starsMaterial;
      smokePuffs = built.smokePuffs ?? [];
      steamPuffs = built.steamPuffs ?? [];
      mountainFlame = built.mountainFlame;
      cityColliders = built.cityColliders;
      fountainDrops = built.fountainDrops ?? [];
      cinemaDoorMesh = built.cinemaDoorMesh;
      cinemaScreenMesh = built.cinemaScreenMesh;
      cinemaDefaultScreenMat = cinemaScreenMesh
        ? (Array.isArray(cinemaScreenMesh.material) ? cinemaScreenMesh.material[0] : cinemaScreenMesh.material)
        : undefined;
      updateWorldMoodFn = built.updateWorldMood;
      updateCinemaBannerFn = built.updateCinemaBanner;
      groundHeightAt = built.groundHeightAt;
      envTick = built.onTick;
      flickerLights = built.flickerLights.map((light) => ({ light, base: light.intensity }));
      rebuildParticles(state.theme, state.mood);
      applyMood(state.theme, state.mood);
      if (state.theme === 'world') {
        syncCinemaScreen(cinemaStateRef.current);
      }
      indexBuiltinSceneObjects();
    };

    const rebuildProps = (props: RoomProp[]) => {
      clearGroup(propsHolder);
      flames = [];
      for (const prop of props) {
        const built = buildRoomProp(prop, maxAniso);
        upgradeObject3DToStandard(built.group, {
          isSoftwareGl,
          maxAniso,
          upgradeGeometry: true,
          upgradeMaterials: true,
          enableShadows: true,
        });
        propsHolder.add(built.group);
        if (built.flame) flames.push(built.flame);
      }
      indexBuiltinSceneObjects();
    };

    rebuildEnv(roomStateRef.current);
    rebuildProps(roomStateRef.current.props);
    rebuildEnvRef.current = rebuildEnv;
    rebuildPropsRef.current = rebuildProps;
    applyMoodRef.current = applyMood;

    // Peer visual rigs (including local player)
    const peerVisuals = new Map<string, PeerVisual>();
    const syncPeerVisual = (user: UserProfile, target: { x: number; y: number; z: number; yaw: number }, isLocal: boolean) => {
      const key = JSON.stringify(user.avatar);
      let vis = peerVisuals.get(user.id);
      if (vis && vis.avatarKey !== key) {
        avatarsHolder.remove(vis.rig.root);
        vis.rig.dispose();
        peerVisuals.delete(user.id);
        vis = undefined;
      }
      if (!vis) {
        const rig = buildRecRoomAvatar(user.avatar, user.id.length);
        rig.root.position.set(target.x, target.y, target.z);
        rig.root.rotation.y = target.yaw;
        avatarsHolder.add(rig.root);
        vis = {
          rig,
          avatarKey: key,
          targetX: target.x,
          targetY: target.y,
          targetZ: target.z,
          targetYaw: target.yaw,
          currentX: target.x,
          currentY: target.y,
          currentZ: target.z,
          currentYaw: target.yaw,
        };
        peerVisuals.set(user.id, vis);
      }
      vis.targetX = target.x;
      vis.targetY = target.y;
      vis.targetZ = target.z;
      vis.targetYaw = target.yaw;
      if (isLocal) {
        vis.currentX = target.x;
        vis.currentY = target.y;
        vis.currentZ = target.z;
        vis.currentYaw = target.yaw;
      }
    };

    // Camera orbit + keyboard controls
    let camYaw = 0.0;
    let camPitch = roomStateRef.current.theme === 'world' ? 0.28 : 0.34;
    let camDist = roomStateRef.current.theme === 'world' ? 11.2 : roomStateRef.current.theme === 'city' ? 9.4 : 7.4;

    teleportToSpotRef.current = (spot: WorldTeleportSpot) => {
      const lp = localPosRef.current;
      if (lp.sitting) standUp();
      const gy = groundHeightAt ? groundHeightAt(spot.x, spot.z) : 0;
      lp.x = spot.x;
      lp.z = spot.z;
      lp.y = gy;
      lp.vy = 0;
      lp.targetX = null;
      lp.targetZ = null;
      lp.yaw = spot.yaw + Math.PI;
      camYaw = spot.yaw;
      camPitch = 0.28;
      walkMarker.visible = false;
      callbacksRef.current.onSendMove({
        x: lp.x,
        y: lp.y,
        z: lp.z,
        yaw: lp.yaw,
        speaking: lp.speaking,
        audioLevel: lp.audioLevel,
        sitting: false,
        seatPropId: null,
        playingGuitar: lp.playingGuitar,
      });
    };
    let dragging = false;
    let movedDuringDrag = false;
    let lastX = 0;
    let lastY = 0;
    const keys = new Set<string>();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPoint = new THREE.Vector3();

    const clearKeys = () => {
      keys.clear();
    };
    const isEditableTarget = (el: EventTarget | null) =>
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement ||
      (el instanceof HTMLElement && el.isContentEditable);

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) {
        clearKeys();
        return;
      }
      const k = e.key.toLowerCase();
      keys.add(k);
      if (k === ' ') {
        if (localPosRef.current.sitting) {
          standUp();
        } else if (localPosRef.current.y <= groundYRef.current + 0.06) {
          localPosRef.current.vy = 5.4;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key.toLowerCase());
      if (e.key === 'Meta' || e.key === 'Control' || e.key === 'Alt') {
        clearKeys();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) clearKeys();
    };
    const onFocusIn = (e: FocusEvent) => {
      if (isEditableTarget(e.target)) clearKeys();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (gizmoDragging) return;
      dragging = true;
      movedDuringDrag = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (gizmoDragging || !dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 3) movedDuringDrag = true;
      camYaw -= dx * 0.0075;
      if (firstPersonRef.current) {
        camPitch = THREE.MathUtils.clamp(camPitch - dy * 0.006, -0.62, 0.62);
      } else {
        camPitch = THREE.MathUtils.clamp(camPitch + dy * 0.006, 0.14, 1.05);
      }
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (gizmoDragging) {
        dragging = false;
        return;
      }
      if (dragging && !movedDuringDrag && !firstPersonRef.current) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);

        // World Studio object selection / live onClick script bindings
        if (studioHolder.children.length > 0) {
          const studioHits = raycaster.intersectObjects(studioHolder.children, true);
          if (studioHits.length > 0) {
            const hitId = studioHits[0].object.userData?.studioObjectId as string | undefined;
            if (hitId) {
              if (studioOpenRef.current) {
                setStudioSelectedId(hitId);
                dragging = false;
                return;
              }
              const obj = studioBundleRef.current.objects.find((o) => o.id === hitId) ?? null;
              let triggered = false;
              if (obj) {
                const clickBindings = studioBundleRef.current.bindings.filter(
                  (b) => b.enabled && b.objectId === hitId && b.trigger === 'onClick'
                );
                for (const b of clickBindings) {
                  const sc = studioBundleRef.current.scripts.find((s) => s.id === b.scriptId);
                  if (sc) {
                    execBinding(sc, obj.id, 'onClick');
                    triggered = true;
                  }
                }
                // Also fire standalone MingleFlow `on click @ref { ... }` handlers directly
                const refs = getRoomObjectRefs();
                for (const sc of studioBundleRef.current.scripts) {
                  const compiled = getCompiledMflow(sc);
                  if (!compiled.program) continue;
                  const host = makeMflowHost(obj.id);
                  for (const h of compiled.program.handlers) {
                    if (h.trigger.kind === 'click' && h.trigger.target) {
                      const matched = resolveMflowObjectRef(h.trigger.target, refs, obj.id);
                      if (matched?.id === obj.id) {
                        const out = executeMflowBody(h.body, compiled.state, host);
                        if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
                        triggered = true;
                      }
                    }
                  }
                }
              }
              if (triggered) {
                dragging = false;
                return;
              }
            }
          }
        }

        // Existing built-in room/world objects (buildings, Cinema, Ferris Wheel, props, etc.)
        if (builtinEntries.size > 0) {
          const hitTargets: THREE.Object3D[] = [];
          if (propsHolder.children.length > 0) hitTargets.push(...propsHolder.children);
          if (envHolder.children.length > 0) hitTargets.push(...envHolder.children);
          const builtinHits = raycaster.intersectObjects(hitTargets, true);
          for (const hit of builtinHits) {
            if ((hit.object as THREE.InstancedMesh).isInstancedMesh) continue;
            const sceneObjId = hit.object.userData?.sceneObjectId as string | undefined;
            if (!sceneObjId || !builtinEntries.has(sceneObjId)) continue;
            if (studioOpenRef.current) {
              setStudioSelectedId(sceneObjId);
              dragging = false;
              return;
            }
            let triggered = false;
            const clickBindings = studioBundleRef.current.bindings.filter(
              (b) => b.enabled && b.objectId === sceneObjId && b.trigger === 'onClick'
            );
            for (const b of clickBindings) {
              const sc = studioBundleRef.current.scripts.find((s) => s.id === b.scriptId);
              if (sc) {
                execBinding(sc, sceneObjId, 'onClick');
                triggered = true;
              }
            }
            const refs = getRoomObjectRefs();
            for (const sc of studioBundleRef.current.scripts) {
              const compiled = getCompiledMflow(sc);
              if (!compiled.program) continue;
              const host = makeMflowHost(sceneObjId);
              for (const h of compiled.program.handlers) {
                if (h.trigger.kind === 'click' && h.trigger.target) {
                  const matched = resolveMflowObjectRef(h.trigger.target, refs, sceneObjId);
                  if (matched?.id === sceneObjId) {
                    const out = executeMflowBody(h.body, compiled.state, host);
                    if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
                    triggered = true;
                  }
                }
              }
            }
            if (triggered) {
              dragging = false;
              return;
            }
            break;
          }
        }

        // Clicking the glowing Mingle Cinema doors or outdoor big screen jumps straight into the synced Cinema Room
        if (
          (cinemaDoorMesh && raycaster.intersectObject(cinemaDoorMesh, true).length > 0) ||
          (cinemaScreenMesh && raycaster.intersectObject(cinemaScreenMesh, true).length > 0)
        ) {
          dragging = false;
          callbacksRef.current.onOpenCinema?.();
          return;
        }
        if (raycaster.ray.intersectPlane(floorPlane, hitPoint)) {
          if (localPosRef.current.sitting) {
            standUp();
          }
          const boundary = getRoomBoundary(roomStateRef.current.theme);
          const safe = resolveAvatarCollisions(
            hitPoint.x,
            hitPoint.z,
            0.55,
            roomStateRef.current.props,
            boundary,
            cityColliders
          );
          localPosRef.current.targetX = safe.x;
          localPosRef.current.targetZ = safe.z;
          const gy = groundHeightAt ? groundHeightAt(safe.x, safe.z) : 0;
          walkMarker.position.set(safe.x, gy + 0.04, safe.z);
          walkMarker.visible = true;
        }
      }
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (firstPersonRef.current) return;
      const maxDist = roomStateRef.current.theme === 'world' ? 44.0 : 28.0;
      camDist = THREE.MathUtils.clamp(camDist + e.deltaY * 0.012, 3.6, maxDist);
    };
    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const onContextRestored = () => {
      setWebglError(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    window.addEventListener('focus', clearKeys);
    window.addEventListener('contextmenu', clearKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('focusin', onFocusIn);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const pr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h);
      postProcess.resize(w, h, pr);
    });
    ro.observe(container);

    let frameId = 0;
    let stopped = false;
    let lastTime = performance.now();
    let lastNetEmit = 0;
    let lastTagUpdate = 0;
    let lastInteractCheck = 0;
    let clickStuckTime = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (stopped) return;
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (stopped) return;
      const now = performance.now();
      const t = now / 1000;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const lp = localPosRef.current;
      const boundary = getRoomBoundary(roomStateRef.current.theme);
      if (document.hidden || isEditableTarget(document.activeElement)) {
        clearKeys();
      }
      let moveX = 0;
      let moveZ = 0;
      if (keys.has('w') || keys.has('arrowup')) moveZ -= 1;
      if (keys.has('s') || keys.has('arrowdown')) moveZ += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveX += 1;

      let moving = false;
      const isSprinting =
        roomStateRef.current.theme === 'world' &&
        (keys.has('shift') || keys.has('shiftleft') || keys.has('shiftright'));
      const speed = isSprinting ? 10.4 : 5.2;
      if (moveX !== 0 || moveZ !== 0) {
        if (lp.sitting) standUp();
        lp.targetX = null;
        lp.targetZ = null;
        walkMarker.visible = false;
        const len = Math.hypot(moveX, moveZ);
        moveX /= len;
        moveZ /= len;
        const sinY = Math.sin(camYaw);
        const cosY = Math.cos(camYaw);
        const wx = moveX * cosY + moveZ * sinY;
        const wz = -moveX * sinY + moveZ * cosY;
        const safe = resolveAvatarCollisions(
          lp.x + wx * speed * dt,
          lp.z + wz * speed * dt,
          0.52,
          roomStateRef.current.props,
          boundary,
          cityColliders
        );
        lp.x = safe.x;
        lp.z = safe.z;
        lp.yaw = Math.atan2(wx, wz);
        moving = true;
      } else if (!lp.sitting && lp.targetX !== null && lp.targetZ !== null) {
        const dx = lp.targetX - lp.x;
        const dz = lp.targetZ - lp.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.14) {
          const prevX = lp.x;
          const prevZ = lp.z;
          const step = Math.min(dist, speed * dt);
          const safe = resolveAvatarCollisions(
            lp.x + (dx / dist) * step,
            lp.z + (dz / dist) * step,
            0.52,
            roomStateRef.current.props,
            boundary,
            cityColliders
          );
          lp.x = safe.x;
          lp.z = safe.z;
          lp.yaw = Math.atan2(dx, dz);
          const moved = Math.hypot(lp.x - prevX, lp.z - prevZ);
          if (moved < step * 0.18) {
            clickStuckTime += dt;
            if (clickStuckTime > 0.35) {
              lp.targetX = null;
              lp.targetZ = null;
              walkMarker.visible = false;
              clickStuckTime = 0;
            }
          } else {
            clickStuckTime = 0;
          }
          moving = moved > 0.002;
        } else {
          lp.targetX = null;
          lp.targetZ = null;
          walkMarker.visible = false;
          clickStuckTime = 0;
        }
      }

      // Terrain elevation following (hilltop gazebo, arched bridge, amphitheater steps, beach slope)
      const groundY = groundHeightAt ? groundHeightAt(lp.x, lp.z) : 0;
      groundYRef.current = groundY;
      if (!lp.sitting) {
        if (lp.vy > 0 || lp.y > groundY + 0.02) {
          lp.y += lp.vy * dt;
          lp.vy -= 14.5 * dt;
          if (lp.y <= groundY) {
            lp.y = groundY;
            lp.vy = 0;
          }
        } else {
          lp.y = THREE.MathUtils.damp(lp.y, groundY, 16, dt);
          lp.vy = 0;
        }
      }

      // Nearby interactable check (~8 Hz)
      if (now - lastInteractCheck > 120) {
        lastInteractCheck = now;
        const nearCinema =
          !lp.sitting &&
          ((roomStateRef.current.theme === 'city' &&
            Math.hypot(lp.x - CITY_CINEMA_PORTAL.x, lp.z - CITY_CINEMA_PORTAL.z) <= CITY_CINEMA_PORTAL.radius) ||
            (roomStateRef.current.theme === 'world' &&
              Math.hypot(lp.x - WORLD_CINEMA_PORTAL.x, lp.z - WORLD_CINEMA_PORTAL.z) <= WORLD_CINEMA_PORTAL.radius));
        const nearRide =
          !lp.sitting && roomStateRef.current.theme === 'world'
            ? WORLD_INTERACT_SPOTS.find((s) => Math.hypot(lp.x - s.x, lp.z - s.z) <= s.radius)
            : undefined;
        if (nearCinema) {
          setNearInteract((prev) =>
            prev?.kind === 'cinema'
              ? prev
              : { kind: 'cinema', label: 'Enter Mingle Cinema' }
          );
        } else if (nearRide) {
          setNearInteract((prev) =>
            prev?.kind === 'ride' && prev.label === nearRide.label
              ? prev
              : { kind: 'ride', label: nearRide.label }
          );
        } else {
          const found = lp.sitting
            ? null
            : findNearestInteractable(lp.x, lp.z, roomStateRef.current.props);
          setNearInteract((prev) => {
            if (!found && !prev) return prev;
            if (found && prev && prev.prop && found.prop.id === prev.prop.id && found.kind === prev.kind) return prev;
            return found ? { kind: found.kind, prop: found.prop, label: found.label } : null;
          });
        }
      }

      // Update spatial audio listener
      callbacksRef.current.onUpdateListener(lp.x, lp.y + 1.4, lp.z, camYaw);

      // Update proximity ring scale
      radiusRing.position.set(lp.x, groundY + 0.04, lp.z);
      radiusRing.scale.setScalar(roomStateRef.current.spatialRadius);

      // Local avatar sync
      const currentMe = meRef.current;
      syncPeerVisual(currentMe, lp, true);

      // Remote peers sync
      const activeIds = new Set<string>([currentMe.id]);
      const pList = presenceRef.current;
      const uList = usersRef.current;
      for (const p of pList) {
        if (p.userId === currentMe.id) continue;
        activeIds.add(p.userId);
        const u = uList.find((item) => item.id === p.userId);
        if (!u) continue;
        syncPeerVisual(u, { x: p.x, y: p.y, z: p.z, yaw: p.yaw }, false);
        callbacksRef.current.onUpdatePeerAudioPos(p.userId, p.x, p.y + 1.3, p.z);
      }

      // Remove departed peers
      for (const [uid, vis] of peerVisuals.entries()) {
        if (!activeIds.has(uid)) {
          avatarsHolder.remove(vis.rig.root);
          vis.rig.dispose();
          peerVisuals.delete(uid);
        }
      }

      // Animate all avatars using skew-free local performance.now() emote timers
      for (const [uid, vis] of peerVisuals.entries()) {
        const isLocal = uid === currentMe.id;
        const p = pList.find((item) => item.userId === uid);
        if (!isLocal) {
          vis.rig.root.visible = true;
          const prevX = vis.currentX;
          const prevZ = vis.currentZ;
          vis.currentX = THREE.MathUtils.damp(vis.currentX, vis.targetX, 10, dt);
          vis.currentY = THREE.MathUtils.damp(vis.currentY, vis.targetY, 12, dt);
          vis.currentZ = THREE.MathUtils.damp(vis.currentZ, vis.targetZ, 10, dt);
          vis.currentYaw = THREE.MathUtils.damp(vis.currentYaw, vis.targetYaw, 10, dt);
          const remoteMoving = !p?.sitting && Math.hypot(vis.currentX - prevX, vis.currentZ - prevZ) > 0.008;
          vis.rig.root.position.set(vis.currentX, vis.currentY, vis.currentZ);
          vis.rig.root.rotation.y = vis.currentYaw;
          const dist = Math.hypot(vis.currentX - lp.x, vis.currentZ - lp.z);
          const tracked = emoteTrackRef.current.get(uid);
          const remoteElapsed = tracked && tracked.emote ? t - tracked.localStart : 99;
          animateRecRoomAvatar(vis.rig, t, dt, {
            moving: remoteMoving,
            speaking: Boolean(p?.speaking),
            audioLevel: p?.audioLevel ?? 0,
            emote: tracked?.emote ?? null,
            emoteElapsed: remoteElapsed,
            sitting: Boolean(p?.sitting),
            playingGuitar: Boolean(p?.playingGuitar),
            inRange: dist <= roomStateRef.current.spatialRadius,
          });
        } else {
          vis.rig.root.visible = !firstPersonRef.current;
          vis.rig.root.position.set(lp.x, lp.y, lp.z);
          vis.rig.root.rotation.y = lp.yaw;
          const localEm = localEmoteRef.current;
          const localElapsed = localEm.emote ? t - localEm.localStart : 99;
          animateRecRoomAvatar(vis.rig, t, dt, {
            moving,
            speaking: lp.speaking,
            audioLevel: lp.audioLevel,
            emote: localEm.emote,
            emoteElapsed: localElapsed,
            sitting: lp.sitting,
            playingGuitar: lp.playingGuitar,
          });
        }
      }

      // Emit position update throttled (~12 Hz when moving)
      if ((moving || lp.y > 0) && !lp.sitting && now - lastNetEmit > 85) {
        lastNetEmit = now;
        callbacksRef.current.onSendMove({
          x: lp.x,
          y: lp.y,
          z: lp.z,
          yaw: lp.yaw,
          speaking: lp.speaking,
          audioLevel: lp.audioLevel,
          sitting: lp.sitting,
          seatPropId: lp.seatPropId,
          playingGuitar: lp.playingGuitar,
        });
      }

      // Animate rising proposal celebration hearts/sparkles
      for (let i = celebrationParticles.length - 1; i >= 0; i--) {
        const pt = celebrationParticles[i];
        pt.life += dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.vy -= 1.15 * dt;
        pt.mesh.rotation.x += dt * 2.8;
        pt.mesh.rotation.y += dt * 3.4;
        const fade = Math.max(0, 1 - pt.life / pt.maxLife);
        pt.mesh.scale.setScalar(fade);
        if (pt.life >= pt.maxLife) {
          celebrationHolder.remove(pt.mesh);
          pt.mesh.geometry.dispose();
          (pt.mesh.material as THREE.Material).dispose();
          celebrationParticles.splice(i, 1);
        }
      }

      // Per-environment animated updates (e.g. Rooftop Café street traffic loop)
      envTick?.(t);
      ambientParticles?.update(t, dt);
      // Custom GLSL ocean waves (1 uniform float write per frame — zero CPU mesh stalls!)
      for (const om of oceanMaterials) {
        om.uniforms.uTime.value = t;
      }
      // Drifting valley mist animation (strictly preserving density = 1.35)
      for (let i = 0; i < mistMaterials.length; i++) {
        mistMaterials[i].uniforms.uTime.value = t + i * 7.3;
      }
      // Chalet chimney smoke puffs
      for (const sp of smokePuffs) {
        const p = (t * sp.speed + sp.phase) % 1;
        sp.mesh.position.set(5.9 + p * sp.driftX, 10.0 + p * 3.8, -1.0 + p * sp.driftZ);
        sp.mesh.scale.setScalar(0.65 + p * 1.45);
      }
      // Wooden jacuzzi rising steam wisps
      for (const st of steamPuffs) {
        const p = (t * st.speed + st.phase) % 1;
        const r = 0.25 + p * 0.95;
        st.mesh.position.set(Math.cos(st.angle + t * 0.3) * r, 1.0 + p * 1.5, Math.sin(st.angle + t * 0.3) * r);
        st.mesh.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 0.8);
      }
      if (mountainFlame) {
        mountainFlame.scale.set(
          1 + Math.sin(t * 14) * 0.1,
          0.92 + Math.cos(t * 11) * 0.2,
          1 + Math.cos(t * 13) * 0.1
        );
      }
      // Animated fountain water arcs in Sunset Harbor & Mingle World plazas
      if (fountainDrops.length > 0) {
        const isWorldFountain = roomStateRef.current.theme === 'world';
        for (const fd of fountainDrops) {
          const p = (t * fd.speed + fd.phase) % 1;
          const r = isWorldFountain ? 0.65 + p * 5.15 : 0.25 + p * 2.55;
          const h = isWorldFountain
            ? 5.3 + Math.sin(p * Math.PI) * 2.2 - p * 4.4
            : 2.72 + Math.sin(p * Math.PI) * 1.15 - p * 2.05;
          fd.mesh.position.set(Math.cos(fd.angle) * r, h, Math.sin(fd.angle) * r);
          const s = (isWorldFountain ? 1.15 : 0.72) + Math.sin(p * Math.PI) * 0.45;
          fd.mesh.scale.setScalar(s);
        }
      }
      // Fallback CPU wave animation if any room still uses animatedWater
      if (animatedWater) {
        const posAttr = animatedWater.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const y = posAttr.getY(i);
          posAttr.setZ(i, Math.sin(x * 0.14 + t * 1.4) * 0.12 + Math.cos(y * 0.16 + t * 1.1) * 0.1);
        }
        posAttr.needsUpdate = true;
      }
      for (const fl of flickerLights) {
        const amp = fl.base * 0.14;
        fl.light.intensity = fl.base + Math.sin(t * 7.5) * amp + Math.cos(t * 12.1) * amp * 0.55;
      }
      for (const f of flames) {
        f.scale.set(1 + Math.sin(t * 14) * 0.08, 0.92 + Math.cos(t * 11) * 0.18, 1 + Math.cos(t * 13) * 0.08);
      }

      // World Studio ambient animations + safe MingleFlow bindings & timers (every / near / tick)
      if (studioHandles.size > 0 || studioBundleRef.current.scripts.length > 0) {
        const sb = studioBundleRef.current;
        for (const obj of sb.objects) {
          const entry = studioHandles.get(obj.id);
          if (!entry) continue;
          if (entry.handle.animatedParts.length > 0) {
            for (const part of entry.handle.animatedParts) {
              if (obj.prefab === 'portal') part.rotation.z += dt * 0.9;
              else if (obj.prefab === 'campfire') {
                part.scale.set(1 + Math.sin(t * 12) * 0.1, 0.9 + Math.cos(t * 9) * 0.2, 1 + Math.cos(t * 11) * 0.1);
              } else if (obj.prefab === 'fountain') {
                part.position.y = 2.18 + Math.sin(t * 4.5) * 0.12;
              }
            }
          }
          const dist = Math.hypot(obj.position[0] - lp.x, obj.position[2] - lp.z);
          for (const b of sb.bindings) {
            if (!b.enabled || b.objectId !== obj.id) continue;
            if (b.trigger === 'onTick') {
              const sc = sb.scripts.find((s) => s.id === b.scriptId);
              if (sc) execBinding(sc, obj.id, 'onTick');
            } else if (b.trigger === 'onNear') {
              const isInside = dist <= 3.8;
              const wasInside = studioNearInsideRef.current.has(b.id);
              if (isInside && !wasInside) {
                studioNearInsideRef.current.add(b.id);
                const sc = sb.scripts.find((s) => s.id === b.scriptId);
                if (sc) execBinding(sc, obj.id, 'onNear');
              } else if (!isInside && wasInside) {
                studioNearInsideRef.current.delete(b.id);
              }
            }
          }
        }
        // Built-in map/prop live bindings (onTick / onNear)
        for (const b of sb.bindings) {
          if (!b.enabled) continue;
          const bEntry = builtinEntries.get(b.objectId);
          if (!bEntry) continue;
          if (b.trigger === 'onTick') {
            const sc = sb.scripts.find((s) => s.id === b.scriptId);
            if (sc) execBinding(sc, bEntry.id, 'onTick');
          } else if (b.trigger === 'onNear') {
            const dist = Math.hypot(bEntry.object.position.x - lp.x, bEntry.object.position.z - lp.z);
            const isInside = dist <= 6.5;
            const wasInside = studioNearInsideRef.current.has(b.id);
            if (isInside && !wasInside) {
              studioNearInsideRef.current.add(b.id);
              const sc = sb.scripts.find((s) => s.id === b.scriptId);
              if (sc) execBinding(sc, bEntry.id, 'onNear');
            } else if (!isInside && wasInside) {
              studioNearInsideRef.current.delete(b.id);
            }
          }
        }
        // Standalone MingleFlow `every 2s`, `on tick`, and `on near @djhac 4m` handlers
        if (sb.scripts.length > 0) {
          const refs = getRoomObjectRefs();
          for (const sc of sb.scripts) {
            const compiled = getCompiledMflow(sc);
            if (!compiled.program) continue;
            const host = makeMflowHost(studioSelectedIdRef.current);
            compiled.program.handlers.forEach((h, hIdx) => {
              if (h.trigger.kind === 'every') {
                const interval = Math.max(0.1, Math.min(3600, h.trigger.intervalSec));
                const nextAcc = (compiled.timers.get(hIdx) ?? 0) + dt;
                if (nextAcc >= interval) {
                  compiled.timers.set(hIdx, nextAcc - interval);
                  const out = executeMflowBody(h.body, compiled.state, host);
                  if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
                } else {
                  compiled.timers.set(hIdx, nextAcc);
                }
              } else if (h.trigger.kind === 'tick') {
                const out = executeMflowBody(h.body, compiled.state, host);
                if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
              } else if (h.trigger.kind === 'near' && h.trigger.target) {
                const tLow = h.trigger.target.toLowerCase();
                const nearKey = `mf_${sc.id}_${hIdx}`;
                const radius = Math.max(0.5, Math.min(120, h.trigger.radiusMeters));
                let isInside = false;
                if (tLow === 'djhac' || tLow === 'player' || tLow === 'me') {
                  const anchor = studioBundleRef.current.objects.find(
                    (o) => o.id === studioSelectedIdRef.current
                  ) ?? studioBundleRef.current.objects[0];
                  if (anchor) {
                    isInside = Math.hypot(anchor.position[0] - lp.x, anchor.position[2] - lp.z) <= radius;
                  }
                } else {
                  const matched = resolveMflowObjectRef(h.trigger.target, refs, null);
                  const targetObj = matched ? sb.objects.find((o) => o.id === matched.id) : null;
                  if (targetObj) {
                    isInside = Math.hypot(targetObj.position[0] - lp.x, targetObj.position[2] - lp.z) <= radius;
                  }
                }
                const wasInside = studioNearInsideRef.current.has(nearKey);
                if (isInside && !wasInside) {
                  studioNearInsideRef.current.add(nearKey);
                  const out = executeMflowBody(h.body, compiled.state, host);
                  if (!out.ok) pushStudioLog('error', `[Runtime] ${sc.name}: ${out.error}`);
                } else if (!isInside && wasInside) {
                  studioNearInsideRef.current.delete(nearKey);
                }
              }
            });
          }
        }
      }

      // Camera: First-Person POV or smooth Third-Person Orbit with terrain-clearance clamping
      if (firstPersonRef.current) {
        const eyeY = lp.y + (lp.sitting ? 1.24 : 1.48);
        camera.position.set(lp.x, eyeY, lp.z);
        const lookX = lp.x - Math.sin(camYaw) * Math.cos(camPitch);
        const lookY = eyeY + Math.sin(camPitch);
        const lookZ = lp.z - Math.cos(camYaw) * Math.cos(camPitch);
        camera.lookAt(lookX, lookY, lookZ);
      } else {
        const focusX = lp.x;
        const focusY = lp.y + (lp.sitting ? 1.18 : 1.35);
        const focusZ = lp.z;
        const cx = focusX + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
        const cy = focusY + Math.sin(camPitch) * camDist;
        const cz = focusZ + Math.cos(camYaw) * Math.cos(camPitch) * camDist;
        // Prevent camera from clipping beneath mountain slopes, hillsides, or terrace deck
        const camGround = groundHeightAt ? groundHeightAt(cx, cz) : 0;
        const minCamY = Math.max(camGround + 0.95, roomStateRef.current.theme === 'mountain' ? 0.65 : 0.45);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, cx, 10, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, Math.max(cy, minCamY), 10, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, cz, 10, dt);
        if (camera.position.y < minCamY) camera.position.y = minCamY;
        camera.lookAt(focusX, focusY, focusZ);
      }

      postProcess.render();

      // Update projected DOM nametags & speech bubbles at ~20Hz
      if (now - lastTagUpdate > 50 && mountRef.current) {
        lastTagUpdate = now;
        const w = mountRef.current.clientWidth || 1;
        const h = mountRef.current.clientHeight || 1;
        const nextTags: ProjectedTag[] = [];
        for (const [uid, vis] of peerVisuals.entries()) {
          if (uid === currentMe.id && firstPersonRef.current) continue;
          const user = uid === currentMe.id ? currentMe : uList.find((u) => u.id === uid);
          if (!user) continue;
          const p = pList.find((item) => item.userId === uid);
          _projVec.set(
            vis.rig.root.position.x,
            vis.rig.root.position.y + (p?.sitting ? 2.02 : 2.28),
            vis.rig.root.position.z
          );
          _projVec.project(camera);
          const visible = _projVec.z >= -1 && _projVec.z <= 1;
          const sx = (_projVec.x * 0.5 + 0.5) * w;
          const sy = (-_projVec.y * 0.5 + 0.5) * h;
          const dist = Math.hypot(vis.rig.root.position.x - lp.x, vis.rig.root.position.z - lp.z);
          const inRange = dist <= roomStateRef.current.spatialRadius;
          const bubbleAge = p?.bubbleAt ? (Date.now() - p.bubbleAt) / 1000 : 99;
          const showBubble = Boolean(p?.bubbleText && bubbleAge < 7);
          const distFade = inRange ? Math.max(0.35, 1 - dist / (roomStateRef.current.spatialRadius * 1.4)) : 0.25;
          nextTags.push({
            userId: uid,
            displayName: user.displayName,
            nameColor: user.nameColor,
            x: sx,
            y: sy,
            visible,
            speaking: Boolean(p?.speaking),
            muted: Boolean(p?.muted),
            sitting: Boolean(uid === currentMe.id ? lp.sitting : p?.sitting),
            playingGuitar: Boolean(uid === currentMe.id ? lp.playingGuitar : p?.playingGuitar),
            distance: dist,
            inRange,
            bubbleText: showBubble ? p?.bubbleText : null,
            bubbleOpacity: showBubble ? Math.min(1, (7 - bubbleAge) * 0.8) * distFade : 0,
            badges: user.badges,
          });
        }
        setTags(nextTags);
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    tick();

    return () => {
      stopped = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      window.removeEventListener('focus', clearKeys);
      window.removeEventListener('contextmenu', clearKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      document.removeEventListener('focusin', onFocusIn);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeWorldVideo();
      transformControls.detach();
      transformControls.dispose();
      scene.remove(gizmoHelper);
      for (const entry of studioHandles.values()) {
        disposeObject3D(entry.handle.group);
      }
      studioHandles.clear();
      clearGroup(studioHolder);
      clearGroup(envHolder);
      clearGroup(propsHolder);
      clearGroup(celebrationHolder);
      for (const vis of peerVisuals.values()) vis.rig.dispose();
      if (ambientParticles) {
        scene.remove(ambientParticles.points);
        ambientParticles.dispose();
        ambientParticles = null;
      }
      postProcess.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [channel.id]);

  const handleAddProp = () => {
    const newProp: RoomProp = {
      id: `prop-${Date.now().toString(36)}`,
      type: selectedPropType,
      x: Number((localPosRef.current.x + (Math.random() - 0.5) * 1.4).toFixed(2)),
      y: 0,
      z: Number((localPosRef.current.z - 1.6 + (Math.random() - 0.5) * 0.8).toFixed(2)),
      rotation: 0,
      color: selectedPropColor,
      scale: 1,
    };
    onUpdateRoom({ props: [...roomState.props, newProp] });
  };

  const handleRotateProp = (id: string) => {
    onUpdateRoom({
      props: roomState.props.map((p) => (p.id === id ? { ...p, rotation: p.rotation + Math.PI / 4 } : p)),
    });
  };

  const handleRemoveProp = (id: string) => {
    onUpdateRoom({ props: roomState.props.filter((p) => p.id !== id) });
  };

  const handleSendProximity = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = bubbleInput.trim();
    if (!txt) return;
    onSendBubble(txt);
    setBubbleInput('');
  };

  if (webglError) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#14161a] text-[#eef1f6] p-8">
        <div className="max-w-md text-center space-y-2">
          <h3 className="font-display text-lg font-semibold">3D viewport unavailable</h3>
          <p className="text-sm text-[#98a2b3]">
            WebGL could not start in this browser window. Voice channels, direct messaging, and text chat remain fully active.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 h-full w-full overflow-hidden bg-[#14161a]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Script Toast Notification (api.toast) */}
      {studioToast && (
        <div
          className={`pointer-events-none fixed sm:absolute left-1/2 -translate-x-1/2 z-50 rounded-lg border border-amber-400/35 bg-[#121620]/95 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-2xl ${
            studioOpen ? 'bottom-5' : 'top-14'
          }`}
        >
          {studioToast}
        </div>
      )}

      {/* World Studio Workspace — STRICT djhac-only gate */}
      {isDjhac && studioOpen && authToken && (
        <WorldStudioPanel
          channelId={channel.id}
          roomName={channel.name}
          authToken={authToken}
          bundle={studioBundle}
          builtinObjects={builtinObjects}
          selectedObjectId={studioSelectedId}
          transformMode={studioTransformMode}
          snapEnabled={studioSnap}
          dirty={studioDirty}
          saving={studioSaving}
          applying={studioApplying}
          consoleEntries={studioConsole}
          onClose={() => setStudioOpen(false)}
          onSelectObject={(id) => setStudioSelectedId(id)}
          onSpawnPrefab={(prefab: StudioPrefabType) => {
            const meta = STUDIO_PREFAB_CATALOG.find((p) => p.type === prefab);
            const id = `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
            const lp = localPosRef.current;
            const spawnX = Number((lp.x - Math.sin(lp.yaw) * 4.5).toFixed(2));
            const spawnZ = Number((lp.z - Math.cos(lp.yaw) * 4.5).toFixed(2));
            const spawnY = Number((groundYRef.current || 0).toFixed(2));
            const newObj: StudioObject = {
              id,
              name: `${meta?.label ?? prefab} ${studioBundle.objects.length + 1}`,
              prefab,
              position: [spawnX, spawnY, spawnZ],
              rotation: [0, 0, 0],
              scale: meta?.defaultScale ?? [1, 1, 1],
              color: meta?.defaultColor ?? '#7c8aa6',
              emissive: meta?.defaultEmissive,
              lightOn: meta?.defaultLightOn ?? true,
              visible: true,
            };
            setStudioBundle((prev) => ({ ...prev, objects: [...prev.objects, newObj] }));
            setStudioSelectedId(id);
            setStudioDirty(true);
            pushStudioLog('info', `Spawned ${newObj.name}`);
          }}
          onUpdateObject={(id, patch) => {
            setStudioBundle((prev) => ({
              ...prev,
              objects: prev.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)),
            }));
            setStudioDirty(true);
          }}
          onDuplicateObject={(id) => {
            const src = studioBundle.objects.find((o) => o.id === id);
            if (!src) return;
            const nextId = `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
            const copy: StudioObject = {
              ...src,
              id: nextId,
              name: `${src.name} Copy`,
              position: [Number((src.position[0] + 1.5).toFixed(2)), src.position[1], src.position[2]],
            };
            setStudioBundle((prev) => ({ ...prev, objects: [...prev.objects, copy] }));
            setStudioSelectedId(nextId);
            setStudioDirty(true);
          }}
          onDeleteObject={(id) => {
            setStudioBundle((prev) => ({
              ...prev,
              objects: prev.objects.filter((o) => o.id !== id),
              bindings: prev.bindings.filter((b) => b.objectId !== id),
            }));
            if (studioSelectedId === id) setStudioSelectedId(null);
            setStudioDirty(true);
          }}
          onUpdateBuiltin={(id, patch) => {
            const meta = builtinObjects.find((b) => b.id === id);
            setStudioBundle((prev) => {
              const list = prev.overrides ?? [];
              const idx = list.findIndex((ov) => ov.id === id);
              const nextOv: StudioSceneOverride = {
                ...(idx >= 0 ? list[idx] : { id, name: meta?.name ?? id }),
                ...patch,
              };
              return {
                ...prev,
                overrides: idx >= 0 ? list.map((ov, i) => (i === idx ? nextOv : ov)) : [...list, nextOv],
              };
            });
            setStudioDirty(true);
          }}
          onResetBuiltin={(id) => {
            resetBuiltinObjectRef.current?.(id);
            setStudioBundle((prev) => ({
              ...prev,
              overrides: (prev.overrides ?? []).filter((ov) => ov.id !== id),
            }));
            setStudioDirty(true);
            pushStudioLog('info', `Reset ${id} to original state.`);
          }}
          onTransformModeChange={setStudioTransformMode}
          onSnapChange={setStudioSnap}
          onUpsertScript={(script) => {
            setStudioBundle((prev) => {
              const exists = prev.scripts.some((s) => s.id === script.id);
              return {
                ...prev,
                scripts: exists
                  ? prev.scripts.map((s) => (s.id === script.id ? script : s))
                  : [...prev.scripts, script],
              };
            });
            setStudioDirty(true);
          }}
          onDeleteScript={(id) => {
            studioCompiledCacheRef.current.delete(id);
            setStudioBundle((prev) => ({
              ...prev,
              scripts: prev.scripts.filter((s) => s.id !== id),
              bindings: prev.bindings.filter((b) => b.scriptId !== id),
            }));
            setStudioDirty(true);
          }}
          onAddBinding={(objectId, scriptId, trigger) => {
            const bid = `bnd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
            setStudioBundle((prev) => ({
              ...prev,
              bindings: [...prev.bindings, { id: bid, objectId, scriptId, trigger, enabled: true }],
            }));
            setStudioDirty(true);
            pushStudioLog('ok', `Bound ${trigger} to selected object.`);
          }}
          onToggleBinding={(bindingId) => {
            setStudioBundle((prev) => ({
              ...prev,
              bindings: prev.bindings.map((b) => (b.id === bindingId ? { ...b, enabled: !b.enabled } : b)),
            }));
            setStudioDirty(true);
          }}
          onDeleteBinding={(bindingId) => {
            setStudioBundle((prev) => ({
              ...prev,
              bindings: prev.bindings.filter((b) => b.id !== bindingId),
            }));
            setStudioDirty(true);
          }}
          onRunScriptNow={(script, objectId) => {
            runStudioScriptRef.current?.(script, objectId, 'onClick');
          }}
          onSave={async () => {
            if (!authToken || studioSaving) return;
            setStudioSaving(true);
            try {
              const headers: Record<string, string> = {
                'Content-Type': 'application/json',
                'X-Requested-With': 'Mingle',
              };
              if (authToken !== '__cookie__') headers.Authorization = `Bearer ${authToken}`;
              const resp = await fetch(`/api/studio/${encodeURIComponent(channel.id)}`, {
                method: 'PUT',
                credentials: 'include',
                headers,
                body: JSON.stringify({ bundle: studioBundle }),
              });
              const data = (await resp.json().catch(() => ({}))) as { bundle?: RoomStudioBundle; error?: string };
              if (!resp.ok || !data.bundle) {
                pushStudioLog('error', data.error || `Save failed (${resp.status}).`);
                return;
              }
              setStudioBundle(data.bundle);
              setStudioDirty(false);
              pushStudioLog('ok', 'Saved World Studio layout & scripts to database.');
              showStudioToast('World Studio saved!');
            } catch (err) {
              pushStudioLog('error', err instanceof Error ? err.message : 'Save failed.');
            } finally {
              setStudioSaving(false);
            }
          }}
          onApplyToCode={async () => {
            if (!authToken || studioApplying) return;
            setStudioApplying(true);
            try {
              const headers: Record<string, string> = {
                'Content-Type': 'application/json',
                'X-Requested-With': 'Mingle',
              };
              if (authToken !== '__cookie__') headers.Authorization = `Bearer ${authToken}`;
              const resp = await fetch('/api/studio/apply', {
                method: 'POST',
                credentials: 'include',
                headers,
                body: JSON.stringify({ roomId: channel.id, bundle: studioBundle }),
              });
              const data = (await resp.json().catch(() => ({}))) as {
                ok?: boolean;
                bundle?: RoomStudioBundle;
                localWritten?: boolean;
                localError?: string | null;
                githubConfigured?: boolean;
                githubPushed?: boolean;
                githubError?: string | null;
                layoutPath?: string;
                mflowPath?: string;
                error?: string;
              };
              if (!resp.ok) {
                pushStudioLog('error', data.error || `Apply to Code failed (${resp.status}).`);
                showStudioToast(data.error || 'Apply to Code rejected.');
                return;
              }
              if (data.bundle) setStudioBundle(data.bundle);
              if (data.localWritten || data.githubPushed) {
                setStudioDirty(false);
              }
              if (data.localWritten && data.githubPushed) {
                pushStudioLog('ok', `Applied locally (${data.layoutPath}, ${data.mflowPath}) & pushed to GitHub!`);
                showStudioToast('Applied locally & pushed to GitHub!');
              } else if (data.localWritten) {
                pushStudioLog('ok', `Wrote ${data.layoutPath} & ${data.mflowPath} to source code.`);
                if (data.githubConfigured && data.githubError) {
                  pushStudioLog('warn', `GitHub sync warning: ${data.githubError}`);
                  showStudioToast('Applied locally (GitHub sync failed — see console).');
                } else {
                  showStudioToast('Applied to source files locally!');
                }
              } else if (data.githubPushed) {
                pushStudioLog('ok', 'Pushed layout & .mflow straight to GitHub (read-only local disk).');
                showStudioToast('Pushed to GitHub! (Read-only local disk)');
              } else {
                pushStudioLog(
                  'warn',
                  `Could not write source files (${data.localError || 'read-only disk'}). Use Copy Code Patch or Export Bundle.`
                );
                showStudioToast('Read-only disk — use Copy Code Patch!');
              }
            } catch (err) {
              pushStudioLog('error', err instanceof Error ? err.message : 'Apply to Code failed.');
              showStudioToast('Apply to Code network error.');
            } finally {
              setStudioApplying(false);
            }
          }}
          onExport={() => {
            const payload = JSON.stringify({ ...studioBundle, version: 1, channelId: channel.id }, null, 2);
            const blob = new Blob([payload], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `mingle-studio-${channel.id}.json`;
            a.click();
            URL.revokeObjectURL(url);
            pushStudioLog('ok', `Exported mingle-studio-${channel.id}.json`);
          }}
          onImportBundle={async (file) => {
            try {
              const text = await file.text();
              const parsed = JSON.parse(text) as unknown;
              const sanitized = sanitizeClientBundle(parsed, channel.id);
              if (!sanitized) {
                pushStudioLog('error', 'Invalid World Studio JSON bundle.');
                return;
              }
              if (authToken) {
                const headers: Record<string, string> = {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'Mingle',
                };
                if (authToken !== '__cookie__') headers.Authorization = `Bearer ${authToken}`;
                const resp = await fetch(`/api/studio/${encodeURIComponent(channel.id)}/import`, {
                  method: 'POST',
                  credentials: 'include',
                  headers,
                  body: JSON.stringify({ bundle: sanitized }),
                });
                const data = (await resp.json().catch(() => ({}))) as { bundle?: RoomStudioBundle; error?: string };
                if (!resp.ok || !data.bundle) {
                  pushStudioLog('error', data.error || `Import rejected (${resp.status}).`);
                  return;
                }
                setStudioBundle(data.bundle);
                setStudioDirty(false);
                pushStudioLog('ok', `Imported ${data.bundle.objects.length} objs & ${data.bundle.scripts.length} scripts.`);
              } else {
                setStudioBundle(sanitized);
                setStudioDirty(true);
              }
              showStudioToast('Studio bundle imported!');
            } catch (err) {
              pushStudioLog('error', err instanceof Error ? `Import error: ${err.message}` : 'Invalid JSON file.');
            }
          }}
          onLog={pushStudioLog}
          onClearConsole={() => setStudioConsole([])}
        />
      )}

      {/* Projected 2D Semantic DOM Nametags & Proximity Bubbles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {tags.map((tag) => {
          if (!tag.visible) return null;
          return (
            <div
              key={tag.userId}
              style={{
                transform: `translate(${tag.x}px, ${tag.y}px) translate(-50%, -100%)`,
                opacity: tag.inRange || tag.userId === me.id ? 1 : 0.45,
              }}
              className="absolute top-0 left-0 flex flex-col items-center gap-1 select-none"
            >
              {tag.bubbleText && (
                <div
                  style={{ opacity: tag.bubbleOpacity }}
                  className="max-w-[210px] px-2.5 py-1.5 rounded-lg bg-[#14161a]/92 border border-[#3a4354] text-xs text-[#eef1f6] text-center shadow-lg"
                >
                  <RichMessageText content={tag.bubbleText} emojis={customEmojis} />
                </div>
              )}
              <div
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-[#14161a]/88 border ${
                  tag.speaking ? 'border-[#4cd997]' : 'border-[#303744]'
                }`}
              >
                <span style={{ color: tag.nameColor }}>{tag.displayName}</span>
                {tag.badges.slice(0, 2).map((bid) => {
                  const def = NITRO_BADGES.find((b) => b.id === bid);
                  return def ? (
                    <span key={bid} style={{ color: def.color }} className="text-[11px]">
                      {def.glyph}
                    </span>
                  ) : null;
                })}
                {tag.sitting && <span className="text-[10px]">🪑</span>}
                {tag.playingGuitar && <span className="text-[10px]">🎸</span>}
                {tag.muted && <MicOff className="w-3 h-3 text-[#f07148]" />}
                {tag.userId !== me.id && (
                  <span className="text-[10px] font-mono tabular-nums text-[#8d96a8]">
                    {tag.distance.toFixed(0)}m
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Subtle First-Person Center Reticle */}
      {firstPerson && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center z-10">
          <div className="w-2 h-2 rounded-full border border-white/75 bg-white/25 shadow" />
        </div>
      )}

      {/* Minimal Top-Left Room Label (hidden while World Studio owns the top bar) */}
      {!studioOpen && (
        <div className="absolute top-4 left-4 z-20 flex items-center gap-3 px-3.5 py-2 rounded-lg bg-[#191c22]/90 border border-[#303744] pointer-events-auto">
          <div>
            <div className="font-display text-sm font-semibold text-[#eef1f6] leading-tight">
              {channel.name}
            </div>
            <div className="text-[11px] text-[#98a2b3] tabular-nums">
              {presenceList.length} in room · {roomState.spatialRadius}m proximity · WASD move{roomState.theme === 'world' ? ' · Shift sprint (2×)' : ''} · V {firstPerson ? '3rd' : '1st'} person · E interact
            </div>
          </div>
        </div>
      )}

      {/* Floating Contextual Interact Prompt (Sit / Campfire Guitar / Chess / Ping Pong) */}
      {(nearInteract || isSitting) && hudOpen && !studioOpen && (
        <div className="absolute bottom-44 left-1/2 -translate-x-1/2 z-25 pointer-events-auto">
          <button
            type="button"
            onClick={handleInteract}
            className="px-4 py-2 rounded-xl bg-[#191c22]/95 hover:bg-[#252c38] border border-[#e8b84b]/60 text-xs font-semibold text-[#f5d061] shadow-xl flex items-center gap-2 cursor-pointer"
          >
            <span className="px-1.5 py-0.5 rounded bg-[#e8b84b]/20 text-[10px] font-mono">E</span>
            <span>
              {isSitting
                ? 'Stand up'
                : nearInteract?.kind === 'guitar' && isPlayingGuitar
                  ? 'Put down guitar'
                  : nearInteract?.label}
            </span>
          </button>
        </div>
      )}

      {/* Incoming Courtship Ring Proposal Modal */}
      {incomingProposal && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 w-[340px] rounded-2xl bg-[#1c1824]/95 border border-[#e8b84b]/70 shadow-2xl p-5 text-center space-y-3 pointer-events-auto">
          <div className="text-4xl">💍</div>
          <div className="font-display text-base font-bold text-[#f7df8b]">
            {incomingProposal.fromName} is proposing to you!
          </div>
          <p className="text-xs text-[#dfd7ea]">
            They are down on one knee holding a ring box in front of you. What do you say?
          </p>
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onProposalRespond(incomingProposal, true)}
              className="flex-1 py-2.5 rounded-xl bg-[#e8b84b] hover:bg-[#f0c75e] text-[#181410] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5 fill-current" /> Yes, Forever!
            </button>
            <button
              type="button"
              onClick={() => onProposalRespond(incomingProposal, false)}
              className="px-4 py-2.5 rounded-xl bg-[#2a2736] hover:bg-[#383347] text-xs font-medium text-[#cbd2de] cursor-pointer"
            >
              Not yet
            </button>
          </div>
        </div>
      )}

      {/* Proposal Celebration / Response Banner */}
      {proposalResult && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-40 max-w-sm rounded-2xl bg-[#1b1f27]/95 border border-[#e8b84b]/60 shadow-2xl px-5 py-3.5 text-center pointer-events-auto">
          <div className="font-display text-sm font-bold text-[#f7df8b]">
            {proposalResult.accepted
              ? `💍 ${proposalResult.toName} said YES to ${proposalResult.fromName}!`
              : `${proposalResult.toName} smiled warmly and said not yet.`}
          </div>
          {proposalResult.accepted && (
            <div className="text-[11px] text-[#cfd6e3] mt-0.5">
              Both profiles now carry the Engagement Ring badge!
            </div>
          )}
        </div>
      )}

      {/* Wedding Officiant Ceremony Banner */}
      {roomState.theme === 'wedding' && weddingState?.bannerText && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 max-w-lg rounded-2xl bg-[#1e1824]/95 border border-[#e8b84b]/65 shadow-2xl px-5 py-2.5 text-center pointer-events-auto">
          <div className="font-display text-sm font-semibold text-[#f9e1a0]">
            {weddingState.bannerText}
          </div>
        </div>
      )}

      {/* Partner "I Do!" Prompt during Wedding Ceremony */}
      {roomState.theme === 'wedding' &&
        weddingState?.askActive &&
        (weddingState.partner1UserId === me.id || weddingState.partner2UserId === me.id) &&
        weddingState.responses[me.id] === undefined && (
          <div className="absolute top-32 left-1/2 -translate-x-1/2 z-40 w-[330px] rounded-2xl bg-[#1c1624]/96 border border-[#f0a3bc]/70 shadow-2xl p-5 text-center space-y-3 pointer-events-auto">
            <div className="text-3xl">💍</div>
            <div className="font-display text-base font-bold text-[#ffd6e3]">
              The officiant asks: Do you take your partner in love?
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onWeddingRespond(true)}
                className="flex-1 py-2.5 rounded-xl bg-[#e8b84b] hover:bg-[#f0c75e] text-[#181410] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 fill-current" /> I Do!
              </button>
              <button
                type="button"
                onClick={() => onWeddingRespond(false)}
                className="px-4 py-2.5 rounded-xl bg-[#2d2536] hover:bg-[#3a3046] text-xs font-medium text-[#d5ccde] cursor-pointer"
              >
                Wait
              </button>
            </div>
          </div>
        )}

      {/* Playable Wedding Officiant & Altar HUD */}
      {roomState.theme === 'wedding' && hudOpen && !showCustomizer && (
        <div className="absolute top-4 right-4 z-30 w-72 rounded-xl bg-[#1b1721]/95 border border-[#e8b84b]/45 shadow-2xl pointer-events-auto overflow-hidden">
          <button
            type="button"
            onClick={() => setShowWeddingPanel((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-semibold text-[#f7df8b] hover:bg-[#251f2e] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">🕊️ Wedding Ceremony</span>
            {showWeddingPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
          {showWeddingPanel && (() => {
            const st = weddingState;
            const nameOf = (uid?: string | null) => {
              if (!uid) return 'Open';
              if (uid === me.id) return `${me.displayName} (You)`;
              return users.find((u) => u.id === uid)?.displayName ?? 'Member';
            };
            const isOfficiant = st?.officiantUserId === me.id;
            const isP1 = st?.partner1UserId === me.id;
            const isP2 = st?.partner2UserId === me.id;
            const p1Resp = st?.partner1UserId ? st.responses[st.partner1UserId] : undefined;
            const p2Resp = st?.partner2UserId ? st.responses[st.partner2UserId] : undefined;
            return (
              <div className="px-3.5 pb-3.5 pt-1 space-y-2.5 text-xs border-t border-[#2f2839]">
                <div className="space-y-1 text-[11px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#a59ab5]">Officiant</span>
                    <span className="text-[#f5d061] font-medium truncate">{nameOf(st?.officiantUserId)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#a59ab5]">Partner 1</span>
                    <span className="text-[#eef1f6] font-medium truncate">
                      {nameOf(st?.partner1UserId)}
                      {p1Resp === true ? ' 💍' : p1Resp === false ? ' …' : ''}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#a59ab5]">Partner 2</span>
                    <span className="text-[#eef1f6] font-medium truncate">
                      {nameOf(st?.partner2UserId)}
                      {p2Resp === true ? ' 💍' : p2Resp === false ? ' …' : ''}
                    </span>
                  </div>
                </div>

                {!isOfficiant ? (
                  <div className="space-y-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onWeddingAction('claim_officiant')}
                      className="w-full py-1.5 rounded-lg bg-[#e8b84b] hover:bg-[#f0c75e] text-[#181410] font-semibold cursor-pointer"
                    >
                      Become Officiant
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onWeddingAction('join_partner1')}
                        className={`py-1.5 rounded-lg border font-medium cursor-pointer ${
                          isP1
                            ? 'bg-[#e879a0]/25 border-[#e879a0] text-[#ffd1e1]'
                            : 'bg-[#262030] border-[#382f45] text-[#d6cde0] hover:bg-[#31293e]'
                        }`}
                      >
                        {isP1 ? 'Altar P1 ✓' : 'Stand P1'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onWeddingAction('join_partner2')}
                        className={`py-1.5 rounded-lg border font-medium cursor-pointer ${
                          isP2
                            ? 'bg-[#e879a0]/25 border-[#e879a0] text-[#ffd1e1]'
                            : 'bg-[#262030] border-[#382f45] text-[#d6cde0] hover:bg-[#31293e]'
                        }`}
                      >
                        {isP2 ? 'Altar P2 ✓' : 'Stand P2'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-medium text-[#e8b84b] uppercase tracking-wide">
                      Officiant Script
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onWeddingAction('set_step', { step: 1 })}
                        className="py-1.5 px-2 rounded-lg bg-[#262030] hover:bg-[#332b40] border border-[#3a3048] text-[#eef1f6] text-[11px] cursor-pointer"
                      >
                        1. Welcome
                      </button>
                      <button
                        type="button"
                        onClick={() => onWeddingAction('set_step', { step: 2 })}
                        className="py-1.5 px-2 rounded-lg bg-[#262030] hover:bg-[#332b40] border border-[#3a3048] text-[#eef1f6] text-[11px] cursor-pointer"
                      >
                        2. P1 Vows
                      </button>
                      <button
                        type="button"
                        onClick={() => onWeddingAction('set_step', { step: 3 })}
                        className="py-1.5 px-2 rounded-lg bg-[#262030] hover:bg-[#332b40] border border-[#3a3048] text-[#eef1f6] text-[11px] cursor-pointer"
                      >
                        3. P2 Vows
                      </button>
                      <button
                        type="button"
                        onClick={() => onWeddingAction('ask_vows')}
                        className="py-1.5 px-2 rounded-lg bg-[#e879a0]/20 hover:bg-[#e879a0]/30 border border-[#e879a0]/60 text-[#ffd6e3] text-[11px] font-medium cursor-pointer"
                      >
                        4. Ask "I Do?"
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onWeddingAction('pronounce')}
                      className="w-full py-2 rounded-lg bg-[#e8b84b] hover:bg-[#f0c75e] text-[#181410] font-bold text-xs cursor-pointer"
                    >
                      5. Pronounce Married! 💞
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onWeddingAction('reset')}
                        className="py-1 rounded-lg bg-[#24202b] hover:bg-[#302a38] text-[#b8aec4] text-[11px] cursor-pointer"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => onWeddingAction('release_officiant')}
                        className="py-1 rounded-lg bg-[#24202b] hover:bg-[#302a38] text-[#f29577] text-[11px] cursor-pointer"
                      >
                        Step Down
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* Room Customizer Drawer */}
      {showCustomizer && hudOpen && (
        <div className="absolute top-4 right-4 z-30 w-80 max-h-[calc(100vh-140px)] overflow-y-auto rounded-xl bg-[#191c22]/95 border border-[#303744] shadow-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#eef1f6]">Room Customizer</h3>
            <button
              type="button"
              onClick={() => setShowCustomizer(false)}
              className="text-xs text-[#98a2b3] hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-[#98a2b3]">Virtual Space Theme</label>
            <div className="grid grid-cols-2 gap-1.5">
              {ROOM_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    onUpdateRoom({
                      theme: t.id,
                      props: defaultPropsForTheme(t.id),
                    })
                  }
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs border transition-colors cursor-pointer ${
                    roomState.theme === t.id
                      ? 'bg-[#2a3142] border-[#5b7cfa] text-white'
                      : 'bg-[#1e222a] border-[#303744] text-[#c2cad6] hover:bg-[#252a34]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded shrink-0"
                    style={{ backgroundColor: t.floorSwatch }}
                  />
                  <span className="truncate">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-[#98a2b3]">Time of Day / Lighting Mood</label>
            <div className="grid grid-cols-2 gap-1.5">
              {LIGHTING_MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onUpdateRoom({ mood: m.id })}
                  className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors cursor-pointer truncate ${
                    roomState.mood === m.id
                      ? 'bg-[#5b7cfa] text-white'
                      : 'bg-[#252a34] text-[#b4bccb] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {roomState.theme === 'world' && (
            <div className="space-y-2 border-t border-[#303744] pt-3">
              <label className="text-xs font-medium text-[#98a2b3] flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#5eead4]" /> Quick Teleport / Districts
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {WORLD_TELEPORT_SPOTS.map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => teleportToSpotRef.current?.(spot)}
                    className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-left text-[11px] bg-[#1e222a] hover:bg-[#2a3142] border border-[#303744] hover:border-[#5b7cfa] text-[#eef1f6] transition-colors cursor-pointer"
                  >
                    <span className="shrink-0">{spot.icon}</span>
                    <span className="truncate">{spot.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#98a2b3]">Proximity Voice Radius</span>
              <span className="font-mono tabular-nums text-[#eef1f6]">{roomState.spatialRadius}m</span>
            </div>
            <input
              type="range"
              min={4}
              max={32}
              step={1}
              value={roomState.spatialRadius}
              onChange={(e) => onUpdateRoom({ spatialRadius: Number(e.target.value) })}
              className="w-full accent-[#5b7cfa] cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between text-xs border-t border-[#303744] pt-3">
            <span className="text-[#c2cad6]">Ambient Room Breeze</span>
            <button
              type="button"
              onClick={() => onUpdateRoom({ ambientAudio: !roomState.ambientAudio })}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                roomState.ambientAudio
                  ? 'bg-[#2fb880]/20 text-[#66e0ab] border border-[#2fb880]/40'
                  : 'bg-[#252a34] text-[#98a2b3] border border-[#303744]'
              }`}
            >
              {roomState.ambientAudio ? 'On' : 'Off'}
            </button>
          </div>

          <div className="space-y-2 border-t border-[#303744] pt-3">
            <label className="text-xs font-medium text-[#98a2b3]">Place Furniture / Props</label>
            <div className="flex items-center gap-2">
              <select
                value={selectedPropType}
                onChange={(e) => {
                  const type = e.target.value as PropType;
                  setSelectedPropType(type);
                  const found = PROP_CATALOG.find((p) => p.type === type);
                  if (found) setSelectedPropColor(found.defaultColor);
                }}
                className="flex-1 bg-[#14161a] border border-[#303744] rounded-lg px-2 py-1.5 text-xs text-[#eef1f6]"
              >
                {PROP_CATALOG.map((p) => (
                  <option key={p.type} value={p.type}>
                    {p.label}
                  </option>
                ))}
              </select>
              <input
                type="color"
                value={selectedPropColor}
                onChange={(e) => setSelectedPropColor(e.target.value)}
                aria-label="Prop color"
                className="w-8 h-8 rounded bg-transparent border border-[#303744] cursor-pointer"
              />
              <button
                type="button"
                onClick={handleAddProp}
                className="px-2.5 py-1.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 pt-1">
              {roomState.props.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-2 py-1 rounded-md bg-[#1e222a] text-xs"
                >
                  <span className="capitalize text-[#c2cad6] truncate">{p.type}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRotateProp(p.id)}
                      title="Rotate 45°"
                      className="p-1 text-[#98a2b3] hover:text-white cursor-pointer"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveProp(p.id)}
                      title="Remove prop"
                      className="p-1 text-[#98a2b3] hover:text-[#f07148] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Emote Picker Popover */}
      {showEmotes && hudOpen && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex flex-wrap items-center justify-center gap-1.5 p-2 rounded-xl bg-[#191c22]/95 border border-[#303744] shadow-2xl max-w-[92vw]">
          {EMOTES.map((em) => (
            <button
              key={em.id}
              type="button"
              onClick={() => {
                if (em.id === 'propose') {
                  localEmoteRef.current = { emote: 'propose', localStart: performance.now() / 1000 };
                  setActiveLocalEmote('propose');
                  onPropose();
                } else {
                  triggerEmote(em.id);
                }
                setShowEmotes(false);
              }}
              className={`flex flex-col items-center px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                activeLocalEmote === em.id
                  ? 'bg-[#5b7cfa]/30 border border-[#5b7cfa]/60'
                  : 'hover:bg-[#2a3140] border border-transparent'
              }`}
            >
              <span className="text-lg">{em.glyph}</span>
              <span className="text-[10px] text-[#b4bccb] mt-0.5">{em.label}</span>
            </button>
          ))}
          {activeLocalEmote && (
            <button
              type="button"
              onClick={() => {
                triggerEmote(null);
                setShowEmotes(false);
              }}
              className="flex flex-col items-center px-3 py-2 rounded-lg bg-[#f07148]/15 hover:bg-[#f07148]/25 border border-[#f07148]/40 text-[#f29577] cursor-pointer"
            >
              <Square className="w-4 h-4 my-1" />
              <span className="text-[10px]">Stop</span>
            </button>
          )}
        </div>
      )}

      {/* Collapsible Bottom Control Dock (hidden while World Studio owns the full workspace) */}
      {!studioOpen && (
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1.5 max-w-[94vw]">
        <button
          type="button"
          onClick={() => setHudOpen((v) => !v)}
          className="px-3 py-1 rounded-t-lg bg-[#191c22]/90 border border-b-0 border-[#303744] text-[11px] font-medium text-[#b4bccb] hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {hudOpen ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" /> Hide Controls
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" /> Show Controls
            </>
          )}
        </button>

        {hudOpen && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#191c22]/95 border border-[#303744] shadow-2xl">
            {!micActive ? (
              <button
                type="button"
                onClick={onEnableMic}
                className="px-3 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" /> Enable Mic
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`p-2 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer ${
                  muted
                    ? 'bg-[#f07148]/20 border-[#f07148]/40 text-[#f29577]'
                    : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
                }`}
              >
                {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={onToggleDeafen}
              title={deafened ? 'Undeafen audio' : 'Deafen audio'}
              className={`p-2 rounded-lg border text-xs cursor-pointer ${
                deafened
                  ? 'bg-[#f07148]/20 border-[#f07148]/40 text-[#f29577]'
                  : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
              }`}
            >
              {deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleSpatial}
              title="Toggle 3D spatial audio"
              className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                spatialEnabled
                  ? 'bg-[#2fb880]/15 border-[#2fb880]/40 text-[#66e0ab]'
                  : 'bg-[#252a34] border-[#303744] text-[#98a2b3]'
              }`}
            >
              {spatialEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              Spatial
            </button>

            <button
              type="button"
              onClick={onTestSpatialPing}
              title="Play a 3D spatial ping from your right to test stereo positioning"
              className="p-2 rounded-lg bg-[#252a34] border border-[#303744] text-[#c2cad6] hover:text-white cursor-pointer"
            >
              <Radio className="w-4 h-4" />
            </button>

            <div className="h-5 w-px bg-[#303744]" />

            <form onSubmit={handleSendProximity} className="flex items-center gap-1.5">
              <input
                value={bubbleInput}
                onChange={(e) => setBubbleInput(e.target.value)}
                placeholder="Say nearby..."
                maxLength={140}
                className="w-44 md:w-56 bg-[#14161a] border border-[#303744] rounded-lg px-2.5 py-1.5 text-xs text-[#eef1f6] placeholder-[#6f7889] focus:outline-none focus:border-[#5b7cfa]"
              />
              <button
                type="submit"
                aria-label="Send proximity message"
                className="p-2 rounded-lg bg-[#252a34] border border-[#303744] text-[#eef1f6] hover:bg-[#5b7cfa] hover:border-[#5b7cfa] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowEmotes((v) => !v)}
              className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                showEmotes
                  ? 'bg-[#5b7cfa] border-[#5b7cfa] text-white'
                  : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
              }`}
            >
              <Smile className="w-3.5 h-3.5" /> Emote
            </button>

            <div className="relative flex items-center">
              <button
                type="button"
                onClick={() => triggerEmote(isPlayingGuitar ? null : 'guitar')}
                title="Play acoustic campfire guitar song"
                className={`px-2.5 py-2 rounded-l-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  isPlayingGuitar
                    ? 'bg-[#e8b84b]/25 border-[#e8b84b]/60 text-[#f7df8b]'
                    : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
                }`}
              >
                <Guitar className="w-3.5 h-3.5" /> {isPlayingGuitar ? 'Stop' : 'Guitar'}
              </button>
              <button
                type="button"
                onClick={() => setShowGuitarMenu((v) => !v)}
                title="Choose guitar song (built-in or upload your own MP3)"
                className={`px-1.5 py-2 rounded-r-lg border border-l-0 text-xs cursor-pointer ${
                  showGuitarMenu || customGuitarLabel
                    ? 'bg-[#2d3344] border-[#5b7cfa]/60 text-[#c9d6ff]'
                    : 'bg-[#252a34] border-[#303744] text-[#98a2b3] hover:text-white hover:bg-[#2d333f]'
                }`}
              >
                <Music className="w-3.5 h-3.5" />
              </button>

              {showGuitarMenu && (
                <div className="absolute bottom-11 right-0 z-40 w-72 rounded-xl bg-[#191c22] border border-[#303744] shadow-2xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#eef1f6]">Campfire Guitar Track</span>
                    <button
                      type="button"
                      onClick={() => setShowGuitarMenu(false)}
                      className="text-[#98a2b3] hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-[11px] text-[#98a2b3] leading-relaxed">
                    Playing:{' '}
                    <span className="text-[#e8b84b] font-medium">
                      {customGuitarLabel ?? 'Built-in Acoustic Tribute (E minor)'}
                    </span>
                  </div>
                  <input
                    ref={guitarFileInputRef}
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (customGuitarBlobRef.current) {
                        URL.revokeObjectURL(customGuitarBlobRef.current);
                      }
                      const url = URL.createObjectURL(file);
                      customGuitarBlobRef.current = url;
                      guitarSynthRef.current?.setCustomAudio(url);
                      setCustomGuitarLabel(file.name);
                      setShowGuitarMenu(false);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => guitarFileInputRef.current?.click()}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload Your MP3 / WAV / OGG
                  </button>
                  <div className="flex gap-1.5">
                    <input
                      value={customGuitarUrlInput}
                      onChange={(e) => setCustomGuitarUrlInput(e.target.value)}
                      placeholder="Or paste direct .mp3 URL"
                      className="flex-1 min-w-0 bg-[#14161a] border border-[#303744] rounded-lg px-2 py-1 text-[11px] text-[#eef1f6] placeholder-[#687182]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const url = customGuitarUrlInput.trim();
                        if (!url || !/^https?:\/\//i.test(url)) return;
                        try {
                          localStorage.setItem('mingle_guitar_track_url', url);
                        } catch {
                          // Ignore
                        }
                        guitarSynthRef.current?.setCustomAudio(url);
                        setCustomGuitarLabel('Custom audio URL');
                        setShowGuitarMenu(false);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#252a34] hover:bg-[#303744] text-[11px] font-medium text-[#eef1f6] cursor-pointer"
                    >
                      Use
                    </button>
                  </div>
                  {customGuitarLabel && (
                    <button
                      type="button"
                      onClick={() => {
                        if (customGuitarBlobRef.current) {
                          URL.revokeObjectURL(customGuitarBlobRef.current);
                          customGuitarBlobRef.current = null;
                        }
                        try {
                          localStorage.removeItem('mingle_guitar_track_url');
                        } catch {
                          // Ignore
                        }
                        setCustomGuitarUrlInput('');
                        setCustomGuitarLabel(null);
                        guitarSynthRef.current?.setCustomAudio(null);
                      }}
                      className="w-full py-1 rounded-lg bg-[#252a34] hover:bg-[#303744] text-[11px] text-[#b4bccb] hover:text-white cursor-pointer"
                    >
                      Switch back to Built-in Acoustic
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenGame('chess')}
              title="Open Game Salon (Chess, Table Tennis, Tic-Tac-Toe)"
              className="px-2.5 py-2 rounded-lg border border-[#303744] bg-[#252a34] hover:bg-[#2d333f] text-xs font-medium text-[#eef1f6] flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" /> Games
            </button>

            <button
              type="button"
              onClick={() => setFirstPerson((v) => !v)}
              title="Toggle First-Person View (V)"
              className={`p-2 rounded-lg border text-xs cursor-pointer ${
                firstPerson
                  ? 'bg-[#5b7cfa] border-[#5b7cfa] text-white'
                  : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
              }`}
            >
              {firstPerson ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>

            {roomState.theme === 'world' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowTravelMenu((v) => !v)}
                  className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    showTravelMenu
                      ? 'bg-[#2fb880]/20 border-[#2fb880]/50 text-[#66e0ab]'
                      : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" /> Travel
                </button>
                {showTravelMenu && (
                  <div className="absolute bottom-11 right-0 z-40 w-56 rounded-xl bg-[#191c22] border border-[#303744] shadow-2xl p-2 space-y-1">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#98a2b3]">
                      Fast Travel
                    </div>
                    {WORLD_TELEPORT_SPOTS.map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => {
                          teleportToSpotRef.current?.(spot);
                          setShowTravelMenu(false);
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#2a3142] text-left cursor-pointer"
                      >
                        <span className="text-sm shrink-0">{spot.icon}</span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#eef1f6] truncate">{spot.label}</div>
                          <div className="text-[10px] text-[#8d96a8] truncate">{spot.hint}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isDjhac && (
              <button
                type="button"
                onClick={() => {
                  setStudioOpen((v) => {
                    const next = !v;
                    if (next && studioBundle.scripts.length === 0) {
                      const starter: StudioScriptFile = {
                        id: `scr_${Date.now().toString(36)}`,
                        name: 'main.mflow',
                        code: DEFAULT_MFLOW_SCRIPT,
                        updatedAt: Date.now(),
                      };
                      setStudioBundle((prev) => ({
                        ...prev,
                        scripts: prev.scripts.length === 0 ? [starter] : prev.scripts,
                      }));
                    }
                    return next;
                  });
                }}
                title="World Studio (djhac exclusive)"
                className={`px-2.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  studioOpen
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                    : 'bg-[#252a34] border-amber-500/30 text-amber-300 hover:bg-amber-500/15'
                }`}
              >
                <Zap className="w-3.5 h-3.5" /> World Studio
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowCustomizer((v) => !v)}
              className={`px-2.5 py-2 rounded-lg border text-xs font-medium flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                showCustomizer
                  ? 'bg-[#e8b84b]/20 border-[#e8b84b]/50 text-[#f5d061]'
                  : 'bg-[#252a34] border-[#303744] text-[#eef1f6] hover:bg-[#2d333f]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" /> Room
            </button>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
