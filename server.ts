import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import path from 'path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { AccessToken } from 'livekit-server-sdk';
import { WebSocket, WebSocketServer } from 'ws';
import {
  CINEMA_MIME_BY_EXT,
  DATA_DIR,
  DB_PATH,
  DEFAULT_MINGLE_ICON_URL,
  defaultServerRoles,
  MINGLE_OWNER_USERNAME,
  MingleDatabase,
  resolveExistingUploadPath,
  resolveUploadFilePath,
  UPLOAD_DIR,
  type StoredUser,
} from './db.ts';
import {
  BUILTIN_EMOJIS,
  DEFAULT_AVATAR,
  defaultPropsForTheme,
  dmThreadKey,
  MUSIC_TRACKS,
  safeColor,
} from './src/catalog.ts';
import { sanitizeClientBundle } from './src/three/studioRuntime.ts';
import {
  compileMflow,
  MFLOW_SYSTEM_PROMPT,
  toMflowSlug,
  type MflowRoomObjectRef,
} from './src/three/mingleflow.ts';
import {
  generateCombinedMflowSource,
  generateLayoutTsSource,
  safeRoomFileId,
} from './src/world/codegen.ts';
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
  EmoteType,
  FriendRequest,
  LightingMood,
  MusicState,
  MusicTrack,
  PropType,
  RingStyle,
  RoomPresence,
  RoomProp,
  RoomState,
  RoomTheme,
  Server,
  ServerRole,
  UserProfile,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE_NAME = 'mingle_session';
const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60; // 30 days

const mdb = new MingleDatabase();

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sig, () => {
    mdb.close();
    process.exit(0);
  });
}

function isCinemaAdmin(user: { username?: string; role?: string } | null | undefined): boolean {
  return Boolean(
    user &&
      typeof user.username === 'string' &&
      user.username.toLowerCase() === MINGLE_OWNER_USERNAME
  );
}

// Strict World Studio gate: ONLY the exact username 'djhac' (case-insensitive).
// General admins, moderators, server owners, and all other accounts are rejected with 403.
function isWorldStudioOwner(user: { username?: string } | null | undefined): boolean {
  return Boolean(
    user &&
      typeof user.username === 'string' &&
      user.username.toLowerCase() === 'djhac'
  );
}

const STUDIO_AI_SCHEMA = {
  type: 'object',
  properties: {
    fileName: { type: 'string' },
    code: { type: 'string' },
    trigger: { type: 'string', enum: ['onClick', 'onNear', 'onTick'] },
    summary: { type: 'string' },
  },
  required: ['fileName', 'code', 'trigger', 'summary'],
  additionalProperties: false,
} as const;

function isValidServerIconUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 480_000) return false;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp|gif)$/.test(value)) {
    return true;
  }
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function isServerAdminOrOwner(srv: Server, user: StoredUser): boolean {
  if (srv.id === 'srv-mingle' && user.username.toLowerCase() === MINGLE_OWNER_USERNAME) {
    return true;
  }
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

function removeUnreferencedUpload(src: string | null | undefined): void {
  if (!src || !src.startsWith('/api/cinema/files/')) return;
  if (mdb.isCinemaSrcReferenced(src)) return;
  const fileName = path.basename(src.replace('/api/cinema/files/', '').split('?')[0]);
  const filePath = resolveUploadFilePath(fileName);
  if (filePath && fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // ignore cleanup error
    }
  }
}

const VALID_ANIMATIONS = new Set<EmojiAnimation>([
  'bounce',
  'spin',
  'pulse',
  'wiggle',
  'float',
  'rainbow',
  'shake',
  'flash',
]);

const VALID_RINGS = new Set<RingStyle>(['none', 'gold', 'aurora', 'sunset', 'emerald', 'prism']);
const VALID_THEMES = new Set<RoomTheme>(['world', 'mountain', 'city', 'rooftop', 'arcade', 'beach', 'cabin', 'park', 'salon', 'wedding']);
const VALID_MOODS = new Set<LightingMood>(['day', 'sunset', 'twilight', 'night']);
const VALID_EMOTES = new Set<EmoteType>(['wave', 'dance', 'clap', 'laugh', 'jump', 'heart', 'propose', 'guitar']);
const VALID_PROP_TYPES = new Set<PropType>([
  'sofa',
  'table',
  'lamp',
  'plant',
  'arcade',
  'boombox',
  'campfire',
  'rug',
  'beanbag',
  'sign',
  'chair',
  'bookshelf',
  'bench',
  'tree',
  'fountain',
  'gazebo',
  'guitar',
  'chess',
  'pingpong',
  'arch',
  'podium',
  'lantern',
  'flowers',
]);

const VALID_HATS = new Set(['none', 'crown', 'beanie', 'headphones', 'wizard', 'halo', 'bucket', 'tophat', 'catears']);
const VALID_EYEWEAR = new Set(['none', 'round', 'aviators', 'vrvisor', 'starshades', 'monocle']);
const VALID_NECKWEAR = new Set(['none', 'bowtie', 'scarf', 'chain', 'collar', 'cape']);
const VALID_BACK = new Set(['none', 'wings', 'jetpack', 'backpack', 'notes', 'starhalo']);
const VALID_HAIR = new Set(['bald', 'spiky', 'bob', 'curly', 'bun', 'sidepart']);
const VALID_EYES = new Set(['friendly', 'happy', 'cool', 'wide', 'wink']);

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function createInviteCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function clampString(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, max);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeAvatar(raw: unknown, fallback: AvatarConfig = DEFAULT_AVATAR): AvatarConfig {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    skinColor: safeColor(String(obj.skinColor ?? ''), fallback.skinColor),
    shirtColor: safeColor(String(obj.shirtColor ?? ''), fallback.shirtColor),
    accentColor: safeColor(String(obj.accentColor ?? ''), fallback.accentColor),
    hairColor: safeColor(String(obj.hairColor ?? ''), fallback.hairColor),
    hatColor: safeColor(String(obj.hatColor ?? ''), fallback.hatColor),
    hairStyle: VALID_HAIR.has(String(obj.hairStyle)) ? (obj.hairStyle as AvatarConfig['hairStyle']) : fallback.hairStyle,
    eyeStyle: VALID_EYES.has(String(obj.eyeStyle)) ? (obj.eyeStyle as AvatarConfig['eyeStyle']) : fallback.eyeStyle,
    hat: VALID_HATS.has(String(obj.hat)) ? (obj.hat as AvatarConfig['hat']) : fallback.hat,
    eyewear: VALID_EYEWEAR.has(String(obj.eyewear)) ? (obj.eyewear as AvatarConfig['eyewear']) : fallback.eyewear,
    neckwear: VALID_NECKWEAR.has(String(obj.neckwear)) ? (obj.neckwear as AvatarConfig['neckwear']) : fallback.neckwear,
    backItem: VALID_BACK.has(String(obj.backItem)) ? (obj.backItem as AvatarConfig['backItem']) : fallback.backItem,
  };
}

function sanitizeProps(raw: unknown): RoomProp[] {
  if (!Array.isArray(raw)) return [];
  const out: RoomProp[] = [];
  for (const item of raw.slice(0, 90)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = String(obj.type);
    if (!VALID_PROP_TYPES.has(type as PropType)) continue;
    out.push({
      id: clampString(obj.id, 40) || createId('prop'),
      type: type as PropType,
      x: clampNumber(obj.x, -48, 48, 0),
      y: clampNumber(obj.y, 0, 5, 0),
      z: clampNumber(obj.z, -48, 48, 0),
      rotation: clampNumber(obj.rotation, -Math.PI * 2, Math.PI * 2, 0),
      color: safeColor(String(obj.color ?? ''), '#5b7cfa'),
      scale: clampNumber(obj.scale, 0.5, 2.5, 1),
    });
  }
  return out;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const isSecureContext =
    req.secure || fwdProto === 'https' || req.hostname === 'localhost' || req.hostname === '127.0.0.1';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    'HttpOnly',
  ];
  if (isSecureContext) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const fwdProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const isSecureContext =
    req.secure || fwdProto === 'https' || req.hostname === 'localhost' || req.hostname === '127.0.0.1';
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'Max-Age=0', 'HttpOnly'];
  if (isSecureContext) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const tok = header.slice(7).trim();
  return tok.length > 0 ? tok : null;
}

function extractCookieToken(req: http.IncomingMessage): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const tok = cookies[SESSION_COOKIE_NAME];
  return tok && tok.length >= 16 ? tok : null;
}

function hasValidCsrfCheck(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'Mingle') return true;
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function makePublicUser(u: StoredUser, onlineIds: Set<string>, activeChannelByUser: Map<string, string>): UserProfile {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio,
    statusText: u.statusText,
    avatar: u.avatar,
    badges: u.badges,
    ringStyle: u.ringStyle,
    bannerGradient: u.bannerGradient,
    nameColor: u.nameColor,
    partnerName: u.partnerName ?? null,
    createdAt: u.createdAt,
    online: onlineIds.has(u.id),
    activeChannelId: activeChannelByUser.get(u.id) ?? null,
  };
}

// Live ephemeral network presence (non-persistent socket state only)
const socketsByUser = new Map<string, Set<WebSocket>>();
const userBySocket = new Map<WebSocket, string>();
const roomPresence = new Map<string, Map<string, RoomPresence>>();
const activeChannelByUser = new Map<string, string>();

function autoEnrollInMingleLounge(user: StoredUser): void {
  const mainSrv = mdb.getServerById('srv-mingle');
  if (!mainSrv) return;
  if (!mainSrv.roles || mainSrv.roles.length === 0) {
    mainSrv.roles = defaultServerRoles();
  }
  if (!mainSrv.memberRoles) mainSrv.memberRoles = {};
  if (mainSrv.iconUrl === undefined) {
    mainSrv.iconUrl = DEFAULT_MINGLE_ICON_URL;
  }

  let changed = false;
  if (user.username.toLowerCase() === MINGLE_OWNER_USERNAME) {
    if (mainSrv.ownerId !== user.id) {
      mainSrv.ownerId = user.id;
      changed = true;
    }
    const list = mainSrv.memberRoles[user.id] ?? [];
    if (!list.includes('role-owner') && mainSrv.roles.some((r) => r.id === 'role-owner')) {
      mainSrv.memberRoles[user.id] = ['role-owner', ...list];
      changed = true;
    }
  } else if (!mainSrv.memberRoles[user.id] || mainSrv.memberRoles[user.id].length === 0) {
    mainSrv.memberRoles[user.id] = ['role-member'];
    changed = true;
  }
  if (changed) {
    mdb.saveServer(mainSrv);
    broadcastAll('server:upserted', mainSrv);
  }
}

function sanitizeMusicTrack(raw: unknown, addedBy?: string): MusicTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const kind = obj.kind === 'url' ? 'url' : 'synth';
  if (kind === 'url') {
    const url = clampString(obj.url, 400);
    if (!/^https?:\/\//i.test(url)) return null;
    return {
      id: clampString(obj.id, 48) || createId('url'),
      title: clampString(obj.title, 64) || 'Custom Audio',
      artist: clampString(obj.artist, 40) || 'Direct Stream',
      durationSec: clampNumber(obj.durationSec, 10, 3600, 240),
      genre: clampString(obj.genre, 28) || 'Stream',
      kind: 'url',
      url,
      addedBy,
    };
  }
  const byId = MUSIC_TRACKS.find((t) => t.id === obj.id || t.preset === obj.preset);
  if (!byId) return null;
  return { ...byId, addedBy };
}

function findTrackByQuery(query: string, addedBy: string): MusicTrack | null {
  const q = query.trim();
  if (!q) return { ...MUSIC_TRACKS[0], addedBy };
  if (/^https?:\/\//i.test(q)) {
    const name = q.split('/').pop()?.split('?')[0]?.slice(0, 32) || 'Custom Audio';
    return {
      id: createId('url'),
      title: name,
      artist: 'Direct Stream',
      durationSec: 240,
      genre: 'Custom URL',
      kind: 'url',
      url: q,
      addedBy,
    };
  }
  const ql = q.toLowerCase();
  const exact = MUSIC_TRACKS.find(
    (t) =>
      t.preset?.toLowerCase() === ql ||
      t.id.toLowerCase() === ql ||
      t.title.toLowerCase().includes(ql) ||
      t.genre.toLowerCase().includes(ql)
  );
  if (exact) return { ...exact, addedBy };
  if (/sleep|chill|study|relax|beat/.test(ql)) return { ...MUSIC_TRACKS[0], addedBy };
  if (/neon|drive|retro|arcade|80s/.test(ql)) return { ...MUSIC_TRACKS[2], addedBy };
  if (/star|sad|calm|keys/.test(ql)) return { ...MUSIC_TRACKS[3], addedBy };
  if (/fire|camp|guitar|tlou|last of us|folk/.test(ql)) return { ...MUSIC_TRACKS[4], addedBy };
  if (/marry|love|harp|ceremony|bride|groom/.test(ql)) return { ...MUSIC_TRACKS[6], addedBy };
  if (/beach|summer|wave/.test(ql)) return { ...MUSIC_TRACKS[7], addedBy };
  return null;
}

