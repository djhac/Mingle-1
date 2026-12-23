export type HatStyle =
  | 'none'
  | 'crown'
  | 'beanie'
  | 'headphones'
  | 'wizard'
  | 'halo'
  | 'bucket'
  | 'tophat'
  | 'catears';

export type EyewearStyle =
  | 'none'
  | 'round'
  | 'aviators'
  | 'vrvisor'
  | 'starshades'
  | 'monocle';

export type NeckwearStyle =
  | 'none'
  | 'bowtie'
  | 'scarf'
  | 'chain'
  | 'collar'
  | 'cape';

export type BackItemStyle =
  | 'none'
  | 'wings'
  | 'jetpack'
  | 'backpack'
  | 'notes'
  | 'starhalo';

export type HairStyle =
  | 'bald'
  | 'spiky'
  | 'bob'
  | 'curly'
  | 'bun'
  | 'sidepart';

export type EyeStyle = 'friendly' | 'happy' | 'cool' | 'wide' | 'wink';

export interface AvatarConfig {
  skinColor: string;
  shirtColor: string;
  accentColor: string;
  hairColor: string;
  hatColor: string;
  hairStyle: HairStyle;
  eyeStyle: EyeStyle;
  hat: HatStyle;
  eyewear: EyewearStyle;
  neckwear: NeckwearStyle;
  backItem: BackItemStyle;
}

export type RingStyle = 'none' | 'gold' | 'aurora' | 'sunset' | 'emerald' | 'prism';

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  statusText: string;
  avatar: AvatarConfig;
  badges: string[];
  ringStyle: RingStyle;
  bannerGradient: string;
  nameColor: string;
  partnerName?: string | null;
  createdAt: number;
  online?: boolean;
  activeChannelId?: string | null;
}

export type EmojiAnimation =
  | 'bounce'
  | 'spin'
  | 'pulse'
  | 'wiggle'
  | 'float'
  | 'rainbow'
  | 'shake'
  | 'flash';

export interface CustomEmoji {
  id: string;
  code: string;
  label: string;
  glyph: string;
  color: string;
  bgColor: string;
  animation: EmojiAnimation;
  createdBy: string;
  builtIn?: boolean;
}

export type ChannelType = 'text' | 'voice' | 'room' | 'cinema';

export type RoomTheme = 'world' | 'mountain' | 'city' | 'rooftop' | 'arcade' | 'beach' | 'cabin' | 'park' | 'salon' | 'wedding';
export type LightingMood = 'day' | 'sunset' | 'twilight' | 'night';

export type PropType =
  | 'sofa'
  | 'table'
  | 'lamp'
  | 'plant'
  | 'arcade'
  | 'boombox'
  | 'campfire'
  | 'rug'
  | 'beanbag'
  | 'sign'
  | 'chair'
  | 'bookshelf'
  | 'bench'
  | 'tree'
  | 'fountain'
  | 'gazebo'
  | 'guitar'
  | 'chess'
  | 'pingpong'
  | 'arch'
  | 'podium'
  | 'lantern'
  | 'flowers';

export interface RoomProp {
  id: string;
  type: PropType;
  x: number;
  y: number;
  z: number;
  rotation: number;
  color: string;
  scale: number;
}

export interface RoomState {
  theme: RoomTheme;
  mood: LightingMood;
  spatialRadius: number;
  ambientAudio: boolean;
  props: RoomProp[];
}

export interface Channel {
  id: string;
  serverId: string;
  name: string;
  type: ChannelType;
  topic: string;
  roomState?: RoomState;
}

export interface ServerRole {
  id: string;
  name: string;
  color: string;
  hoist: boolean;
  position: number;
}

export interface Server {
  id: string;
  name: string;
  iconText: string;
  iconColor: string;
  iconUrl?: string;
  bannerTint: string;
  inviteCode: string;
  ownerId: string;
  boostCount: number;
  boosters: string[];
  description: string;
  createdAt: number;
  channels: Channel[];
  roles?: ServerRole[];
  memberRoles?: Record<string, string[]>;
}

export interface MessageReaction {
  code: string;
  userIds: string[];
}

export interface ChatMessage {
  id: string;
  channelId: string;
  authorId: string;
  content: string;
  createdAt: number;
  reactions: MessageReaction[];
  replyToId?: string | null;
}

export interface DirectMessage {
  id: string;
  threadKey: string;
  fromUserId: string;
  toUserId: string;
  content: string;
  createdAt: number;
  reactions: MessageReaction[];
}

export type EmoteType =
  | 'wave'
  | 'dance'
  | 'clap'
  | 'laugh'
  | 'jump'
  | 'heart'
  | 'propose'
  | 'guitar';

