import { useState } from 'react';
import { Plus, Shield, Trash2, X } from 'lucide-react';
import type { Server, ServerRole } from '../types.ts';

const PRESET_COLORS = [
  '#e8b84b',
  '#f497b6',
  '#4cd997',
  '#5b7cfa',
  '#a78bfa',
  '#f07148',
  '#38bdf8',
  '#fb7185',
  '#facc15',
  '#94a3b8',
];

export function RolesModal({
  server,
  onCreateRole,
  onUpdateRole,
  onDeleteRole,
  onClose,
}: {
  server: Server;
  onCreateRole: (payload: { name: string; color: string; hoist: boolean }) => Promise<string | null>;
  onUpdateRole: (roleId: string, patch: { name?: string; color?: string; hoist?: boolean }) => Promise<string | null>;
  onDeleteRole: (roleId: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#a78bfa');
  const [hoist, setHoist] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const roles = [...(server.roles ?? [])].sort((a, b) => a.position - b.position);
  const memberRoles = server.memberRoles ?? {};

  const countMembers = (roleId: string) =>
    Object.values(memberRoles).filter((list) => list.includes(roleId)).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setBusy(true);
    const err = await onCreateRole({ name: name.trim(), color, hoist });
    setBusy(false);
    if (err) {
      setError(err);
    } else {
      setName('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[86vh] flex flex-col bg-[#1a1d24] border border-[#303744] rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#282e39] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-[#e8b84b]" />
            <div>
              <h2 className="font-display text-base font-semibold text-[#eef1f6] leading-tight">
                Server Roles
              </h2>
              <p className="text-[11px] text-[#8d96a8]">
                Create roles for {server.name}, then right-click anyone to assign them.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#98a2b3] hover:text-white hover:bg-[#252a34] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create Role Form */}
        <form onSubmit={handleCreate} className="p-5 border-b border-[#282e39] space-y-3 bg-[#171a21] shrink-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#98a2b3]">
            Create New Role
          </div>
          <div className="flex items-center gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Role name (e.g. Best Friend, DJ, Admin)"
              maxLength={28}
              required
              className="flex-1 min-w-0 bg-[#14161a] border border-[#303744] rounded-lg px-3 py-2 text-sm text-[#eef1f6] placeholder-[#687285] focus:outline-none focus:border-[#5b7cfa]"
            />
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label="Role color"
              className="w-9 h-9 rounded-lg bg-transparent border border-[#303744] cursor-pointer shrink-0"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-2 rounded-lg bg-[#5b7cfa] hover:bg-[#4969ea] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Create
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {PRESET_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  style={{ backgroundColor: hex }}
                  className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                    color.toLowerCase() === hex.toLowerCase()
                      ? 'ring-2 ring-white scale-110'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  aria-label={`Color ${hex}`}
                />
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-[#cbd2de] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hoist}
                onChange={(e) => setHoist(e.target.checked)}
                className="accent-[#5b7cfa] cursor-pointer"
              />
              Group separately in member list
            </label>
          </div>
          {error && <div className="text-xs text-[#f28b6b]">{error}</div>}
        </form>

        {/* Existing Roles */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#98a2b3] mb-1">
            Roles ({roles.length})
          </div>
          {roles.length === 0 ? (
            <div className="text-xs text-[#7f8899] py-6 text-center">
              No roles yet. Create one above!
            </div>
          ) : (
            roles.map((r: ServerRole) => (
              <div
                key={r.id}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#20242e] border border-[#2c3342]"
              >
                <input
                  type="color"
                  value={r.color}
                  onChange={(e) => void onUpdateRole(r.id, { color: e.target.value })}
                  title="Change role color"
                  className="w-6 h-6 rounded bg-transparent border border-[#3a4354] cursor-pointer shrink-0"
                />
                <input
                  defaultValue={r.name}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== r.name) {
                      void onUpdateRole(r.id, { name: next });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  maxLength={28}
                  className="flex-1 min-w-0 bg-transparent text-sm font-semibold focus:outline-none focus:bg-[#14161a] focus:px-2 rounded"
                  style={{ color: r.color }}
                />
                <button
                  type="button"
                  onClick={() => void onUpdateRole(r.id, { hoist: !r.hoist })}
                  title="Toggle separate group in member sidebar"
                  className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer shrink-0 ${
                    r.hoist
                      ? 'bg-[#5b7cfa]/20 border-[#5b7cfa]/50 text-[#a8c4ff]'
                      : 'bg-[#171a21] border-[#303744] text-[#7f8899]'
                  }`}
                >
                  {r.hoist ? 'Grouped' : 'Inline'}
                </button>
                <span className="text-[11px] font-mono tabular-nums text-[#8d96a8] w-8 text-right shrink-0">
                  {countMembers(r.id)}
                </span>
                <button
                  type="button"
                  onClick={() => void onDeleteRole(r.id)}
                  title="Delete role"
                  className="p-1.5 rounded-lg text-[#8d96a8] hover:text-[#f07148] hover:bg-[#f07148]/10 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