function advanceMusicTrack(st: MusicState): MusicTrack | null {
  if (st.loopMode === 'track' && st.currentTrack) {
    st.startedAt = Date.now();
    st.pausedAtSec = 0;
    st.isPlaying = true;
    st.isPaused = false;
    return st.currentTrack;
  }
  if (st.loopMode === 'queue' && st.currentTrack) {
    st.queue.push(st.currentTrack);
  }
  const next = st.queue.shift() ?? null;
  st.currentTrack = next;
  if (next) {
    st.isPlaying = true;
    st.isPaused = false;
    st.startedAt = Date.now();
    st.pausedAtSec = 0;
  } else {
    st.isPlaying = false;
    st.isPaused = false;
    st.startedAt = null;
    st.pausedAtSec = 0;
  }
  return next;
}

function applyMusicAction(
  channelId: string,
  actorName: string,
  action: string,
  data: Record<string, unknown>
): MusicState {
  const st = mdb.getMusicState(channelId);
  st.updatedBy = actorName;

  if (action === 'play' || action === 'play_now') {
    const tr = sanitizeMusicTrack(data.track, actorName);
    if (tr) {
      if (action === 'play_now' || !st.currentTrack || !st.isPlaying) {
        st.currentTrack = tr;
        st.isPlaying = true;
        st.isPaused = false;
        st.startedAt = Date.now();
        st.pausedAtSec = 0;
      } else {
        st.queue.push(tr);
      }
    }
  } else if (action === 'pause') {
    if (st.isPlaying && !st.isPaused && st.startedAt) {
      st.pausedAtSec = Math.max(0, (Date.now() - st.startedAt) / 1000);
      st.isPaused = true;
    }
  } else if (action === 'resume') {
    if (st.currentTrack && st.isPaused) {
      st.isPlaying = true;
      st.isPaused = false;
      st.startedAt = Date.now() - st.pausedAtSec * 1000;
    }
  } else if (action === 'skip') {
    advanceMusicTrack(st);
  } else if (action === 'stop') {
    st.isPlaying = false;
    st.isPaused = false;
    st.currentTrack = null;
    st.queue = [];
    st.startedAt = null;
    st.pausedAtSec = 0;
  } else if (action === 'volume') {
    st.volume = clampNumber(data.volume, 0, 1, st.volume);
  } else if (action === 'loop') {
    const mode = String(data.mode ?? '');
    if (mode === 'off' || mode === 'track' || mode === 'queue') {
      st.loopMode = mode;
    }
  } else if (action === 'shuffle') {
    for (let i = st.queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [st.queue[i], st.queue[j]] = [st.queue[j], st.queue[i]];
    }
  } else if (action === 'remove_queue') {
    const idx = Math.floor(clampNumber(data.index, 0, 200, -1));
    if (idx >= 0 && idx < st.queue.length) {
      st.queue.splice(idx, 1);
    }
  }

  mdb.saveMusicState(st);
  broadcastAll('music:updated', st);
  return st;
}

function postBotMessage(channelId: string, botId: 'system' | 'music-bot', content: string): void {
  const msg: ChatMessage = {
    id: createId('msg'),
    channelId,
    authorId: botId,
    content,
    createdAt: Date.now(),
    reactions: [],
  };
  mdb.saveMessage(msg);
  broadcastAll('message:created', msg);
}

const BOT_JOKES = [
  'Why do programmers prefer dark mode? Because light attracts bugs!',
  'Why did the scarecrow win an award? He was outstanding in his field.',
  'I told my friend a joke about Wi-Fi… not sure if they got the signal.',
  'Why don’t skeletons fight each other? They don’t have the guts.',
  'What do you call a bear with no teeth? A gummy bear!',
];

const BOT_QUOTES = [
  '"Distance means so little when someone means so much."',
  '"Every love story is beautiful, but ours is my favorite."',
  '"Under the same sky, listening to the same song — never really apart."',
  '"Good friends are like stars: you don’t always see them, but they’re always there."',
  '"Stay cozy, be kind, and never skip the campfire song."',
];

const EIGHT_BALL = [
  'It is certain!',
  'Without a doubt.',
  'Yes — definitely!',
  'Most likely.',
  'Ask again later.',
  'Concentrate and ask again.',
  'Better not tell you now.',
  'My sources say no.',
  'Very doubtful.',
];

// Auto-advance Music Bot tracks when they finish (persisted in SQLite)
setInterval(() => {
  const now = Date.now();
  const states = mdb.getAllMusicStates();
  for (const st of Object.values(states)) {
    if (!st.isPlaying || st.isPaused || !st.currentTrack || !st.startedAt) continue;
    const elapsed = (now - st.startedAt) / 1000;
    if (elapsed >= st.currentTrack.durationSec) {
      advanceMusicTrack(st);
      mdb.saveMusicState(st);
      broadcastAll('music:updated', st);
    }
  }
}, 2000);

function getOnlineUserIds(): Set<string> {
  return new Set(socketsByUser.keys());
}

function allEmojis(): CustomEmoji[] {
  return [...BUILTIN_EMOJIS, ...mdb.getAllCustomEmojis()];
}

function getSerializedPresence(): Record<string, RoomPresence[]> {
  const out: Record<string, RoomPresence[]> = {};
  for (const [chId, usersMap] of roomPresence.entries()) {
    out[chId] = Array.from(usersMap.values());
  }
  return out;
}

function buildBootstrap(userId: string) {
  const onlineIds = getOnlineUserIds();
  const meRecord = mdb.getUserById(userId);
  if (!meRecord) return null;
  const publicUsers = mdb.getAllUsers().map((u) => makePublicUser(u, onlineIds, activeChannelByUser));
  const servers = mdb.getAllServers().sort((a, b) =>
    a.id === 'srv-mingle' ? -1 : b.id === 'srv-mingle' ? 1 : 0
  );
  return {
    me: makePublicUser(meRecord, onlineIds, activeChannelByUser),
    users: publicUsers,
    servers,
    customEmojis: allEmojis(),
    messages: mdb.getAllMessagesGrouped(),
    directMessages: mdb.getDirectMessagesForUser(userId),
    roomPresence: getSerializedPresence(),
    onlineUserIds: Array.from(onlineIds),
    friends: mdb.getFriendsOf(userId),
    friendRequests: mdb.getFriendRequestsForUser(userId),
    weddingStates: mdb.getAllWeddingStates(),
    musicStates: mdb.getAllMusicStates(),
    cinemaStates: mdb.getAllCinemaStates(),
  };
}

function broadcastAll(event: string, payload: unknown, except?: WebSocket): void {
  const packet = JSON.stringify({ event, payload });
  for (const wsSet of socketsByUser.values()) {
    for (const ws of wsSet) {
      if (ws === except) continue;
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(packet);
      }
    }
  }
}

function sendToUser(userId: string, event: string, payload: unknown): void {
  const wsSet = socketsByUser.get(userId);
  if (!wsSet) return;
  const packet = JSON.stringify({ event, payload });
  for (const ws of wsSet) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(packet);
    }
  }
}

function sendPacket(ws: WebSocket, event: string, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ event, payload }));
  }
}

function broadcastChannelUsers(channelId: string, event: string, payload: unknown, exceptUserId?: string): void {
  const members = roomPresence.get(channelId);
  if (!members) return;
  for (const uid of members.keys()) {
    if (exceptUserId && uid === exceptUserId) continue;
    sendToUser(uid, event, payload);
  }
}

function issueSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  mdb.createSession(hashToken(token), userId);
  return token;
}

function resolveToken(token: string | null | undefined): StoredUser | null {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  return mdb.getUserBySessionHash(hashToken(token));
}

function leaveCurrentChannel(userId: string): void {
  const prevId = activeChannelByUser.get(userId);
  if (!prevId) return;
  activeChannelByUser.delete(userId);
  const members = roomPresence.get(prevId);
  if (members) {
    members.delete(userId);
    if (members.size === 0) {
      roomPresence.delete(prevId);
    }
  }
  broadcastAll('room:left', { channelId: prevId, userId });
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Security headers suitable for embedded preview iframe
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    usersOnline: socketsByUser.size,
    userCount: mdb.countUsers(),
    serverCount: mdb.countServers(),
  });
});

app.post('/api/auth/register', (req, res) => {
  const rawUsername = clampString(req.body?.username, 25)
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '');
  const displayName = clampString(req.body?.displayName, 32) || rawUsername;
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (rawUsername.length < 2) {
    res.status(400).json({ error: 'Username must be at least 2 characters (letters, numbers, _, ., -).' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: 'Password must be at least 4 characters.' });
    return;
  }
  if (mdb.getUserByUsername(rawUsername)) {
    res.status(409).json({ error: 'That username is already taken.' });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const newUser: StoredUser = {
    id: createId('usr'),
    username: rawUsername,
    displayName,
    bio: 'Hanging out in Mingle.',
    statusText: 'Online & ready to hang out',
    avatar: sanitizeAvatar(req.body?.avatar, {
      ...DEFAULT_AVATAR,
      shirtColor: ['#5b7cfa', '#e06c4d', '#34a88f', '#d9a441', '#7d6ee8', '#d45f82'][
        Math.floor(Math.random() * 6)
      ],
    }),
    badges: ['nitro', 'founder'],
    ringStyle: 'aurora',
    bannerGradient: 'linear-gradient(135deg, #2a427a 0%, #1a2338 100%)',
    nameColor: '#eef1f6',
    createdAt: Date.now(),
    passwordHash: hashPassword(password, salt),
    passwordSalt: salt,
    role: rawUsername === MINGLE_OWNER_USERNAME ? 'admin' : 'user',
    isGuest: false,
  };
  mdb.upsertUser(newUser);
  autoEnrollInMingleLounge(newUser);
  const token = issueSession(newUser.id);
  setSessionCookie(req, res, token);
  const onlineIds = getOnlineUserIds();
  onlineIds.add(newUser.id);
  broadcastAll('user:upserted', makePublicUser(newUser, onlineIds, activeChannelByUser));
  res.json({ token, bootstrap: buildBootstrap(newUser.id) });
});

app.post('/api/auth/login', (req, res) => {
  const rawUsername = clampString(req.body?.username, 25).replace(/^@+/, '').toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = mdb.getUserByUsername(rawUsername);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid username or password.' });
    return;
  }
  autoEnrollInMingleLounge(user);
  const token = issueSession(user.id);
  setSessionCookie(req, res, token);
  res.json({ token, bootstrap: buildBootstrap(user.id) });
});