export interface RoomPresence {
  userId: string;
  channelId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speaking: boolean;
  muted: boolean;
  deafened: boolean;
  audioLevel: number;
  emote?: EmoteType | null;
  emoteAt?: number;
  sitting?: boolean;
  seatPropId?: string | null;
  playingGuitar?: boolean;
  bubbleText?: string | null;
  bubbleAt?: number;
}

export interface ProposalEvent {
  id: string;
  channelId: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  createdAt: number;
}

export interface ProposalResult {
  id: string;
  channelId: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  toName: string;
  accepted: boolean;
  at: number;
}

export interface ChessSyncState {
  channelId: string;
  fen: string;
  turn: 'w' | 'b';
  whiteUserId: string | null;
  blackUserId: string | null;
  lastMove?: { from: string; to: string } | null;
  winner?: 'w' | 'b' | 'draw' | null;
}

export interface FriendRequest {
  id: string;
  fromUserId: string;
  toUserId: string;
  createdAt: number;
}

export interface WeddingState {
  channelId: string;
  officiantUserId: string | null;
  partner1UserId: string | null;
  partner2UserId: string | null;
  step: number; // 0 idle, 1 welcome, 2 vows1, 3 vows2, 4 asking, 5 married
  askActive: boolean;
  responses: Record<string, boolean>;
  bannerText: string | null;
  marriedAt?: number | null;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  durationSec: number;
  genre: string;
  kind: 'synth' | 'url';
  preset?: string;
  url?: string;
  addedBy?: string;
}

export interface MusicState {
  channelId: string;
  isPlaying: boolean;
  isPaused: boolean;
  currentTrack: MusicTrack | null;
  queue: MusicTrack[];
  volume: number; // 0..1
  loopMode: 'off' | 'track' | 'queue';
  startedAt: number | null;
  pausedAtSec: number;
  updatedBy?: string | null;
}

export interface BotCommandDef {
  name: string;
  bot: 'mingle' | 'music';
  usage: string;
  description: string;
}

export interface CinemaState {
  channelId: string;
  sourceType: 'upload' | 'url' | null;
  src: string | null;
  title: string | null;
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  updatedBy: string | null;
  playbackRate: number;
  duration?: number | null;
  seq: number;
}

export interface CinemaLibraryItem {
  id: string;
  channelId: string;
  sourceType: 'upload' | 'url';
  src: string;
  fileName?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  title: string;
  duration?: number | null;
  addedBy: string;
  createdAt: number;
}

export interface AppBootstrap {
  me: UserProfile;
  users: UserProfile[];
  servers: Server[];
  customEmojis: CustomEmoji[];
  messages: Record<string, ChatMessage[]>;
  directMessages: Record<string, DirectMessage[]>;
  roomPresence: Record<string, RoomPresence[]>;
  onlineUserIds: string[];
  friends: string[];
  friendRequests: FriendRequest[];
  weddingStates: Record<string, WeddingState>;
  musicStates: Record<string, MusicState>;
  cinemaStates: Record<string, CinemaState>;
}

export interface ProjectedTag {
  userId: string;
  displayName: string;
  nameColor: string;
  x: number;
  y: number;
  visible: boolean;
  speaking: boolean;
  muted: boolean;
  sitting: boolean;
  playingGuitar: boolean;
  distance: number;
  inRange: boolean;
  bubbleText?: string | null;
  bubbleOpacity: number;
  badges: string[];
}

export type StudioPrefabType =
  | 'tree'
  | 'pine'
  | 'blossom'
  | 'lamp'
  | 'bench'
  | 'door'
  | 'portal'
  | 'cube'
  | 'sphere'
  | 'pillar'
  | 'arch'
  | 'campfire'
  | 'lantern'
  | 'table'
  | 'fountain'
  | 'screen';

export type StudioBindingTrigger = 'onClick' | 'onNear' | 'onTick';

export interface StudioObject {
  id: string;
  name: string;
  prefab: StudioPrefabType;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
  lightOn?: boolean;
  visible?: boolean;
}

export interface StudioScriptFile {
  id: string;
  name: string;
  code: string;
  updatedAt: number;
}

export interface StudioBinding {
  id: string;
  objectId: string;
  trigger: StudioBindingTrigger;
  scriptId: string;
  enabled: boolean;
}

export interface StudioSceneOverride {
  id: string;
  name: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  color?: string;
  visible?: boolean;
}

export interface RoomStudioBundle {
  version: 1;
  channelId: string;
  objects: StudioObject[];
  overrides?: StudioSceneOverride[];
  scripts: StudioScriptFile[];
  bindings: StudioBinding[];
  updatedAt: number;
  updatedBy?: string | null;
}

