import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { CustomEmoji } from '../types.ts';

export function AnimatedEmoji({
  emoji,
  size = 'md',
}: {
  emoji: CustomEmoji;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const dims =
    size === 'xs'
      ? 'w-4 h-4 text-[11px]'
      : size === 'sm'
        ? 'w-5 h-5 text-xs'
        : size === 'lg'
          ? 'w-9 h-9 text-lg'
          : 'w-6 h-6 text-sm';

  return (
    <span
      title={`:${emoji.code}: — ${emoji.label}`}
      style={{ backgroundColor: emoji.bgColor, color: emoji.color }}
      className={`inline-flex items-center justify-center rounded-md align-middle shrink-0 font-bold select-none ${dims}`}
    >
      <span className={`emoji-anim-${emoji.animation}`}>{emoji.glyph}</span>
    </span>
  );
}

export function RichMessageText({
  content,
  emojis,
}: {
  content: string;
  emojis: CustomEmoji[];
}) {
  const map = useMemo(() => {
    const m = new Map<string, CustomEmoji>();
    for (const e of emojis) m.set(e.code.toLowerCase(), e);
    return m;
  }, [emojis]);

  const parts = useMemo(() => content.split(/(:[a-zA-Z0-9_]+:)/g), [content]);

  return (
    <span className="leading-relaxed break-words whitespace-pre-wrap">
      {parts.map((part, idx) => {
        if (part.startsWith(':') && part.endsWith(':') && part.length > 2) {
          const code = part.slice(1, -1).toLowerCase();
          const emoji = map.get(code);
          if (emoji) {
            return (
              <span key={idx} className="inline-block mx-0.5 align-middle">
                <AnimatedEmoji emoji={emoji} size="md" />
              </span>
            );
          }
        }
        return <span key={idx}>{part}</span>;
      })}
    </span>
  );
}

export function EmojiPicker({
  emojis,
  onPick,
  onClose,
}: {
  emojis: CustomEmoji[];
  onPick: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return emojis;
    return emojis.filter((e) => e.code.includes(q) || e.label.toLowerCase().includes(q));
  }, [emojis, query]);

  return (
    <div className="w-72 rounded-xl bg-[#1c2028] border border-[#303744] shadow-2xl p-3 z-40">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-[#eef1f6]">Animated Emojis</span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[#98a2b3] hover:text-white cursor-pointer"
        >
          Close
        </button>
      </div>
      <div className="relative mb-2.5">
        <Search className="w-3.5 h-3.5 text-[#7f8899] absolute left-2.5 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search emojis..."
          className="w-full bg-[#14161a] border border-[#303744] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[#eef1f6] placeholder-[#6c7585] focus:outline-none focus:border-[#5b7cfa]"
        />
      </div>
      <div className="grid grid-cols-5 gap-1.5 max-h-48 overflow-y-auto pr-1">
        {filtered.map((emoji) => (
          <button
            key={emoji.id}
            type="button"
            onClick={() => onPick(emoji.code)}
            title={`:${emoji.code}:`}
            className="flex flex-col items-center justify-center p-1.5 rounded-lg hover:bg-[#2a303c] transition-colors cursor-pointer"
          >
            <AnimatedEmoji emoji={emoji} size="md" />
            <span className="text-[10px] text-[#8d96a8] mt-1 truncate max-w-full">
              {emoji.label.split(' ')[0]}
            </span>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="col-span-5 text-center py-4 text-xs text-[#7f8899]">No matching emojis</div>
        )}
      </div>
    </div>
  );
}