app.post('/api/auth/guest', (req, res) => {
  const requestedName = clampString(req.body?.displayName, 24);
  const requestedHandle = clampString(req.body?.username, 25)
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const displayName = requestedName || requestedHandle || `Guest ${suffix}`;
  let username = requestedHandle || `guest_${crypto.randomBytes(3).toString('hex')}`;
  if (mdb.getUserByUsername(username)) {
    username = `${username}_${crypto.randomBytes(2).toString('hex')}`;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const randomPassword = crypto.randomBytes(24).toString('hex');
  const shirtPalette = ['#5b7cfa', '#e06c4d', '#34a88f', '#d9a441', '#7d6ee8', '#d45f82'];
  const ringPalette: RingStyle[] = ['gold', 'aurora', 'sunset', 'emerald', 'prism'];

  const guest: StoredUser = {
    id: createId('usr'),
    username,
    displayName,
    bio: 'Visiting Mingle for a hangout.',
    statusText: 'Exploring the 3D rooms',
    avatar: {
      ...DEFAULT_AVATAR,
      shirtColor: shirtPalette[Math.floor(Math.random() * shirtPalette.length)],
      hat: Math.random() > 0.5 ? 'headphones' : 'crown',
      hatColor: '#e8b84b',
    },
    badges: ['nitro'],
    ringStyle: ringPalette[Math.floor(Math.random() * ringPalette.length)],
    bannerGradient: 'linear-gradient(135deg, #2a427a 0%, #1a2338 100%)',
    nameColor: '#eef1f6',
    createdAt: Date.now(),
    passwordHash: hashPassword(randomPassword, salt),
    passwordSalt: salt,
    role: 'user',
    isGuest: true,
  };
  mdb.upsertUser(guest);
  autoEnrollInMingleLounge(guest);
  const token = issueSession(guest.id);
  setSessionCookie(req, res, token);
  const onlineIds = getOnlineUserIds();
  onlineIds.add(guest.id);
  broadcastAll('user:upserted', makePublicUser(guest, onlineIds, activeChannelByUser));
  res.json({ token, bootstrap: buildBootstrap(guest.id) });
});

app.post('/api/auth/logout', (req, res) => {
  const bearer = extractBearer(req);
  const cookieTok = extractCookieToken(req);
  if (!bearer && cookieTok && !hasValidCsrfCheck(req)) {
    res.status(403).json({ error: 'Forbidden request origin.' });
    return;
  }
  const token = bearer || cookieTok;
  if (token) {
    mdb.deleteSession(hashToken(token));
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const bearer = extractBearer(req);
  const cookieTok = extractCookieToken(req);
  const isMutation = !['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase());

  if (!bearer && cookieTok && isMutation && !hasValidCsrfCheck(req)) {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }

  const user = resolveToken(bearer || cookieTok);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  (req as Request & { authUser: StoredUser }).authUser = user;
  next();
}

app.get('/api/bootstrap', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  res.json(buildBootstrap(user.id));
});

app.get('/api/livekit/config', requireAuth, (_req, res) => {
  const url = (process.env.LIVEKIT_URL || '').trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  res.json({ enabled: Boolean(url && apiKey && apiSecret) });
});

app.post('/api/livekit/token', requireAuth, async (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const url = (process.env.LIVEKIT_URL || '').trim();
  const apiKey = (process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET || '').trim();
  if (!url || !apiKey || !apiSecret) {
    res.status(503).json({ error: 'LiveKit SFU is not configured on this server.' });
    return;
  }
  const channelId = clampString(req.body?.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || (found.channel.type !== 'room' && found.channel.type !== 'voice' && found.channel.type !== 'cinema')) {
    res.status(404).json({ error: 'Voice channel not found.' });
    return;
  }
  try {
    const at = new AccessToken(apiKey, apiSecret, {
      identity: user.id,
      name: user.displayName,
      ttl: '2h',
    });
    at.addGrant({
      roomJoin: true,
      room: `mingle-${channelId}`,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });
    const token = await at.toJwt();
    res.json({ token, url, roomName: `mingle-${channelId}` });
  } catch (err) {
    console.error('Failed to mint LiveKit token:', err);
    res.status(500).json({ error: 'Could not generate LiveKit voice token.' });
  }
});

// ==========================================
// Cinema Room — Upload (UPLOAD_DIR), Library, URL, & HTTP Range Streaming (Admin: @djhac only)
// ==========================================

function broadcastCinemaState(st: CinemaState): void {
  broadcastAll('cinema:state', { state: st, serverNow: Date.now() });
}

app.options('/api/cinema/files/:fileName', (_req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  res.status(204).end();
});

app.get('/api/cinema/files/:fileName', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Accept-Ranges, Content-Length');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  const filePath = resolveExistingUploadPath(req.params.fileName);
  if (!filePath || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Video file not found.' });
    return;
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const ext = path.extname(filePath).toLowerCase();
  const contentType = CINEMA_MIME_BY_EXT[ext] || 'video/mp4';
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'public, max-age=3600');

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    const startStr = match[1];
    const endStr = match[2];
    const start = startStr ? parseInt(startStr, 10) : 0;
    const end = endStr ? parseInt(endStr, 10) : fileSize - 1;

    if (Number.isNaN(start) || Number.isNaN(end) || start >= fileSize || start > end || end >= fileSize) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    const stream = fs.createReadStream(filePath, { start, end });
    req.on('close', () => stream.destroy());
    stream.pipe(res);
  } else {
    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    const stream = fs.createReadStream(filePath);
    req.on('close', () => stream.destroy());
    stream.pipe(res);
  }
});

app.get('/api/cinema/:channelId/library', requireAuth, (req, res) => {
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || found.channel.type !== 'cinema') {
    res.status(404).json({ error: 'Cinema room not found.' });
    return;
  }
  res.json({ items: mdb.getCinemaLibrary(channelId) });
});

app.post('/api/cinema/:channelId/library/:itemId/select', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isCinemaAdmin(user)) {
    res.status(403).json({ error: 'Only @djhac can switch cinema videos.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const itemId = clampString(req.params.itemId, 48);
  const item = mdb.getCinemaLibraryItem(channelId, itemId);
  if (!item) {
    res.status(404).json({ error: 'Video not found in library.' });
    return;
  }
  const prev = mdb.getCinemaState(channelId);
  const next: CinemaState = {
    channelId,
    sourceType: item.sourceType,
    src: item.src,
    title: item.title,
    isPlaying: false,
    currentTime: 0,
    updatedAt: Date.now(),
    updatedBy: user.id,
    playbackRate: 1,
    duration: item.duration ?? null,
    seq: (prev.seq || 0) + 1,
  };
  mdb.saveCinemaState(next);
  broadcastCinemaState(next);
  res.json({ state: next, serverNow: Date.now() });
});

app.delete('/api/cinema/:channelId/library/:itemId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isCinemaAdmin(user)) {
    res.status(403).json({ error: 'Only @djhac can delete videos from the library.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const itemId = clampString(req.params.itemId, 48);
  const item = mdb.getCinemaLibraryItem(channelId, itemId);
  if (!item) {
    res.status(404).json({ error: 'Video not found in library.' });
    return;
  }
  mdb.deleteCinemaLibraryItem(channelId, itemId);
  const cur = mdb.getCinemaState(channelId);
  let nextState = cur;
  if (cur.src === item.src) {
    nextState = {
      channelId,
      sourceType: null,
      src: null,
      title: null,
      isPlaying: false,
      currentTime: 0,
      updatedAt: Date.now(),
      updatedBy: user.id,
      playbackRate: 1,
      duration: null,
      seq: (cur.seq || 0) + 1,
    };
    mdb.saveCinemaState(nextState);
    broadcastCinemaState(nextState);
  }
  removeUnreferencedUpload(item.src);
  const items = mdb.getCinemaLibrary(channelId);
  broadcastAll('cinema:library', { channelId, items });
  res.json({ items, state: nextState, serverNow: Date.now() });
});

app.post('/api/cinema/:channelId/upload', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isCinemaAdmin(user)) {
    res.status(403).json({ error: 'Only @djhac can upload or manage cinema videos.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || found.channel.type !== 'cinema') {
    res.status(404).json({ error: 'Cinema room not found.' });
    return;
  }

  const rawHeaderName = String(req.headers['x-file-name'] || req.query.filename || 'movie.mp4');
  let decodedName = 'movie.mp4';
  try {
    decodedName = decodeURIComponent(rawHeaderName);
  } catch {
    decodedName = rawHeaderName;
  }
  const safeOriginal = path.basename(decodedName).slice(0, 120);
  const extRaw = path.extname(safeOriginal).toLowerCase();
  const ext = CINEMA_MIME_BY_EXT[extRaw] ? extRaw : '.mp4';
  const maxBytes = 2 * 1024 * 1024 * 1024; // 2 GB limit
  const declaredSize = Number(req.headers['content-length'] || 0);
  if (declaredSize > maxBytes) {
    res.status(413).json({ error: 'Video file exceeds the 2 GB upload limit.' });
    return;
  }

  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  const fileId = `vid_${crypto.randomBytes(8).toString('hex')}${ext}`;
  const finalPath = resolveUploadFilePath(fileId);
  if (!finalPath) {
    res.status(400).json({ error: 'Invalid upload path.' });
    return;
  }
  const tmpPath = `${finalPath}.part`;

  const writeStream = fs.createWriteStream(tmpPath);
  let bytesReceived = 0;
  let aborted = false;

  const failUpload = (status: number, message: string) => {
    if (aborted) return;
    aborted = true;
    writeStream.destroy();
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
    }
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    }
  };

  req.on('data', (chunk: Buffer) => {
    if (aborted) return;
    bytesReceived += chunk.length;
    if (bytesReceived > maxBytes) {
      failUpload(413, 'Video file exceeds the 2 GB upload limit.');
      req.destroy();
    }
  });

  req.on('aborted', () => failUpload(499, 'Upload cancelled.'));
  req.on('error', () => failUpload(500, 'Upload stream failed.'));
  writeStream.on('error', () => failUpload(500, 'Failed to save video file on server.'));

  req.pipe(writeStream);

  writeStream.on('finish', () => {
    if (aborted) return;
    if (bytesReceived === 0) {
      failUpload(400, 'Uploaded file was empty.');
      return;
    }
    try {
      fs.renameSync(tmpPath, finalPath);
    } catch {
      failUpload(500, 'Failed to finalize uploaded video.');
      return;
    }
    const prev = mdb.getCinemaState(channelId);
    const cleanTitle =
      clampString(safeOriginal.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim(), 90) ||
      'Uploaded Movie';
    const src = `/api/cinema/files/${fileId}`;
    const now = Date.now();
    const libItem: CinemaLibraryItem = {
      id: createId('clib'),
      channelId,
      sourceType: 'upload',
      src,
      fileName: fileId,
      mimeType: CINEMA_MIME_BY_EXT[ext] || 'video/mp4',
      sizeBytes: bytesReceived,
      title: cleanTitle,
      duration: null,
      addedBy: user.id,
      createdAt: now,
    };
    const next: CinemaState = {
      channelId,
      sourceType: 'upload',
      src,
      title: cleanTitle,
      isPlaying: false,
      currentTime: 0,
      updatedAt: now,
      updatedBy: user.id,
      playbackRate: 1,
      duration: null,
      seq: (prev.seq || 0) + 1,
    };
    mdb.addCinemaLibraryItem(libItem);
    mdb.saveCinemaState(next);
    const items = mdb.getCinemaLibrary(channelId);
    broadcastCinemaState(next);
    broadcastAll('cinema:library', { channelId, items });
    res.json({ state: next, library: items, serverNow: now });
  });
});

app.post('/api/cinema/:channelId/url', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isCinemaAdmin(user)) {
    res.status(403).json({ error: 'Only @djhac can set or switch cinema videos.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || found.channel.type !== 'cinema') {
    res.status(404).json({ error: 'Cinema room not found.' });
    return;
  }
  const rawUrl = String(req.body?.url ?? '').trim();
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    res.status(400).json({ error: 'Please paste a valid direct http:// or https:// video URL.' });
    return;
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    res.status(400).json({ error: 'Only http:// and https:// video URLs are allowed.' });
    return;
  }
  const titleRaw = clampString(req.body?.title, 90);
  const fallbackTitle = decodeURIComponent(path.basename(parsedUrl.pathname) || 'Direct Video Stream')
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const title = titleRaw || fallbackTitle || 'Direct Video Stream';
  const src = parsedUrl.toString();
  const now = Date.now();

  const prev = mdb.getCinemaState(channelId);
  const libItem: CinemaLibraryItem = {
    id: createId('clib'),
    channelId,
    sourceType: 'url',
    src,
    fileName: null,
    mimeType: null,
    sizeBytes: null,
    title,
    duration: null,
    addedBy: user.id,
    createdAt: now,
  };
  const next: CinemaState = {
    channelId,
    sourceType: 'url',
    src,
    title,
    isPlaying: false,
    currentTime: 0,
    updatedAt: now,
    updatedBy: user.id,
    playbackRate: 1,
    duration: null,
    seq: (prev.seq || 0) + 1,
  };
  mdb.addCinemaLibraryItem(libItem);
  mdb.saveCinemaState(next);
  const items = mdb.getCinemaLibrary(channelId);
  broadcastCinemaState(next);
  broadcastAll('cinema:library', { channelId, items });
  res.json({ state: next, library: items, serverNow: now });
});

app.delete('/api/cinema/:channelId/media', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isCinemaAdmin(user)) {
    res.status(403).json({ error: 'Only @djhac can remove the cinema video.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || found.channel.type !== 'cinema') {
    res.status(404).json({ error: 'Cinema room not found.' });
    return;
  }
  const prev = mdb.getCinemaState(channelId);
  const next: CinemaState = {
    channelId,
    sourceType: null,
    src: null,
    title: null,
    isPlaying: false,
    currentTime: 0,
    updatedAt: Date.now(),
    updatedBy: user.id,
    playbackRate: 1,
    duration: null,
    seq: (prev.seq || 0) + 1,
  };
  mdb.saveCinemaState(next);
  broadcastCinemaState(next);
  res.json({ state: next, serverNow: Date.now() });
});

// ==========================================
// 3D World Builder & Scripting Studio (STRICT djhac-only mutations)
// ==========================================

