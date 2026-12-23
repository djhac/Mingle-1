import { useState } from 'react';
import { Award, Check, Crown, Plus, Trash2, Zap } from 'lucide-react';
import {
  BANNER_GRADIENTS,
  boostLevel,
  EMOJI_ANIMATIONS,
  NAME_COLORS,
  NITRO_BADGES,
  RING_STYLES,
} from '../catalog.ts';
import type { CustomEmoji, EmojiAnimation, RingStyle, Server, UserProfile } from '../types.ts';
import { AnimatedEmoji } from './EmojiText.tsx';

export function NitroLocker({
  me,
  servers,
  customEmojis,
  onUpdateProfile,
  onBoostServer,
  onCreateEmoji,
  onDeleteEmoji,
}: {
  me: UserProfile;
  servers: Server[];
  customEmojis: CustomEmoji[];
  onUpdateProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onBoostServer: (serverId: string) => Promise<void>;
  onCreateEmoji: (payload: {
    code: string;
    label: string;
    glyph: string;
    color: string;
    bgColor: string;
    animation: EmojiAnimation;
  }) => Promise<string | null>;
  onDeleteEmoji: (id: string) => Promise<void>;
}) {
  const [badges, setBadges] = useState<string[]>(me.badges);
  const [ringStyle, setRingStyle] = useState<RingStyle>(me.ringStyle);
  const [bannerGradient, setBannerGradient] = useState<string>(me.bannerGradient);
  const [nameColor, setNameColor] = useState<string>(me.nameColor);
  const [statusText, setStatusText] = useState<string>(me.statusText);
  const [saved, setSaved] = useState(false);

  // Emoji creator state
  const [emCode, setEmCode] = useState('');
  const [emLabel, setEmLabel] = useState('');
  const [emGlyph, setEmGlyph] = useState('🔥');
  const [emColor, setEmColor] = useState('#ffdd6b');
  const [emBg, setEmBg] = useState('#2b2618');
  const [emAnim, setEmAnim] = useState<EmojiAnimation>('bounce');
  const [emError, setEmError] = useState<string | null>(null);

  const toggleBadge = (id: string) => {
    setSaved(false);
    setBadges((prev) => {
      if (prev.includes(id)) return prev.filter((b) => b !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSaveProfile = async () => {
    await onUpdateProfile({ badges, ringStyle, bannerGradient, nameColor, statusText });
    setSaved(true);
  };

  const handleCreateEmoji = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmError(null);
    const err = await onCreateEmoji({
      code: emCode,
      label: emLabel || emCode,
      glyph: emGlyph,
      color: emColor,
      bgColor: emBg,
      animation: emAnim,
    });
    if (err) {
      setEmError(err);
    } else {
      setEmCode('');
      setEmLabel('');
    }
  };

  const activeRingClass = RING_STYLES.find((r) => r.id === ringStyle)?.className ?? 'bg-[#303744]';

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#14161a] p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252a34] pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#eef1f6] flex items-center gap-2.5">
              <Crown className="w-6 h-6 text-[#e8b84b]" />
              Free Nitro Locker
            </h1>
            <p className="text-sm text-[#98a2b3] mt-0.5">
              Every badge, animated ring, server boost, and custom animated emoji is free for all members.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSaveProfile}
            className="px-4 py-2 rounded-lg bg-[#e8b84b] hover:bg-[#d8a738] text-[#14161a] text-sm font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {saved ? <Check className="w-4 h-4" /> : null}
            {saved ? 'Profile Saved' : 'Apply Perks'}
          </button>
        </div>

        {/* Profile Card Preview + Badges */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-xl overflow-hidden bg-[#1a1d24] border border-[#2d3442]">
            <div className="h-24 w-full" style={{ background: bannerGradient }} />
            <div className="px-5 pb-5">
              <div className="-mt-10 mb-3 flex items-end justify-between">
                <div className={`w-20 h-20 rounded-full p-[3px] ${activeRingClass}`}>
                  <div
                    className="w-full h-full rounded-full flex items-center justify-center font-display text-2xl font-bold text-white border-4 border-[#1a1d24]"
                    style={{ backgroundColor: me.avatar.shirtColor }}
                  >
                    {me.displayName.slice(0, 1).toUpperCase()}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pb-1">
                  {badges.map((bid) => {
                    const def = NITRO_BADGES.find((b) => b.id === bid);
                    return def ? (
                      <span
                        key={bid}
                        title={def.label}
                        style={{ color: def.color }}
                        className="text-base leading-none"
                      >
                        {def.glyph}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
              <div className="font-display text-lg font-semibold" style={{ color: nameColor }}>
                {me.displayName}
              </div>
              <div className="text-xs text-[#8d96a8]">@{me.username} · Free Nitro Active</div>
              <input
                value={statusText}
                onChange={(e) => {
                  setStatusText(e.target.value);
                  setSaved(false);
                }}
                maxLength={64}
                placeholder="Set a custom status..."
                className="mt-3 w-full bg-[#14161a] border border-[#2d3442] rounded-lg px-3 py-1.5 text-xs text-[#eef1f6] focus:outline-none focus:border-[#5b7cfa]"
              />
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#1a1d24] border border-[#2d3442] rounded-xl p-5 space-y-5">
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#98a2b3] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#e8b84b]" />
                Profile Badges (pick up to 4)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {NITRO_BADGES.map((b) => {
                  const active = badges.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => toggleBadge(b.id)}
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2a3140] border-[#e8b84b]/60 text-white'
                          : 'bg-[#14161a] border-[#2d3442] text-[#a6b0c0] hover:bg-[#222731]'
                      }`}
                    >
                      <div className="text-lg leading-none" style={{ color: b.color }}>
                        {b.glyph}
                      </div>
                      <div className="text-[11px] font-medium mt-1.5 truncate">{b.label}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#98a2b3]">Animated Avatar Ring</div>
              <div className="flex flex-wrap gap-2">
                {RING_STYLES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setRingStyle(r.id);
                      setSaved(false);
                    }}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      ringStyle === r.id
                        ? 'bg-[#2a3140] border-[#5b7cfa] text-white'
                        : 'bg-[#14161a] border-[#2d3442] text-[#b4bccb]'
                    }`}
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${r.className}`} />
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#98a2b3]">Profile Banner</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {BANNER_GRADIENTS.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setBannerGradient(g.css);
                        setSaved(false);
                      }}
                      title={g.label}
                      style={{ background: g.css }}
                      className={`h-8 rounded-md border-2 cursor-pointer ${
                        bannerGradient === g.css ? 'border-white' : 'border-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#98a2b3]">Name Color</div>
                <div className="flex flex-wrap gap-2">
                  {NAME_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setNameColor(c);
                        setSaved(false);
                      }}
                      style={{ backgroundColor: c }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        nameColor.toLowerCase() === c.toLowerCase() ? 'border-white scale-110' : 'border-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Free Server Boosting */}
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eef1f6] flex items-center gap-2">
              <Zap className="w-4 h-4 text-[#f07148]" />
              Free Server Boosting
            </h2>
            <p className="text-xs text-[#98a2b3]">
              Boost any hangout server as many times as you like to unlock level 1, 2, and 3 community perks.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {servers.map((srv) => {
              const lvl = boostLevel(srv.boostCount);
              return (
                <div
                  key={srv.id}
                  className="bg-[#1a1d24] border border-[#2d3442] rounded-xl p-4 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center font-display text-sm font-bold text-white shrink-0"
                        style={{ backgroundColor: srv.iconColor }}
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
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#eef1f6] truncate">{srv.name}</div>
                        <div className="text-xs text-[#98a2b3] tabular-nums">
                          Level {lvl} · {srv.boostCount} boosts · Invite <span className="font-mono text-[#eef1f6]">{srv.inviteCode}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onBoostServer(srv.id)}
                    className="px-3.5 py-2 rounded-lg bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 border border-[#e8b84b]/40 text-[#f5d061] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" /> Boost Free
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Custom Animated Emoji Creator */}
        <section className="space-y-4 border-t border-[#252a34] pt-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#eef1f6]">Custom Animated Emojis</h2>
            <p className="text-xs text-[#98a2b3]">
              Create animated shortcodes like <span className="font-mono text-[#eef1f6]">:my_vibe:</span> usable in every channel, DM, and 3D proximity bubble.
            </p>
          </div>

          <form
            onSubmit={handleCreateEmoji}
            className="bg-[#1a1d24] border border-[#2d3442] rounded-xl p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
          >
            <div className="md:col-span-3 space-y-1">
              <label className="text-[11px] text-[#98a2b3]">Shortcode</label>
              <input
                value={emCode}
                onChange={(e) => setEmCode(e.target.value)}
                placeholder="cool_vibe"
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-2.5 py-1.5 text-xs text-[#eef1f6]"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] text-[#98a2b3]">Icon / Text</label>
              <input
                value={emGlyph}
                onChange={(e) => setEmGlyph(e.target.value.slice(0, 4))}
                placeholder="🔥"
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-2.5 py-1.5 text-xs text-[#eef1f6]"
              />
            </div>
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] text-[#98a2b3]">Animation</label>
              <select
                value={emAnim}
                onChange={(e) => setEmAnim(e.target.value as EmojiAnimation)}
                className="w-full bg-[#14161a] border border-[#303744] rounded-lg px-2 py-1.5 text-xs text-[#eef1f6]"
              >
                {EMOJI_ANIMATIONS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <div className="space-y-1 flex-1">
                <label className="text-[11px] text-[#98a2b3] block">Color</label>
                <input
                  type="color"
                  value={emColor}
                  onChange={(e) => setEmColor(e.target.value)}
                  className="w-full h-7 rounded bg-transparent border border-[#303744] cursor-pointer"
                />
              </div>
              <div className="space-y-1 flex-1">
                <label className="text-[11px] text-[#98a2b3] block">Tile</label>
                <input
                  type="color"
                  value={emBg}
                  onChange={(e) => setEmBg(e.target.value)}
                  className="w-full h-7 rounded bg-transparent border border-[#303744] cursor-pointer"
                />
              </div>
            </div>
            <div className="md:col-span-1 flex justify-center pb-1">
              <AnimatedEmoji
                emoji={{
                  id: 'preview',
                  code: emCode || 'preview',
                  label: emLabel || 'Preview',
                  glyph: emGlyph || '?',
                  color: emColor,
                  bgColor: emBg,
                  animation: emAnim,
                  createdBy: me.id,
                }}
                size="lg"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Emoji
              </button>
            </div>
            {emError && <div className="md:col-span-12 text-xs text-[#f28b6b]">{emError}</div>}
          </form>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {customEmojis.map((em) => (
              <div
                key={em.id}
                className="bg-[#1a1d24] border border-[#2d3442] rounded-lg p-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AnimatedEmoji emoji={em} size="md" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#eef1f6] truncate">{em.label}</div>
                    <div className="text-[10px] font-mono text-[#7f8899] truncate">:{em.code}:</div>
                  </div>
                </div>
                {!em.builtIn && em.createdBy === me.id && (
                  <button
                    type="button"
                    onClick={() => onDeleteEmoji(em.id)}
                    title="Delete custom emoji"
                    className="p-1 text-[#7f8899] hover:text-[#f07148] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
