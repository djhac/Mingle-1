import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clapperboard,
  Film,
  HeadphoneOff,
  Headphones,
  Link2,
  Loader2,
  Maximize,
  Mic,
  MicOff,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Channel, CinemaLibraryItem, CinemaState, RoomPresence, UserProfile } from '../types.ts';

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function CinemaRoom({
  channel,
  me,
  users,
  presenceList,
  cinemaState,
  clockOffsetMs,
  authToken,
  joinedVoice,
  micActive,
  muted,
  deafened,
  onJoinVoice,
  onEnableMic,
  onToggleMute,
  onToggleDeafen,
  onSetVoiceVolume,
  onCinemaControl,
  onRequestSync,
  onCinemaStateUpdate,
}: {
  channel: Channel;
  me: UserProfile;
  users: UserProfile[];
  presenceList: RoomPresence[];
  cinemaState: CinemaState | null;
  clockOffsetMs: number;
  authToken: string | null;
  joinedVoice: boolean;
  micActive: boolean;
  muted: boolean;
  deafened: boolean;
  onJoinVoice: () => void;
  onEnableMic: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onSetVoiceVolume: (vol: number) => void;
  onCinemaControl: (payload: {
    action: 'play' | 'pause' | 'seek' | 'heartbeat' | 'duration';
    currentTime?: number;
    isPlaying?: boolean;
    duration?: number;
  }) => void;
  onRequestSync: () => void;
  onCinemaStateUpdate: (st: CinemaState, serverNow?: number) => void;
}) {
  // Strictly enforced on both backend AND frontend: only @djhac can upload, switch, or control playback
  const isHost = me.username.toLowerCase() === 'djhac';

  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hideControlsTimer = useRef<number | null>(null);
  const isSeekingRef = useRef(false);
  const lastSeqRef = useRef<number>(0);

  const [displayTime, setDisplayTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [movieVolume, setMovieVolume] = useState(0.85);
  const [movieMuted, setMovieMuted] = useState(false);
  // Balance slider: 0 = mostly movie, 50 = balanced, 100 = mostly voice
  const [audioBalance, setAudioBalance] = useState(50);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [needsUserInteract, setNeedsUserInteract] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [syncDriftLabel, setSyncDriftLabel] = useState<'synced' | 'syncing'>('synced');
  const [isBuffering, setIsBuffering] = useState(false);

  // Admin-only media management state
  const [showSourceDrawer, setShowSourceDrawer] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [urlSubmitting, setUrlSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadLoadedText, setUploadLoadedText] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [libraryItems, setLibraryItems] = useState<CinemaLibraryItem[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(false);

  const activeSrc = cinemaState?.src ?? null;
  const activePlaying = Boolean(cinemaState?.isPlaying && activeSrc);

  const authHeaders = useCallback(
    (extra?: Record<string, string>) => {
      const h: Record<string, string> = { 'X-Requested-With': 'Mingle', ...(extra ?? {}) };
      if (authToken && authToken !== '__cookie__') {
        h.Authorization = `Bearer ${authToken}`;
      }
      return h;
    },
    [authToken]
  );

  const loadLibrary = useCallback(async () => {
    if (!isHost) return;
    setLibraryLoading(true);
    try {
      const res = await fetch(`/api/cinema/${encodeURIComponent(channel.id)}/library`, {
        credentials: 'include',
        headers: authHeaders(),
      });
      if (res.ok) {
        const data = (await res.json()) as { items?: CinemaLibraryItem[] };
        setLibraryItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch {
      // ignore
    } finally {
      setLibraryLoading(false);
    }
  }, [isHost, channel.id, authHeaders]);

  // Request authoritative state when entering/switching cinema room
  useEffect(() => {
    onRequestSync();
    setPlaybackError(null);
    setAutoplayBlocked(false);
    setNeedsUserInteract(false);
    setShowSourceDrawer(false);
    if (isHost) void loadLibrary();
  }, [channel.id, onRequestSync, isHost, loadLibrary]);

  // Compute effective movie & voice volumes from movieVolume + balance slider
  const effectiveMovieVolume = useMemo(() => {
    if (movieMuted) return 0;
    const movieFactor = audioBalance <= 50 ? 1 : Math.max(0.15, 1 - ((audioBalance - 50) / 50) * 0.85);
    return Math.min(1, movieVolume * movieFactor);
  }, [movieVolume, movieMuted, audioBalance]);

  const effectiveVoiceVolume = useMemo(() => {
    const voiceFactor = audioBalance >= 50 ? 1.25 : Math.max(0.15, (audioBalance / 50) * 1.0);
    return Math.min(1.5, voiceFactor);
  }, [audioBalance]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) {
      v.volume = effectiveMovieVolume;
      v.muted = movieMuted;
    }
  }, [effectiveMovieVolume, movieMuted, activeSrc]);

  useEffect(() => {
    onSetVoiceVolume(effectiveVoiceVolume);
  }, [effectiveVoiceVolume, onSetVoiceVolume]);

  const getExpectedTime = useCallback((): number => {
    if (!cinemaState) return 0;
    if (!cinemaState.isPlaying) return cinemaState.currentTime || 0;
    const serverNowEstimate = Date.now() + clockOffsetMs;
    const elapsedSec = Math.max(0, (serverNowEstimate - cinemaState.updatedAt) / 1000);
    const rate = cinemaState.playbackRate || 1;
    const raw = (cinemaState.currentTime || 0) + elapsedSec * rate;
    if (cinemaState.duration && cinemaState.duration > 0) {
      return Math.min(raw, cinemaState.duration);
    }
    return raw;
  }, [cinemaState, clockOffsetMs]);

  const applySync = useCallback(
    async (forcePlayAttempt = false) => {
      const video = videoRef.current;
      if (!video || !cinemaState?.src) return;
      if (isSeekingRef.current) return;

      const expected = getExpectedTime();
      const diff = Math.abs(video.currentTime - expected);

      if (video.readyState >= 1 && diff > 0.5) {
        setSyncDriftLabel('syncing');
        try {
          video.currentTime = expected;
          setDisplayTime(expected);
        } catch {
          // ignore if video metadata not seekable yet
        }
        window.setTimeout(() => setSyncDriftLabel('synced'), 450);
      }

      if (cinemaState.isPlaying) {
        if (video.paused || forcePlayAttempt) {
          try {
            await video.play();
            setAutoplayBlocked(false);
            setNeedsUserInteract(false);
          } catch {
            // Browser blocked autoplay with audio — show clear "Click to join & unmute" prompt
            setAutoplayBlocked(true);
            setNeedsUserInteract(true);
          }
        }
      } else {
        if (!video.paused) {
          video.pause();
        }
        setAutoplayBlocked(false);
      }
    },
    [cinemaState, getExpectedTime]
  );

  // Sync whenever authoritative cinemaState updates from server
  useEffect(() => {
    if (!cinemaState) return;
    if (cinemaState.seq !== lastSeqRef.current) {
      lastSeqRef.current = cinemaState.seq;
    }
    if (cinemaState.duration && cinemaState.duration > 0) {
      setDuration(cinemaState.duration);
    }
    setDisplayTime(getExpectedTime());
    void applySync(false);
  }, [cinemaState, applySync, getExpectedTime]);

  // Continuous drift correction loop (every 1.0s) so clients stay within 0.5s sync
  useEffect(() => {
    if (!activeSrc) return;
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || isSeekingRef.current) return;
      setDisplayTime(video.currentTime);
      if (video.duration && Number.isFinite(video.duration)) {
        setDuration(video.duration);
      }
      if (cinemaState?.isPlaying) {
        void applySync(false);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [activeSrc, cinemaState?.isPlaying, applySync]);

  // Resync immediately when returning to the tab
  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) {
        onRequestSync();
        void applySync(false);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [applySync, onRequestSync]);

  // Host periodic heartbeat so late joiners and mobile browsers stay tightly locked
  useEffect(() => {
    if (!isHost || !activeSrc || !activePlaying) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || isSeekingRef.current) return;
      onCinemaControl({
        action: 'heartbeat',
        currentTime: v.currentTime,
        isPlaying: !v.paused,
        duration: Number.isFinite(v.duration) ? v.duration : undefined,
      });
    }, 8000);
    return () => clearInterval(id);
  }, [isHost, activeSrc, activePlaying, onCinemaControl]);

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Auto-hide controls after inactivity during playback
  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimer.current) {
      clearTimeout(hideControlsTimer.current);
    }
    if (activePlaying && !showSourceDrawer) {
      hideControlsTimer.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 3200);
    }
  }, [activePlaying, showSourceDrawer]);

  useEffect(() => {
    if (!activePlaying || showSourceDrawer) {
      setControlsVisible(true);
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    } else {
      revealControls();
    }
    return () => {
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    };
  }, [activePlaying, showSourceDrawer, revealControls]);

  const handleJoinAndUnmute = async () => {
    setMovieMuted(false);
    setAutoplayBlocked(false);
    setNeedsUserInteract(false);
    if (!joinedVoice) onJoinVoice();
    const v = videoRef.current;
    if (!v || !cinemaState?.src) return;
    v.muted = false;
    v.volume = Math.max(0.2, effectiveMovieVolume || 0.85);
    const expected = getExpectedTime();
    try {
      v.currentTime = expected;
    } catch {
      // ignore
    }
    if (cinemaState.isPlaying) {
      try {
        await v.play();
      } catch {
        setPlaybackError('Playback could not start. Check that the video format is H.264/AAC MP4.');
      }
    }
  };

  // Host-only playback handlers
  const handleTogglePlay = () => {
    if (!isHost || !activeSrc) return;
    const v = videoRef.current;
    const curTime = v ? v.currentTime : getExpectedTime();
    const dur = v && Number.isFinite(v.duration) ? v.duration : undefined;
    if (cinemaState?.isPlaying) {
      onCinemaControl({ action: 'pause', currentTime: curTime, duration: dur });
    } else {
      onCinemaControl({ action: 'play', currentTime: curTime, duration: dur });
    }
  };

  const handleSeekCommit = (targetSec: number) => {
    if (!isHost || !activeSrc) return;
    const v = videoRef.current;
    const dur = v && Number.isFinite(v.duration) ? v.duration : duration;
    const clamped = Math.max(0, Math.min(targetSec, dur || targetSec));
    if (v) {
      try {
        v.currentTime = clamped;
      } catch {
        // ignore
      }
    }
    setDisplayTime(clamped);
    onCinemaControl({ action: 'seek', currentTime: clamped, duration: dur || undefined });
  };

  const handleSkip = (deltaSec: number) => {
    if (!isHost || !activeSrc) return;
    const cur = videoRef.current?.currentTime ?? displayTime;
    handleSeekCommit(cur + deltaSec);
  };

  // Host-only keyboard shortcuts (Space play/pause, Left/Right 10s skip)
  useEffect(() => {
    if (!isHost || !activeSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSkip(10);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSkip(-10);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleToggleFullscreen = async () => {
    const el = containerRef.current;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    } else if (el?.requestFullscreen) {
      try {
        await el.requestFullscreen();
      } catch {
        v?.webkitEnterFullscreen?.();
      }
    } else if (v?.webkitEnterFullscreen) {
      v.webkitEnterFullscreen();
    }
  };

  // Admin-only direct file upload with live streaming progress
  const handleUploadFile = (file: File) => {
    if (!isHost || !authToken) return;
    setUploadError(null);
    const okExt = /\.(mp4|m4v|webm|mov|ogg|ogv)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !okExt) {
      setUploadError('Please choose a standard video file (MP4, WebM, MOV, or OGG).');
      return;
    }
    if (file.size > 2 * 1024 * 1024 * 1024) {
      setUploadError('File exceeds the 2 GB limit.');
      return;
    }

    setUploadProgress(0);
    setUploadLoadedText(`0 / ${formatBytes(file.size)}`);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/cinema/${encodeURIComponent(channel.id)}/upload`, true);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'Mingle');
    if (authToken && authToken !== '__cookie__') {
      xhr.setRequestHeader('Authorization', `Bearer ${authToken}`);
    }
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        const pct = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        setUploadProgress(pct);
        setUploadLoadedText(`${formatBytes(evt.loaded)} / ${formatBytes(evt.total)}`);
      }
    };

    xhr.onload = () => {
      setUploadProgress(null);
      setUploadLoadedText('');
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as {
            state?: CinemaState;
            library?: CinemaLibraryItem[];
            serverNow?: number;
          };
          if (data.state) {
            onCinemaStateUpdate(data.state, data.serverNow);
          }
          if (Array.isArray(data.library)) {
            setLibraryItems(data.library);
          }
          setPlaybackError(null);
          setShowSourceDrawer(false);
        } catch {
          setUploadError('Unexpected server response.');
        }
      } else {
        try {
          const errData = JSON.parse(xhr.responseText) as { error?: string };
          setUploadError(errData.error || 'Upload failed.');
        } catch {
          setUploadError(`Upload failed (HTTP ${xhr.status}).`);
        }
      }
    };

    xhr.onerror = () => {
      setUploadProgress(null);
      setUploadLoadedText('');
      setUploadError('Network error while uploading video.');
    };

    xhr.send(file);
  };

  const handleSetUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isHost || !urlInput.trim()) return;
    setUploadError(null);
    setUrlSubmitting(true);
    try {
      const res = await fetch(`/api/cinema/${encodeURIComponent(channel.id)}/url`, {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ url: urlInput.trim(), title: titleInput.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        state?: CinemaState;
        library?: CinemaLibraryItem[];
        serverNow?: number;
        error?: string;
      };
      if (!res.ok) {
        setUploadError(data.error || 'Could not load video URL.');
      } else {
        if (data.state) onCinemaStateUpdate(data.state, data.serverNow);
        if (Array.isArray(data.library)) setLibraryItems(data.library);
        setPlaybackError(null);
        setUrlInput('');
        setTitleInput('');
        setShowSourceDrawer(false);
      }
    } catch {
      setUploadError('Network error while setting video URL.');
    } finally {
      setUrlSubmitting(false);
    }
  };

  const handleSelectLibraryItem = async (itemId: string) => {
    if (!isHost) return;
    setUploadError(null);
    const res = await fetch(
      `/api/cinema/${encodeURIComponent(channel.id)}/library/${encodeURIComponent(itemId)}/select`,
      {
        method: 'POST',
        credentials: 'include',
        headers: authHeaders(),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as { state?: CinemaState; serverNow?: number };
      if (data.state) onCinemaStateUpdate(data.state, data.serverNow);
      setPlaybackError(null);
      setShowSourceDrawer(false);
    }
  };

  const handleDeleteLibraryItem = async (itemId: string) => {
    if (!isHost) return;
    setUploadError(null);
    const res = await fetch(
      `/api/cinema/${encodeURIComponent(channel.id)}/library/${encodeURIComponent(itemId)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: authHeaders(),
      }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        items?: CinemaLibraryItem[];
        state?: CinemaState;
        serverNow?: number;
      };
      if (Array.isArray(data.items)) setLibraryItems(data.items);
      if (data.state) onCinemaStateUpdate(data.state, data.serverNow);
    }
  };

  const handleClearMedia = async () => {
    if (!isHost) return;
    setUploadError(null);
    const res = await fetch(`/api/cinema/${encodeURIComponent(channel.id)}/media`, {
      method: 'DELETE',
      credentials: 'include',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = (await res.json()) as { state?: CinemaState; serverNow?: number };
      if (data.state) onCinemaStateUpdate(data.state, data.serverNow);
      setDisplayTime(0);
      setDuration(0);
      setPlaybackError(null);
    }
  };

  const viewers = useMemo(
    () =>
      presenceList
        .map((p) => users.find((u) => u.id === p.userId))
        .filter((u): u is UserProfile => Boolean(u)),
    [presenceList, users]
  );

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (displayTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onTouchStart={revealControls}
      onDragOver={(e) => {
        if (!isHost) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        if (!isHost) return;
        e.preventDefault();
        setDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleUploadFile(file);
      }}
      className="flex-1 flex flex-col min-h-0 bg-[#0d0f13] relative select-none overflow-hidden"
    >
      {/* Top Cinema Bar */}
      <header
        className={`absolute top-0 left-0 right-0 z-20 px-4 sm:px-6 h-14 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 via-black/45 to-transparent transition-opacity duration-300 ${
          controlsVisible || !activeSrc ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Clapperboard className="w-4 h-4 text-[#e8b84b] shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-display text-sm font-semibold text-white truncate">
                {cinemaState?.title || channel.name}
              </span>
              {activeSrc && (
                <span
                  className={`text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                    syncDriftLabel === 'syncing' ? 'text-[#e8b84b]' : 'text-[#4cd997]'
                  }`}
                >
                  {syncDriftLabel === 'syncing' ? 'Syncing' : 'Synced'}
                </span>
              )}
            </div>
            <div className="text-[11px] text-[#98a2b3] truncate">
              {isHost ? 'You are hosting · Upload & playback unlocked' : 'View-only · Hosted by @djhac'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Viewer count */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/50 border border-white/10 text-[11px] text-[#cbd2de]">
            <Users className="w-3.5 h-3.5 text-[#5b7cfa]" />
            <span className="tabular-nums">{viewers.length}</span>
          </div>

          {/* Admin-only media switcher */}
          {isHost && (
            <>
              <button
                type="button"
                onClick={() => setShowSourceDrawer((v) => !v)}
                className="px-3 py-1.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {activeSrc ? 'Switch Video' : 'Load Video'}
              </button>
              {activeSrc && (
                <button
                  type="button"
                  onClick={() => void handleClearMedia()}
                  title="Remove current video"
                  className="p-1.5 rounded-lg bg-black/55 hover:bg-[#3a2426] border border-white/10 text-[#f29577] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Main Theater Viewport */}
      <div className="flex-1 relative flex items-center justify-center bg-[#090a0d] min-h-0">
        {activeSrc ? (
          <>
            <video
              ref={videoRef}
              key={activeSrc}
              src={activeSrc}
              playsInline
              preload="auto"
              crossOrigin="anonymous"
              onClick={() => {
                if (autoplayBlocked || needsUserInteract) {
                  void handleJoinAndUnmute();
                } else if (isHost) {
                  handleTogglePlay();
                } else {
                  revealControls();
                }
              }}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration) && v.duration > 0) {
                  setDuration(v.duration);
                  if (isHost) {
                    onCinemaControl({
                      action: 'duration',
                      duration: v.duration,
                      currentTime: v.currentTime,
                    });
                  }
                }
                v.volume = effectiveMovieVolume;
                v.muted = movieMuted;
                setPlaybackError(null);
                void applySync(false);
              }}
              onCanPlay={() => {
                setIsBuffering(false);
                void applySync(false);
              }}
              onWaiting={() => setIsBuffering(true)}
              onPlaying={() => {
                setIsBuffering(false);
                setAutoplayBlocked(false);
                setNeedsUserInteract(false);
              }}
              onTimeUpdate={(e) => {
                if (!isSeekingRef.current) {
                  setDisplayTime(e.currentTarget.currentTime);
                }
              }}
              onError={() => {
                setIsBuffering(false);
                setPlaybackError(
                  'Could not play this video stream. Use a standard H.264/AAC MP4 file or a direct CORS-enabled video link.'
                );
              }}
              className="w-full h-full max-h-full object-contain bg-black cursor-pointer"
            />

            {/* Buffering spinner */}
            {isBuffering && !playbackError && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="p-3 rounded-full bg-black/65 border border-white/15">
                  <Loader2 className="w-7 h-7 text-[#5b7cfa] animate-spin" />
                </div>
              </div>
            )}

            {/* Mobile & Autoplay Friendly prompt */}
            {(autoplayBlocked || needsUserInteract) && !playbackError && (
              <button
                type="button"
                onClick={() => void handleJoinAndUnmute()}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/55 backdrop-blur-[2px] cursor-pointer"
              >
                <div className="px-6 py-4 rounded-2xl bg-[#191d26]/95 border border-[#5b7cfa]/60 shadow-2xl flex items-center gap-3">
                  <span className="w-11 h-11 rounded-full bg-[#5b7cfa] flex items-center justify-center text-white">
                    <Volume2 className="w-5 h-5" />
                  </span>
                  <div className="text-left">
                    <div className="font-display text-sm font-semibold text-white">
                      Click to join &amp; unmute
                    </div>
                    <div className="text-xs text-[#98a2b3]">
                      Syncs playback and unlocks audio on this device
                    </div>
                  </div>
                </div>
              </button>
            )}

            {/* Video error notice */}
            {playbackError && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6 bg-black/75">
                <div className="max-w-md rounded-xl bg-[#1a1d24] border border-[#f07148]/50 p-5 text-center space-y-2">
                  <Film className="w-7 h-7 text-[#f07148] mx-auto" />
                  <div className="text-sm font-semibold text-white">Stream Unavailable</div>
                  <p className="text-xs text-[#b4bccb] leading-relaxed">{playbackError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPlaybackError(null);
                      videoRef.current?.load();
                    }}
                    className="mt-2 px-4 py-1.5 rounded-lg bg-[#252a34] hover:bg-[#303744] text-xs font-medium text-white cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Empty Theater Stage */
          <div className="max-w-md px-6 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-[#171b24] border border-[#2a3140] flex items-center justify-center">
              <Clapperboard className="w-8 h-8 text-[#e8b84b]" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-[#eef1f6]">Cinema Room</h2>
              <p className="text-xs text-[#8d96a8] leading-relaxed">
                {isHost
                  ? 'Upload an MP4/WebM from your PC or paste a direct video link to watch in real-time sync with everyone here.'
                  : 'Waiting for @djhac to start the movie. You can join voice chat below while waiting.'}
              </p>
            </div>
            {isHost && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Video
                </button>
                <button
                  type="button"
                  onClick={() => setShowSourceDrawer(true)}
                  className="px-4 py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-[#eef1f6] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" /> Paste Video URL
                </button>
              </div>
            )}
          </div>
        )}

        {/* Admin-only drag & drop highlight */}
        {isHost && dragOver && (
          <div className="absolute inset-4 z-30 rounded-2xl border-2 border-dashed border-[#5b7cfa] bg-[#5b7cfa]/15 flex items-center justify-center pointer-events-none">
            <div className="text-sm font-semibold text-white">Drop video file to stream to everyone</div>
          </div>
        )}

        {/* Admin-only hidden file input */}
        {isHost && (
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/ogg,.mp4,.m4v,.webm,.mov"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) handleUploadFile(f);
            }}
          />
        )}

        {/* Admin-only upload / URL drawer */}
        {isHost && showSourceDrawer && (
          <div className="absolute top-16 right-4 z-30 w-[min(92vw,380px)] rounded-2xl bg-[#191c22]/98 border border-[#303744] shadow-2xl p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-white">Load Movie</h3>
              <button
                type="button"
                onClick={() => setShowSourceDrawer(false)}
                className="text-[#98a2b3] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadProgress !== null}
                className="w-full py-2.5 rounded-xl bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Upload className="w-4 h-4" />
                {uploadProgress !== null ? `Uploading ${uploadProgress}%` : 'Upload from PC (MP4 / WebM)'}
              </button>
              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="h-1.5 rounded-full bg-[#252a34] overflow-hidden">
                    <div
                      className="h-full bg-[#4cd997] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  <div className="text-[11px] font-mono text-[#98a2b3] text-right">
                    {uploadLoadedText}
                  </div>
                </div>
              )}
              <p className="text-[10px] text-[#7f8899]">
                H.264/AAC MP4 works best across desktop, iOS, and Android. Supports seeking via HTTP Range streaming.
              </p>
            </div>

            <form onSubmit={handleSetUrl} className="space-y-2 pt-2 border-t border-[#282f3c]">
              <label className="text-[11px] font-medium text-[#b4bccb]">Or Paste Direct Video URL</label>
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/movie.mp4"
                className="w-full bg-[#12151a] border border-[#303744] rounded-lg px-3 py-2 text-xs text-[#eef1f6] placeholder-[#687182] focus:outline-none focus:border-[#5b7cfa]"
              />
              <input
                value={titleInput}
                onChange={(e) => setTitleInput(e.target.value)}
                placeholder="Movie title (optional)"
                maxLength={90}
                className="w-full bg-[#12151a] border border-[#303744] rounded-lg px-3 py-1.5 text-xs text-[#eef1f6] placeholder-[#687182] focus:outline-none focus:border-[#5b7cfa]"
              />
              <button
                type="submit"
                disabled={urlSubmitting || !urlInput.trim()}
                className="w-full py-2 rounded-lg bg-[#252a34] hover:bg-[#303744] text-[#eef1f6] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Link2 className="w-3.5 h-3.5" />
                {urlSubmitting ? 'Loading…' : 'Play for Everyone'}
              </button>
            </form>

            {/* Saved SQLite Cinema Library (host only) */}
            {(libraryItems.length > 0 || libraryLoading) && (
              <div className="space-y-2 pt-2 border-t border-[#282f3c]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#b4bccb]">Saved Library</span>
                  <span className="text-[10px] text-[#7f8899] tabular-nums">{libraryItems.length}</span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                  {libraryItems.map((item) => {
                    const isActive = activeSrc === item.src;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs ${
                          isActive
                            ? 'bg-[#2b3345] border-[#5b7cfa] text-white'
                            : 'bg-[#12151a] border-[#282f3c] text-[#cbd2de] hover:border-[#3c4558]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void handleSelectLibraryItem(item.id)}
                          className="flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div className="truncate font-medium">{item.title}</div>
                          <div className="text-[10px] text-[#7f8899]">
                            {item.sourceType === 'upload'
                              ? `File${item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''}`
                              : 'Direct URL'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLibraryItem(item.id)}
                          title="Remove from library"
                          className="p-1 text-[#7f8899] hover:text-[#f29577] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {uploadError && <div className="text-xs text-[#f28b6b]">{uploadError}</div>}
          </div>
        )}

        {/* Floating upload progress bar if user started upload from empty state */}
        {isHost && !showSourceDrawer && uploadProgress !== null && (
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 w-80 max-w-[90vw] rounded-xl bg-[#191c22]/95 border border-[#303744] px-4 py-3 space-y-1.5 shadow-2xl">
            <div className="flex items-center justify-between text-xs text-white">
              <span>Uploading movie…</span>
              <span className="font-mono text-[#4cd997]">{uploadProgress}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#252a34] overflow-hidden">
              <div className="h-full bg-[#4cd997] transition-all" style={{ width: `${uploadProgress}%` }} />
            </div>
            <div className="text-[10px] font-mono text-[#8d96a8] text-right">{uploadLoadedText}</div>
          </div>
        )}
      </div>

      {/* Bottom Minimal Controls Bar */}
      <div
        className={`relative z-20 px-4 sm:px-6 pt-3 pb-3.5 bg-gradient-to-t from-black/95 via-black/80 to-transparent transition-opacity duration-300 space-y-2.5 ${
          controlsVisible || !activeSrc ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Synced Progress Bar */}
        {activeSrc && (
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono tabular-nums text-[#cbd2de] w-12 text-right shrink-0">
              {formatClock(displayTime)}
            </span>
            {isHost ? (
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.5}
                value={Math.min(displayTime, duration || 100)}
                onMouseDown={() => {
                  isSeekingRef.current = true;
                }}
                onTouchStart={() => {
                  isSeekingRef.current = true;
                }}
                onChange={(e) => {
                  setDisplayTime(Number(e.target.value));
                }}
                onMouseUp={(e) => {
                  isSeekingRef.current = false;
                  handleSeekCommit(Number((e.target as HTMLInputElement).value));
                }}
                onTouchEnd={(e) => {
                  isSeekingRef.current = false;
                  handleSeekCommit(Number((e.target as HTMLInputElement).value));
                }}
                className="flex-1 h-1.5 accent-[#5b7cfa] cursor-pointer"
                aria-label="Seek video timeline"
              />
            ) : (
              <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#5b7cfa] transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
            <span className="text-[11px] font-mono tabular-nums text-[#8d96a8] w-12 shrink-0">
              {formatClock(duration)}
            </span>
          </div>
        )}

        {/* Action & Audio Balance Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Playback controls (Admin only) or Synced badge (Viewers) */}
          <div className="flex items-center gap-1.5">
            {isHost && activeSrc ? (
              <>
                <button
                  type="button"
                  onClick={() => handleSkip(-10)}
                  title="Back 10s"
                  className="p-2 rounded-lg text-[#cbd2de] hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  title={activePlaying ? 'Pause for everyone' : 'Play for everyone'}
                  className="w-9 h-9 rounded-full bg-[#5b7cfa] hover:bg-[#4969ea] text-white flex items-center justify-center cursor-pointer"
                >
                  {activePlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => handleSkip(10)}
                  title="Forward 10s"
                  className="p-2 rounded-lg text-[#cbd2de] hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 text-xs text-[#98a2b3]">
                {activeSrc && (
                  <span
                    className={`w-2 h-2 rounded-full ${activePlaying ? 'bg-[#4cd997]' : 'bg-[#e8b84b]'}`}
                  />
                )}
                <span>
                  {activeSrc ? (activePlaying ? 'Playing live' : 'Paused by @djhac') : 'Ready'}
                </span>
              </div>
            )}

            {/* Local Movie Volume */}
            <div className="flex items-center gap-1.5 ml-2 pl-2 border-l border-white/10">
              <button
                type="button"
                onClick={() => setMovieMuted((m) => !m)}
                title={movieMuted ? 'Unmute movie' : 'Mute movie'}
                className="p-1.5 rounded-lg text-[#cbd2de] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                {movieMuted || effectiveMovieVolume === 0 ? (
                  <VolumeX className="w-4 h-4 text-[#f29577]" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={movieMuted ? 0 : movieVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMovieVolume(val);
                  if (val > 0 && movieMuted) setMovieMuted(false);
                }}
                className="w-16 sm:w-20 h-1 accent-[#e8b84b] cursor-pointer"
                title="Movie volume"
                aria-label="Movie volume"
              />
            </div>
          </div>

          {/* Right: Voice Balance, Voice Controls & Fullscreen */}
          <div className="flex items-center gap-2">
            {/* Voice ↔ Movie Balance Slider */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 border border-white/10">
              <span className="text-[10px] text-[#e8b84b] font-medium">Movie</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={audioBalance}
                onChange={(e) => setAudioBalance(Number(e.target.value))}
                className="w-16 h-1 accent-[#5b7cfa] cursor-pointer"
                title="Balance between movie audio and voice chat"
                aria-label="Movie and voice balance"
              />
              <span className="text-[10px] text-[#4cd997] font-medium">Voice</span>
            </div>

            {!joinedVoice ? (
              <button
                type="button"
                onClick={onJoinVoice}
                className="px-2.5 py-1.5 rounded-lg bg-[#2fb880]/20 hover:bg-[#2fb880]/30 border border-[#2fb880]/40 text-[#66e0ab] text-xs font-medium cursor-pointer"
              >
                Join Voice
              </button>
            ) : (
              <>
                {!micActive ? (
                  <button
                    type="button"
                    onClick={onEnableMic}
                    className="px-2.5 py-1.5 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium cursor-pointer"
                  >
                    Enable Mic
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    title={muted ? 'Unmute microphone' : 'Mute microphone'}
                    className={`p-2 rounded-lg border cursor-pointer ${
                      muted
                        ? 'bg-[#3a2626] border-[#f07148]/50 text-[#f29577]'
                        : 'bg-white/10 border-white/15 text-[#eef1f6] hover:bg-white/15'
                    }`}
                  >
                    {muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onToggleDeafen}
                  title={deafened ? 'Unmute voice chat' : 'Mute voice chat'}
                  className={`p-2 rounded-lg border cursor-pointer ${
                    deafened
                      ? 'bg-[#3a2626] border-[#f07148]/50 text-[#f29577]'
                      : 'bg-white/10 border-white/15 text-[#eef1f6] hover:bg-white/15'
                  }`}
                >
                  {deafened ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleToggleFullscreen()}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-[#eef1f6] cursor-pointer"
            >
              {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
