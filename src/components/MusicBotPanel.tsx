import { useEffect, useState } from 'react';
import {
  ListMusic,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { MUSIC_TRACKS } from '../catalog.ts';
import type { MusicState, MusicTrack } from '../types.ts';

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem.toString().padStart(2, '0')}`;
}

export function MusicBotPanel({
  musicState,
  channelId,
  onAction,
  compact = false,
  onClose,
}: {
  musicState: MusicState | null;
  channelId: string;
  onAction: (action: string, data?: Record<string, unknown>) => void;
  compact?: boolean;
  onClose?: () => void;
}) {
  const [showLibrary, setShowLibrary] = useState(!compact);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!musicState?.isPlaying || musicState.isPaused) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, [musicState?.isPlaying, musicState?.isPaused]);

  const track = musicState?.currentTrack ?? null;
  const isPlaying = Boolean(musicState?.isPlaying && !musicState?.isPaused && track);
  const isPaused = Boolean(musicState?.isPaused && track);
  const volume = musicState?.volume ?? 0.5;
  const loopMode = musicState?.loopMode ?? 'off';
  const queue = musicState?.queue ?? [];

  const elapsedSec = (() => {
    if (!track) return 0;
    if (isPaused) return musicState?.pausedAtSec ?? 0;
    if (musicState?.startedAt) return Math.min(track.durationSec, Math.max(0, (nowMs - musicState.startedAt) / 1000));
    return 0;
  })();

  const pct = track && track.durationSec > 0 ? Math.min(100, (elapsedSec / track.durationSec) * 100) : 0;

  const playOrQueue = (t: MusicTrack, forcePlay = false) => {
    onAction(forcePlay ? 'play_now' : 'play', { channelId, track: t });
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const u = urlInput.trim();
    if (!u || !/^https?:\/\//i.test(u)) return;
    const customTrack: MusicTrack = {
      id: `url-${Date.now().toString(36)}`,
      title: titleInput.trim() || u.split('/').pop()?.split('?')[0]?.slice(0, 32) || 'Custom Audio',
      artist: 'Direct Stream',
      durationSec: 240,
      genre: 'Custom URL',
      kind: 'url',
      url: u,
    };
    playOrQueue(customTrack, false);
    setUrlInput('');
    setTitleInput('');
  };

  const nextLoop = () => {
    const order: ('off' | 'track' | 'queue')[] = ['off', 'track', 'queue'];
    const idx = order.indexOf(loopMode);
    onAction('loop', { channelId, mode: order[(idx + 1) % order.length] });
  };

  return (
    <div
      className={`rounded-xl bg-[#181b22]/96 border border-[#2d3545] shadow-2xl overflow-hidden flex flex-col ${
        compact ? 'w-80 max-h-[70vh]' : 'w-full max-w-xl'
      }`}
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#1d212b] border-b border-[#2a3140] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isPlaying ? 'bg-[#2fb880]' : 'bg-[#7c5cfa]'}`}>
            <Music className="w-3.5 h-3.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-semibold text-[#eef1f6] truncate">Mingle Music</span>
              <span className="px-1 py-0.2 rounded bg-[#5b7cfa] text-[9px] font-bold text-white">BOT</span>
            </div>
            <div className="text-[10px] text-[#8d96a8] truncate">
              {isPlaying ? 'Synced to voice & room' : isPaused ? 'Paused' : 'Ready — pick a song'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowLibrary((v) => !v)}
            title="Toggle tracks & queue"
            className={`p-1.5 rounded-md cursor-pointer ${
              showLibrary ? 'bg-[#5b7cfa]/25 text-[#a8c4ff]' : 'text-[#98a2b3] hover:text-white hover:bg-[#2a3140]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-[#98a2b3] hover:text-white hover:bg-[#2a3140] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Now Playing */}
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#eef1f6] truncate">
              {track ? track.title : 'Nothing playing'}
            </div>
            <div className="text-[11px] text-[#8d96a8] truncate">
              {track ? `${track.artist} · ${track.genre}` : 'Use /play <song> or select below'}
            </div>
          </div>
          {isPlaying && (
            <div className="flex items-end gap-0.5 h-4 shrink-0" aria-hidden>
              <span className="w-1 bg-[#4cd997] rounded-full h-3 animate-pulse" />
              <span className="w-1 bg-[#66e0ab] rounded-full h-4 animate-bounce" />
              <span className="w-1 bg-[#4cd997] rounded-full h-2 animate-pulse" />
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="w-full h-1.5 rounded-full bg-[#252b38] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#5b7cfa] to-[#4cd997] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#7f8899]">
            <span>{formatSec(elapsedSec)}</span>
            <span>{track ? formatSec(track.durationSec) : '0:00'}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (isPlaying) onAction('pause', { channelId });
                else if (isPaused) onAction('resume', { channelId });
                else onAction('play_now', { channelId, track: MUSIC_TRACKS[0] });
              }}
              className="w-9 h-9 rounded-full bg-[#5b7cfa] hover:bg-[#4969ea] text-white flex items-center justify-center cursor-pointer"
              title={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={() => onAction('skip', { channelId })}
              className="p-2 rounded-lg bg-[#252a34] hover:bg-[#2f3644] text-[#d5dce8] cursor-pointer"
              title="Skip track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onAction('stop', { channelId })}
              className="p-2 rounded-lg bg-[#252a34] hover:bg-[#3a2828] text-[#f29577] cursor-pointer"
              title="Stop & clear"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={nextLoop}
              className={`p-2 rounded-lg border text-xs cursor-pointer ${
                loopMode !== 'off'
                  ? 'bg-[#5b7cfa]/20 border-[#5b7cfa]/60 text-[#a8c4ff]'
                  : 'bg-[#252a34] border-transparent text-[#9aa4b5] hover:text-white'
              }`}
              title={`Loop: ${loopMode}`}
            >
              {loopMode === 'track' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onAction('shuffle', { channelId })}
              className="p-2 rounded-lg bg-[#252a34] hover:bg-[#2f3644] text-[#9aa4b5] hover:text-white cursor-pointer"
              title="Shuffle queue"
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 min-w-[92px]">
            <button
              type="button"
              onClick={() => onAction('volume', { channelId, volume: volume > 0 ? 0 : 0.5 })}
              className="text-[#98a2b3] hover:text-white cursor-pointer"
              title="Mute / Unmute Music Bot"
            >
              {volume <= 0.01 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => onAction('volume', { channelId, volume: Number(e.target.value) / 100 })}
              className="w-16 accent-[#4cd997] cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Expandable Library & Queue */}
      {showLibrary && (
        <div className="border-t border-[#262d3b] px-3.5 py-3 space-y-3 overflow-y-auto max-h-64">
          {/* Custom URL stream */}
          <form onSubmit={handleAddUrl} className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
              Play Direct Audio URL (.mp3 / .ogg / .wav)
            </div>
            <div className="flex gap-1.5">
              <input
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/song.mp3"
                className="flex-1 min-w-0 bg-[#14161a] border border-[#2d3545] rounded-lg px-2 py-1 text-[11px] text-[#eef1f6] placeholder-[#687285]"
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg bg-[#2fb880]/20 hover:bg-[#2fb880]/30 border border-[#2fb880]/40 text-[#66e0ab] text-[11px] font-medium cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </form>

          {/* Queue */}
          {queue.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#e8b84b]">
                Up Next ({queue.length})
              </div>
              {queue.map((q, i) => (
                <div
                  key={`${q.id}-${i}`}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-[#1f2430] text-[11px]"
                >
                  <span className="truncate text-[#dce2ec]">
                    {i + 1}. {q.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onAction('remove_queue', { channelId, index: i })}
                    className="text-[#8d96a8] hover:text-[#f07148] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Built-in Playlist */}
          <div className="space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
              Built-in Radio (Works Everywhere)
            </div>
            <div className="grid grid-cols-1 gap-1">
              {MUSIC_TRACKS.map((t) => {
                const active = track?.id === t.id && isPlaying;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs border ${
                      active
                        ? 'bg-[#253042] border-[#5b7cfa]/60 text-white'
                        : 'bg-[#1d212b] border-transparent text-[#c8d0df] hover:bg-[#252a36]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => playOrQueue(t, true)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <Play className={`w-3 h-3 shrink-0 ${active ? 'text-[#4cd997]' : 'text-[#8d96a8]'}`} />
                      <span className="truncate font-medium">{t.title}</span>
                      <span className="text-[10px] text-[#7f8899] shrink-0">{t.genre}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => playOrQueue(t, false)}
                      title="Add to queue"
                      className="p-1 text-[#8d96a8] hover:text-[#66e0ab] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
