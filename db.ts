import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { defaultPropsForTheme } from './src/catalog.ts';
import type {
  AvatarConfig,
  Channel,
  ChannelType,
  ChatMessage,
  CinemaLibraryItem,
  CinemaState,
  CustomEmoji,
  DirectMessage,
  EmojiAnimation,
  FriendRequest,
  MessageReaction,
  MusicState,
  RingStyle,
  RoomState,
  RoomStudioBundle,
  Server,
  ServerRole,
  UserProfile,
  WeddingState,
} from './src/types.ts';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.resolve(process.cwd(), 'data'));
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.resolve(process.cwd(), 'uploads'));
export const DB_PATH = path.resolve(DATA_DIR, 'app.db');
const LEGACY_STORE_PATH = path.resolve(process.cwd(), 'data', 'store.json');
const LEGACY_CINEMA_DIR = path.resolve(process.cwd(), 'data', 'cinema');

export const MINGLE_OWNER_USERNAME = 'djhac';
export const DEFAULT_MINGLE_ICON_URL = '/src/assets/images/mingle_lounge_icon_1797764661525.jpg';

export const CINEMA_MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
};

export interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
  role: 'admin' | 'user';
  isGuest: boolean;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  createdAt: number;
  expiresAt: number;
}

export interface AppSettingsMap {
  [key: string]: unknown;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function ensureDirectories(): void {
  if (!DB_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid database path boundary.');
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

export function resolveUploadFilePath(fileName: string): string | null {
  const base = path.basename(fileName);
  if (!/^[a-zA-Z0-9_-]+\.(mp4|m4v|webm|mov|ogg|ogv)$/i.test(base)) return null;
  const resolved = path.resolve(UPLOAD_DIR, base);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

export function resolveExistingUploadPath(fileName: string): string | null {
  const primary = resolveUploadFilePath(fileName);
  if (primary && fs.existsSync(primary)) return primary;
  const base = path.basename(fileName);
  if (!/^[a-zA-Z0-9_-]+\.(mp4|m4v|webm|mov|ogg|ogv)$/i.test(base)) return null;
  const legacy = path.resolve(LEGACY_CINEMA_DIR, base);
  if (legacy.startsWith(LEGACY_CINEMA_DIR + path.sep) && fs.existsSync(legacy)) {
    return legacy;
  }
  return null;
}

export function defaultServerRoles(): ServerRole[] {
  return [
    { id: 'role-owner', name: 'Owner', color: '#e8b84b', hoist: true, position: 0 },
    { id: 'role-admin', name: 'Admin', color: '#f07148', hoist: true, position: 1 },
    { id: 'role-officiant', name: 'Wedding Officiant', color: '#f497b6', hoist: true, position: 2 },
    { id: 'role-dj', name: 'DJ', color: '#4cd997', hoist: true, position: 3 },
    { id: 'role-vip', name: 'VIP', color: '#a78bfa', hoist: true, position: 4 },
    { id: 'role-member', name: 'Member', color: '#7b93c9', hoist: false, position: 5 },
  ];
}

function buildDefaultSeed(): {
  servers: Server[];
  messages: Record<string, ChatMessage[]>;
} {
  const now = Date.now();
  const rooftopChannel: Channel = {
    id: 'ch-rooftop',
    serverId: 'srv-mingle',
    name: 'Rooftop Café',
    type: 'room',
    topic: 'Grab a seat by the string lights and hang out in 3D spatial audio.',
    roomState: {
      theme: 'rooftop',
      mood: 'twilight',
      spatialRadius: 10,
      ambientAudio: true,
      props: defaultPropsForTheme('rooftop'),
    },
  };
  const arcadeChannel: Channel = {
    id: 'ch-arcade',
    serverId: 'srv-mingle',
    name: 'Arcade Lounge',
    type: 'room',
    topic: 'Retro cabinets, boombox beats, and proximity voice chat.',
    roomState: {
      theme: 'arcade',
      mood: 'night',
      spatialRadius: 9,
      ambientAudio: true,
      props: defaultPropsForTheme('arcade'),
    },
  };
  const beachChannel: Channel = {
    id: 'ch-beach',
    serverId: 'srv-mingle',
    name: 'Sunset Beach',
    type: 'room',
    topic: 'Golden hour pier boardwalk with ocean waves and campfire pit.',
    roomState: {
      theme: 'beach',
      mood: 'sunset',
      spatialRadius: 12,
      ambientAudio: true,
      props: defaultPropsForTheme('beach'),
    },
  };
  const cabinChannel: Channel = {
    id: 'ch-cabin',
    serverId: 'srv-mingle',
    name: 'Alpine Cabin',
    type: 'room',
    topic: 'Warm mountain loft with a cozy fireplace and campfire guitar.',
    roomState: {
      theme: 'cabin',
      mood: 'twilight',
      spatialRadius: 12,
      ambientAudio: true,
      props: defaultPropsForTheme('cabin'),
    },
  };
  const parkChannel: Channel = {
    id: 'ch-park',
    serverId: 'srv-mingle',
    name: 'Starlight Park',
    type: 'room',
    topic: 'Huge open park with fountain, benches, chess table, and campfire guitar.',
    roomState: {
      theme: 'park',
      mood: 'twilight',
      spatialRadius: 14,
      ambientAudio: true,
      props: defaultPropsForTheme('park'),
    },
  };
  const salonChannel: Channel = {
    id: 'ch-salon',
    serverId: 'srv-mingle',
    name: 'Game Salon',
    type: 'room',
    topic: 'Play real-time Chess, Table Tennis, and Tic-Tac-Toe together.',
    roomState: {
      theme: 'salon',
      mood: 'twilight',
      spatialRadius: 12,
      ambientAudio: true,
      props: defaultPropsForTheme('salon'),
    },
  };
  const weddingChannel: Channel = {
    id: 'ch-wedding',
    serverId: 'srv-mingle',
    name: 'Wedding Garden',
    type: 'room',
    topic: 'Floral altar arch, guest pews, and live playable Wedding Officiant ceremony.',
    roomState: {
      theme: 'wedding',
      mood: 'sunset',
      spatialRadius: 16,
      ambientAudio: true,
      props: defaultPropsForTheme('wedding'),
    },
  };
  const cityChannel: Channel = {
    id: 'ch-city',
    serverId: 'srv-mingle',
    name: 'Sunset Harbor',
    type: 'room',
    topic: 'Explorable pedestrian coastal city with custom GLSL ocean, Mingle Cinema, fountain plaza & hilltop gazebo.',
    roomState: {
      theme: 'city',
      mood: 'sunset',
      spatialRadius: 16,
      ambientAudio: true,
      props: defaultPropsForTheme('city'),
    },
  };
  const mountainChannel: Channel = {
    id: 'ch-mountain',
    serverId: 'srv-mingle',
    name: 'Mountain Overlook',
    type: 'room',
    topic: 'High-altitude cliffside terrace, gable-roof chalet, jacuzzi, pergola, valley mist & distant sea horizon.',
    roomState: {
      theme: 'mountain',
      mood: 'sunset',
      spatialRadius: 14,
      ambientAudio: true,
      props: defaultPropsForTheme('mountain'),
    },
  };
  const worldChannel: Channel = {
    id: 'ch-world',
    serverId: 'srv-mingle',
    name: 'Mingle World',
    type: 'room',
    topic: 'Massive 640m open world with Town Square, Grand Cinema, Amusement Park, Coastline Boardwalk & Hillside Park. Hold Shift to sprint!',
    roomState: {
      theme: 'world',
      mood: 'sunset',
      spatialRadius: 18,
      ambientAudio: true,
      props: defaultPropsForTheme('world'),
    },
  };
  const mainServer: Server = {
    id: 'srv-mingle',
    name: 'Mingle Lounge',
    iconText: 'ML',
    iconColor: '#5b7cfa',
    iconUrl: DEFAULT_MINGLE_ICON_URL,
    bannerTint: 'linear-gradient(135deg, #2b447d 0%, #1d222e 100%)',
    inviteCode: 'MINGLE1',
    ownerId: 'system',
    boostCount: 2,
    boosters: [],
    description: 'Open hangout hub with text chat, DMs, spatial voice, massive 3D park, wedding chapel, and game salon.',
    createdAt: now,
    roles: defaultServerRoles(),
    memberRoles: {},
    channels: [
      { id: 'ch-general', serverId: 'srv-mingle', name: 'general', type: 'text', topic: 'Main hangout chat — animated emojis and reactions unlocked for everyone.' },
      { id: 'ch-hangout', serverId: 'srv-mingle', name: 'plans-and-ideas', type: 'text', topic: 'Plan watch parties, game nights, or room makeovers.' },
      { id: 'ch-voice-chill', serverId: 'srv-mingle', name: 'Chill Voice', type: 'voice', topic: 'Drop-in voice channel powered by peer-to-peer WebRTC.' },
      { id: 'ch-cinema', serverId: 'srv-mingle', name: 'Cinema Room', type: 'cinema', topic: 'Watch movies together in real-time sync (hosted by @djhac).' },
      worldChannel,
      mountainChannel,
      cityChannel,
      parkChannel,
      weddingChannel,
      salonChannel,
      rooftopChannel,
      arcadeChannel,
      beachChannel,
      cabinChannel,
    ],
  };

  return {
    servers: [mainServer],
    messages: {
      'ch-general': [
        {
          id: 'msg-welcome-1',
          channelId: 'ch-general',
          authorId: 'system',
          content:
            'Welcome to Mingle! Share your invite code (MINGLE1) with friends to chat, call, and hang out in real-time 3D rooms. Try animated emojis like :fire_spin: :crown_shine: :wave_hi: :free_nitro:',
          createdAt: now - 1000 * 60 * 5,
          reactions: [],
        },
        {
          id: 'msg-welcome-2',
          channelId: 'ch-general',
          authorId: 'system',
          content:
            'Every Nitro perk is free here — open the Nitro Locker for badges, animated avatar rings, server boosts, and custom emojis, or visit Avatar Studio to customize your Rec Room-style 3D character.',
          createdAt: now - 1000 * 60 * 2,
          reactions: [],
        },
      ],
      'ch-hangout': [],
    },
  };
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export class MingleDatabase {
  public readonly db: Database.Database;

  constructor() {
    ensureDirectories();
    this.db = new Database(DB_PATH);
    try {
      this.db.pragma('wal_checkpoint(TRUNCATE)');
    } catch {
      // Safe to ignore if database is not yet in WAL mode
    }
    this.db.pragma('journal_mode = DELETE');
    this.db.pragma('synchronous = FULL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');

    this.initSchema();
    this.migrateLegacyIfEmpty();
    this.ensureMainServerDefaults();
    this.pruneExpiredSessions();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE COLLATE NOCASE,
        display_name TEXT NOT NULL,
        bio TEXT NOT NULL DEFAULT '',
        status_text TEXT NOT NULL DEFAULT '',
        avatar_json TEXT NOT NULL,
        badges_json TEXT NOT NULL DEFAULT '[]',
        ring_style TEXT NOT NULL DEFAULT 'none',
        banner_gradient TEXT NOT NULL DEFAULT '',
        name_color TEXT NOT NULL DEFAULT '#eef1f6',
        partner_name TEXT,
        password_hash TEXT NOT NULL,
        password_salt TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        is_guest INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS servers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon_text TEXT NOT NULL,
        icon_color TEXT NOT NULL,
        icon_url TEXT,
        banner_tint TEXT NOT NULL,
        invite_code TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        boost_count INTEGER NOT NULL DEFAULT 0,
        boosters_json TEXT NOT NULL DEFAULT '[]',
        description TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS channels (
        id TEXT PRIMARY KEY,
        server_id TEXT NOT NULL,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        topic TEXT NOT NULL DEFAULT '',
        room_state_json TEXT,
        position INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_channels_server ON channels(server_id, position);

      CREATE TABLE IF NOT EXISTS server_roles (
        id TEXT NOT NULL,
        server_id TEXT NOT NULL,
        name TEXT NOT NULL,
        color TEXT NOT NULL,
        hoist INTEGER NOT NULL DEFAULT 1,
        position INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (server_id, id),
        FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS member_roles (
        server_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        PRIMARY KEY (server_id, user_id, role_id),
        FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_member_roles_user ON member_roles(server_id, user_id);

      CREATE TABLE IF NOT EXISTS custom_emojis (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        label TEXT NOT NULL,
        glyph TEXT NOT NULL,
        color TEXT NOT NULL,
        bg_color TEXT NOT NULL,
        animation TEXT NOT NULL,
        created_by TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        author_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        reactions_json TEXT NOT NULL DEFAULT '[]',
        reply_to_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_messages_channel ON messages(channel_id, created_at);

      CREATE TABLE IF NOT EXISTS direct_messages (
        id TEXT PRIMARY KEY,
        thread_key TEXT NOT NULL,
        from_user_id TEXT NOT NULL,
        to_user_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        reactions_json TEXT NOT NULL DEFAULT '[]'
      );
      CREATE INDEX IF NOT EXISTS idx_dms_thread ON direct_messages(thread_key, created_at);

      CREATE TABLE IF NOT EXISTS friends (
        user_id TEXT NOT NULL,
        friend_id TEXT NOT NULL,
        PRIMARY KEY (user_id, friend_id)
      );

      CREATE TABLE IF NOT EXISTS friend_requests (
        id TEXT PRIMARY KEY,
        from_user_id TEXT NOT NULL,
        to_user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_fr_users ON friend_requests(from_user_id, to_user_id);

      CREATE TABLE IF NOT EXISTS cinema_states (
        channel_id TEXT PRIMARY KEY,
        source_type TEXT,
        src TEXT,
        title TEXT,
        is_playing INTEGER NOT NULL DEFAULT 0,
        current_time REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT,
        playback_rate REAL NOT NULL DEFAULT 1,
        duration REAL,
        seq INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS cinema_library (
        id TEXT PRIMARY KEY,
        channel_id TEXT NOT NULL,
        source_type TEXT NOT NULL,
        src TEXT NOT NULL,
        file_name TEXT,
        mime_type TEXT,
        size_bytes INTEGER,
        title TEXT NOT NULL,
        duration REAL,
        added_by TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_cinema_lib_channel ON cinema_library(channel_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS music_states (
        channel_id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wedding_states (
        channel_id TEXT PRIMARY KEY,
        state_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS world_studio_states (
        channel_id TEXT PRIMARY KEY,
        bundle_json TEXT NOT NULL,
        updated_by TEXT,
        updated_at INTEGER NOT NULL
      );
    `);
  }

  private migrateLegacyIfEmpty(): void {
    const serverCount = (this.db.prepare('SELECT COUNT(*) as c FROM servers').get() as { c: number }).c;
    const userCount = (this.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
    if (serverCount > 0 || userCount > 0) {
      return;
    }

    const candidates = [path.resolve(DATA_DIR, 'store.json'), LEGACY_STORE_PATH];
    const storeFile = candidates.find((p) => fs.existsSync(p));
    if (storeFile) {
      try {
        const raw = fs.readFileSync(storeFile, 'utf8');
        const parsed = JSON.parse(raw) as {
          users?: Array<Record<string, unknown>>;
          sessions?: Array<{ tokenHash: string; userId: string; createdAt: number }>;
          servers?: Server[];
          customEmojis?: CustomEmoji[];
          messages?: Record<string, ChatMessage[]>;
          directMessages?: Record<string, DirectMessage[]>;
          friends?: Record<string, string[]>;
          friendRequests?: FriendRequest[];
          cinemaStates?: Record<string, CinemaState>;
        };

        const tx = this.db.transaction(() => {
          const validUserIds = new Set<string>();
          for (const u of parsed.users ?? []) {
            if (!u || typeof u.id !== 'string' || typeof u.username !== 'string') continue;
            const role: 'admin' | 'user' =
              u.username.toLowerCase() === MINGLE_OWNER_USERNAME ? 'admin' : 'user';
            this.upsertUser({
              id: u.id,
              username: u.username,
              displayName: String(u.displayName ?? u.username),
              bio: String(u.bio ?? ''),
              statusText: String(u.statusText ?? ''),
              avatar: (u.avatar as AvatarConfig) ?? ({} as AvatarConfig),
              badges: Array.isArray(u.badges) ? (u.badges as string[]) : [],
              ringStyle: (u.ringStyle as RingStyle) ?? 'none',
              bannerGradient: String(u.bannerGradient ?? ''),
              nameColor: String(u.nameColor ?? '#eef1f6'),
              partnerName: typeof u.partnerName === 'string' ? u.partnerName : null,
              passwordHash: String(u.passwordHash ?? ''),
              passwordSalt: String(u.passwordSalt ?? ''),
              role,
              isGuest: Boolean(u.isGuest),
              createdAt: Number(u.createdAt ?? Date.now()),
            });
            validUserIds.add(u.id);
          }

          const now = Date.now();
          for (const s of parsed.sessions ?? []) {
            if (!s?.tokenHash || !s?.userId || !validUserIds.has(s.userId)) continue;
            this.db
              .prepare(
                `INSERT OR IGNORE INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`
              )
              .run(s.tokenHash, s.userId, s.createdAt || now, (s.createdAt || now) + SESSION_TTL_MS);
          }

          const servers = Array.isArray(parsed.servers) && parsed.servers.length > 0
            ? parsed.servers
            : buildDefaultSeed().servers;
          for (const srv of servers) {
            this.saveServer(srv);
          }

          for (const em of parsed.customEmojis ?? []) {
            if (em?.id && em?.code) this.saveCustomEmoji(em);
          }

          for (const [channelId, list] of Object.entries(parsed.messages ?? {})) {
            for (const msg of list ?? []) {
              if (msg?.id) this.saveMessage({ ...msg, channelId });
            }
          }

          for (const [threadKey, list] of Object.entries(parsed.directMessages ?? {})) {
            for (const dm of list ?? []) {
              if (dm?.id) this.saveDirectMessage({ ...dm, threadKey });
            }
          }

          for (const [uid, list] of Object.entries(parsed.friends ?? {})) {
            for (const fid of list ?? []) {
              this.addFriendship(uid, fid);
            }
          }

          for (const fr of parsed.friendRequests ?? []) {
            if (fr?.id) this.saveFriendRequest(fr);
          }

          for (const [cid, st] of Object.entries(parsed.cinemaStates ?? {})) {
            if (!st) continue;
            let nextSrc = st.src;
            let fileName: string | null = null;
            let sizeBytes: number | null = null;
            let mimeType: string | null = null;
            if (st.sourceType === 'upload' && st.src && st.src.startsWith('/api/cinema/files/')) {
              const base = path.basename(st.src.replace('/api/cinema/files/', '').split('?')[0]);
              const oldPath = path.resolve(LEGACY_CINEMA_DIR, base);
              const newPath = resolveUploadFilePath(base);
              if (newPath && oldPath.startsWith(LEGACY_CINEMA_DIR + path.sep) && fs.existsSync(oldPath)) {
                if (!fs.existsSync(newPath)) {
                  fs.copyFileSync(oldPath, newPath);
                }
                const stat = fs.statSync(newPath);
                fileName = base;
                sizeBytes = stat.size;
                mimeType = CINEMA_MIME_BY_EXT[path.extname(base).toLowerCase()] || 'video/mp4';
              }
              nextSrc = `/api/cinema/files/${base}`;
            }
            this.saveCinemaState({ ...st, channelId: cid, src: nextSrc });
            if (nextSrc && st.sourceType) {
              this.addCinemaLibraryItem({
                id: `clib-${crypto.randomBytes(6).toString('hex')}`,
                channelId: cid,
                sourceType: st.sourceType,
                src: nextSrc,
                fileName,
                mimeType,
                sizeBytes,
                title: st.title || 'Saved Video',
                duration: st.duration ?? null,
                addedBy: st.updatedBy || 'system',
                createdAt: st.updatedAt || now,
              });
            }
          }
        });
        tx();
        console.log(`[db] Migrated legacy data from ${storeFile} into ${DB_PATH}`);
        return;
      } catch (err) {
        console.error('[db] Legacy store.json migration failed, seeding fresh database:', err);
      }
    }

    // Fresh database seed
    const seed = buildDefaultSeed();
    const tx = this.db.transaction(() => {
      for (const srv of seed.servers) {
        this.saveServer(srv);
      }
      for (const [cid, list] of Object.entries(seed.messages)) {
        for (const msg of list) {
          this.saveMessage({ ...msg, channelId: cid });
        }
      }
    });
    tx();
  }

  private ensureMainServerDefaults(): void {
    const seed = buildDefaultSeed();
    const seedMain = seed.servers[0];
    let mainSrv = this.getServerById('srv-mingle');
    if (!mainSrv) {
      this.saveServer(seedMain);
      for (const [cid, list] of Object.entries(seed.messages)) {
        for (const msg of list) {
          this.saveMessage({ ...msg, channelId: cid });
        }
      }
      mainSrv = seedMain;
    }

    let changed = false;
    for (const newRoomId of ['ch-cinema', 'ch-world', 'ch-mountain', 'ch-city', 'ch-park', 'ch-wedding', 'ch-salon']) {
      if (!mainSrv.channels.some((c) => c.id === newRoomId)) {
        const tpl = seedMain.channels.find((c) => c.id === newRoomId);
        if (tpl) {
          if (newRoomId === 'ch-world') {
            const firstRoomIdx = mainSrv.channels.findIndex((c) => c.type === 'room');
            if (firstRoomIdx >= 0) mainSrv.channels.splice(firstRoomIdx, 0, tpl);
            else mainSrv.channels.push(tpl);
          } else {
            mainSrv.channels.push(tpl);
          }
          changed = true;
        }
      }
    }
    for (const ch of mainSrv.channels) {
      if (ch.type === 'room' && ch.roomState) {
        if (ch.roomState.theme === 'park' && !ch.roomState.props.some((p) => p.type === 'gazebo')) {
          ch.roomState.props = defaultPropsForTheme('park');
          ch.roomState.spatialRadius = 18;
          changed = true;
        }
        if (['beach', 'cabin', 'rooftop'].includes(ch.roomState.theme) && !ch.roomState.props.some((p) => p.type === 'guitar')) {
          ch.roomState.props = defaultPropsForTheme(ch.roomState.theme);
          changed = true;
        }
      }
    }
    if (mainSrv.iconUrl === undefined) {
      mainSrv.iconUrl = DEFAULT_MINGLE_ICON_URL;
      changed = true;
    }
    if (!mainSrv.roles || mainSrv.roles.length === 0) {
      mainSrv.roles = defaultServerRoles();
      changed = true;
    } else if (!mainSrv.roles.some((r) => r.id === 'role-admin' || r.name.toLowerCase() === 'admin')) {
      mainSrv.roles.splice(1, 0, {
        id: 'role-admin',
        name: 'Admin',
        color: '#f07148',
        hoist: true,
        position: 1,
      });
      mainSrv.roles.forEach((r, i) => {
        r.position = i;
      });
      changed = true;
    }
    if (!mainSrv.memberRoles) {
      mainSrv.memberRoles = {};
      changed = true;
    }

    const users = this.getAllUsers();
    const ownerUser = users.find((u) => u.username.toLowerCase() === MINGLE_OWNER_USERNAME);
    if (ownerUser) {
      if (ownerUser.role !== 'admin') {
        this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run('admin', ownerUser.id);
      }
      if (mainSrv.ownerId !== ownerUser.id) {
        mainSrv.ownerId = ownerUser.id;
        changed = true;
      }
      const list = mainSrv.memberRoles[ownerUser.id] ?? [];
      if (!list.includes('role-owner') && mainSrv.roles.some((r) => r.id === 'role-owner')) {
        mainSrv.memberRoles[ownerUser.id] = ['role-owner', ...list];
        changed = true;
      }
    }
    for (const u of users) {
      if (!mainSrv.memberRoles[u.id] || mainSrv.memberRoles[u.id].length === 0) {
        if (mainSrv.roles.some((r) => r.id === 'role-member')) {
          mainSrv.memberRoles[u.id] = ['role-member'];
          changed = true;
        }
      }
    }
    if (changed) {
      this.saveServer(mainSrv);
    }
  }

  public close(): void {
    try {
      this.db.pragma('wal_checkpoint(TRUNCATE)');
      this.db.close();
    } catch {
      // ignore close errors during shutdown
    }
  }

  // ---------- Users ----------
  private rowToUser(row: Record<string, unknown> | undefined): StoredUser | null {
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      displayName: String(row.display_name),
      bio: String(row.bio ?? ''),
      statusText: String(row.status_text ?? ''),
      avatar: safeJsonParse<AvatarConfig>(row.avatar_json as string, {} as AvatarConfig),
      badges: safeJsonParse<string[]>(row.badges_json as string, []),
      ringStyle: (row.ring_style as RingStyle) || 'none',
      bannerGradient: String(row.banner_gradient ?? ''),
      nameColor: String(row.name_color ?? '#eef1f6'),
      partnerName: row.partner_name ? String(row.partner_name) : null,
      passwordHash: String(row.password_hash),
      passwordSalt: String(row.password_salt),
      role: row.role === 'admin' ? 'admin' : 'user',
      isGuest: Boolean(row.is_guest),
      createdAt: Number(row.created_at),
    };
  }

  public getAllUsers(): StoredUser[] {
    const rows = this.db.prepare('SELECT * FROM users ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.rowToUser(r)!).filter(Boolean);
  }

  public getUserById(id: string): StoredUser | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return this.rowToUser(row);
  }

  public getUserByUsername(username: string): StoredUser | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(username) as Record<string, unknown> | undefined;
    return this.rowToUser(row);
  }

  public countUsers(): number {
    return (this.db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  }

  public upsertUser(user: StoredUser): void {
    const role: 'admin' | 'user' =
      user.username.toLowerCase() === MINGLE_OWNER_USERNAME || user.role === 'admin' ? 'admin' : 'user';
    this.db
      .prepare(
        `INSERT INTO users (
          id, username, display_name, bio, status_text, avatar_json, badges_json,
          ring_style, banner_gradient, name_color, partner_name,
          password_hash, password_salt, role, is_guest, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          username = excluded.username,
          display_name = excluded.display_name,
          bio = excluded.bio,
          status_text = excluded.status_text,
          avatar_json = excluded.avatar_json,
          badges_json = excluded.badges_json,
          ring_style = excluded.ring_style,
          banner_gradient = excluded.banner_gradient,
          name_color = excluded.name_color,
          partner_name = excluded.partner_name,
          password_hash = excluded.password_hash,
          password_salt = excluded.password_salt,
          role = excluded.role,
          is_guest = excluded.is_guest`
      )
      .run(
        user.id,
        user.username,
        user.displayName,
        user.bio,
        user.statusText,
        JSON.stringify(user.avatar),
        JSON.stringify(user.badges),
        user.ringStyle,
        user.bannerGradient,
        user.nameColor,
        user.partnerName ?? null,
        user.passwordHash,
        user.passwordSalt,
        role,
        user.isGuest ? 1 : 0,
        user.createdAt
      );
  }

  // ---------- Sessions ----------
  public createSession(tokenHash: string, userId: string): void {
    const now = Date.now();
    this.db
      .prepare(`INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
      .run(tokenHash, userId, now, now + SESSION_TTL_MS);
    this.pruneExpiredSessions();
  }

  public getUserBySessionHash(tokenHash: string): StoredUser | null {
    const now = Date.now();
    const row = this.db
      .prepare(
        `SELECT u.*, s.expires_at as _sess_exp
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`
      )
      .get(tokenHash) as (Record<string, unknown> & { _sess_exp: number }) | undefined;
    if (!row) return null;
    if (Number(row._sess_exp) < now) {
      this.deleteSession(tokenHash);
      return null;
    }
    return this.rowToUser(row);
  }

  public deleteSession(tokenHash: string): void {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
  }

  public pruneExpiredSessions(): void {
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
  }

  // ---------- Servers, Channels & Roles ----------
  private hydrateServer(row: Record<string, unknown>): Server {
    const serverId = String(row.id);
    const channelRows = this.db
      .prepare('SELECT * FROM channels WHERE server_id = ? ORDER BY position ASC, rowid ASC')
      .all(serverId) as Array<Record<string, unknown>>;
    const roleRows = this.db
      .prepare('SELECT * FROM server_roles WHERE server_id = ? ORDER BY position ASC, rowid ASC')
      .all(serverId) as Array<Record<string, unknown>>;
    const mrRows = this.db
      .prepare('SELECT user_id, role_id FROM member_roles WHERE server_id = ?')
      .all(serverId) as Array<{ user_id: string; role_id: string }>;

    const memberRoles: Record<string, string[]> = {};
    for (const mr of mrRows) {
      if (!memberRoles[mr.user_id]) memberRoles[mr.user_id] = [];
      memberRoles[mr.user_id].push(mr.role_id);
    }

    const channels: Channel[] = channelRows.map((c) => {
      const ch: Channel = {
        id: String(c.id),
        serverId: String(c.server_id),
        name: String(c.name),
        type: c.type as ChannelType,
        topic: String(c.topic ?? ''),
      };
      if (c.room_state_json) {
        ch.roomState = safeJsonParse<RoomState | undefined>(c.room_state_json as string, undefined);
      }
      return ch;
    });

    const roles: ServerRole[] = roleRows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      color: String(r.color),
      hoist: Boolean(r.hoist),
      position: Number(r.position),
    }));

    return {
      id: serverId,
      name: String(row.name),
      iconText: String(row.icon_text),
      iconColor: String(row.icon_color),
      iconUrl: row.icon_url !== null && row.icon_url !== undefined ? String(row.icon_url) : undefined,
      bannerTint: String(row.banner_tint),
      inviteCode: String(row.invite_code),
      ownerId: String(row.owner_id),
      boostCount: Number(row.boost_count ?? 0),
      boosters: safeJsonParse<string[]>(row.boosters_json as string, []),
      description: String(row.description ?? ''),
      createdAt: Number(row.created_at),
      channels,
      roles,
      memberRoles,
    };
  }

  public getAllServers(): Server[] {
    const rows = this.db.prepare('SELECT * FROM servers ORDER BY created_at ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => this.hydrateServer(r));
  }

  public getServerById(id: string): Server | null {
    const row = this.db.prepare('SELECT * FROM servers WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    return row ? this.hydrateServer(row) : null;
  }

  public getServerByInviteCode(code: string): Server | null {
    const row = this.db
      .prepare('SELECT * FROM servers WHERE UPPER(invite_code) = UPPER(?)')
      .get(code) as Record<string, unknown> | undefined;
    return row ? this.hydrateServer(row) : null;
  }

  public countServers(): number {
    return (this.db.prepare('SELECT COUNT(*) as c FROM servers').get() as { c: number }).c;
  }

  public saveServer(server: Server): void {
    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO servers (
            id, name, icon_text, icon_color, icon_url, banner_tint,
            invite_code, owner_id, boost_count, boosters_json, description, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            icon_text = excluded.icon_text,
            icon_color = excluded.icon_color,
            icon_url = excluded.icon_url,
            banner_tint = excluded.banner_tint,
            invite_code = excluded.invite_code,
            owner_id = excluded.owner_id,
            boost_count = excluded.boost_count,
            boosters_json = excluded.boosters_json,
            description = excluded.description`
        )
        .run(
          server.id,
          server.name,
          server.iconText,
          server.iconColor,
          server.iconUrl ?? null,
          server.bannerTint,
          server.inviteCode,
          server.ownerId,
          server.boostCount ?? 0,
          JSON.stringify(server.boosters ?? []),
          server.description ?? '',
          server.createdAt
        );

      this.db.prepare('DELETE FROM channels WHERE server_id = ?').run(server.id);
      const insertCh = this.db.prepare(
        `INSERT INTO channels (id, server_id, name, type, topic, room_state_json, position)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      server.channels.forEach((ch, idx) => {
        insertCh.run(
          ch.id,
          server.id,
          ch.name,
          ch.type,
          ch.topic ?? '',
          ch.roomState ? JSON.stringify(ch.roomState) : null,
          idx
        );
      });

      this.db.prepare('DELETE FROM server_roles WHERE server_id = ?').run(server.id);
      const insertRole = this.db.prepare(
        `INSERT INTO server_roles (id, server_id, name, color, hoist, position)
         VALUES (?, ?, ?, ?, ?, ?)`
      );
      const roles = server.roles && server.roles.length > 0 ? server.roles : defaultServerRoles();
      roles.forEach((r, idx) => {
        insertRole.run(r.id, server.id, r.name, r.color, r.hoist ? 1 : 0, r.position ?? idx);
      });

      this.db.prepare('DELETE FROM member_roles WHERE server_id = ?').run(server.id);
      const insertMr = this.db.prepare(
        `INSERT OR IGNORE INTO member_roles (server_id, user_id, role_id) VALUES (?, ?, ?)`
      );
      for (const [uid, roleIds] of Object.entries(server.memberRoles ?? {})) {
        for (const rid of roleIds ?? []) {
          insertMr.run(server.id, uid, rid);
        }
      }
    });
    tx();
  }

  public deleteServer(serverId: string): void {
    this.db.prepare('DELETE FROM servers WHERE id = ?').run(serverId);
  }

  public findChannel(channelId: string): { server: Server; channel: Channel } | null {
    const chRow = this.db.prepare('SELECT server_id FROM channels WHERE id = ?').get(channelId) as
      | { server_id: string }
      | undefined;
    if (!chRow) return null;
    const server = this.getServerById(chRow.server_id);
    if (!server) return null;
    const channel = server.channels.find((c) => c.id === channelId);
    if (!channel) return null;
    return { server, channel };
  }

  public updateChannelRoomState(channelId: string, roomState: RoomState): void {
    this.db
      .prepare('UPDATE channels SET room_state_json = ? WHERE id = ?')
      .run(JSON.stringify(roomState), channelId);
  }

  // ---------- Custom Emojis ----------
  public getAllCustomEmojis(): CustomEmoji[] {
    const rows = this.db.prepare('SELECT * FROM custom_emojis ORDER BY rowid ASC').all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      code: String(r.code),
      label: String(r.label),
      glyph: String(r.glyph),
      color: String(r.color),
      bgColor: String(r.bg_color),
      animation: r.animation as EmojiAnimation,
      createdBy: String(r.created_by),
    }));
  }

  public saveCustomEmoji(emoji: CustomEmoji): void {
    this.db
      .prepare(
        `INSERT INTO custom_emojis (id, code, label, glyph, color, bg_color, animation, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           code = excluded.code,
           label = excluded.label,
           glyph = excluded.glyph,
           color = excluded.color,
           bg_color = excluded.bg_color,
           animation = excluded.animation`
      )
      .run(emoji.id, emoji.code, emoji.label, emoji.glyph, emoji.color, emoji.bgColor, emoji.animation, emoji.createdBy);
  }

  public getCustomEmojiById(id: string): CustomEmoji | null {
    const r = this.db.prepare('SELECT * FROM custom_emojis WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      code: String(r.code),
      label: String(r.label),
      glyph: String(r.glyph),
      color: String(r.color),
      bgColor: String(r.bg_color),
      animation: r.animation as EmojiAnimation,
      createdBy: String(r.created_by),
    };
  }

  public deleteCustomEmoji(id: string): void {
    this.db.prepare('DELETE FROM custom_emojis WHERE id = ?').run(id);
  }

  // ---------- Messages ----------
  public saveMessage(msg: ChatMessage): void {
    this.db
      .prepare(
        `INSERT INTO messages (id, channel_id, author_id, content, created_at, reactions_json, reply_to_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           content = excluded.content,
           reactions_json = excluded.reactions_json,
           reply_to_id = excluded.reply_to_id`
      )
      .run(
        msg.id,
        msg.channelId,
        msg.authorId,
        msg.content,
        msg.createdAt,
        JSON.stringify(msg.reactions ?? []),
        msg.replyToId ?? null
      );
    // Keep up to 500 most recent messages per channel
    this.db
      .prepare(
        `DELETE FROM messages WHERE channel_id = ? AND id NOT IN (
           SELECT id FROM messages WHERE channel_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 500
         )`
      )
      .run(msg.channelId, msg.channelId);
  }

  public getMessageById(channelId: string, messageId: string): ChatMessage | null {
    const r = this.db
      .prepare('SELECT * FROM messages WHERE channel_id = ? AND id = ?')
      .get(channelId, messageId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      channelId: String(r.channel_id),
      authorId: String(r.author_id),
      content: String(r.content),
      createdAt: Number(r.created_at),
      reactions: safeJsonParse<MessageReaction[]>(r.reactions_json as string, []),
      replyToId: r.reply_to_id ? String(r.reply_to_id) : null,
    };
  }

  public getChannelMessages(channelId: string, limit = 300): ChatMessage[] {
    const rows = this.db
      .prepare('SELECT * FROM (SELECT * FROM messages WHERE channel_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?) ORDER BY created_at ASC, rowid ASC')
      .all(channelId, limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      channelId: String(r.channel_id),
      authorId: String(r.author_id),
      content: String(r.content),
      createdAt: Number(r.created_at),
      reactions: safeJsonParse<MessageReaction[]>(r.reactions_json as string, []),
      replyToId: r.reply_to_id ? String(r.reply_to_id) : null,
    }));
  }

  public getAllMessagesGrouped(): Record<string, ChatMessage[]> {
    const out: Record<string, ChatMessage[]> = {};
    const rows = this.db
      .prepare('SELECT * FROM messages ORDER BY created_at ASC, rowid ASC')
      .all() as Array<Record<string, unknown>>;
    for (const r of rows) {
      const cid = String(r.channel_id);
      if (!out[cid]) out[cid] = [];
      out[cid].push({
        id: String(r.id),
        channelId: cid,
        authorId: String(r.author_id),
        content: String(r.content),
        createdAt: Number(r.created_at),
        reactions: safeJsonParse<MessageReaction[]>(r.reactions_json as string, []),
        replyToId: r.reply_to_id ? String(r.reply_to_id) : null,
      });
    }
    return out;
  }

  public deleteMessage(channelId: string, messageId: string): void {
    this.db.prepare('DELETE FROM messages WHERE channel_id = ? AND id = ?').run(channelId, messageId);
  }

  public clearLastMessages(channelId: string, count: number): string[] {
    const rows = this.db
      .prepare('SELECT id FROM messages WHERE channel_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?')
      .all(channelId, count) as Array<{ id: string }>;
    const del = this.db.prepare('DELETE FROM messages WHERE id = ?');
    const tx = this.db.transaction(() => {
      for (const r of rows) del.run(r.id);
    });
    tx();
    return rows.map((r) => r.id);
  }

  // ---------- Direct Messages ----------
  public saveDirectMessage(dm: DirectMessage): void {
    this.db
      .prepare(
        `INSERT INTO direct_messages (id, thread_key, from_user_id, to_user_id, content, created_at, reactions_json)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           content = excluded.content,
           reactions_json = excluded.reactions_json`
      )
      .run(dm.id, dm.threadKey, dm.fromUserId, dm.toUserId, dm.content, dm.createdAt, JSON.stringify(dm.reactions ?? []));
  }

  public getDirectMessageById(threadKey: string, messageId: string): DirectMessage | null {
    const r = this.db
      .prepare('SELECT * FROM direct_messages WHERE thread_key = ? AND id = ?')
      .get(threadKey, messageId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      threadKey: String(r.thread_key),
      fromUserId: String(r.from_user_id),
      toUserId: String(r.to_user_id),
      content: String(r.content),
      createdAt: Number(r.created_at),
      reactions: safeJsonParse<MessageReaction[]>(r.reactions_json as string, []),
    };
  }

  public getDirectMessagesForUser(userId: string): Record<string, DirectMessage[]> {
    const out: Record<string, DirectMessage[]> = {};
    const rows = this.db
      .prepare(
        'SELECT * FROM direct_messages WHERE from_user_id = ? OR to_user_id = ? ORDER BY created_at ASC, rowid ASC'
      )
      .all(userId, userId) as Array<Record<string, unknown>>;
    for (const r of rows) {
      const tk = String(r.thread_key);
      if (!out[tk]) out[tk] = [];
      out[tk].push({
        id: String(r.id),
        threadKey: tk,
        fromUserId: String(r.from_user_id),
        toUserId: String(r.to_user_id),
        content: String(r.content),
        createdAt: Number(r.created_at),
        reactions: safeJsonParse<MessageReaction[]>(r.reactions_json as string, []),
      });
    }
    return out;
  }

  // ---------- Friends ----------
  public getFriendsOf(userId: string): string[] {
    const rows = this.db.prepare('SELECT friend_id FROM friends WHERE user_id = ?').all(userId) as Array<{
      friend_id: string;
    }>;
    return rows.map((r) => r.friend_id);
  }

  public addFriendship(a: string, b: string): void {
    const stmt = this.db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)');
    const tx = this.db.transaction(() => {
      stmt.run(a, b);
      stmt.run(b, a);
    });
    tx();
  }

  public removeFriendship(a: string, b: string): void {
    const stmt = this.db.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?');
    const tx = this.db.transaction(() => {
      stmt.run(a, b);
      stmt.run(b, a);
    });
    tx();
  }

  public getFriendRequestsForUser(userId: string): FriendRequest[] {
    const rows = this.db
      .prepare('SELECT * FROM friend_requests WHERE from_user_id = ? OR to_user_id = ? ORDER BY created_at DESC')
      .all(userId, userId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      fromUserId: String(r.from_user_id),
      toUserId: String(r.to_user_id),
      createdAt: Number(r.created_at),
    }));
  }

  public findFriendRequestByPair(fromUserId: string, toUserId: string): FriendRequest | null {
    const r = this.db
      .prepare('SELECT * FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?')
      .get(fromUserId, toUserId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      fromUserId: String(r.from_user_id),
      toUserId: String(r.to_user_id),
      createdAt: Number(r.created_at),
    };
  }

  public findFriendRequestByIdForRecipient(id: string, toUserId: string): FriendRequest | null {
    const r = this.db
      .prepare('SELECT * FROM friend_requests WHERE id = ? AND to_user_id = ?')
      .get(id, toUserId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      fromUserId: String(r.from_user_id),
      toUserId: String(r.to_user_id),
      createdAt: Number(r.created_at),
    };
  }

  public saveFriendRequest(fr: FriendRequest): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO friend_requests (id, from_user_id, to_user_id, created_at) VALUES (?, ?, ?, ?)`
      )
      .run(fr.id, fr.fromUserId, fr.toUserId, fr.createdAt);
  }

  public deleteFriendRequest(id: string): void {
    this.db.prepare('DELETE FROM friend_requests WHERE id = ?').run(id);
  }

  // ---------- Cinema State & Library ----------
  public getCinemaState(channelId: string): CinemaState {
    const r = this.db
      .prepare('SELECT * FROM cinema_states WHERE channel_id = ?')
      .get(channelId) as Record<string, unknown> | undefined;
    if (!r) {
      const fresh: CinemaState = {
        channelId,
        sourceType: null,
        src: null,
        title: null,
        isPlaying: false,
        currentTime: 0,
        updatedAt: Date.now(),
        updatedBy: null,
        playbackRate: 1,
        duration: null,
        seq: 1,
      };
      this.saveCinemaState(fresh);
      return fresh;
    }
    return {
      channelId: String(r.channel_id),
      sourceType: r.source_type === 'upload' || r.source_type === 'url' ? r.source_type : null,
      src: r.src ? String(r.src) : null,
      title: r.title ? String(r.title) : null,
      isPlaying: Boolean(r.is_playing),
      currentTime: Number(r.current_time ?? 0),
      updatedAt: Number(r.updated_at ?? Date.now()),
      updatedBy: r.updated_by ? String(r.updated_by) : null,
      playbackRate: Number(r.playback_rate ?? 1),
      duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
      seq: Number(r.seq ?? 1),
    };
  }

  public getAllCinemaStates(): Record<string, CinemaState> {
    const out: Record<string, CinemaState> = {};
    const rows = this.db.prepare('SELECT * FROM cinema_states').all() as Array<Record<string, unknown>>;
    for (const r of rows) {
      const cid = String(r.channel_id);
      out[cid] = {
        channelId: cid,
        sourceType: r.source_type === 'upload' || r.source_type === 'url' ? r.source_type : null,
        src: r.src ? String(r.src) : null,
        title: r.title ? String(r.title) : null,
        isPlaying: Boolean(r.is_playing),
        currentTime: Number(r.current_time ?? 0),
        updatedAt: Number(r.updated_at ?? Date.now()),
        updatedBy: r.updated_by ? String(r.updated_by) : null,
        playbackRate: Number(r.playback_rate ?? 1),
        duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
        seq: Number(r.seq ?? 1),
      };
    }
    return out;
  }

  public saveCinemaState(st: CinemaState): void {
    this.db
      .prepare(
        `INSERT INTO cinema_states (
          channel_id, source_type, src, title, is_playing, current_time,
          updated_at, updated_by, playback_rate, duration, seq
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(channel_id) DO UPDATE SET
          source_type = excluded.source_type,
          src = excluded.src,
          title = excluded.title,
          is_playing = excluded.is_playing,
          current_time = excluded.current_time,
          updated_at = excluded.updated_at,
          updated_by = excluded.updated_by,
          playback_rate = excluded.playback_rate,
          duration = excluded.duration,
          seq = excluded.seq`
      )
      .run(
        st.channelId,
        st.sourceType,
        st.src,
        st.title,
        st.isPlaying ? 1 : 0,
        st.currentTime,
        st.updatedAt,
        st.updatedBy,
        st.playbackRate,
        st.duration ?? null,
        st.seq
      );
  }

  public addCinemaLibraryItem(item: CinemaLibraryItem): void {
    this.db
      .prepare(
        `INSERT INTO cinema_library (
          id, channel_id, source_type, src, file_name, mime_type,
          size_bytes, title, duration, added_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          duration = excluded.duration`
      )
      .run(
        item.id,
        item.channelId,
        item.sourceType,
        item.src,
        item.fileName ?? null,
        item.mimeType ?? null,
        item.sizeBytes ?? null,
        item.title,
        item.duration ?? null,
        item.addedBy,
        item.createdAt
      );
  }

  public getCinemaLibrary(channelId: string): CinemaLibraryItem[] {
    const rows = this.db
      .prepare('SELECT * FROM cinema_library WHERE channel_id = ? ORDER BY created_at DESC')
      .all(channelId) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      id: String(r.id),
      channelId: String(r.channel_id),
      sourceType: r.source_type === 'upload' ? 'upload' : 'url',
      src: String(r.src),
      fileName: r.file_name ? String(r.file_name) : null,
      mimeType: r.mime_type ? String(r.mime_type) : null,
      sizeBytes: r.size_bytes !== null && r.size_bytes !== undefined ? Number(r.size_bytes) : null,
      title: String(r.title),
      duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
      addedBy: String(r.added_by),
      createdAt: Number(r.created_at),
    }));
  }

  public getCinemaLibraryItem(channelId: string, itemId: string): CinemaLibraryItem | null {
    const r = this.db
      .prepare('SELECT * FROM cinema_library WHERE channel_id = ? AND id = ?')
      .get(channelId, itemId) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      channelId: String(r.channel_id),
      sourceType: r.source_type === 'upload' ? 'upload' : 'url',
      src: String(r.src),
      fileName: r.file_name ? String(r.file_name) : null,
      mimeType: r.mime_type ? String(r.mime_type) : null,
      sizeBytes: r.size_bytes !== null && r.size_bytes !== undefined ? Number(r.size_bytes) : null,
      title: String(r.title),
      duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : null,
      addedBy: String(r.added_by),
      createdAt: Number(r.created_at),
    };
  }

  public deleteCinemaLibraryItem(channelId: string, itemId: string): void {
    this.db.prepare('DELETE FROM cinema_library WHERE channel_id = ? AND id = ?').run(channelId, itemId);
  }

  public isCinemaSrcReferenced(src: string): boolean {
    const inStates = (
      this.db.prepare('SELECT COUNT(*) as c FROM cinema_states WHERE src = ?').get(src) as { c: number }
    ).c;
    const inLib = (
      this.db.prepare('SELECT COUNT(*) as c FROM cinema_library WHERE src = ?').get(src) as { c: number }
    ).c;
    return inStates > 0 || inLib > 0;
  }

  // ---------- Music States ----------
  public getMusicState(channelId: string): MusicState {
    const r = this.db
      .prepare('SELECT state_json FROM music_states WHERE channel_id = ?')
      .get(channelId) as { state_json: string } | undefined;
    if (r) {
      const parsed = safeJsonParse<MusicState | null>(r.state_json, null);
      if (parsed) return parsed;
    }
    const fresh: MusicState = {
      channelId,
      isPlaying: false,
      isPaused: false,
      currentTrack: null,
      queue: [],
      volume: 0.48,
      loopMode: 'off',
      startedAt: null,
      pausedAtSec: 0,
      updatedBy: null,
    };
    this.saveMusicState(fresh);
    return fresh;
  }

  public getAllMusicStates(): Record<string, MusicState> {
    const out: Record<string, MusicState> = {};
    const rows = this.db.prepare('SELECT channel_id, state_json FROM music_states').all() as Array<{
      channel_id: string;
      state_json: string;
    }>;
    for (const r of rows) {
      const parsed = safeJsonParse<MusicState | null>(r.state_json, null);
      if (parsed) out[r.channel_id] = parsed;
    }
    return out;
  }

  public saveMusicState(ms: MusicState): void {
    this.db
      .prepare(
        `INSERT INTO music_states (channel_id, state_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(channel_id) DO UPDATE SET
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      )
      .run(ms.channelId, JSON.stringify(ms), Date.now());
  }

  // ---------- Wedding States ----------
  public getWeddingState(channelId: string): WeddingState {
    const r = this.db
      .prepare('SELECT state_json FROM wedding_states WHERE channel_id = ?')
      .get(channelId) as { state_json: string } | undefined;
    if (r) {
      const parsed = safeJsonParse<WeddingState | null>(r.state_json, null);
      if (parsed) return parsed;
    }
    const fresh: WeddingState = {
      channelId,
      officiantUserId: null,
      partner1UserId: null,
      partner2UserId: null,
      step: 0,
      askActive: false,
      responses: {},
      bannerText: null,
      marriedAt: null,
    };
    this.saveWeddingState(fresh);
    return fresh;
  }

  public getAllWeddingStates(): Record<string, WeddingState> {
    const out: Record<string, WeddingState> = {};
    const rows = this.db.prepare('SELECT channel_id, state_json FROM wedding_states').all() as Array<{
      channel_id: string;
      state_json: string;
    }>;
    for (const r of rows) {
      const parsed = safeJsonParse<WeddingState | null>(r.state_json, null);
      if (parsed) out[r.channel_id] = parsed;
    }
    return out;
  }

  public saveWeddingState(st: WeddingState): void {
    this.db
      .prepare(
        `INSERT INTO wedding_states (channel_id, state_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(channel_id) DO UPDATE SET
           state_json = excluded.state_json,
           updated_at = excluded.updated_at`
      )
      .run(st.channelId, JSON.stringify(st), Date.now());
  }

  // ---------- App Settings ----------
  public getSetting<T>(key: string, fallback: T): T {
    const r = this.db.prepare('SELECT value_json FROM app_settings WHERE key = ?').get(key) as
      | { value_json: string }
      | undefined;
    return r ? safeJsonParse<T>(r.value_json, fallback) : fallback;
  }

  public setSetting(key: string, value: unknown): void {
    this.db
      .prepare(
        `INSERT INTO app_settings (key, value_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = excluded.updated_at`
      )
      .run(key, JSON.stringify(value), Date.now());
  }

  // ---------- World Studio Bundles (djhac-only mutations enforced in server.ts) ----------
  public getStudioBundle(channelId: string): RoomStudioBundle {
    const r = this.db
      .prepare('SELECT bundle_json, updated_by, updated_at FROM world_studio_states WHERE channel_id = ?')
      .get(channelId) as { bundle_json: string; updated_by: string | null; updated_at: number } | undefined;
    if (r) {
      const parsed = safeJsonParse<RoomStudioBundle | null>(r.bundle_json, null);
      if (parsed && Array.isArray(parsed.objects) && Array.isArray(parsed.scripts) && Array.isArray(parsed.bindings)) {
        return {
          ...parsed,
          version: 1,
          channelId,
          updatedBy: r.updated_by ?? parsed.updatedBy ?? null,
          updatedAt: r.updated_at || parsed.updatedAt || Date.now(),
        };
      }
    }
    return {
      version: 1,
      channelId,
      objects: [],
      scripts: [],
      bindings: [],
      updatedAt: 0,
      updatedBy: null,
    };
  }

  public getAllStudioBundles(): Record<string, RoomStudioBundle> {
    const out: Record<string, RoomStudioBundle> = {};
    const rows = this.db
      .prepare('SELECT channel_id, bundle_json, updated_by, updated_at FROM world_studio_states')
      .all() as Array<{ channel_id: string; bundle_json: string; updated_by: string | null; updated_at: number }>;
    for (const r of rows) {
      const parsed = safeJsonParse<RoomStudioBundle | null>(r.bundle_json, null);
      if (parsed && Array.isArray(parsed.objects) && Array.isArray(parsed.scripts) && Array.isArray(parsed.bindings)) {
        out[r.channel_id] = {
          ...parsed,
          version: 1,
          channelId: r.channel_id,
          updatedBy: r.updated_by ?? parsed.updatedBy ?? null,
          updatedAt: r.updated_at || parsed.updatedAt || Date.now(),
        };
      }
    }
    return out;
  }

  public saveStudioBundle(bundle: RoomStudioBundle, updatedBy: string): RoomStudioBundle {
    const now = Date.now();
    const saved: RoomStudioBundle = {
      ...bundle,
      version: 1,
      updatedBy,
      updatedAt: now,
    };
    this.db
      .prepare(
        `INSERT INTO world_studio_states (channel_id, bundle_json, updated_by, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(channel_id) DO UPDATE SET
           bundle_json = excluded.bundle_json,
           updated_by = excluded.updated_by,
           updated_at = excluded.updated_at`
      )
      .run(saved.channelId, JSON.stringify(saved), updatedBy, now);
    return saved;
  }
}