app.get('/api/studio/:channelId', requireAuth, (req, res) => {
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || (found.channel.type !== 'room' && found.channel.type !== 'cinema')) {
    res.status(404).json({ error: '3D room not found.' });
    return;
  }
  res.json({ bundle: mdb.getStudioBundle(channelId) });
});

app.put('/api/studio/:channelId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isWorldStudioOwner(user)) {
    res.status(403).json({ error: 'Forbidden: World Studio is locked to djhac only.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || (found.channel.type !== 'room' && found.channel.type !== 'cinema')) {
    res.status(404).json({ error: '3D room not found.' });
    return;
  }
  const sanitized = sanitizeClientBundle(req.body?.bundle ?? req.body, channelId);
  if (!sanitized) {
    res.status(400).json({ error: 'Invalid World Studio bundle payload.' });
    return;
  }
  const saved = mdb.saveStudioBundle(sanitized, user.username);
  broadcastAll('studio:update', { channelId, bundle: saved });
  res.json({ bundle: saved });
});

app.get('/api/studio/:channelId/export', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isWorldStudioOwner(user)) {
    res.status(403).json({ error: 'Forbidden: World Studio export is locked to djhac only.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const bundle = mdb.getStudioBundle(channelId);
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="mingle-studio-${channelId.replace(/[^a-zA-Z0-9_-]/g, '')}.json"`);
  res.send(JSON.stringify(bundle, null, 2));
});

app.post('/api/studio/:channelId/import', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isWorldStudioOwner(user)) {
    res.status(403).json({ error: 'Forbidden: World Studio import is locked to djhac only.' });
    return;
  }
  const channelId = clampString(req.params.channelId, 48);
  const found = mdb.findChannel(channelId);
  if (!found || (found.channel.type !== 'room' && found.channel.type !== 'cinema')) {
    res.status(404).json({ error: '3D room not found.' });
    return;
  }
  const sanitized = sanitizeClientBundle(req.body?.bundle ?? req.body, channelId);
  if (!sanitized) {
    res.status(400).json({ error: 'Invalid World Studio JSON bundle.' });
    return;
  }
  const saved = mdb.saveStudioBundle(sanitized, user.username);
  broadcastAll('studio:update', { channelId, bundle: saved });
  res.json({ bundle: saved });
});

async function githubUpsertFile(opts: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
  content: string;
  message: string;
}): Promise<{ ok: boolean; htmlUrl?: string; error?: string }> {
  const encodedPath = opts.filePath.split('/').map(encodeURIComponent).join('/');
  const baseUrl = `https://api.github.com/repos/${encodeURIComponent(opts.owner)}/${encodeURIComponent(opts.repo)}/contents/${encodedPath}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${opts.token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'mingle-world-studio',
    'Content-Type': 'application/json',
  };
  let existingSha: string | undefined;
  try {
    const getResp = await fetch(`${baseUrl}?ref=${encodeURIComponent(opts.branch)}`, { headers });
    if (getResp.ok) {
      const meta = (await getResp.json()) as { sha?: string };
      if (typeof meta.sha === 'string') existingSha = meta.sha;
    } else if (getResp.status !== 404) {
      const text = await getResp.text().catch(() => '');
      return { ok: false, error: `GitHub GET ${opts.filePath} failed (${getResp.status}): ${text.slice(0, 140)}` };
    }
    const putResp = await fetch(baseUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: opts.message,
        content: Buffer.from(opts.content, 'utf8').toString('base64'),
        branch: opts.branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
    });
    if (!putResp.ok) {
      const text = await putResp.text().catch(() => '');
      return { ok: false, error: `GitHub PUT ${opts.filePath} failed (${putResp.status}): ${text.slice(0, 140)}` };
    }
    const data = (await putResp.json()) as { content?: { html_url?: string }; commit?: { html_url?: string } };
    return { ok: true, htmlUrl: data.commit?.html_url ?? data.content?.html_url };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'GitHub request failed.' };
  }
}

app.post('/api/studio/apply', requireAuth, async (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isWorldStudioOwner(user)) {
    res.status(403).json({ error: 'Forbidden: Apply to Code is locked to djhac only.' });
    return;
  }

  const rawRoomId = String(req.body?.roomId ?? req.body?.channelId ?? req.body?.bundle?.channelId ?? '');
  const safeId = safeRoomFileId(rawRoomId);
  if (!safeId) {
    res.status(400).json({ error: 'Invalid roomId. Only letters, numbers, underscores, and hyphens are allowed.' });
    return;
  }

  const found = mdb.findChannel(safeId);
  if (!found || (found.channel.type !== 'room' && found.channel.type !== 'cinema')) {
    res.status(404).json({ error: '3D room not found.' });
    return;
  }

  const sanitized = sanitizeClientBundle(req.body?.bundle ?? req.body, safeId);
  if (!sanitized) {
    res.status(400).json({ error: 'Invalid World Studio layout or scripts payload.' });
    return;
  }

  // Always save to SQLite & broadcast so connected users update live immediately.
  const saved = mdb.saveStudioBundle(sanitized, user.username);
  broadcastAll('studio:update', { channelId: safeId, bundle: saved });

  const layoutRelPath = `src/world/customLayouts/${safeId}.layout.ts`;
  const mflowRelPath = `src/world/scripts/${safeId}.mflow`;
  const layoutSource = generateLayoutTsSource(safeId, saved.objects, saved.bindings, user.username, saved.overrides ?? []);
  const mflowSource = generateCombinedMflowSource(saved.scripts);

  // Strict directory containment check before writing to disk
  const layoutsDir = path.resolve(process.cwd(), 'src', 'world', 'customLayouts');
  const scriptsDir = path.resolve(process.cwd(), 'src', 'world', 'scripts');
  const layoutAbs = path.resolve(layoutsDir, `${safeId}.layout.ts`);
  const mflowAbs = path.resolve(scriptsDir, `${safeId}.mflow`);

  if (
    !layoutAbs.startsWith(layoutsDir + path.sep) ||
    !mflowAbs.startsWith(scriptsDir + path.sep)
  ) {
    res.status(400).json({ error: 'Rejected unsafe target file path.' });
    return;
  }

  let localWritten = false;
  let localError: string | null = null;
  try {
    fs.mkdirSync(layoutsDir, { recursive: true });
    fs.mkdirSync(scriptsDir, { recursive: true });
    fs.writeFileSync(layoutAbs, layoutSource, 'utf8');
    fs.writeFileSync(mflowAbs, mflowSource, 'utf8');
    localWritten = true;
  } catch (err) {
    localError = err instanceof Error ? err.message : 'Server filesystem is read-only.';
  }

  // Optional GitHub Contents API sync when all four env vars are configured server-side
  const ghToken = process.env.GITHUB_TOKEN?.trim() || '';
  const ghOwner = process.env.GITHUB_OWNER?.trim() || '';
  const ghRepo = process.env.GITHUB_REPO?.trim() || '';
  const ghBranch = process.env.GITHUB_BRANCH?.trim() || '';
  const githubConfigured = Boolean(ghToken && ghOwner && ghRepo && ghBranch);

  let githubPushed = false;
  let githubError: string | null = null;
  const githubCommitUrls: string[] = [];

  if (githubConfigured) {
    const commitMsg = `chore(world-studio): update ${safeId} layout & mflow`;
    const r1 = await githubUpsertFile({
      token: ghToken,
      owner: ghOwner,
      repo: ghRepo,
      branch: ghBranch,
      filePath: layoutRelPath,
      content: layoutSource,
      message: commitMsg,
    });
    const r2 = r1.ok
      ? await githubUpsertFile({
          token: ghToken,
          owner: ghOwner,
          repo: ghRepo,
          branch: ghBranch,
          filePath: mflowRelPath,
          content: mflowSource,
          message: commitMsg,
        })
      : { ok: false, error: r1.error };

    if (r1.ok && r2.ok) {
      githubPushed = true;
      if (r1.htmlUrl) githubCommitUrls.push(r1.htmlUrl);
      if (r2.htmlUrl) githubCommitUrls.push(r2.htmlUrl);
    } else {
      githubError = r1.error || r2.error || 'GitHub sync failed.';
    }
  }

  res.json({
    ok: localWritten || githubPushed,
    bundle: saved,
    localWritten,
    localError,
    githubConfigured,
    githubPushed,
    githubError,
    githubCommitUrls,
    layoutPath: layoutRelPath,
    mflowPath: mflowRelPath,
    layoutSource,
    mflowSource,
  });
});

app.post('/api/studio/ai', requireAuth, async (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  if (!isWorldStudioOwner(user)) {
    res.status(403).json({ error: 'Forbidden: World Studio AI scripting is locked to djhac only.' });
    return;
  }
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim().slice(0, 800) : '';
  if (!prompt) {
    res.status(400).json({ error: 'Enter a scripting prompt first.' });
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    return;
  }
  const rawRoomObjs = Array.isArray(req.body?.roomObjects) ? req.body.roomObjects : [];
  const roomObjects: MflowRoomObjectRef[] = rawRoomObjs.slice(0, 80).map((o: Record<string, unknown>) => {
    const id = String(o?.id || '').slice(0, 64);
    const name = String(o?.name || '').slice(0, 48);
    const prefab = String(o?.prefab || 'cube').slice(0, 24);
    return { id, name, prefab, alias: toMflowSlug(name || prefab) };
  });
  const roomObjectList = roomObjects.length > 0
    ? roomObjects.map((o) => `@${o.alias} (id: ${o.id}, prefab: ${o.prefab}, name: "${o.name}")`).join('\n')
    : '(No spawned studio objects yet — use untargeted `on click { ... }` or `@djhac` for proximity.)';

  const objectContext = req.body?.selectedObject && typeof req.body.selectedObject === 'object'
    ? JSON.stringify({
        alias: `@${toMflowSlug(String(req.body.selectedObject.name || req.body.selectedObject.prefab || 'obj'))}`,
        id: String(req.body.selectedObject.id || '').slice(0, 64),
        name: String(req.body.selectedObject.name || '').slice(0, 48),
        prefab: String(req.body.selectedObject.prefab || '').slice(0, 24),
        lightOn: Boolean(req.body.selectedObject.lightOn),
        color: String(req.body.selectedObject.color || ''),
      })
    : 'none';
  const currentCode = typeof req.body?.currentCode === 'string' ? req.body.currentCode.slice(0, 4000) : '';

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction: `${MFLOW_SYSTEM_PROMPT}\nEnsure fileName ends with ".mflow".`,
      input: `User instruction (English or Persian): ${prompt}\nSelected 3D object: ${objectContext}\nRoom objects available:\n${roomObjectList}\nCurrent .mflow tab:\n${currentCode}`,
      response_format: {
        type: 'json_schema',
        schema: STUDIO_AI_SCHEMA,
      },
    });
    const rawText = (interaction as { output_text?: string; outputs?: Array<{ text?: string }> }).output_text
      ?? (interaction as { outputs?: Array<{ text?: string }> }).outputs?.[0]?.text
      ?? '';
    const parsed = JSON.parse(rawText) as { fileName: string; code: string; trigger: string; summary: string };
    const rawFile = clampString(parsed.fileName || 'script.mflow', 40) || 'script.mflow';
    const fileName = rawFile.endsWith('.mflow') ? rawFile : `${rawFile.replace(/\.[^.]+$/, '')}.mflow`;
    const code = String(parsed.code || '').replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim().slice(0, 24_000);
    const compiled = compileMflow(code, roomObjects, { strictRefs: false });
    const safeTrigger = ['onClick', 'onNear', 'onTick'].includes(parsed.trigger) ? parsed.trigger : 'onClick';
    res.json({
      fileName,
      code,
      trigger: safeTrigger,
      summary: clampString(parsed.summary || 'Generated MingleFlow script', 160),
      ok: compiled.ok,
      diagnostics: compiled.diagnostics,
      ast: compiled.program,
    });
  } catch (err) {
    console.error('[Studio AI]', err);
    res.status(502).json({
      error: err instanceof Error ? `AI generation failed: ${err.message}` : 'AI generation failed.',
    });
  }
});

app.get('/api/users', requireAuth, (_req, res) => {
  const onlineIds = getOnlineUserIds();
  res.json({ users: mdb.getAllUsers().map((u) => makePublicUser(u, onlineIds, activeChannelByUser)) });
});

