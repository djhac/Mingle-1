import { useEffect, useRef } from 'react';
import { Check } from 'lucide-react';

export interface ContextMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  dividerBefore?: boolean;
  sectionLabel?: string;
  disabled?: boolean;
  checked?: boolean;
  swatch?: string;
  keepOpen?: boolean;
}

export function ContextMenu({
  x,
  y,
  title,
  items,
  onClose,
}: {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const maxLeft = typeof window !== 'undefined' ? window.innerWidth - 236 : x;
  const estHeight = Math.min(480, items.length * 32 + 64);
  const maxTop = typeof window !== 'undefined' ? window.innerHeight - estHeight : y;
  const left = Math.max(8, Math.min(x, maxLeft));
  const top = Math.max(8, Math.min(y, maxTop));

  return (
    <div
      ref={ref}
      style={{ left, top }}
      className="fixed z-50 w-56 max-h-[75vh] overflow-y-auto rounded-xl bg-[#181b22] border border-[#2d3545] shadow-2xl py-1.5 select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {title && (
        <div className="px-3 py-1.5 text-[11px] font-semibold text-[#8f99ad] truncate border-b border-[#252a34] mb-1">
          {title}
        </div>
      )}
      {items.map((item, idx) => (
        <div key={`${item.label}-${idx}`}>
          {item.dividerBefore && <div className="my-1 border-t border-[#252a34]" />}
          {item.sectionLabel && (
            <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
              {item.sectionLabel}
            </div>
          )}
          <button
            type="button"
            disabled={item.disabled}
            onClick={() => {
              item.onClick();
              if (!item.keepOpen) onClose();
            }}
            className={`w-full text-left px-3 py-1.5 text-xs font-medium transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              item.danger
                ? 'text-[#f28b6b] hover:bg-[#f07148]/15 hover:text-[#ffa58a]'
                : 'text-[#d9e0ec] hover:bg-[#2a3142] hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {item.swatch && (
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.swatch }}
                />
              )}
              <span className="truncate">{item.label}</span>
            </span>
            {item.checked !== undefined && (
              <span
                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                  item.checked
                    ? 'bg-[#5b7cfa] border-[#5b7cfa] text-white'
                    : 'border-[#3d4657] bg-[#14161a]'
                }`}
              >
                {item.checked && <Check className="w-3 h-3" />}
              </span>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}
