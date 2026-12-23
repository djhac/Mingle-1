import type {
  AvatarConfig,
  BackItemStyle,
  BotCommandDef,
  CustomEmoji,
  EmojiAnimation,
  EyewearStyle,
  EyeStyle,
  HairStyle,
  HatStyle,
  LightingMood,
  MusicTrack,
  NeckwearStyle,
  PropType,
  RingStyle,
  RoomProp,
  RoomTheme,
} from './types.ts';

export const BUILTIN_EMOJIS: CustomEmoji[] = [
  { id: 'em-fire', code: 'fire_spin', label: 'Blaze', glyph: '🔥', color: '#ff8a3d', bgColor: '#3a2315', animation: 'bounce', createdBy: 'system', builtIn: true },
  { id: 'em-crown', code: 'crown_shine', label: 'Royal Crown', glyph: '👑', color: '#f2c94c', bgColor: '#362d13', animation: 'flash', createdBy: 'system', builtIn: true },
  { id: 'em-heart', code: 'heart_pulse', label: 'Love Pulse', glyph: '❤️', color: '#f26073', bgColor: '#3a1a20', animation: 'pulse', createdBy: 'system', builtIn: true },
  { id: 'em-rocket', code: 'rocket_zoom', label: 'Blast Off', glyph: '🚀', color: '#6ea8fe', bgColor: '#192942', animation: 'float', createdBy: 'system', builtIn: true },
  { id: 'em-party', code: 'party_pop', label: 'Party', glyph: '🎉', color: '#f7b955', bgColor: '#362814', animation: 'wiggle', createdBy: 'system', builtIn: true },
  { id: 'em-music', code: 'vibe_notes', label: 'Vibing', glyph: '🎵', color: '#63d2c6', bgColor: '#173330', animation: 'float', createdBy: 'system', builtIn: true },
  { id: 'em-star', code: 'star_glow', label: 'Nitro Star', glyph: '⭐', color: '#f5d061', bgColor: '#362f14', animation: 'spin', createdBy: 'system', builtIn: true },
  { id: 'em-wave', code: 'wave_hi', label: 'Hey!', glyph: '👋', color: '#f4c07a', bgColor: '#362b1c', animation: 'wiggle', createdBy: 'system', builtIn: true },
  { id: 'em-laugh', code: 'lol_bounce', label: 'Cracking Up', glyph: '😂', color: '#f8d25c', bgColor: '#362f15', animation: 'shake', createdBy: 'system', builtIn: true },
  { id: 'em-cool', code: 'cool_shades', label: 'Too Cool', glyph: '😎', color: '#70b7ff', bgColor: '#1b2b3d', animation: 'bounce', createdBy: 'system', builtIn: true },
  { id: 'em-cat', code: 'cat_jam', label: 'Cat Jam', glyph: '🐱', color: '#f2a65a', bgColor: '#342519', animation: 'wiggle', createdBy: 'system', builtIn: true },
  { id: 'em-coffee', code: 'cozy_brew', label: 'Coffee', glyph: '☕', color: '#c79263', bgColor: '#2d2219', animation: 'float', createdBy: 'system', builtIn: true },
  { id: 'em-gem', code: 'boost_gem', label: 'Boost Gem', glyph: '💎', color: '#8ab4ff', bgColor: '#1c2a42', animation: 'rainbow', createdBy: 'system', builtIn: true },
  { id: 'em-lightning', code: 'zap_fast', label: 'Zap', glyph: '⚡', color: '#f9d648', bgColor: '#362f11', animation: 'flash', createdBy: 'system', builtIn: true },
  { id: 'em-headset', code: 'mic_on', label: 'Mic Live', glyph: '🎧', color: '#8fa4ff', bgColor: '#1f2542', animation: 'bounce', createdBy: 'system', builtIn: true },
  { id: 'em-gg', code: 'gg_flash', label: 'GG', glyph: 'GG', color: '#75e3b0', bgColor: '#163327', animation: 'pulse', createdBy: 'system', builtIn: true },
  { id: 'em-disco', code: 'disco_spin', label: 'Disco', glyph: '🪩', color: '#c9d7ff', bgColor: '#252b3d', animation: 'spin', createdBy: 'system', builtIn: true },
  { id: 'em-moon', code: 'night_owl', label: 'Late Hangout', glyph: '🌙', color: '#f5dc7f', bgColor: '#252639', animation: 'float', createdBy: 'system', builtIn: true },
  { id: 'em-sparkle', code: 'free_nitro', label: 'Perk', glyph: '✨', color: '#f3d06b', bgColor: '#332b16', animation: 'flash', createdBy: 'system', builtIn: true },
  { id: 'em-thumb', code: 'nice_pop', label: 'Nice', glyph: '👍', color: '#76d9a3', bgColor: '#193125', animation: 'bounce', createdBy: 'system', builtIn: true },
  { id: 'em-rainbow', code: 'prism_wave', label: 'Prism', glyph: '🌈', color: '#ffffff', bgColor: '#242937', animation: 'rainbow', createdBy: 'system', builtIn: true },
  { id: 'em-eyes', code: 'look_here', label: 'Watching', glyph: '👀', color: '#d8e0ef', bgColor: '#242a36', animation: 'shake', createdBy: 'system', builtIn: true },
];

export const EMOJI_ANIMATIONS: { id: EmojiAnimation; label: string }[] = [
  { id: 'bounce', label: 'Bounce' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'wiggle', label: 'Wiggle' },
  { id: 'spin', label: 'Spin' },
  { id: 'float', label: 'Float' },
  { id: 'shake', label: 'Shake' },
  { id: 'flash', label: 'Flash' },
  { id: 'rainbow', label: 'Rainbow' },
];

export interface BadgeDef {
  id: string;
  label: string;
  glyph: string;
  color: string;
  description: string;
}

export const NITRO_BADGES: BadgeDef[] = [
  { id: 'nitro', label: 'Free Nitro', glyph: '◈', color: '#e8b84b', description: 'Unlocked automatically for every member' },
  { id: 'booster', label: 'Server Booster', glyph: '◆', color: '#f07148', description: 'Boost any server for free' },
  { id: 'founder', label: 'Early Member', glyph: '★', color: '#6ea8fe', description: 'Joined during the opening hangout wave' },
  { id: 'audio', label: 'Spatial Host', glyph: '◉', color: '#45c4b0', description: 'Uses 3D proximity voice channels' },
  { id: 'builder', label: 'Room Architect', glyph: '⬡', color: '#9a8cf5', description: 'Designs custom virtual rooms' },
  { id: 'owl', label: 'Night Owl', glyph: '☾', color: '#f4c76b', description: 'Late-night lounge regular' },
  { id: 'dj', label: 'Sound Jockey', glyph: '♫', color: '#df72a0', description: 'Keeps the hangout vibe alive' },
  { id: 'verified', label: 'Trusted Friend', glyph: '✓', color: '#5ad19a', description: 'Recognized community regular' },
  { id: 'engaged', label: 'Taken / Ring', glyph: '💍', color: '#f5d061', description: 'Accepted a courtship ring proposal' },
  { id: 'married', label: 'Married', glyph: '💞', color: '#ff8fb1', description: 'Officially wed in Starlight Chapel' },
  { id: 'officiant', label: 'Wedding Officiant', glyph: '🕊️', color: '#d7e6ff', description: 'Officiated a live wedding ceremony' },
];