app.patch('/api/profile', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const body = req.body ?? {};
  if (typeof body.displayName === 'string' && body.displayName.trim().length > 0) {
    user.displayName = clampString(body.displayName, 32);
  }
  if (typeof body.bio === 'string') {
    user.bio = clampString(body.bio, 180);
  }
  if (typeof body.statusText === 'string') {
    user.statusText = clampString(body.statusText, 64);
  }
  if (body.avatar) {
    user.avatar = sanitizeAvatar(body.avatar, user.avatar);
  }
  if (Array.isArray(body.badges)) {
    user.badges = body.badges
      .filter((b: unknown): b is string => typeof b === 'string' && b.length <= 20)
      .slice(0, 4);
  }
  if (typeof body.ringStyle === 'string' && VALID_RINGS.has(body.ringStyle as RingStyle)) {
    user.ringStyle = body.ringStyle as RingStyle;
  }
  if (
    typeof body.bannerGradient === 'string' &&
    /^linear-gradient\(\d{1,3}deg,\s*#[0-9a-fA-F]{6}\s+\d{1,3}%,\s*#[0-9a-fA-F]{6}\s+\d{1,3}%\)$/.test(
      body.bannerGradient.trim()
    )
  ) {
    user.bannerGradient = body.bannerGradient.trim();
  }
  if (typeof body.nameColor === 'string') {
    user.nameColor = safeColor(body.nameColor, user.nameColor);
  }
  mdb.upsertUser(user);
  const pub = makePublicUser(user, getOnlineUserIds(), activeChannelByUser);
  broadcastAll('user:upserted', pub);
  res.json({ user: pub });
});

app.post('/api/servers', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const name = clampString(req.body?.name, 40);
  if (name.length < 2) {
    res.status(400).json({ error: 'Server name must be at least 2 characters.' });
    return;
  }
  const theme: RoomTheme = VALID_THEMES.has(req.body?.theme) ? req.body.theme : 'rooftop';
  const serverId = createId('srv');
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const server: Server = {
    id: serverId,
    name,
    iconText: initials || 'SV',
    iconColor: safeColor(String(req.body?.iconColor ?? ''), '#5b7cfa'),
    bannerTint: 'linear-gradient(135deg, #2a427a 0%, #1d222e 100%)',
    inviteCode: createInviteCode(),
    ownerId: user.id,
    boostCount: 0,
    boosters: [],
    description: clampString(req.body?.description, 160) || 'A fresh hangout server.',
    createdAt: Date.now(),
    channels: [
      { id: createId('ch'), serverId, name: 'general', type: 'text', topic: `Welcome to ${name}!` },
      { id: createId('ch'), serverId, name: 'Voice Chat', type: 'voice', topic: 'Jump in and talk.' },
      {
        id: createId('ch'),
        serverId,
        name: 'Hangout Room',
        type: 'room',
        topic: 'Customizable 3D hangout room with proximity audio.',
        roomState: {
          theme,
          mood: 'twilight',
          spatialRadius: 10,
          ambientAudio: true,
          props: defaultPropsForTheme(theme),
        },
      },
    ],
    roles: defaultServerRoles(),
    memberRoles: { [user.id]: ['role-owner'] },
  };
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ server });
});

app.post('/api/servers/join', requireAuth, (req, res) => {
  const code = clampString(req.body?.inviteCode, 16).toUpperCase();
  const server = mdb.getServerByInviteCode(code);
  if (!server) {
    res.status(404).json({ error: 'No server found with that invite code.' });
    return;
  }
  res.json({ server });
});

app.patch('/api/servers/:id', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can change server settings.' });
    return;
  }
  const body = req.body ?? {};
  if (typeof body.name === 'string' && body.name.trim().length >= 2) {
    server.name = clampString(body.name, 40);
  }
  if (typeof body.description === 'string') {
    server.description = clampString(body.description, 180);
  }
  if (typeof body.iconText === 'string' && body.iconText.trim().length > 0) {
    server.iconText = clampString(body.iconText, 3).toUpperCase();
  }
  if (typeof body.iconColor === 'string') {
    server.iconColor = safeColor(body.iconColor, server.iconColor);
  }
  if (body.iconUrl === null || body.iconUrl === '') {
    server.iconUrl = '';
  } else if (typeof body.iconUrl === 'string') {
    const trimmed = body.iconUrl.trim();
    if (!isValidServerIconUrl(trimmed)) {
      res.status(400).json({ error: 'Invalid server picture. Please upload a PNG, JPG, WebP, or GIF image.' });
      return;
    }
    server.iconUrl = trimmed;
  }
  if (
    typeof body.bannerTint === 'string' &&
    /^linear-gradient\(\d{1,3}deg,\s*#[0-9a-fA-F]{6}\s+\d{1,3}%,\s*#[0-9a-fA-F]{6}\s+\d{1,3}%\)$/.test(
      body.bannerTint.trim()
    )
  ) {
    server.bannerTint = body.bannerTint.trim();
  }
  if (body.regenerateInvite === true) {
    server.inviteCode = createInviteCode();
  }
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ server });
});

app.post('/api/servers/:id/boost', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  server.boostCount += 1;
  if (!server.boosters.includes(user.id)) {
    server.boosters.push(user.id);
  }
  mdb.saveServer(server);
  if (!user.badges.includes('booster') && user.badges.length < 4) {
    user.badges.push('booster');
    mdb.upsertUser(user);
    broadcastAll('user:upserted', makePublicUser(user, getOnlineUserIds(), activeChannelByUser));
  }
  broadcastAll('server:upserted', server);
  res.json({ server });
});

app.post('/api/servers/:id/channels', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can create channels.' });
    return;
  }
  const typeRaw = String(req.body?.type ?? 'text');
  const type: ChannelType =
    typeRaw === 'voice' || typeRaw === 'room' || typeRaw === 'cinema' ? typeRaw : 'text';
  const rawName = clampString(req.body?.name, 32);
  if (!rawName) {
    res.status(400).json({ error: 'Channel name is required.' });
    return;
  }
  const name = type === 'text' ? rawName.toLowerCase().replace(/[^a-z0-9-_]/g, '-') : rawName;
  const theme: RoomTheme = VALID_THEMES.has(req.body?.theme) ? req.body.theme : 'rooftop';
  const channel: Channel = {
    id: createId('ch'),
    serverId: server.id,
    name: name || 'channel',
    type,
    topic: clampString(req.body?.topic, 120),
    roomState:
      type === 'room'
        ? {
            theme,
            mood: 'twilight',
            spatialRadius: 10,
            ambientAudio: true,
            props: defaultPropsForTheme(theme),
          }
        : undefined,
  };
  server.channels.push(channel);
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ channel, server });
});

app.patch('/api/servers/:id/channels/:channelId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can edit channels.' });
    return;
  }
  const channel = server.channels.find((c) => c.id === req.params.channelId);
  if (!channel) {
    res.status(404).json({ error: 'Channel not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim().length > 0) {
    const raw = clampString(req.body.name, 32);
    channel.name = channel.type === 'text' ? raw.toLowerCase().replace(/[^a-z0-9-_]/g, '-') || channel.name : raw;
  }
  if (typeof req.body?.topic === 'string') {
    channel.topic = clampString(req.body.topic, 140);
  }
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ channel, server });
});

app.delete('/api/servers/:id/channels/:channelId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can delete channels.' });
    return;
  }
  if (server.channels.length <= 1) {
    res.status(400).json({ error: 'A server must keep at least one channel.' });
    return;
  }
  const idx = server.channels.findIndex((c) => c.id === req.params.channelId);
  if (idx === -1) {
    res.status(404).json({ error: 'Channel not found.' });
    return;
  }
  server.channels.splice(idx, 1);
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ ok: true, server });
});

app.delete('/api/servers/:id', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can delete this server.' });
    return;
  }
  if (server.id === 'srv-mingle') {
    res.status(400).json({ error: 'The main Mingle Lounge server cannot be deleted.' });
    return;
  }
  mdb.deleteServer(server.id);
  broadcastAll('server:deleted', { serverId: server.id });
  res.json({ ok: true });
});

// ---- Server Roles Management ----
app.post('/api/servers/:id/roles', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can create roles.' });
    return;
  }
  const name = clampString(req.body?.name, 28);
  if (!name) {
    res.status(400).json({ error: 'Role name is required.' });
    return;
  }
  const color = safeColor(String(req.body?.color ?? ''), '#a78bfa');
  const hoist = req.body?.hoist !== false;
  if (!Array.isArray(server.roles)) server.roles = defaultServerRoles();
  const role: ServerRole = {
    id: createId('role'),
    name,
    color,
    hoist,
    position: server.roles.length,
  };
  server.roles.push(role);
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ role, server });
});

app.patch('/api/servers/:id/roles/:roleId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can edit roles.' });
    return;
  }
  if (!Array.isArray(server.roles)) server.roles = defaultServerRoles();
  const role = server.roles.find((r) => r.id === req.params.roleId);
  if (!role) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }
  if (typeof req.body?.name === 'string' && req.body.name.trim()) {
    role.name = clampString(req.body.name, 28);
  }
  if (typeof req.body?.color === 'string') {
    role.color = safeColor(req.body.color, role.color);
  }
  if (typeof req.body?.hoist === 'boolean') {
    role.hoist = req.body.hoist;
  }
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ role, server });
});

app.delete('/api/servers/:id/roles/:roleId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can delete roles.' });
    return;
  }
  if (!Array.isArray(server.roles)) server.roles = defaultServerRoles();
  const roleId = req.params.roleId;
  server.roles = server.roles.filter((r) => r.id !== roleId);
  if (server.memberRoles) {
    for (const uid of Object.keys(server.memberRoles)) {
      server.memberRoles[uid] = server.memberRoles[uid].filter((id) => id !== roleId);
    }
  }
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ ok: true, server });
});

app.post('/api/servers/:id/members/:userId/roles', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const server = mdb.getServerById(req.params.id);
  if (!server) {
    res.status(404).json({ error: 'Server not found.' });
    return;
  }
  if (!isServerAdminOrOwner(server, user)) {
    res.status(403).json({ error: 'Only the server owner or an Admin can assign roles.' });
    return;
  }
  const targetUserId = clampString(req.params.userId, 48);
  const roleId = clampString(req.body?.roleId, 48);
  if (!Array.isArray(server.roles)) server.roles = defaultServerRoles();
  if (!server.roles.some((r) => r.id === roleId)) {
    res.status(404).json({ error: 'Role not found.' });
    return;
  }
  if (!server.memberRoles) server.memberRoles = {};
  const list = server.memberRoles[targetUserId] ?? [];
  const has = list.includes(roleId);
  const shouldAssign = typeof req.body?.assign === 'boolean' ? req.body.assign : !has;
  server.memberRoles[targetUserId] = shouldAssign
    ? has
      ? list
      : [...list, roleId]
    : list.filter((id) => id !== roleId);
  mdb.saveServer(server);
  broadcastAll('server:upserted', server);
  res.json({ roles: server.memberRoles[targetUserId], server });
});

// ---- Friends System ----
app.post('/api/friends/request', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const rawUsername = clampString(req.body?.username, 28).replace(/^@+/, '').toLowerCase();
  const rawUserId = clampString(req.body?.userId, 48);
  const target = rawUserId ? mdb.getUserById(rawUserId) : mdb.getUserByUsername(rawUsername);

  if (!target) {
    res.status(404).json({ error: `No user found with @${rawUsername || rawUserId}.` });
    return;
  }
  if (target.id === user.id) {
    res.status(400).json({ error: 'You cannot add yourself as a friend.' });
    return;
  }
  if (mdb.getFriendsOf(user.id).includes(target.id)) {
    res.status(409).json({ error: `You are already friends with @${target.username}.` });
    return;
  }
  const reciprocal = mdb.findFriendRequestByPair(target.id, user.id);
  if (reciprocal) {
    mdb.deleteFriendRequest(reciprocal.id);
    mdb.addFriendship(user.id, target.id);
    sendToUser(user.id, 'friend:updated', {
      friends: mdb.getFriendsOf(user.id),
      friendRequests: mdb.getFriendRequestsForUser(user.id),
    });
    sendToUser(target.id, 'friend:updated', {
      friends: mdb.getFriendsOf(target.id),
      friendRequests: mdb.getFriendRequestsForUser(target.id),
    });
    res.json({ status: 'accepted', friendId: target.id });
    return;
  }
  const existing = mdb.findFriendRequestByPair(user.id, target.id);
  if (existing) {
    res.status(409).json({ error: 'Friend request already sent.' });
    return;
  }
  const fr: FriendRequest = {
    id: createId('fr'),
    fromUserId: user.id,
    toUserId: target.id,
    createdAt: Date.now(),
  };
  mdb.saveFriendRequest(fr);
  sendToUser(user.id, 'friend:request', fr);
  sendToUser(target.id, 'friend:request', fr);
  res.json({ status: 'pending', request: fr });
});

