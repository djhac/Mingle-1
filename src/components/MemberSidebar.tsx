import { Bot, Music, Radio } from 'lucide-react';
import { NITRO_BADGES, RING_STYLES } from '../catalog.ts';
import type { Channel, MusicState, Server, ServerRole, UserProfile } from '../types.ts';

function getRingClass(style: string): string {
  return RING_STYLES.find((r) => r.id === style)?.className ?? 'bg-[#303744]';
}

export function getUserRolesForServer(server: Server | null, userId: string): ServerRole[] {
  if (!server?.roles || !server?.memberRoles) return [];
  const ids = server.memberRoles[userId] ?? [];
  return server.roles
    .filter((r) => ids.includes(r.id))
    .sort((a, b) => a.position - b.position);
}

export function getUserHighestRole(server: Server | null, userId: string): ServerRole | null {
  const list = getUserRolesForServer(server, userId);
  return list[0] ?? null;
}

export function MemberSidebar({
  server,
  users,
  onlineIds,
  meId,
  channels,
  activeMusic,
  onSelectUser,
  onContextUser,
}: {
  server: Server | null;
  users: UserProfile[];
  onlineIds: string[];
  meId: string;
  channels: Channel[];
  activeMusic: MusicState | null;
  onSelectUser: (u: UserProfile) => void;
  onContextUser: (e: React.MouseEvent, u: UserProfile) => void;
}) {
  const onlineUsers = users.filter((u) => onlineIds.includes(u.id) || u.id === meId);
  const offlineUsers = users.filter((u) => !onlineIds.includes(u.id) && u.id !== meId);

  const channelName = (channelId?: string | null) => {
    if (!channelId) return null;
    return channels.find((c) => c.id === channelId)?.name ?? null;
  };

  const renderUserRow = (u: UserProfile, isOnline: boolean) => {
    const inCh = channelName(u.activeChannelId);
    const highest = getUserHighestRole(server, u.id);
    const displayColor = isOnline ? (highest?.color || u.nameColor) : '#9ca5b5';
    return (
      <button
        key={u.id}
        type="button"
        onClick={() => onSelectUser(u)}
        onContextMenu={(e) => onContextUser(e, u)}
        className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-[#262b36] transition-colors text-left cursor-pointer ${
          isOnline ? '' : 'opacity-50 hover:opacity-85'
        }`}
      >
        <div className="relative shrink-0">
          <div className={`w-8 h-8 rounded-full p-[2px] ${getRingClass(u.ringStyle)}`}>
            <div
              className="w-full h-full rounded-full flex items-center justify-center text-xs font-bold text-white"
              style={{ backgroundColor: u.avatar.shirtColor }}
            >
              {u.displayName[0]?.toUpperCase() ?? '?'}
            </div>
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#181b22] ${
              isOnline ? 'bg-[#4cd997]' : 'bg-[#636c7e]'
            }`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-xs font-semibold truncate" style={{ color: displayColor }}>
              {u.displayName}
            </span>
            {u.badges.slice(0, 2).map((bid) => {
              const def = NITRO_BADGES.find((b) => b.id === bid);
              return def ? (
                <span key={bid} title={def.label} style={{ color: def.color }} className="text-[10px] shrink-0">
                  {def.glyph}
                </span>
              ) : null;
            })}
          </div>
          <div className="text-[10px] text-[#7f8899] truncate">
            {inCh ? `In ${inCh}` : highest && !highest.hoist ? highest.name : u.statusText || `@${u.username}`}
          </div>
        </div>
      </button>
    );
  };

  // Group online users by their highest hoisted role (just like Discord!)
  const hoistedRoles = [...(server?.roles ?? [])]
    .filter((r) => r.hoist)
    .sort((a, b) => a.position - b.position);

  const groupedSections: { key: string; title: string; color?: string; members: UserProfile[] }[] = [];
  const placed = new Set<string>();

  for (const role of hoistedRoles) {
    const members = onlineUsers.filter((u) => {
      if (placed.has(u.id)) return false;
      const top = getUserRolesForServer(server, u.id).find((r) => r.hoist);
      return top?.id === role.id;
    });
    if (members.length > 0) {
      members.forEach((m) => placed.add(m.id));
      groupedSections.push({
        key: `role-${role.id}`,
        title: `${role.name} — ${members.length}`,
        color: role.color,
        members,
      });
    }
  }

  const ungroupedOnline = onlineUsers.filter((u) => !placed.has(u.id));
  if (ungroupedOnline.length > 0) {
    groupedSections.push({
      key: 'online-rest',
      title: `Online — ${ungroupedOnline.length}`,
      members: ungroupedOnline,
    });
  }

  const musicPlaying = Boolean(activeMusic?.isPlaying && !activeMusic?.isPaused && activeMusic?.currentTrack);

  return (
    <aside className="w-60 shrink-0 bg-[#181b22] border-l border-[#252a34] flex flex-col min-h-0 overflow-hidden">
      <div className="h-14 px-4 border-b border-[#252a34] flex items-center justify-between shrink-0">
        <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#9aa4b5]">
          Members
        </span>
        <span className="text-[11px] font-mono tabular-nums text-[#66e0ab]">
          {onlineUsers.length} online
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
        {/* Bots Section */}
        <div className="space-y-1">
          <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
            Bots — 2
          </div>

          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-[#1f2430]/60">
            <div className="relative shrink-0">
              <div className="w-8 h-8 rounded-full bg-[#5b7cfa] flex items-center justify-center text-white">
                <Bot className="w-4 h-4" />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#181b22] bg-[#4cd997]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#e8b84b] truncate">Mingle Bot</span>
                <span className="px-1 py-0.2 rounded bg-[#5b7cfa] text-[9px] font-bold text-white leading-tight">
                  BOT
                </span>
              </div>
              <div className="text-[10px] text-[#8d96a8] truncate">Type /help</div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-[#1f2430]/60">
            <div className="relative shrink-0">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-white ${
                  musicPlaying ? 'bg-[#2fb880] ring-2 ring-[#4cd997]/40' : 'bg-[#7c5cfa]'
                }`}
              >
                {musicPlaying ? <Radio className="w-4 h-4 animate-pulse" /> : <Music className="w-4 h-4" />}
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#181b22] bg-[#4cd997]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[#66e0ab] truncate">Mingle Music</span>
                <span className="px-1 py-0.2 rounded bg-[#5b7cfa] text-[9px] font-bold text-white leading-tight">
                  BOT
                </span>
              </div>
              <div className="text-[10px] text-[#8d96a8] truncate">
                {musicPlaying && activeMusic?.currentTrack
                  ? `♪ ${activeMusic.currentTrack.title}`
                  : 'Type /play <song>'}
              </div>
            </div>
          </div>
        </div>

        {/* Grouped Hoisted Role & Online Sections */}
        {groupedSections.map((sec) => (
          <div key={sec.key} className="space-y-0.5">
            <div
              className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider truncate"
              style={{ color: sec.color ?? '#7f8899' }}
            >
              {sec.title}
            </div>
            {sec.members.map((u) => renderUserRow(u, true))}
          </div>
        ))}

        {/* Offline Members */}
        {offlineUsers.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#7f8899]">
              Offline — {offlineUsers.length}
            </div>
            {offlineUsers.map((u) => renderUserRow(u, false))}
          </div>
        )}
      </div>
    </aside>
  );
}