export const RING_STYLES: { id: RingStyle; label: string; className: string; swatch: string }[] = [
  { id: 'none', label: 'Clean', className: 'bg-[#303744]', swatch: '#303744' },
  { id: 'gold', label: 'Golden Aura', className: 'nitro-ring-gold', swatch: '#e8b84b' },
  { id: 'aurora', label: 'Aurora Sweep', className: 'nitro-ring-aurora', swatch: '#5b7cfa' },
  { id: 'sunset', label: 'Sunset Halo', className: 'nitro-ring-sunset', swatch: '#f07148' },
  { id: 'emerald', label: 'Emerald Drift', className: 'nitro-ring-emerald', swatch: '#2fb880' },
  { id: 'prism', label: 'Prism Glow', className: 'nitro-ring-prism', swatch: '#df72a0' },
];

export const BANNER_GRADIENTS: { id: string; label: string; css: string }[] = [
  { id: 'midnight', label: 'Midnight Slate', css: 'linear-gradient(135deg, #242b3d 0%, #171a22 100%)' },
  { id: 'cobalt', label: 'Harbor Cobalt', css: 'linear-gradient(135deg, #2a427a 0%, #1a2338 100%)' },
  { id: 'amber', label: 'Golden Hour', css: 'linear-gradient(135deg, #7c4d27 0%, #2c211a 100%)' },
  { id: 'teal', label: 'Alpine Pine', css: 'linear-gradient(135deg, #1d5753 0%, #182329 100%)' },
  { id: 'coral', label: 'Rooftop Dusk', css: 'linear-gradient(135deg, #7a3545 0%, #241d29 100%)' },
  { id: 'aurora', label: 'Northern Sky', css: 'linear-gradient(135deg, #2b4e7c 0%, #2c5e5a 100%)' },
];

export const NAME_COLORS: string[] = [
  '#eef1f6',
  '#f2c94c',
  '#76d9a3',
  '#76b2ff',
  '#f28b6b',
  '#c1a3ff',
  '#63d2c6',
  '#f288a8',
];

export const SKIN_TONES = ['#f6d5be', '#eac09d', '#d8a47c', '#b77d54', '#8d5938', '#5c3824', '#dbe7f5', '#c8e4d8'];
export const SHIRT_COLORS = ['#5b7cfa', '#e06c4d', '#34a88f', '#d9a441', '#7d6ee8', '#d45f82', '#4c596b', '#eef1f6'];
export const HAIR_COLORS = ['#221c18', '#4d3221', '#8a572c', '#d7b269', '#a63a2a', '#2c4a6b', '#d9dfe8', '#68457a'];
export const HAT_COLORS = ['#e8b84b', '#2c3340', '#5b7cfa', '#d95d47', '#35a383', '#eceff4', '#7b63d9', '#c78c52'];

export const HAT_OPTIONS: { id: HatStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'crown', label: 'Gold Crown' },
  { id: 'beanie', label: 'Cozy Beanie' },
  { id: 'headphones', label: 'Studio Cans' },
  { id: 'wizard', label: 'Wizard Hat' },
  { id: 'halo', label: 'Nitro Halo' },
  { id: 'bucket', label: 'Bucket Hat' },
  { id: 'tophat', label: 'Top Hat' },
  { id: 'catears', label: 'Cat Ears' },
];

export const EYEWEAR_OPTIONS: { id: EyewearStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'round', label: 'Round Frames' },
  { id: 'aviators', label: 'Aviators' },
  { id: 'vrvisor', label: 'VR Visor' },
  { id: 'starshades', label: 'Star Shades' },
  { id: 'monocle', label: 'Gold Monocle' },
];

export const NECKWEAR_OPTIONS: { id: NeckwearStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'bowtie', label: 'Bowtie' },
  { id: 'scarf', label: 'Winter Scarf' },
  { id: 'chain', label: 'Gold Chain' },
  { id: 'collar', label: 'Jacket Collar' },
  { id: 'cape', label: 'Hero Cape' },
];

export const BACK_OPTIONS: { id: BackItemStyle; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'wings', label: 'Angel Wings' },
  { id: 'jetpack', label: 'Retro Jetpack' },
  { id: 'backpack', label: 'Daypack' },
  { id: 'notes', label: 'Floating Notes' },
  { id: 'starhalo', label: 'Star Ring' },
];

export const HAIR_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'bald', label: 'Smooth' },
  { id: 'spiky', label: 'Spiky' },
  { id: 'bob', label: 'Bob Cut' },
  { id: 'curly', label: 'Curly Puff' },
  { id: 'bun', label: 'Top Bun' },
  { id: 'sidepart', label: 'Side Part' },
];

export const EYE_OPTIONS: { id: EyeStyle; label: string }[] = [
  { id: 'friendly', label: 'Friendly' },
  { id: 'happy', label: 'Happy Arc' },
  { id: 'cool', label: 'Relaxed' },
  { id: 'wide', label: 'Wide' },
  { id: 'wink', label: 'Wink' },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  skinColor: '#eac09d',
  shirtColor: '#5b7cfa',
  accentColor: '#e8b84b',
  hairColor: '#221c18',
  hatColor: '#e8b84b',
  hairStyle: 'sidepart',
  eyeStyle: 'friendly',
  hat: 'headphones',
  eyewear: 'none',
  neckwear: 'scarf',
  backItem: 'none',
};

export const ROOM_THEMES: { id: RoomTheme; label: string; description: string; floorSwatch: string }[] = [
  { id: 'world', label: 'Mingle World', description: 'Massive 640m open world with Town Square, Cinema, Amusement Park, Boardwalk & Hillside Park', floorSwatch: '#4c7f57' },
  { id: 'mountain', label: 'Mountain Overlook', description: 'Cliffside terrace, gable-roof chalet, jacuzzi, pergola, valley mist & distant sea', floorSwatch: '#7d7569' },
  { id: 'city', label: 'Sunset Harbor', description: 'Explorable pedestrian coastal city, GLSL ocean, cinema, fountain plaza & hilltop gazebo', floorSwatch: '#b98f6b' },
  { id: 'park', label: 'Starlight Park', description: 'Massive 92m meadow, pond, gazebo, fountain, campfire & guitar', floorSwatch: '#3b6643' },
  { id: 'wedding', label: 'Wedding Garden', description: 'Floral altar arch, aisle pews, lanterns & playable officiant', floorSwatch: '#d9c5b8' },
  { id: 'salon', label: 'Game Salon', description: 'Grand lounge with live Chess & Table Tennis', floorSwatch: '#5c4230' },
  { id: 'rooftop', label: 'Rooftop Café', description: 'Wide skyline deck, string lights, cozy seating', floorSwatch: '#6b4c35' },
  { id: 'arcade', label: 'Arcade Lounge', description: 'Spacious retro hall, booths, cabinets, ping pong', floorSwatch: '#2a2f42' },
  { id: 'beach', label: 'Sunset Beach', description: 'Big boardwalk island, waves, campfire & guitar', floorSwatch: '#c4a472' },
  { id: 'cabin', label: 'Alpine Cabin', description: 'Warm timber lodge, hearth, guitar & pines', floorSwatch: '#5e432f' },
];