app.post('/api/friends/respond', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const requestId = clampString(req.body?.requestId, 48);
  const accept = Boolean(req.body?.accept);
  const reqItem = mdb.findFriendRequestByIdForRecipient(requestId, user.id);
  if (!reqItem) {
    res.status(404).json({ error: 'Friend request not found.' });
    return;
  }
  mdb.deleteFriendRequest(reqItem.id);
  if (accept) {
    mdb.addFriendship(reqItem.fromUserId, reqItem.toUserId);
  }
  for (const uid of [reqItem.fromUserId, reqItem.toUserId]) {
    sendToUser(uid, 'friend:updated', {
      friends: mdb.getFriendsOf(uid),
      friendRequests: mdb.getFriendRequestsForUser(uid),
    });
  }
  res.json({ ok: true, accepted: accept });
});

app.delete('/api/friends/:userId', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const otherId = clampString(req.params.userId, 48);
  mdb.removeFriendship(user.id, otherId);
  for (const uid of [user.id, otherId]) {
    sendToUser(uid, 'friend:updated', {
      friends: mdb.getFriendsOf(uid),
      friendRequests: mdb.getFriendRequestsForUser(uid),
    });
  }
  res.json({ ok: true });
});

app.post('/api/emojis', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const code = clampString(req.body?.code, 24).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const glyph = clampString(req.body?.glyph, 4);
  const label = clampString(req.body?.label, 24) || code;
  const animation = String(req.body?.animation ?? 'bounce') as EmojiAnimation;

  if (code.length < 2) {
    res.status(400).json({ error: 'Emoji shortcode must be at least 2 characters.' });
    return;
  }
  if (!glyph) {
    res.status(400).json({ error: 'Please pick an icon or short text for the emoji.' });
    return;
  }
  if (allEmojis().some((e) => e.code === code)) {
    res.status(409).json({ error: 'That emoji shortcode already exists.' });
    return;
  }

  const emoji: CustomEmoji = {
    id: createId('em'),
    code,
    label,
    glyph,
    color: safeColor(String(req.body?.color ?? ''), '#eef1f6'),
    bgColor: safeColor(String(req.body?.bgColor ?? ''), '#2b3240'),
    animation: VALID_ANIMATIONS.has(animation) ? animation : 'bounce',
    createdBy: user.id,
  };
  mdb.saveCustomEmoji(emoji);
  broadcastAll('emoji:created', emoji);
  res.json({ emoji });
});

app.delete('/api/emojis/:id', requireAuth, (req, res) => {
  const user = (req as Request & { authUser: StoredUser }).authUser;
  const emoji = mdb.getCustomEmojiById(req.params.id);
  if (!emoji) {
    res.status(404).json({ error: 'Custom emoji not found.' });
    return;
  }
  if (emoji.createdBy !== user.id) {
    res.status(403).json({ error: 'Only the creator can remove this emoji.' });
    return;
  }
  mdb.deleteCustomEmoji(emoji.id);
  broadcastAll('emoji:deleted', { id: emoji.id });
  res.json({ ok: true });
});

const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

wss.on('connection', (ws, req) => {
  let authedUserId: string | null = null;

  const registerSocketForUser = (user: StoredUser) => {
    authedUserId = user.id;
    userBySocket.set(ws, user.id);
    if (!socketsByUser.has(user.id)) {
      socketsByUser.set(user.id, new Set());
    }
    socketsByUser.get(user.id)!.add(ws);
    sendPacket(ws, 'auth:ok', { userId: user.id, onlineUserIds: Array.from(getOnlineUserIds()) });
    broadcastAll('user:upserted', makePublicUser(user, getOnlineUserIds(), activeChannelByUser));
  };

  // Auto-authenticate WebSocket via HttpOnly session cookie if present
  const cookieUser = resolveToken(extractCookieToken(req));
  if (cookieUser) {
    registerSocketForUser(cookieUser);
  }

  ws.on('message', (raw) => {
    let parsed: { event?: string; payload?: Record<string, unknown> };
    try {
      parsed = JSON.parse(raw.toString());
    } catch {
      return;
    }
    const event = parsed.event;
    const payload = parsed.payload ?? {};

    if (event === 'auth') {
      const tokenStr = typeof payload.token === 'string' && payload.token.length >= 16
        ? payload.token
        : extractCookieToken(req);
      const user = resolveToken(tokenStr);
      if (!user) {
        sendPacket(ws, 'auth:error', { error: 'Invalid session.' });
        return;
      }
      if (authedUserId === user.id) {
        sendPacket(ws, 'auth:ok', { userId: user.id, onlineUserIds: Array.from(getOnlineUserIds()) });
        return;
      }
      registerSocketForUser(user);
      return;
    }

    if (!authedUserId) return;
    const uid = authedUserId;

    if (event === 'message:send') {
      const channelId = clampString(payload.channelId, 48);
      const content = clampString(payload.content, 1500);
      if (!channelId || !content) return;
      const found = mdb.findChannel(channelId);
      if (!found) return;
      const msg: ChatMessage = {
        id: createId('msg'),
        channelId,
        authorId: uid,
        content,
        createdAt: Date.now(),
        reactions: [],
        replyToId: typeof payload.replyToId === 'string' ? payload.replyToId : null,
      };
      mdb.saveMessage(msg);
      broadcastAll('message:created', msg);

      // Handle Discord-style slash / prefix commands for Mingle Bot & Mingle Music
      if (/^[\/!][a-z0-9]/i.test(content)) {
        const actor = mdb.getUserById(uid);
        if (actor) {
          const parts = content.slice(1).trim().split(/\s+/);
          const cmd = (parts[0] ?? '').toLowerCase();
          const args = parts.slice(1);
          const argText = args.join(' ').trim();
          const targetMusicChannel = activeChannelByUser.get(uid) || 'ch-voice-chill';
          const targetMusicChannelName =
            mdb.findChannel(targetMusicChannel)?.channel.name ?? 'Voice Lounge';

          if (cmd === 'help') {
            postBotMessage(
              channelId,
              'system',
              '🤖 **Mingle Bot Commands:** `/ping`, `/roll [sides]`, `/flip`, `/8ball <q>`, `/hug @u`, `/kiss @u`, `/ship @a @b`, `/poll q | a, b`, `/joke`, `/quote`, `/serverinfo`, `/userinfo [@u]`, `/clear [n]`\n🎵 **Mingle Music Bot:** `/play <song or URL>`, `/pause`, `/resume`, `/skip`, `/stop`, `/queue`, `/np`, `/volume <0-100>`, `/loop [off|track|queue]`, `/shuffle`, `/tracks`'
            );
          } else if (cmd === 'ping') {
            postBotMessage(channelId, 'system', `🏓 Pong! Mingle Bot is online (${getOnlineUserIds().size} members active).`);
          } else if (cmd === 'roll') {
            const sides = Math.floor(clampNumber(Number(args[0]) || 100, 2, 10000, 100));
            const res = Math.floor(Math.random() * sides) + 1;
            postBotMessage(channelId, 'system', `🎲 ${actor.displayName} rolled **${res}** (1–${sides}).`);
          } else if (cmd === 'flip') {
            const side = Math.random() < 0.5 ? 'Heads' : 'Tails';
            postBotMessage(channelId, 'system', `🪙 ${actor.displayName} flipped a coin: **${side}**!`);
          } else if (cmd === '8ball') {
            const ans = EIGHT_BALL[Math.floor(Math.random() * EIGHT_BALL.length)];
            postBotMessage(channelId, 'system', `🎱 ${argText ? `"${argText}" → ` : ''}**${ans}**`);
          } else if (cmd === 'hug') {
            postBotMessage(channelId, 'system', `🤗 ${actor.displayName} gave ${argText || 'everyone'} a giant warm hug!`);
          } else if (cmd === 'kiss') {
            postBotMessage(channelId, 'system', `💋 ${actor.displayName} sent a sweet kiss to ${argText || 'their sweetheart'}! :heart_pulse:`);
          } else if (cmd === 'ship') {
            const a = args[0] || actor.displayName;
            const b = args[1] || actor.partnerName || 'their crush';
            let hash = 0;
            const combo = [a.toLowerCase(), b.toLowerCase()].sort().join('+');
            for (let i = 0; i < combo.length; i++) hash = (hash * 31 + combo.charCodeAt(i)) % 101;
            const score = Math.max(25, hash);
            const hearts = score >= 80 ? '💞 Soulmates!' : score >= 55 ? '💕 Great spark!' : '💛 Growing strong!';
            postBotMessage(channelId, 'system', `💘 Love meter for **${a}** × **${b}**: **${score}%** — ${hearts}`);
          } else if (cmd === 'poll') {
            const [qPart, optsPart] = argText.split('|');
            const question = (qPart ?? '').trim() || 'Quick Poll';
            const opts = (optsPart ?? 'Yes, No')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 4);
            const emojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣'];
            const lines = opts.map((o, i) => `${emojis[i]} ${o}`).join('\n');
            postBotMessage(channelId, 'system', `📊 **Poll by ${actor.displayName}:** ${question}\n${lines}`);
          } else if (cmd === 'joke') {
            postBotMessage(channelId, 'system', `😄 ${BOT_JOKES[Math.floor(Math.random() * BOT_JOKES.length)]}`);
          } else if (cmd === 'quote') {
            postBotMessage(channelId, 'system', `✨ ${BOT_QUOTES[Math.floor(Math.random() * BOT_QUOTES.length)]}`);
          } else if (cmd === 'serverinfo') {
            const srv = found.server;
            postBotMessage(
              channelId,
              'system',
              `🏠 **${srv.name}** · ${mdb.countUsers()} members (${getOnlineUserIds().size} online) · ${srv.channels.length} channels · Boosts: **${srv.boostCount}** · Invite: \`${srv.inviteCode}\``
            );
          } else if (cmd === 'userinfo') {
            const targetHandle = (args[0] ?? '').replace(/^@+/, '').toLowerCase();
            const targetUser = targetHandle
              ? mdb.getAllUsers().find(
                  (u) => u.username.toLowerCase() === targetHandle || u.displayName.toLowerCase() === targetHandle
                ) ?? actor
              : actor;
            const online = getOnlineUserIds().has(targetUser.id) ? 'Online' : 'Offline';
            postBotMessage(
              channelId,
              'system',
              `👤 **${targetUser.displayName}** (@${targetUser.username}) · ${online} · Badges: ${targetUser.badges.length}${targetUser.partnerName ? ` · Partner: ${targetUser.partnerName}` : ''}`
            );
          } else if (cmd === 'clear') {
            if (!isServerAdminOrOwner(found.server, actor)) {
              postBotMessage(channelId, 'system', '🔒 Only the server **Owner** or **Admins** can use `/clear`.');
            } else {
              const count = Math.floor(clampNumber(Number(args[0]) || 10, 1, 30, 10));
              const removedIds = mdb.clearLastMessages(channelId, count);
              for (const mid of removedIds) {
                broadcastAll('message:deleted', { channelId, messageId: mid });
              }
              postBotMessage(channelId, 'system', `🧹 Cleared ${removedIds.length} message(s).`);
            }
          } else if (cmd === 'tracks') {
            const list = MUSIC_TRACKS.map((t) => `• **${t.title}** (${t.genre}) — \`/play ${t.preset}\``).join('\n');
            postBotMessage(channelId, 'music-bot', `🎶 **Built-in Mingle Radio:**\n${list}\nOr paste any direct \`.mp3\` / \`.ogg\` URL!`);
          } else if (cmd === 'play') {
            const track = findTrackByQuery(argText, actor.displayName);
            if (!track) {
              postBotMessage(
                channelId,
                'music-bot',
                `❓ Couldn't find "${argText}". Try \`/tracks\` or presets like \`/play lofi\`, \`/play rain\`, \`/play piano\`, \`/play campfire\`, \`/play jazz\`, \`/play synthwave\`, \`/play wedding\`, or a direct .mp3 URL.`
              );
            } else {
              const prevPlaying = Boolean(mdb.getMusicState(targetMusicChannel).isPlaying);
              applyMusicAction(targetMusicChannel, actor.displayName, 'play', { track });
              postBotMessage(
                channelId,
                'music-bot',
                prevPlaying
                  ? `➕ Queued **${track.title}** (${track.genre}) in **${targetMusicChannelName}**!`
                  : `🎵 Now playing **${track.title}** (${track.genre}) in **${targetMusicChannelName}**! :vibe_notes:`
              );
            }
          } else if (cmd === 'pause') {
            applyMusicAction(targetMusicChannel, actor.displayName, 'pause', {});
            postBotMessage(channelId, 'music-bot', `⏸️ Paused playback in **${targetMusicChannelName}**.`);
          } else if (cmd === 'resume') {
            applyMusicAction(targetMusicChannel, actor.displayName, 'resume', {});
            postBotMessage(channelId, 'music-bot', `▶️ Resumed playback in **${targetMusicChannelName}**.`);
          } else if (cmd === 'skip') {
            const st = applyMusicAction(targetMusicChannel, actor.displayName, 'skip', {});
            postBotMessage(
              channelId,
              'music-bot',
              st.currentTrack
                ? `⏭️ Skipped! Now playing **${st.currentTrack.title}**.`
                : '⏭️ Skipped! The queue is now empty.'
            );
          } else if (cmd === 'stop') {
            applyMusicAction(targetMusicChannel, actor.displayName, 'stop', {});
            postBotMessage(channelId, 'music-bot', `⏹️ Stopped music and cleared the queue in **${targetMusicChannelName}**.`);
          } else if (cmd === 'queue') {
            const st = mdb.getMusicState(targetMusicChannel);
            if (!st.currentTrack && st.queue.length === 0) {
              postBotMessage(channelId, 'music-bot', `📭 Queue is empty in **${targetMusicChannelName}**. Try \`/play lofi\`.`);
            } else {
              const qLines = st.queue.map((t, i) => `${i + 1}. **${t.title}** (${t.genre})`).join('\n');
              postBotMessage(
                channelId,
                'music-bot',
                `🎶 **Now Playing:** ${st.currentTrack?.title ?? 'None'}\n${qLines || '_No upcoming tracks._'}`
              );
            }
          } else if (cmd === 'np') {
            const st = mdb.getMusicState(targetMusicChannel);
            postBotMessage(
              channelId,
              'music-bot',
              st.currentTrack
                ? `🎧 **Now Playing** in **${targetMusicChannelName}**: **${st.currentTrack.title}** (${st.currentTrack.genre}) · Vol ${Math.round(st.volume * 100)}% · Loop: ${st.loopMode}`
                : 'Nothing is playing right now. Type `/play lofi` to start!'
            );
          } else if (cmd === 'volume') {
            const pct = clampNumber(Number(args[0]), 0, 100, 50);
            applyMusicAction(targetMusicChannel, actor.displayName, 'volume', { volume: pct / 100 });
            postBotMessage(channelId, 'music-bot', `🔊 Volume set to **${Math.round(pct)}%** in **${targetMusicChannelName}**.`);
          } else if (cmd === 'loop') {
            const raw = (args[0] ?? '').toLowerCase();
            const mode = raw === 'track' || raw === 'queue' || raw === 'off'
              ? raw
              : mdb.getMusicState(targetMusicChannel).loopMode === 'off'
                ? 'track'
                : 'off';
            applyMusicAction(targetMusicChannel, actor.displayName, 'loop', { mode });
            postBotMessage(channelId, 'music-bot', `🔁 Loop mode set to **${mode}**.`);
          } else if (cmd === 'shuffle') {
            applyMusicAction(targetMusicChannel, actor.displayName, 'shuffle', {});
            postBotMessage(channelId, 'music-bot', '🔀 Shuffled the upcoming queue!');
          }
        }
      }
      return;
    }

    if (event === 'message:react') {
      const channelId = clampString(payload.channelId, 48);
      const messageId = clampString(payload.messageId, 48);
      const code = clampString(payload.code, 28);
      const msg = mdb.getMessageById(channelId, messageId);
      if (!msg || !code) return;
      let r = msg.reactions.find((item) => item.code === code);
      if (!r) {
        r = { code, userIds: [uid] };
        msg.reactions.push(r);
      } else if (r.userIds.includes(uid)) {
        r.userIds = r.userIds.filter((id) => id !== uid);
        if (r.userIds.length === 0) {
          msg.reactions = msg.reactions.filter((item) => item.code !== code);
        }
      } else {
        r.userIds.push(uid);
      }
      mdb.saveMessage(msg);
      broadcastAll('message:updated', msg);
      return;
    }

    if (event === 'message:delete') {
      const channelId = clampString(payload.channelId, 48);
      const messageId = clampString(payload.messageId, 48);
      const msg = mdb.getMessageById(channelId, messageId);
      if (!msg) return;
      const actor = mdb.getUserById(uid);
      const found = mdb.findChannel(channelId);
      const canModerate = Boolean(found && actor && isServerAdminOrOwner(found.server, actor));
      if (msg.authorId !== uid && !canModerate) return;
      mdb.deleteMessage(channelId, messageId);
      broadcastAll('message:deleted', { channelId, messageId });
      return;
    }

    if (event === 'dm:send') {
      const toUserId = clampString(payload.toUserId, 48);
      const content = clampString(payload.content, 1500);
      if (!toUserId || !content || !mdb.getUserById(toUserId)) return;
      const threadKey = dmThreadKey(uid, toUserId);
      const dm: DirectMessage = {
        id: createId('dm'),
        threadKey,
        fromUserId: uid,
        toUserId,
        content,
        createdAt: Date.now(),
        reactions: [],
      };
      mdb.saveDirectMessage(dm);
      sendToUser(uid, 'dm:created', dm);
      if (toUserId !== uid) {
        sendToUser(toUserId, 'dm:created', dm);
      }
      return;
    }

    if (event === 'dm:react') {
      const threadKey = clampString(payload.threadKey, 100);
      const messageId = clampString(payload.messageId, 48);
      const code = clampString(payload.code, 28);
      if (!threadKey.split('__').includes(uid)) return;
      const dm = mdb.getDirectMessageById(threadKey, messageId);
      if (!dm || !code) return;
      let r = dm.reactions.find((item) => item.code === code);
      if (!r) {
        r = { code, userIds: [uid] };
        dm.reactions.push(r);
      } else if (r.userIds.includes(uid)) {
        r.userIds = r.userIds.filter((id) => id !== uid);
        if (r.userIds.length === 0) {
          dm.reactions = dm.reactions.filter((item) => item.code !== code);
        }
      } else {
        r.userIds.push(uid);
      }
      mdb.saveDirectMessage(dm);
      for (const p of threadKey.split('__')) {
        sendToUser(p, 'dm:updated', dm);
      }
      return;
    }

    if (event === 'typing:channel') {
      const channelId = clampString(payload.channelId, 48);
      broadcastAll('typing:channel', { channelId, userId: uid }, ws);
      return;
    }

    if (event === 'typing:dm') {
      const toUserId = clampString(payload.toUserId, 48);
      sendToUser(toUserId, 'typing:dm', { fromUserId: uid });
      return;
    }

    if (event === 'room:join') {
      const channelId = clampString(payload.channelId, 48);
      const found = mdb.findChannel(channelId);
      if (!found || (found.channel.type !== 'room' && found.channel.type !== 'voice' && found.channel.type !== 'cinema')) {
        return;
      }
      leaveCurrentChannel(uid);
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.4 + Math.random() * 1.4;
      const presence: RoomPresence = {
        userId: uid,
        channelId,
        x: Math.cos(angle) * radius,
        y: 0,
        z: 2.2 + Math.sin(angle) * radius,
        yaw: Math.PI,
        speaking: false,
        muted: Boolean(payload.muted),
        deafened: Boolean(payload.deafened),
        audioLevel: 0,
      };
      if (!roomPresence.has(channelId)) {
        roomPresence.set(channelId, new Map());
      }
      roomPresence.get(channelId)!.set(uid, presence);
      activeChannelByUser.set(uid, channelId);
      broadcastAll('room:joined', presence);
      return;
    }

    if (event === 'room:leave') {
      leaveCurrentChannel(uid);
      return;
    }

    if (event === 'room:move') {
      const channelId = activeChannelByUser.get(uid);
      if (!channelId) return;
      const members = roomPresence.get(channelId);
      const current = members?.get(uid);
      if (!current) return;
      current.x = clampNumber(payload.x, -48, 48, current.x);
      current.y = clampNumber(payload.y, 0, 3.5, current.y);
      current.z = clampNumber(payload.z, -48, 48, current.z);
      current.yaw = clampNumber(payload.yaw, -Math.PI * 4, Math.PI * 4, current.yaw);
      if (typeof payload.speaking === 'boolean') current.speaking = payload.speaking;
      if (typeof payload.muted === 'boolean') current.muted = payload.muted;
      if (typeof payload.deafened === 'boolean') current.deafened = payload.deafened;
      if (typeof payload.sitting === 'boolean') current.sitting = payload.sitting;
      if (payload.seatPropId === null || typeof payload.seatPropId === 'string') {
        current.seatPropId = payload.seatPropId ? clampString(payload.seatPropId, 40) : null;
      }
      if (typeof payload.playingGuitar === 'boolean') current.playingGuitar = payload.playingGuitar;
      if (typeof payload.audioLevel === 'number') {
        current.audioLevel = clampNumber(payload.audioLevel, 0, 1, 0);
      }
      broadcastAll('room:moved', current, ws);
      return;
    }

    if (event === 'room:emote') {
      const channelId = activeChannelByUser.get(uid);
      if (!channelId) return;
      const current = roomPresence.get(channelId)?.get(uid);
      if (!current) return;
      if (payload.emote === null) {
        current.emote = null;
        current.emoteAt = Date.now();
        current.playingGuitar = false;
        broadcastAll('room:emote', { channelId, userId: uid, emote: null, emoteAt: current.emoteAt });
        return;
      }
      const emote = String(payload.emote ?? '') as EmoteType;
      if (!VALID_EMOTES.has(emote)) return;
      current.emote = emote;
      current.emoteAt = Date.now();
      current.playingGuitar = emote === 'guitar';
      broadcastAll('room:emote', { channelId, userId: uid, emote, emoteAt: current.emoteAt });
      return;
    }

    if (event === 'room:propose') {
      const channelId = activeChannelByUser.get(uid);
      if (!channelId) return;
      const members = roomPresence.get(channelId);
      const fromPres = members?.get(uid);
      const fromUser = mdb.getUserById(uid);
      if (!members || !fromPres || !fromUser) return;

      let targetUserId = typeof payload.targetUserId === 'string' ? clampString(payload.targetUserId, 48) : '';
      if (!targetUserId || targetUserId === uid || !members.has(targetUserId)) {
        let bestDist = Infinity;
        for (const [mid, mp] of members.entries()) {
          if (mid === uid) continue;
          const d = Math.hypot(mp.x - fromPres.x, mp.z - fromPres.z);
          if (d < bestDist) {
            bestDist = d;
            targetUserId = mid;
          }
        }
      }

      fromPres.emote = 'propose';
      fromPres.emoteAt = Date.now();
      broadcastAll('room:emote', { channelId, userId: uid, emote: 'propose', emoteAt: fromPres.emoteAt });

      if (targetUserId && targetUserId !== uid) {
        const proposal = {
          id: createId('prop'),
          channelId,
          fromUserId: uid,
          toUserId: targetUserId,
          fromName: fromUser.displayName,
          createdAt: Date.now(),
        };
        sendToUser(targetUserId, 'room:proposal', proposal);
        sendToUser(uid, 'room:bubble', {
          channelId,
          userId: uid,
          text: `💍 Offering a ring to ${mdb.getUserById(targetUserId)?.displayName ?? 'you'}...`,
          at: Date.now(),
        });
      }
      return;
    }

    if (event === 'room:proposal_respond') {
      const channelId = activeChannelByUser.get(uid);
      const fromUserId = clampString(payload.fromUserId, 48);
      const accepted = Boolean(payload.accepted);
      const proposalId = clampString(payload.id, 48) || createId('prop');
      const fromUser = mdb.getUserById(fromUserId);
      const toUser = mdb.getUserById(uid);
      if (!channelId || !fromUser || !toUser) return;

      const result = {
        id: proposalId,
        channelId,
        fromUserId,
        toUserId: uid,
        fromName: fromUser.displayName,
        toName: toUser.displayName,
        accepted,
        at: Date.now(),
      };
      broadcastChannelUsers(channelId, 'room:proposal_result', result);

      const fromPres = roomPresence.get(channelId)?.get(fromUserId);
      const toPres = roomPresence.get(channelId)?.get(uid);
      if (accepted) {
        for (const u of [fromUser, toUser]) {
          if (!u.badges.includes('engaged')) {
            u.badges = ['engaged', ...u.badges].slice(0, 4);
          }
        }
        fromUser.partnerName = toUser.displayName;
        toUser.partnerName = fromUser.displayName;
        mdb.upsertUser(fromUser);
        mdb.upsertUser(toUser);
        if (fromPres) {
          fromPres.emote = 'jump';
          fromPres.emoteAt = Date.now();
          broadcastAll('room:emote', { channelId, userId: fromUserId, emote: 'jump', emoteAt: fromPres.emoteAt });
        }
        if (toPres) {
          toPres.emote = 'heart';
          toPres.emoteAt = Date.now();
          broadcastAll('room:emote', { channelId, userId: uid, emote: 'heart', emoteAt: toPres.emoteAt });
        }
        const announce: ChatMessage = {
          id: createId('msg'),
          channelId: 'ch-general',
          authorId: 'system',
          content: `💍 ${toUser.displayName} said YES to ${fromUser.displayName}'s ring proposal! :heart_pulse: :party_pop: :crown_shine:`,
          createdAt: Date.now(),
          reactions: [],
        };
        mdb.saveMessage(announce);
        const online = getOnlineUserIds();
        broadcastAll('user:upserted', makePublicUser(fromUser, online, activeChannelByUser));
        broadcastAll('user:upserted', makePublicUser(toUser, online, activeChannelByUser));
        broadcastAll('message:created', announce);
      } else if (fromPres) {
        fromPres.emote = null;
        broadcastAll('room:emote', { channelId, userId: fromUserId, emote: null, emoteAt: Date.now() });
      }
      return;
    }

    if (event === 'game:event') {
      const channelId = clampString(payload.channelId, 48) || activeChannelByUser.get(uid) || 'ch-salon';
      const kind = clampString(payload.kind, 32);
      if (!kind) return;
      broadcastAll(
        'game:event',
        { channelId, kind, fromUserId: uid, data: payload.data ?? null, at: Date.now() },
        ws
      );
      return;
    }

    // Playable Wedding Officiant Ceremony Controls (persisted in SQLite)
    if (event === 'wedding:action') {
      const channelId = clampString(payload.channelId, 48) || activeChannelByUser.get(uid) || '';
      if (!channelId) return;
      const action = clampString(payload.action, 32);
      const st = mdb.getWeddingState(channelId);
      const actor = mdb.getUserById(uid);
      if (!actor) return;

      const userName = (id: string | null) =>
        id ? mdb.getUserById(id)?.displayName ?? 'Partner' : 'Partner';

      if (action === 'claim_officiant') {
        st.officiantUserId = uid;
        st.bannerText = `🕊️ ${actor.displayName} stepped up to the podium as Wedding Officiant!`;
      } else if (action === 'release_officiant' && st.officiantUserId === uid) {
        st.officiantUserId = null;
        st.bannerText = null;
      } else if (action === 'join_partner1') {
        st.partner1UserId = uid;
        if (st.partner2UserId === uid) st.partner2UserId = null;
        st.bannerText = `${actor.displayName} took their place at the altar!`;
      } else if (action === 'join_partner2') {
        st.partner2UserId = uid;
        if (st.partner1UserId === uid) st.partner1UserId = null;
        st.bannerText = `${actor.displayName} took their place at the altar!`;
      } else if (action === 'set_step' && st.officiantUserId === uid) {
        const step = Math.round(clampNumber(payload.step, 0, 5, 1));
        st.step = step;
        st.askActive = false;
        const p1 = userName(st.partner1UserId);
        const p2 = userName(st.partner2UserId);
        if (step === 1) st.bannerText = `Welcome everyone! We gather today to celebrate ${p1} & ${p2}.`;
        else if (step === 2) st.bannerText = `${p1}, please share your vows from the heart.`;
        else if (step === 3) st.bannerText = `${p2}, please share your vows from the heart.`;
      } else if (action === 'ask_vows' && st.officiantUserId === uid) {
        st.step = 4;
        st.askActive = true;
        st.responses = {};
        const p1 = userName(st.partner1UserId);
        const p2 = userName(st.partner2UserId);
        st.bannerText = `Do you, ${p1} & ${p2}, take each other in love and partnership?`;
      } else if (action === 'pronounce' && st.officiantUserId === uid) {
        st.step = 5;
        st.askActive = false;
        st.marriedAt = Date.now();
        const u1 = st.partner1UserId ? mdb.getUserById(st.partner1UserId) : null;
        const u2 = st.partner2UserId ? mdb.getUserById(st.partner2UserId) : null;
        const p1 = u1?.displayName ?? 'Partner 1';
        const p2 = u2?.displayName ?? 'Partner 2';
        st.bannerText = `💞 By the power vested in ${actor.displayName}, ${p1} & ${p2} are now officially MARRIED!`;

        if (u1) {
          if (!u1.badges.includes('married')) u1.badges = ['married', ...u1.badges].slice(0, 4);
          if (u2) u1.partnerName = u2.displayName;
          mdb.upsertUser(u1);
        }
        if (u2) {
          if (!u2.badges.includes('married')) u2.badges = ['married', ...u2.badges].slice(0, 4);
          if (u1) u2.partnerName = u1.displayName;
          mdb.upsertUser(u2);
        }
        if (!actor.badges.includes('officiant')) {
          actor.badges = ['officiant', ...actor.badges].slice(0, 4);
          mdb.upsertUser(actor);
        }
        const announce: ChatMessage = {
          id: createId('msg'),
          channelId: 'ch-general',
          authorId: 'system',
          content: `💞 Wedding bells! Officiant ${actor.displayName} pronounced ${p1} & ${p2} MARRIED in Starlight Wedding Garden! :heart_pulse: :party_pop: :crown_shine:`,
          createdAt: Date.now(),
          reactions: [],
        };
        mdb.saveMessage(announce);
        const online = getOnlineUserIds();
        if (u1) broadcastAll('user:upserted', makePublicUser(u1, online, activeChannelByUser));
        if (u2) broadcastAll('user:upserted', makePublicUser(u2, online, activeChannelByUser));
        broadcastAll('user:upserted', makePublicUser(actor, online, activeChannelByUser));
        broadcastAll('message:created', announce);
        broadcastAll('wedding:pronounced', { channelId, p1, p2, officiant: actor.displayName, at: Date.now() });
      } else if (action === 'reset') {
        st.step = 0;
        st.askActive = false;
        st.responses = {};
        st.bannerText = null;
        st.marriedAt = null;
      }

      mdb.saveWeddingState(st);
      broadcastAll('wedding:updated', st);
      return;
    }

    if (event === 'wedding:respond') {
      const channelId = clampString(payload.channelId, 48) || activeChannelByUser.get(uid) || '';
      if (!channelId) return;
      const st = mdb.getWeddingState(channelId);
      const accepted = Boolean(payload.accepted);
      st.responses[uid] = accepted;
      const actor = mdb.getUserById(uid);
      st.bannerText = accepted
        ? `💍 ${actor?.displayName ?? 'Partner'} said "I DO!"`
        : `${actor?.displayName ?? 'Partner'} asked to pause a moment.`;
      mdb.saveWeddingState(st);
      broadcastAll('wedding:updated', st);
      return;
    }

    // Real-time synced Music Bot controls from Voice / 3D Room / Sidebar
    if (event === 'music:action') {
      const channelId = clampString(payload.channelId, 48) || activeChannelByUser.get(uid) || 'ch-voice-chill';
      const action = clampString(payload.action, 32);
      const actor = mdb.getUserById(uid);
      applyMusicAction(channelId, actor?.displayName ?? 'Member', action, payload);
      return;
    }

    if (event === 'room:bubble') {
      const channelId = activeChannelByUser.get(uid);
      if (!channelId) return;
      const text = clampString(payload.text, 160);
      if (!text) return;
      const current = roomPresence.get(channelId)?.get(uid);
      if (!current) return;
      current.bubbleText = text;
      current.bubbleAt = Date.now();
      broadcastAll('room:bubble', { channelId, userId: uid, text, at: current.bubbleAt });
      return;
    }

    if (event === 'room:update') {
      const channelId = clampString(payload.channelId, 48);
      const found = mdb.findChannel(channelId);
      if (!found || found.channel.type !== 'room') return;
      const prev: RoomState = found.channel.roomState ?? {
        theme: 'rooftop',
        mood: 'twilight',
        spatialRadius: 12,
        ambientAudio: true,
        props: defaultPropsForTheme('rooftop'),
      };
      const theme: RoomTheme = VALID_THEMES.has(String(payload.theme) as RoomTheme)
        ? (payload.theme as RoomTheme)
        : prev.theme;
      const mood: LightingMood = VALID_MOODS.has(String(payload.mood) as LightingMood)
        ? (payload.mood as LightingMood)
        : prev.mood;
      const next: RoomState = {
        theme,
        mood,
        spatialRadius: clampNumber(payload.spatialRadius, 4, 32, prev.spatialRadius),
        ambientAudio: typeof payload.ambientAudio === 'boolean' ? payload.ambientAudio : prev.ambientAudio,
        props:
          payload.props !== undefined
            ? sanitizeProps(payload.props)
            : theme !== prev.theme
              ? defaultPropsForTheme(theme)
              : prev.props,
      };
      mdb.updateChannelRoomState(channelId, next);
      broadcastAll('room:updated', { serverId: found.server.id, channelId, roomState: next });
      return;
    }

    // WebRTC peer-to-peer signaling strictly relayed to peers in same channel
    if (event === 'rtc:offer' || event === 'rtc:answer' || event === 'rtc:ice') {
      const targetUserId = clampString(payload.targetUserId, 48);
      const channelId = activeChannelByUser.get(uid);
      if (!channelId || !targetUserId || activeChannelByUser.get(targetUserId) !== channelId) {
        return;
      }
      sendToUser(targetUserId, event, {
        fromUserId: uid,
        channelId,
        data: payload.data,
      });
      return;
    }

    // Cinema Room: Late joiner / reconnect sync request
    if (event === 'cinema:request') {
      const channelId = clampString(payload.channelId, 48);
      if (!channelId) return;
      const st = mdb.getCinemaState(channelId);
      sendToUser(uid, 'cinema:state', { state: st, serverNow: Date.now() });
      return;
    }

    // Cinema Room: Synchronized playback control (STRICTLY @djhac only, persisted immediately to SQLite)
    if (event === 'cinema:control') {
      const actor = mdb.getUserById(uid);
      if (!isCinemaAdmin(actor)) {
        sendToUser(uid, 'cinema:error', { message: 'Only @djhac can control cinema playback.' });
        return;
      }
      const channelId = clampString(payload.channelId, 48);
      const found = mdb.findChannel(channelId);
      if (!found || found.channel.type !== 'cinema') return;

      const action = String(payload.action || '');
      const st = mdb.getCinemaState(channelId);
      const now = Date.now();
      const rawTime = Number(payload.currentTime);
      const safeTime = Number.isFinite(rawTime) && rawTime >= 0 ? Math.min(rawTime, 60 * 60 * 12) : st.currentTime;
      const rawDur = Number(payload.duration);
      if (Number.isFinite(rawDur) && rawDur > 0) {
        st.duration = rawDur;
      }

      if (action === 'play') {
        st.isPlaying = true;
        st.currentTime = safeTime;
        st.updatedAt = now;
        st.updatedBy = uid;
        st.seq = (st.seq || 0) + 1;
        mdb.saveCinemaState(st);
        broadcastCinemaState(st);
      } else if (action === 'pause') {
        st.isPlaying = false;
        st.currentTime = safeTime;
        st.updatedAt = now;
        st.updatedBy = uid;
        st.seq = (st.seq || 0) + 1;
        mdb.saveCinemaState(st);
        broadcastCinemaState(st);
      } else if (action === 'seek') {
        st.currentTime = safeTime;
        st.updatedAt = now;
        st.updatedBy = uid;
        st.seq = (st.seq || 0) + 1;
        mdb.saveCinemaState(st);
        broadcastCinemaState(st);
      } else if (action === 'heartbeat') {
        if (st.src) {
          st.currentTime = safeTime;
          st.isPlaying = Boolean(payload.isPlaying);
          st.updatedAt = now;
          st.updatedBy = uid;
          mdb.saveCinemaState(st);
          broadcastCinemaState(st);
        }
      } else if (action === 'duration') {
        mdb.saveCinemaState(st);
        broadcastCinemaState(st);
      }
      return;
    }
  });

  ws.on('close', () => {
    const uid = userBySocket.get(ws);
    if (!uid) return;
    userBySocket.delete(ws);
    const set = socketsByUser.get(uid);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        socketsByUser.delete(uid);
        leaveCurrentChannel(uid);
        const rec = mdb.getUserById(uid);
        if (rec) {
          broadcastAll('user:upserted', makePublicUser(rec, getOnlineUserIds(), activeChannelByUser));
        }
      }
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Mingle server listening on http://0.0.0.0:${PORT}`);
    console.log(`SQLite DB: ${DB_PATH} (DATA_DIR=${DATA_DIR})`);
    console.log(`Uploads: ${UPLOAD_DIR}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Mingle server:', err);
  process.exit(1);
});