export const LIGHTING_MOODS: { id: LightingMood; label: string }[] = [
  { id: 'day', label: 'Morning / صبح' },
  { id: 'sunset', label: 'Golden Sunset / غروب طلایی' },
  { id: 'twilight', label: 'Twilight' },
  { id: 'night', label: 'Starry Night / شب پرستاره' },
];

export const PROP_CATALOG: { type: PropType; label: string; defaultColor: string }[] = [
  { type: 'sofa', label: 'Lounge Sofa', defaultColor: '#4b5c7a' },
  { type: 'chair', label: 'Armchair', defaultColor: '#b56348' },
  { type: 'bench', label: 'Park Bench', defaultColor: '#7a5436' },
  { type: 'beanbag', label: 'Beanbag', defaultColor: '#5b7cfa' },
  { type: 'table', label: 'Coffee Table', defaultColor: '#785233' },
  { type: 'lamp', label: 'Floor Lamp', defaultColor: '#e8b84b' },
  { type: 'campfire', label: 'Campfire Pit', defaultColor: '#e87838' },
  { type: 'guitar', label: 'Acoustic Guitar', defaultColor: '#a66b38' },
  { type: 'chess', label: 'Chess Table', defaultColor: '#5c3f2b' },
  { type: 'pingpong', label: 'Table Tennis', defaultColor: '#255c4f' },
  { type: 'plant', label: 'Potted Plant', defaultColor: '#3f7d58' },
  { type: 'tree', label: 'Park Tree', defaultColor: '#386e49' },
  { type: 'fountain', label: 'Water Fountain', defaultColor: '#7e8a9c' },
  { type: 'gazebo', label: 'Garden Gazebo', defaultColor: '#dfd7cc' },
  { type: 'arch', label: 'Wedding Arch', defaultColor: '#f2dfe6' },
  { type: 'podium', label: 'Officiant Podium', defaultColor: '#6b472b' },
  { type: 'lantern', label: 'Glowing Lantern', defaultColor: '#f5d061' },
  { type: 'flowers', label: 'Flower Pedestal', defaultColor: '#e592b0' },
  { type: 'arcade', label: 'Arcade Cabinet', defaultColor: '#3d4c7a' },
  { type: 'boombox', label: 'Boombox', defaultColor: '#2e3440' },
  { type: 'rug', label: 'Woven Rug', defaultColor: '#8d4741' },
  { type: 'bookshelf', label: 'Bookshelf', defaultColor: '#694932' },
  { type: 'sign', label: 'Lounge Sign', defaultColor: '#e8b84b' },
];

export function defaultPropsForTheme(theme: RoomTheme): RoomProp[] {
  if (theme === 'world') {
    return [
      // Central Town Square benches facing the fountain (0, 0)
      { id: 'mw-b1', type: 'bench', x: 0, y: 0, z: 12.2, rotation: Math.PI, color: '#7b5235', scale: 1.08 },
      { id: 'mw-b2', type: 'bench', x: 0, y: 0, z: -12.2, rotation: 0, color: '#7b5235', scale: 1.08 },
      { id: 'mw-b3', type: 'bench', x: -12.2, y: 0, z: 0, rotation: Math.PI / 2, color: '#7b5235', scale: 1.08 },
      { id: 'mw-b4', type: 'bench', x: 12.2, y: 0, z: 0, rotation: -Math.PI / 2, color: '#7b5235', scale: 1.08 },
      { id: 'mw-f1', type: 'flowers', x: -7.5, y: 0, z: 14.5, rotation: 0, color: '#f29cb6', scale: 1.15 },
      { id: 'mw-f2', type: 'flowers', x: 7.5, y: 0, z: 14.5, rotation: 0, color: '#f5b870', scale: 1.15 },
      { id: 'mw-f3', type: 'flowers', x: -7.5, y: 0, z: -14.5, rotation: 0, color: '#f29cb6', scale: 1.15 },
      { id: 'mw-f4', type: 'flowers', x: 7.5, y: 0, z: -14.5, rotation: 0, color: '#8cc6ff', scale: 1.15 },
      // Grand Cinema outdoor screening seating facing the outdoor big screen
      { id: 'mw-cb1', type: 'bench', x: -6.5, y: 0, z: -60.5, rotation: Math.PI, color: '#5c3c36', scale: 1.18 },
      { id: 'mw-cb2', type: 'bench', x: 0, y: 0, z: -60.5, rotation: Math.PI, color: '#5c3c36', scale: 1.18 },
      { id: 'mw-cb3', type: 'bench', x: 6.5, y: 0, z: -60.5, rotation: Math.PI, color: '#5c3c36', scale: 1.18 },
      { id: 'mw-cb4', type: 'beanbag', x: -4.2, y: 0, z: -65.2, rotation: 0.2, color: '#d95d6d', scale: 1.1 },
      { id: 'mw-cb5', type: 'beanbag', x: 0, y: 0, z: -65.6, rotation: 0, color: '#e8b84b', scale: 1.1 },
      { id: 'mw-cb6', type: 'beanbag', x: 4.2, y: 0, z: -65.2, rotation: -0.2, color: '#5b7cfa', scale: 1.1 },
      // Amusement Park cozy fairground benches
      { id: 'mw-fb1', type: 'bench', x: 88, y: 0, z: -2, rotation: 0, color: '#8c4c48', scale: 1.05 },
      { id: 'mw-fb2', type: 'bench', x: 88, y: 0, z: -18, rotation: Math.PI, color: '#456a8c', scale: 1.05 },
      { id: 'mw-fb3', type: 'lantern', x: 76, y: 0, z: -4.5, rotation: 0, color: '#ff96a8', scale: 1.1 },
      { id: 'mw-fb4', type: 'lantern', x: 76, y: 0, z: -15.5, rotation: 0, color: '#7dd3fc', scale: 1.1 },
      // Scenic Coastline Boardwalk & Beach Campfire hangout
      { id: 'mw-bfire', type: 'campfire', x: -18, y: 0, z: 129, rotation: 0, color: '#e87838', scale: 1.25 },
      { id: 'mw-bguitar', type: 'guitar', x: -15.4, y: 0, z: 128.4, rotation: -0.8, color: '#a66b38', scale: 1.1 },
      { id: 'mw-bb1', type: 'chair', x: -21.2, y: 0, z: 129.2, rotation: Math.PI / 2.2, color: '#d97a54', scale: 1.02 },
      { id: 'mw-bb2', type: 'chair', x: -18, y: 0, z: 125.6, rotation: 0, color: '#3b8c88', scale: 1.02 },
      { id: 'mw-pb1', type: 'bench', x: -2.6, y: 0.48, z: 178, rotation: Math.PI / 2, color: '#7a5436', scale: 1.0 },
      { id: 'mw-pb2', type: 'bench', x: 2.6, y: 0.48, z: 178, rotation: -Math.PI / 2, color: '#7a5436', scale: 1.0 },
      // West Hillside Park peaceful lookout campfire & lantern nook (plateau height 10.8m)
      { id: 'mw-hg-sofa', type: 'sofa', x: -118, y: 10.8, z: -15.2, rotation: 0, color: '#5b6f8c', scale: 1.02 },
      { id: 'mw-hg-fire', type: 'campfire', x: -110, y: 10.78, z: -4.0, rotation: 0, color: '#e87838', scale: 1.18 },
      { id: 'mw-hg-guitar', type: 'guitar', x: -107.6, y: 10.74, z: -3.5, rotation: -1.0, color: '#a66b38', scale: 1.05 },
      { id: 'mw-hg-l1', type: 'lantern', x: -114.2, y: 10.8, z: -9.5, rotation: 0, color: '#f5d061', scale: 1.1 },
      { id: 'mw-hg-l2', type: 'lantern', x: -121.8, y: 10.8, z: -9.5, rotation: 0, color: '#f5d061', scale: 1.1 },
    ];
  }
  if (theme === 'mountain') {
    return [
      // Cozy pergola lounge sofas facing the fire pit table (-5.6, -1.4)
      { id: 'mt-sofa1', type: 'sofa', x: -5.6, y: 0, z: -3.6, rotation: 0, color: '#4d5d75', scale: 0.96 },
      { id: 'mt-sofa2', type: 'sofa', x: -5.6, y: 0, z: 0.9, rotation: Math.PI, color: '#4d5d75', scale: 0.96 },
      { id: 'mt-chair1', type: 'chair', x: -8.0, y: 0, z: -1.4, rotation: Math.PI / 2, color: '#b86a46', scale: 0.95 },
      // Cliffside deck loungers near scenic viewpoint binoculars
      { id: 'mt-bench1', type: 'bench', x: -4.6, y: 0, z: 5.5, rotation: 0, color: '#7a5436', scale: 0.96 },
      { id: 'mt-bench2', type: 'bench', x: 4.8, y: 0, z: 5.5, rotation: 0, color: '#7a5436', scale: 0.96 },
      // Jacuzzi side lanterns & potted plants
      { id: 'mt-l1', type: 'lantern', x: 3.8, y: 0, z: -1.8, rotation: 0, color: '#f5d061', scale: 1.0 },
      { id: 'mt-l2', type: 'lantern', x: 8.8, y: 0, z: -1.8, rotation: 0, color: '#f5d061', scale: 1.0 },
      // Acoustic guitar leaning by chalet front steps
      { id: 'mt-guitar', type: 'guitar', x: -2.6, y: 0, z: -7.1, rotation: 0.6, color: '#a66b38', scale: 1.05 },
      { id: 'mt-p1', type: 'plant', x: 3.4, y: 0, z: -7.0, rotation: 0, color: '#3f7d58', scale: 1.05 },
      { id: 'mt-p2', type: 'plant', x: -9.4, y: 0, z: -6.2, rotation: 0, color: '#3f7d58', scale: 1.05 },
    ];
  }
  if (theme === 'city') {
    return [
      // Central Fountain Plaza benches (facing the fountain)
      { id: 'ct-b1', type: 'bench', x: -5.4, y: 0, z: -2, rotation: Math.PI / 2, color: '#7a5436', scale: 1.05 },
      { id: 'ct-b2', type: 'bench', x: 5.4, y: 0, z: -2, rotation: -Math.PI / 2, color: '#7a5436', scale: 1.05 },
      { id: 'ct-b3', type: 'bench', x: -5.4, y: 0, z: 10.5, rotation: Math.PI / 2, color: '#7a5436', scale: 1.05 },
      { id: 'ct-b4', type: 'bench', x: 5.4, y: 0, z: 10.5, rotation: -Math.PI / 2, color: '#7a5436', scale: 1.05 },
      // Promenade welcome planters & glowing lanterns near Mingle Cinema
      { id: 'ct-f1', type: 'flowers', x: -7.2, y: 0, z: -20.5, rotation: 0, color: '#f29cb6', scale: 1.1 },
      { id: 'ct-f2', type: 'flowers', x: 7.2, y: 0, z: -20.5, rotation: 0, color: '#f29cb6', scale: 1.1 },
      { id: 'ct-l1', type: 'lantern', x: -4.8, y: 0, z: -20.8, rotation: 0, color: '#f5d061', scale: 1.05 },
      { id: 'ct-l2', type: 'lantern', x: 4.8, y: 0, z: -20.8, rotation: 0, color: '#f5d061', scale: 1.05 },
      // Cozy West Beach Cove campfire + guitar hangout
      { id: 'ct-fire', type: 'campfire', x: -24.2, y: 0, z: 18.2, rotation: 0, color: '#e87838', scale: 1.15 },
      { id: 'ct-guitar', type: 'guitar', x: -21.8, y: 0, z: 17.5, rotation: -0.8, color: '#a66b38', scale: 1.05 },
      { id: 'ct-cb1', type: 'bench', x: -24.2, y: 0, z: 14.8, rotation: 0, color: '#785233', scale: 1.0 },
      { id: 'ct-cb2', type: 'beanbag', x: -27.2, y: 0, z: 17.6, rotation: 0.9, color: '#5b7cfa', scale: 1.0 },
      // East Café outdoor chess nook
      { id: 'ct-chess', type: 'chess', x: 14.6, y: 0, z: -4.0, rotation: 0, color: '#5e422c', scale: 0.95 },
      { id: 'ct-cc1', type: 'chair', x: 14.6, y: 0, z: -2.2, rotation: Math.PI, color: '#8f4f3c', scale: 0.95 },
      { id: 'ct-cc2', type: 'chair', x: 14.6, y: 0, z: -5.8, rotation: 0, color: '#3b7370', scale: 0.95 },
      // Pier end lookout benches
      { id: 'ct-pb1', type: 'bench', x: -2.1, y: 0.22, z: 38.6, rotation: Math.PI / 2, color: '#7a5436', scale: 0.95 },
      { id: 'ct-pb2', type: 'bench', x: 2.1, y: 0.22, z: 38.6, rotation: -Math.PI / 2, color: '#7a5436', scale: 0.95 },
      // Hilltop Gazebo cozy sofa
      { id: 'ct-gzs', type: 'sofa', x: 30.5, y: 2.6, z: 21.0, rotation: Math.PI, color: '#5c7291', scale: 0.92 },
    ];
  }
  if (theme === 'wedding') {
    return [
      { id: 'wd-arch', type: 'arch', x: 0, y: 0, z: -8.6, rotation: 0, color: '#f2d9e4', scale: 1.25 },
      { id: 'wd-podium', type: 'podium', x: 0, y: 0, z: -9.9, rotation: 0, color: '#6b472b', scale: 1.05 },
      { id: 'wd-f1', type: 'flowers', x: -3.2, y: 0, z: -8.2, rotation: 0, color: '#f28eb2', scale: 1.15 },
      { id: 'wd-f2', type: 'flowers', x: 3.2, y: 0, z: -8.2, rotation: 0, color: '#f28eb2', scale: 1.15 },
      { id: 'wd-f3', type: 'flowers', x: -3.6, y: 0, z: 7.4, rotation: 0, color: '#ffd9e6', scale: 1.1 },
      { id: 'wd-f4', type: 'flowers', x: 3.6, y: 0, z: 7.4, rotation: 0, color: '#ffd9e6', scale: 1.1 },
      // Guest pews (sittable!)
      { id: 'wd-pew-l1', type: 'bench', x: -4.2, y: 0, z: -3.2, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-l2', type: 'bench', x: -4.2, y: 0, z: -0.4, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-l3', type: 'bench', x: -4.2, y: 0, z: 2.4, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-l4', type: 'bench', x: -4.2, y: 0, z: 5.2, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-r1', type: 'bench', x: 4.2, y: 0, z: -3.2, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-r2', type: 'bench', x: 4.2, y: 0, z: -0.4, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-r3', type: 'bench', x: 4.2, y: 0, z: 2.4, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      { id: 'wd-pew-r4', type: 'bench', x: 4.2, y: 0, z: 5.2, rotation: Math.PI, color: '#ebe6de', scale: 1.2 },
      // Aisle lanterns
      { id: 'wd-l1', type: 'lantern', x: -2.1, y: 0, z: -5.4, rotation: 0, color: '#f7df8b', scale: 1 },
      { id: 'wd-l2', type: 'lantern', x: 2.1, y: 0, z: -5.4, rotation: 0, color: '#f7df8b', scale: 1 },
      { id: 'wd-l3', type: 'lantern', x: -2.1, y: 0, z: -1.6, rotation: 0, color: '#f7df8b', scale: 1 },
      { id: 'wd-l4', type: 'lantern', x: 2.1, y: 0, z: -1.6, rotation: 0, color: '#f7df8b', scale: 1 },
      { id: 'wd-l5', type: 'lantern', x: -2.1, y: 0, z: 2.4, rotation: 0, color: '#f7df8b', scale: 1 },
      { id: 'wd-l6', type: 'lantern', x: 2.1, y: 0, z: 2.4, rotation: 0, color: '#f7df8b', scale: 1 },
      // Romantic acoustic guitar corner
      { id: 'wd-guitar', type: 'guitar', x: -8.2, y: 0, z: -7.0, rotation: 0.7, color: '#b5743c', scale: 1.05 },
      { id: 'wd-boom', type: 'boombox', x: 8.2, y: 0, z: -7.0, rotation: -0.7, color: '#d8dee9', scale: 0.95 },
      // Blossom trees framing the garden chapel
      { id: 'wd-t1', type: 'tree', x: -11.8, y: 0, z: -10.5, rotation: 0.4, color: '#e699b5', scale: 1.4 },
      { id: 'wd-t2', type: 'tree', x: 11.8, y: 0, z: -10.5, rotation: 1.5, color: '#e699b5', scale: 1.4 },
      { id: 'wd-t3', type: 'tree', x: -13.0, y: 0, z: 4.5, rotation: 0.8, color: '#f2adc6', scale: 1.25 },
      { id: 'wd-t4', type: 'tree', x: 13.0, y: 0, z: 4.5, rotation: 2.1, color: '#f2adc6', scale: 1.25 },
      { id: 'wd-sign', type: 'sign', x: 0, y: 0, z: 12.2, rotation: Math.PI, color: '#e8b84b', scale: 1.1 },
    ];
  }
  if (theme === 'park') {
    return [
      // Central grand fountain plaza
      { id: 'pk-fountain', type: 'fountain', x: 0, y: 0, z: 0, rotation: 0, color: '#8c97ab', scale: 1.2 },
      { id: 'pk-b1', type: 'bench', x: 0, y: 0, z: 5.8, rotation: Math.PI, color: '#785233', scale: 1.1 },
      { id: 'pk-b2', type: 'bench', x: -6.2, y: 0, z: 0, rotation: Math.PI / 2, color: '#785233', scale: 1.1 },
      { id: 'pk-b3', type: 'bench', x: 6.2, y: 0, z: 0, rotation: -Math.PI / 2, color: '#785233', scale: 1.1 },
      { id: 'pk-b4', type: 'bench', x: 0, y: 0, z: -6.2, rotation: 0, color: '#785233', scale: 1.1 },
      // West Campfire Clearing with Guitar
      { id: 'pk-fire', type: 'campfire', x: -20, y: 0, z: 14, rotation: 0, color: '#e87838', scale: 1.3 },
      { id: 'pk-guitar', type: 'guitar', x: -17.4, y: 0, z: 13.4, rotation: -0.9, color: '#a66b38', scale: 1.1 },
      { id: 'pk-log1', type: 'bench', x: -20, y: 0, z: 17.6, rotation: Math.PI, color: '#6b472b', scale: 1.15 },
      { id: 'pk-log2', type: 'bench', x: -23.6, y: 0, z: 14, rotation: Math.PI / 2, color: '#6b472b', scale: 1.15 },
      { id: 'pk-log3', type: 'bench', x: -20, y: 0, z: 10.4, rotation: 0, color: '#6b472b', scale: 1.15 },
      // East Game Lawn (Chess + Ping Pong under the trees)
      { id: 'pk-chess', type: 'chess', x: 20, y: 0, z: 12, rotation: 0, color: '#5e422c', scale: 1.05 },
      { id: 'pk-cc1', type: 'chair', x: 20, y: 0, z: 13.9, rotation: Math.PI, color: '#8f4f3c', scale: 1 },
      { id: 'pk-cc2', type: 'chair', x: 20, y: 0, z: 10.1, rotation: 0, color: '#3b7370', scale: 1 },
      { id: 'pk-ping', type: 'pingpong', x: 20, y: 0, z: 19, rotation: 0, color: '#255c4f', scale: 1 },
      // North Romantic Gazebo Pavilion
      { id: 'pk-gazebo', type: 'gazebo', x: 0, y: 0, z: -24, rotation: 0, color: '#e5ded3', scale: 1.25 },
      { id: 'pk-gz-bench', type: 'sofa', x: 0, y: 0, z: -24.8, rotation: 0, color: '#647694', scale: 1 },
      { id: 'pk-gz-f1', type: 'flowers', x: -4.2, y: 0, z: -20.5, rotation: 0, color: '#f29ab8', scale: 1.1 },
      { id: 'pk-gz-f2', type: 'flowers', x: 4.2, y: 0, z: -20.5, rotation: 0, color: '#f29ab8', scale: 1.1 },
      // Park path lamps
      { id: 'pk-lamp1', type: 'lamp', x: -5.2, y: 0, z: 5.5, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp2', type: 'lamp', x: 5.2, y: 0, z: 5.5, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp3', type: 'lamp', x: -5.2, y: 0, z: -5.5, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp4', type: 'lamp', x: 5.2, y: 0, z: -5.5, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp5', type: 'lamp', x: -12, y: 0, z: 14, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp6', type: 'lamp', x: 12, y: 0, z: 14, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp7', type: 'lamp', x: -4.8, y: 0, z: -15, rotation: 0, color: '#f5d061', scale: 1.2 },
      { id: 'pk-lamp8', type: 'lamp', x: 4.8, y: 0, z: -15, rotation: 0, color: '#f5d061', scale: 1.2 },
      // South picnic corner
      { id: 'pk-rug', type: 'rug', x: -8, y: 0, z: 26, rotation: 0.2, color: '#a34f49', scale: 1.6 },
      { id: 'pk-bb1', type: 'beanbag', x: -9.5, y: 0, z: 26, rotation: 0.4, color: '#5b7cfa', scale: 1 },
      { id: 'pk-bb2', type: 'beanbag', x: -6.5, y: 0, z: 26.4, rotation: -0.6, color: '#e8b84b', scale: 1 },
      // Vast canopy of oaks, pines & blossom trees across the 92m park
      { id: 'pk-t1', type: 'tree', x: -32, y: 0, z: -26, rotation: 0.4, color: '#356b46', scale: 1.6 },
      { id: 'pk-t2', type: 'tree', x: 32, y: 0, z: -24, rotation: 1.1, color: '#3e7a50', scale: 1.55 },
      { id: 'pk-t3', type: 'tree', x: -34, y: 0, z: 20, rotation: 0.8, color: '#2f5e3e', scale: 1.65 },
      { id: 'pk-t4', type: 'tree', x: 34, y: 0, z: 22, rotation: 2.1, color: '#3b734b', scale: 1.5 },
      { id: 'pk-t5', type: 'tree', x: -16, y: 0, z: -28, rotation: 0.2, color: '#d4829c', scale: 1.45 },
      { id: 'pk-t6', type: 'tree', x: 16, y: 0, z: -28, rotation: 1.6, color: '#d4829c', scale: 1.45 },
      { id: 'pk-t7', type: 'tree', x: -30, y: 0, z: 0, rotation: 0.9, color: '#2e6140', scale: 1.55 },
      { id: 'pk-t8', type: 'tree', x: 30, y: 0, z: -4, rotation: 1.9, color: '#3f7852', scale: 1.5 },
      { id: 'pk-t9', type: 'tree', x: -12, y: 0, z: -16, rotation: 0.5, color: '#e598b3', scale: 1.3 },
      { id: 'pk-t10', type: 'tree', x: 12, y: 0, z: -16, rotation: 1.3, color: '#e598b3', scale: 1.3 },
      { id: 'pk-t11', type: 'tree', x: 0, y: 0, z: 34, rotation: 0.7, color: '#366b47', scale: 1.6 },
      { id: 'pk-t12', type: 'tree', x: -24, y: 0, z: 32, rotation: 2.3, color: '#3b704c', scale: 1.55 },
      { id: 'pk-t13', type: 'tree', x: 24, y: 0, z: 32, rotation: 1.2, color: '#2f5e3f', scale: 1.55 },
      { id: 'pk-sign', type: 'sign', x: 0, y: 0, z: 18.5, rotation: 0, color: '#e8b84b', scale: 1.3 },
    ];
  }
  if (theme === 'salon') {
    return [
      { id: 'sl-rug1', type: 'rug', x: 0, y: 0, z: -1.2, rotation: 0, color: '#7a3f3a', scale: 2.1 },
      { id: 'sl-pingpong', type: 'pingpong', x: -6.2, y: 0, z: -1.6, rotation: 0, color: '#255c4f', scale: 1 },
      { id: 'sl-chess', type: 'chess', x: 6.2, y: 0, z: -1.6, rotation: 0, color: '#5c3f2b', scale: 1.05 },
      { id: 'sl-c1', type: 'chair', x: 6.2, y: 0, z: 0.3, rotation: Math.PI, color: '#9c5244', scale: 1 },
      { id: 'sl-c2', type: 'chair', x: 6.2, y: 0, z: -3.5, rotation: 0, color: '#456a8c', scale: 1 },
      { id: 'sl-sofa1', type: 'sofa', x: 0, y: 0, z: 6.8, rotation: Math.PI, color: '#475978', scale: 1.15 },
      { id: 'sl-table', type: 'table', x: 0, y: 0, z: 4.5, rotation: 0, color: '#6b482e', scale: 1 },
      { id: 'sl-ch1', type: 'chair', x: -3.1, y: 0, z: 4.8, rotation: Math.PI / 2.6, color: '#b56348', scale: 1 },
      { id: 'sl-ch2', type: 'chair', x: 3.1, y: 0, z: 4.8, rotation: -Math.PI / 2.6, color: '#3b8278', scale: 1 },
      { id: 'sl-arc1', type: 'arcade', x: -12.8, y: 0, z: -8, rotation: 0, color: '#45598a', scale: 1 },
      { id: 'sl-arc2', type: 'arcade', x: -10.8, y: 0, z: -8, rotation: 0, color: '#824658', scale: 1 },
      { id: 'sl-bs1', type: 'bookshelf', x: 11.2, y: 0, z: -10.5, rotation: 0, color: '#5e422b', scale: 1.2 },
      { id: 'sl-bs2', type: 'bookshelf', x: 13.8, y: 0, z: -10.5, rotation: 0, color: '#5e422b', scale: 1.2 },
      { id: 'sl-boom', type: 'boombox', x: 0, y: 0, z: -9.8, rotation: 0, color: '#2b313e', scale: 1.2 },
      { id: 'sl-lamp1', type: 'lamp', x: -10, y: 0, z: 6.5, rotation: 0, color: '#f5d061', scale: 1.1 },
      { id: 'sl-lamp2', type: 'lamp', x: 10, y: 0, z: 6.5, rotation: 0, color: '#f5d061', scale: 1.1 },
      { id: 'sl-p1', type: 'plant', x: -13.5, y: 0, z: 8, rotation: 0, color: '#3d7d52', scale: 1.2 },
      { id: 'sl-p2', type: 'plant', x: 13.5, y: 0, z: 8, rotation: 0, color: '#3d7d52', scale: 1.2 },
      { id: 'sl-sign', type: 'sign', x: 0, y: 0, z: -12.6, rotation: 0, color: '#e8b84b', scale: 1.25 },
    ];
  }
  if (theme === 'rooftop') {
    return [
      { id: 'rp-1', type: 'rug', x: 0, y: 0, z: 0, rotation: 0, color: '#7e4842', scale: 1.8 },
      { id: 'rp-2', type: 'sofa', x: 0, y: 0, z: -4.2, rotation: 0, color: '#455978', scale: 1.1 },
      { id: 'rp-3', type: 'table', x: 0, y: 0, z: -1.8, rotation: 0, color: '#734f34', scale: 1 },
      { id: 'rp-4', type: 'chair', x: -3.2, y: 0, z: -1.8, rotation: Math.PI / 2.6, color: '#b56348', scale: 1 },
      { id: 'rp-5', type: 'chair', x: 3.2, y: 0, z: -1.8, rotation: -Math.PI / 2.6, color: '#3e7f76', scale: 1 },
      { id: 'rp-chess', type: 'chess', x: -8.2, y: 0, z: -2.2, rotation: 0, color: '#5c3f2b', scale: 1 },
      { id: 'rp-c1', type: 'chair', x: -8.2, y: 0, z: -0.4, rotation: Math.PI, color: '#785233', scale: 1 },
      { id: 'rp-c2', type: 'chair', x: -8.2, y: 0, z: -4.0, rotation: 0, color: '#785233', scale: 1 },
      { id: 'rp-6', type: 'lamp', x: -5.4, y: 0, z: -5.2, rotation: 0, color: '#e8b84b', scale: 1 },
      { id: 'rp-7', type: 'plant', x: 5.4, y: 0, z: -5.2, rotation: 0, color: '#3b7a57', scale: 1.2 },
      { id: 'rp-8', type: 'plant', x: -10.4, y: 0, z: 4.5, rotation: 0.4, color: '#3b7a57', scale: 1.25 },
      { id: 'rp-9', type: 'boombox', x: 5.4, y: 0, z: 2.2, rotation: -0.8, color: '#2b313e', scale: 1 },
      { id: 'rp-fire', type: 'campfire', x: 8.5, y: 0, z: -1.5, rotation: 0, color: '#e87838', scale: 1 },
      { id: 'rp-guitar', type: 'guitar', x: 10.2, y: 0, z: -1.2, rotation: -1.1, color: '#a66b38', scale: 1 },
      { id: 'rp-10', type: 'sign', x: 0, y: 0, z: -10.4, rotation: 0, color: '#e8b84b', scale: 1.15 },
    ];
  }
  if (theme === 'arcade') {
    return [
      { id: 'ar-1', type: 'arcade', x: -7.2, y: 0, z: -7.5, rotation: 0, color: '#45598a', scale: 1.05 },
      { id: 'ar-2', type: 'arcade', x: -4.8, y: 0, z: -7.5, rotation: 0, color: '#824658', scale: 1.05 },
      { id: 'ar-3', type: 'arcade', x: 4.8, y: 0, z: -7.5, rotation: 0, color: '#37736e', scale: 1.05 },
      { id: 'ar-4', type: 'arcade', x: 7.2, y: 0, z: -7.5, rotation: 0, color: '#5c4d8a', scale: 1.05 },
      { id: 'ar-ping', type: 'pingpong', x: 0, y: 0, z: 4.8, rotation: 0, color: '#2a5f58', scale: 1 },
      { id: 'ar-5', type: 'rug', x: 0, y: 0, z: -1.2, rotation: 0, color: '#3d4c7a', scale: 1.8 },
      { id: 'ar-6', type: 'beanbag', x: -3.2, y: 0, z: -1.2, rotation: 0.4, color: '#5b7cfa', scale: 1.05 },
      { id: 'ar-7', type: 'beanbag', x: 3.2, y: 0, z: -1.2, rotation: -0.4, color: '#df72a0', scale: 1.05 },
      { id: 'ar-8', type: 'table', x: 0, y: 0, z: -1.2, rotation: 0, color: '#2f3644', scale: 0.9 },
      { id: 'ar-9', type: 'boombox', x: 0, y: 0, z: -7.4, rotation: 0, color: '#2b313e', scale: 1.2 },
      { id: 'ar-10', type: 'lamp', x: -9.5, y: 0, z: 4.2, rotation: 0, color: '#6ea8fe', scale: 1.1 },
      { id: 'ar-11', type: 'sign', x: 0, y: 0, z: -10.8, rotation: 0, color: '#6ea8fe', scale: 1.2 },
    ];
  }
  if (theme === 'beach') {
    return [
      { id: 'bc-1', type: 'campfire', x: 0, y: 0, z: -1.5, rotation: 0, color: '#e87838', scale: 1.25 },
      { id: 'bc-guitar', type: 'guitar', x: 2.1, y: 0, z: -1.2, rotation: -1.1, color: '#a66b38', scale: 1.05 },
      { id: 'bc-2', type: 'chair', x: -3.4, y: 0, z: -1.1, rotation: Math.PI / 2.2, color: '#c97b4b', scale: 1 },
      { id: 'bc-3', type: 'chair', x: 3.6, y: 0, z: -1.1, rotation: -Math.PI / 2.2, color: '#3b8c88', scale: 1 },
      { id: 'bc-4', type: 'bench', x: 0, y: 0, z: -5.2, rotation: 0, color: '#8f653e', scale: 1 },
      { id: 'bc-5', type: 'beanbag', x: -2.6, y: 0, z: 3.4, rotation: 0.9, color: '#e06c4d', scale: 1 },
      { id: 'bc-6', type: 'boombox', x: 3.4, y: 0, z: 3.8, rotation: -0.7, color: '#2e3440', scale: 1 },
      { id: 'bc-7', type: 'tree', x: -9.5, y: 0, z: -6.5, rotation: 0, color: '#3d7d52', scale: 1.35 },
      { id: 'bc-8', type: 'tree', x: 9.5, y: 0, z: -6.5, rotation: 0.8, color: '#3d7d52', scale: 1.35 },
      { id: 'bc-9', type: 'lamp', x: -5.8, y: 0, z: 3.2, rotation: 0, color: '#f2c06b', scale: 1.05 },
    ];
  }
  return [
    { id: 'cb-1', type: 'rug', x: 0, y: 0, z: 0.2, rotation: 0, color: '#8d4741', scale: 1.9 },
    { id: 'cb-2', type: 'campfire', x: 0, y: 0, z: -5.2, rotation: 0, color: '#e87838', scale: 1.15 },
    { id: 'cb-guitar', type: 'guitar', x: 2.2, y: 0, z: -4.8, rotation: -0.9, color: '#a66b38', scale: 1.05 },
    { id: 'cb-3', type: 'sofa', x: 0, y: 0, z: 3.8, rotation: Math.PI, color: '#6b4d38', scale: 1.1 },
    { id: 'cb-4', type: 'table', x: 0, y: 0, z: 1.2, rotation: 0, color: '#593d28', scale: 1 },
    { id: 'cb-5', type: 'chair', x: -3.5, y: 0, z: 0.8, rotation: Math.PI / 2.4, color: '#804c3b', scale: 1 },
    { id: 'cb-chess', type: 'chess', x: -7.6, y: 0, z: -1.8, rotation: 0, color: '#5c3f2b', scale: 1 },
    { id: 'cb-cc1', type: 'chair', x: -7.6, y: 0, z: 0.0, rotation: Math.PI, color: '#804c3b', scale: 1 },
    { id: 'cb-cc2', type: 'chair', x: -7.6, y: 0, z: -3.6, rotation: 0, color: '#3b7068', scale: 1 },
    { id: 'cb-6', type: 'bookshelf', x: -9.8, y: 0, z: -9.2, rotation: 0.2, color: '#593d28', scale: 1.15 },
    { id: 'cb-7', type: 'bookshelf', x: 9.8, y: 0, z: -9.2, rotation: -0.2, color: '#593d28', scale: 1.15 },
    { id: 'cb-8', type: 'lamp', x: 4.8, y: 0, z: 2.6, rotation: 0, color: '#f0c46c', scale: 1.05 },
    { id: 'cb-9', type: 'plant', x: 6.4, y: 0, z: -3.2, rotation: 0, color: '#356e4e', scale: 1.15 },
  ];
}

export function dmThreadKey(userA: string, userB: string): string {
  return [userA, userB].sort().join('__');
}

export function boostLevel(boostCount: number): number {
  if (boostCount >= 10) return 3;
  if (boostCount >= 5) return 2;
  if (boostCount >= 1) return 1;
  return 0;
}

export function safeColor(value: string, fallback = '#5b7cfa'): string {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

export const MUSIC_TRACKS: MusicTrack[] = [
  { id: 'trk-lofi', title: 'Midnight Coffee', artist: 'Mingle Radio', durationSec: 180, genre: 'Lo-Fi Beats', kind: 'synth', preset: 'lofi' },
  { id: 'trk-rain', title: 'Rainy Rooftop', artist: 'Mingle Radio', durationSec: 195, genre: 'Chillhop', kind: 'synth', preset: 'rain' },
  { id: 'trk-synthwave', title: 'Neon Arcade Drive', artist: 'Mingle Radio', durationSec: 172, genre: 'Synthwave', kind: 'synth', preset: 'synthwave' },
  { id: 'trk-piano', title: 'Starlight Piano', artist: 'Mingle Radio', durationSec: 200, genre: 'Ambient Piano', kind: 'synth', preset: 'piano' },
  { id: 'trk-acoustic', title: 'Campfire Embers', artist: 'Mingle Radio', durationSec: 185, genre: 'Acoustic Folk', kind: 'synth', preset: 'acoustic' },
  { id: 'trk-jazz', title: 'Velvet Lounge', artist: 'Mingle Radio', durationSec: 190, genre: 'Smooth Jazz', kind: 'synth', preset: 'jazz' },
  { id: 'trk-wedding', title: 'Golden Vows', artist: 'Mingle Radio', durationSec: 165, genre: 'Wedding Harp', kind: 'synth', preset: 'wedding' },
  { id: 'trk-sunset', title: 'Pacific Breeze', artist: 'Mingle Radio', durationSec: 178, genre: 'Sunset Chill', kind: 'synth', preset: 'sunset' },
];

export const BOT_COMMANDS: BotCommandDef[] = [
  // Mingle Bot (utility, fun, social, server)
  { name: 'help', bot: 'mingle', usage: '/help', description: 'Show all Mingle Bot & Music commands' },
  { name: 'ping', bot: 'mingle', usage: '/ping', description: 'Check server latency & bot status' },
  { name: 'roll', bot: 'mingle', usage: '/roll [sides]', description: 'Roll a die (default 1–100)' },
  { name: 'flip', bot: 'mingle', usage: '/flip', description: 'Flip a coin (Heads or Tails)' },
  { name: '8ball', bot: 'mingle', usage: '/8ball <question>', description: 'Ask the magic 8-ball a question' },
  { name: 'hug', bot: 'mingle', usage: '/hug @user', description: 'Send a warm hug to someone' },
  { name: 'kiss', bot: 'mingle', usage: '/kiss @user', description: 'Send a sweet kiss to your partner' },
  { name: 'ship', bot: 'mingle', usage: '/ship @a @b', description: 'Calculate love compatibility score' },
  { name: 'poll', bot: 'mingle', usage: '/poll <question> | <a, b>', description: 'Create a quick server poll' },
  { name: 'joke', bot: 'mingle', usage: '/joke', description: 'Tell a lighthearted joke' },
  { name: 'quote', bot: 'mingle', usage: '/quote', description: 'Share an inspiring or romantic quote' },
  { name: 'serverinfo', bot: 'mingle', usage: '/serverinfo', description: 'Show server stats, boosts & invite code' },
  { name: 'userinfo', bot: 'mingle', usage: '/userinfo [@user]', description: 'Show profile info and badges' },
  { name: 'clear', bot: 'mingle', usage: '/clear [count]', description: 'Clear recent messages in this channel' },
  // Mingle Music Bot
  { name: 'play', bot: 'music', usage: '/play <song or URL>', description: 'Play or queue a track in voice chat' },
  { name: 'pause', bot: 'music', usage: '/pause', description: 'Pause the current music track' },
  { name: 'resume', bot: 'music', usage: '/resume', description: 'Resume paused music playback' },
  { name: 'skip', bot: 'music', usage: '/skip', description: 'Skip to the next song in queue' },
  { name: 'stop', bot: 'music', usage: '/stop', description: 'Stop music and clear the queue' },
  { name: 'queue', bot: 'music', usage: '/queue', description: 'Show upcoming songs in the queue' },
  { name: 'np', bot: 'music', usage: '/np', description: 'Show what is currently playing' },
  { name: 'volume', bot: 'music', usage: '/volume <0-100>', description: 'Set Music Bot volume' },
  { name: 'loop', bot: 'music', usage: '/loop [off|track|queue]', description: 'Toggle track or queue looping' },
  { name: 'shuffle', bot: 'music', usage: '/shuffle', description: 'Shuffle the upcoming queue' },
  { name: 'tracks', bot: 'music', usage: '/tracks', description: 'List all built-in radio tracks' },
];

