export const FOUNDER_EMAIL = 'anikda9945@gmail.com';

export interface ExclusiveMemberGroup {
  id: string;
  label: string;
  badgeLabel: string;
  defaultEmail: string;
  displayName?: string;
  characterIds: string[];
}

/**
 * Add future co-founders right here (1 entry per member).
 * Roles are bound permanently to their Firebase UID in RTDB on first sign-in,
 * so they KEEP their exclusive characters even if they later change their email!
 */
export const EXCLUSIVE_MEMBER_GROUPS: ExclusiveMemberGroup[] = [
  {
    id: 'founder-anik',
    label: 'Founder Exclusives · Unlocked Only For You',
    badgeLabel: 'Founder',
    defaultEmail: 'anikda9945@gmail.com',
    characterIds: ['sukuna', 'gojo', 'mikey'],
  },
  {
    id: 'cofounder-meghana',
    label: 'Co-Founder Exclusives · Meghana',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'meghna6111@gmail.com',
    displayName: 'Meghana',
    characterIds: ['spiderman', 'ironman'],
  },
  {
    id: 'cofounder-koushik',
    label: 'Co-Founder Exclusives · Koushik',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'witkoushik@gmail.com',
    characterIds: ['thor', 'draken'],
  },
  {
    id: 'cofounder-yash',
    label: 'Co-Founder Exclusives · Yash',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'yashlashkare47@gmail.com',
    characterIds: ['shinchan'],
  },
  {
    id: 'cofounder-modi',
    label: 'Co-Founder Exclusives · IITM',
    badgeLabel: 'Co-Founder',
    defaultEmail: '26f3001262@ds.study.iitm.ac.in',
    characterIds: ['modiji'],
  },
  {
    id: 'cofounder-tanmay',
    label: 'Co-Founder Exclusives · Tanmay',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'tanmaypawartp45@gmail.com',
    characterIds: ['messi'],
  },
  {
    id: 'cofounder-samay',
    label: 'Co-Founder Exclusives · AMC',
    badgeLabel: 'Co-Founder',
    defaultEmail: '1ax25cs148@amceducation.in',
    characterIds: ['samay'],
  },
  {
    id: 'cofounder-priyanshu',
    label: 'Co-Founder Exclusives · Priyanshu',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'kaushalpriyanshu.10@gmail.com',
    characterIds: ['jethalal', 'mrbeast'],
  },
  {
    id: 'cofounder-siddhant',
    label: 'Co-Founder Exclusives · Siddhant',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'siddhantconnect7721@gmail.com',
    characterIds: ['hajime', 'jinwoo', 'putin'],
  },
  {
    id: 'cofounder-rohan',
    label: 'Co-Founder Exclusives · Rohan',
    badgeLabel: 'Co-Founder',
    defaultEmail: '2007rohanrajesh@gmail.com',
    characterIds: ['luffy', 'zoro', 'toji'],
  },
  {
    id: 'cofounder-mrudula',
    label: 'Co-Founder Exclusives · Mrudula',
    badgeLabel: 'Co-Founder',
    defaultEmail: 'mrudulams.1176@gmail.com',
    characterIds: ['moana', 'elsa', 'wednesday', 'maleficent', 'mrudula_custom'],
  },
];

export type HeadgearType =
  | 'swept'
  | 'wavy'
  | 'spiky'
  | 'beret'
  | 'cap'
  | 'helmet'
  | 'curly'
  | 'slick'
  | 'long_wave'
  | 'ponytail'
  | 'bob_band'
  | 'sukuna_hair'
  | 'gojo_hair'
  | 'mikey_hair'
  | 'spidey_mask'
  | 'ironman_helmet'
  | 'thor_hair'
  | 'samay_curly'
  | 'shinchan_buzz'
  | 'modi_hair'
  | 'messi_hair'
  | 'jethalal_hair'
  | 'mrbeast_hair'
  | 'hajime_hair'
  | 'jinwoo_hair'
  | 'putin_hair'
  | 'luffy_hat'
  | 'zoro_hair'
  | 'toji_hair'
  | 'moana_hair'
  | 'elsa_braid'
  | 'wednesday_braids'
  | 'maleficent_horns'
  | 'mrudula_hair'
  | 'draken_braid';
export type AccessoryType =
  | 'glasses'
  | 'sunglasses'
  | 'headphones'
  | 'scarf'
  | 'strap'
  | 'emblem'
  | 'badge'
  | 'tie'
  | 'sukuna_marks'
  | 'gojo_blindfold'
  | 'mikey_toman'
  | 'spidey_suit'
  | 'ironman_armor'
  | 'thor_armor'
  | 'samay_flannel'
  | 'shinchan_outfit'
  | 'modi_jacket'
  | 'messi_kit'
  | 'jethalal_shirt'
  | 'mrbeast_hoodie'
  | 'hajime_coat'
  | 'jinwoo_cloak'
  | 'putin_suit'
  | 'luffy_outfit'
  | 'zoro_coat'
  | 'toji_fit'
  | 'moana_outfit'
  | 'elsa_gown'
  | 'wednesday_dress'
  | 'maleficent_gown'
  | 'red_street_fit'
  | 'draken_coat';
export type ExpressionType = 'smile' | 'grin' | 'calm' | 'wink' | 'cool';

export interface CharacterPreset {
  id: string;
  name: string;
  role: string;
  skin: string;
  torso: string;
  torsoAccent: string;
  legs: string;
  hair: string;
  shoes: string;
  headgear: HeadgearType;
  accessory: AccessoryType;
  expression: ExpressionType;
  colors: [string, string];
  badge: string;
  founderOnly?: boolean;
}

export const CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'architect',
    name: 'The Architect',
    role: 'Builder & Visionary',
    skin: '#f6c85f',
    torso: '#2d3748',
    torsoAccent: '#d4a373',
    legs: '#1a202c',
    hair: '#3b2416',
    shoes: '#2d1e14',
    headgear: 'swept',
    accessory: 'glasses',
    expression: 'smile',
    colors: ['#2d3748', '#d4a373'],
    badge: '📐',
  },
  {
    id: 'founder',
    name: 'The Founder',
    role: 'Startup Leader',
    skin: '#f6c85f',
    torso: '#c2543a',
    torsoAccent: '#f4efe6',
    legs: '#26384d',
    hair: '#241812',
    shoes: '#e5e7eb',
    headgear: 'wavy',
    accessory: 'sunglasses',
    expression: 'cool',
    colors: ['#c2543a', '#f4efe6'],
    badge: '🚀',
  },
  {
    id: 'developer',
    name: 'The Developer',
    role: 'Systems Engineer',
    skin: '#f6c85f',
    torso: '#2d6a4f',
    torsoAccent: '#74c69d',
    legs: '#1f2937',
    hair: '#1b1b20',
    shoes: '#111827',
    headgear: 'spiky',
    accessory: 'headphones',
    expression: 'grin',
    colors: ['#2d6a4f', '#74c69d'],
    badge: '💻',
  },
  {
    id: 'designer',
    name: 'The Designer',
    role: 'Creative Director',
    skin: '#f6c85f',
    torso: '#efe8da',
    torsoAccent: '#d97706',
    legs: '#3b332d',
    hair: '#6b3f23',
    shoes: '#d95d39',
    headgear: 'beret',
    accessory: 'scarf',
    expression: 'wink',
    colors: ['#efe8da', '#d97706'],
    badge: '🎨',
  },
  {
    id: 'explorer',
    name: 'The Explorer',
    role: 'Community Guide',
    skin: '#f6c85f',
    torso: '#5f6f46',
    torsoAccent: '#c89f68',
    legs: '#5c4734',
    hair: '#3e2918',
    shoes: '#3f2e20',
    headgear: 'cap',
    accessory: 'strap',
    expression: 'grin',
    colors: ['#5f6f46', '#c89f68'],
    badge: '🧭',
  },
  {
    id: 'astronaut',
    name: 'The Cosmonaut',
    role: 'Future Pioneer',
    skin: '#f6c85f',
    torso: '#d4dce6',
    torsoAccent: '#0ea5e9',
    legs: '#c2ccd8',
    hair: '#4a3220',
    shoes: '#64748b',
    headgear: 'helmet',
    accessory: 'emblem',
    expression: 'smile',
    colors: ['#f1f5f9', '#0ea5e9'],
    badge: '🪐',
  },
  {
    id: 'artist',
    name: 'The Creator',
    role: 'Storyteller',
    skin: '#f6c85f',
    torso: '#d9a426',
    torsoAccent: '#0f766e',
    legs: '#2c3e50',
    hair: '#22150e',
    shoes: '#0f766e',
    headgear: 'curly',
    accessory: 'badge',
    expression: 'smile',
    colors: ['#d9a426', '#0f766e'],
    badge: '✨',
  },
  {
    id: 'executive',
    name: 'The Speaker',
    role: 'Keynote Host',
    skin: '#f6c85f',
    torso: '#182436',
    torsoAccent: '#e2b872',
    legs: '#131d2b',
    hair: '#2a2623',
    shoes: '#111114',
    headgear: 'slick',
    accessory: 'tie',
    expression: 'calm',
    colors: ['#182436', '#e2b872'],
    badge: '🎤',
  },
  {
    id: 'maya',
    name: 'Maya',
    role: 'Product Designer',
    skin: '#f6c85f',
    torso: '#e06b74',
    torsoAccent: '#fdf2f0',
    legs: '#2c3545',
    hair: '#3d2314',
    shoes: '#f8fafc',
    headgear: 'long_wave',
    accessory: 'scarf',
    expression: 'smile',
    colors: ['#e06b74', '#fdf2f0'],
    badge: '🌸',
  },
  {
    id: 'aria',
    name: 'Aria',
    role: 'Music & Creative',
    skin: '#f6c85f',
    torso: '#7c5cbf',
    torsoAccent: '#e9d5ff',
    legs: '#1f2433',
    hair: '#1e1620',
    shoes: '#e9d5ff',
    headgear: 'ponytail',
    accessory: 'headphones',
    expression: 'wink',
    colors: ['#7c5cbf', '#e9d5ff'],
    badge: '🎧',
  },
  {
    id: 'zoya',
    name: 'Zoya',
    role: 'Tech & Strategy',
    skin: '#f6c85f',
    torso: '#0f766e',
    torsoAccent: '#f5d08a',
    legs: '#1e293b',
    hair: '#2b1b17',
    shoes: '#d4a373',
    headgear: 'bob_band',
    accessory: 'glasses',
    expression: 'smile',
    colors: ['#0f766e', '#f5d08a'],
    badge: '💎',
  },
];

export const FOUNDER_CHARACTER_PRESETS: CharacterPreset[] = [
  {
    id: 'sukuna',
    name: 'Sukuna',
    role: 'King of Curses · Founder Exclusive',
    skin: '#f2c6a0',
    torso: '#f1ece1',
    torsoAccent: '#991b1b',
    legs: '#18181b',
    hair: '#e87a90',
    shoes: '#111114',
    headgear: 'sukuna_hair',
    accessory: 'sukuna_marks',
    expression: 'grin',
    colors: ['#f1ece1', '#991b1b'],
    badge: '👑',
    founderOnly: true,
  },
  {
    id: 'gojo',
    name: 'Gojo Satoru',
    role: 'Strongest Sorcerer · Founder Exclusive',
    skin: '#f5d2b3',
    torso: '#141926',
    torsoAccent: '#38bdf8',
    legs: '#0f1420',
    hair: '#eef2f7',
    shoes: '#090b10',
    headgear: 'gojo_hair',
    accessory: 'gojo_blindfold',
    expression: 'cool',
    colors: ['#141926', '#38bdf8'],
    badge: '👑',
    founderOnly: true,
  },
  {
    id: 'mikey',
    name: 'Mikey',
    role: 'Tokyo Revengers · Founder Exclusive',
    skin: '#f4cfa8',
    torso: '#f4cfa8',
    torsoAccent: '#d4a373',
    legs: '#1c2029',
    hair: '#e8cb80',
    shoes: '#0b0c10',
    headgear: 'mikey_hair',
    accessory: 'mikey_toman',
    expression: 'cool',
    colors: ['#151821', '#e8cb80'],
    badge: '👑',
    founderOnly: true,
  },
  {
    id: 'spiderman',
    name: 'Spider-Man',
    role: 'Co-Founder Exclusive · Meghana',
    skin: '#dc2626',
    torso: '#dc2626',
    torsoAccent: '#1d4ed8',
    legs: '#1d4ed8',
    hair: '#111827',
    shoes: '#dc2626',
    headgear: 'spidey_mask',
    accessory: 'spidey_suit',
    expression: 'cool',
    colors: ['#dc2626', '#1d4ed8'],
    badge: '🕷️',
    founderOnly: true,
  },
  {
    id: 'ironman',
    name: 'Iron Man',
    role: 'Co-Founder Exclusive · Meghana',
    skin: '#eab308',
    torso: '#b91c1c',
    torsoAccent: '#eab308',
    legs: '#b91c1c',
    hair: '#eab308',
    shoes: '#eab308',
    headgear: 'ironman_helmet',
    accessory: 'ironman_armor',
    expression: 'cool',
    colors: ['#b91c1c', '#eab308'],
    badge: '⚡',
    founderOnly: true,
  },
  {
    id: 'thor',
    name: 'Thor',
    role: 'Co-Founder Exclusive · Koushik',
    skin: '#f1c7a4',
    torso: '#1e293b',
    torsoAccent: '#b91c1c',
    legs: '#172033',
    hair: '#e6c26e',
    shoes: '#111827',
    headgear: 'thor_hair',
    accessory: 'thor_armor',
    expression: 'cool',
    colors: ['#1e293b', '#b91c1c'],
    badge: '🔨',
    founderOnly: true,
  },
  {
    id: 'samay',
    name: 'Samay Raina',
    role: 'Co-Founder Exclusive',
    skin: '#eac09d',
    torso: '#b91c1c',
    torsoAccent: '#111318',
    legs: '#1e293b',
    hair: '#1b1411',
    shoes: '#0f172a',
    headgear: 'samay_curly',
    accessory: 'samay_flannel',
    expression: 'smile',
    colors: ['#b91c1c', '#111318'],
    badge: '🎤',
    founderOnly: true,
  },
  {
    id: 'shinchan',
    name: 'Shinchan',
    role: 'Co-Founder Exclusive · Yash',
    skin: '#fbd2b5',
    torso: '#ef4444',
    torsoAccent: '#facc15',
    legs: '#facc15',
    hair: '#0c0d10',
    shoes: '#fde047',
    headgear: 'shinchan_buzz',
    accessory: 'shinchan_outfit',
    expression: 'grin',
    colors: ['#ef4444', '#facc15'],
    badge: '⭐',
    founderOnly: true,
  },
  {
    id: 'modiji',
    name: 'Modi Ji',
    role: 'Co-Founder Exclusive',
    skin: '#e5b892',
    torso: '#f8fafc',
    torsoAccent: '#ea580c',
    legs: '#f1f5f9',
    hair: '#e2e8f0',
    shoes: '#1e293b',
    headgear: 'modi_hair',
    accessory: 'modi_jacket',
    expression: 'smile',
    colors: ['#ea580c', '#f8fafc'],
    badge: '🪷',
    founderOnly: true,
  },
  {
    id: 'messi',
    name: 'Leo Messi',
    role: 'Co-Founder Exclusive · Tanmay',
    skin: '#ecc29f',
    torso: '#ffffff',
    torsoAccent: '#38bdf8',
    legs: '#ffffff',
    hair: '#4a3222',
    shoes: '#eab308',
    headgear: 'messi_hair',
    accessory: 'messi_kit',
    expression: 'smile',
    colors: ['#38bdf8', '#eab308'],
    badge: '⚽',
    founderOnly: true,
  },
  {
    id: 'jethalal',
    name: 'Jethalal',
    role: 'Co-Founder Exclusive · Priyanshu',
    skin: '#e0aa83',
    torso: '#0284c7',
    torsoAccent: '#2dd4bf',
    legs: '#1e293b',
    hair: '#141518',
    shoes: '#0f172a',
    headgear: 'jethalal_hair',
    accessory: 'jethalal_shirt',
    expression: 'calm',
    colors: ['#0284c7', '#2dd4bf'],
    badge: '📺',
    founderOnly: true,
  },
  {
    id: 'mrbeast',
    name: 'MrBeast',
    role: 'Co-Founder Exclusive · Priyanshu',
    skin: '#f0cbb0',
    torso: '#14161c',
    torsoAccent: '#06b6d4',
    legs: '#181a22',
    hair: '#6e5236',
    shoes: '#f8fafc',
    headgear: 'mrbeast_hair',
    accessory: 'mrbeast_hoodie',
    expression: 'grin',
    colors: ['#06b6d4', '#ec4899'],
    badge: '💸',
    founderOnly: true,
  },
  {
    id: 'hajime',
    name: 'Hajime Nagumo',
    role: 'Co-Founder Exclusive · Siddhant',
    skin: '#f2d3bc',
    torso: '#171820',
    torsoAccent: '#dc2626',
    legs: '#111318',
    hair: '#e5e7eb',
    shoes: '#090a0d',
    headgear: 'hajime_hair',
    accessory: 'hajime_coat',
    expression: 'cool',
    colors: ['#dc2626', '#e5e7eb'],
    badge: '🔫',
    founderOnly: true,
  },
  {
    id: 'jinwoo',
    name: 'Sung Jinwoo',
    role: 'Co-Founder Exclusive · Siddhant',
    skin: '#f3d9c5',
    torso: '#0c0f18',
    torsoAccent: '#6366f1',
    legs: '#090b12',
    hair: '#11131b',
    shoes: '#07080d',
    headgear: 'jinwoo_hair',
    accessory: 'jinwoo_cloak',
    expression: 'cool',
    colors: ['#6366f1', '#22d3ee'],
    badge: '🗡️',
    founderOnly: true,
  },
  {
    id: 'putin',
    name: 'Vladimir Putin',
    role: 'Co-Founder Exclusive · Siddhant',
    skin: '#edd0bc',
    torso: '#162032',
    torsoAccent: '#991b1b',
    legs: '#111827',
    hair: '#b8aa92',
    shoes: '#0a0c10',
    headgear: 'putin_hair',
    accessory: 'putin_suit',
    expression: 'calm',
    colors: ['#162032', '#991b1b'],
    badge: '🕴️',
    founderOnly: true,
  },
  {
    id: 'luffy',
    name: 'Monkey D. Luffy',
    role: 'Co-Founder Exclusive · Rohan',
    skin: '#ecc19c',
    torso: '#dc2626',
    torsoAccent: '#facc15',
    legs: '#1d4ed8',
    hair: '#141418',
    shoes: '#92623a',
    headgear: 'luffy_hat',
    accessory: 'luffy_outfit',
    expression: 'grin',
    colors: ['#dc2626', '#facc15'],
    badge: '🏴‍☠️',
    founderOnly: true,
  },
  {
    id: 'zoro',
    name: 'Roronoa Zoro',
    role: 'Co-Founder Exclusive · Rohan',
    skin: '#ecc4a4',
    torso: '#165a38',
    torsoAccent: '#991b1b',
    legs: '#113a25',
    hair: '#2f7a43',
    shoes: '#0f172a',
    headgear: 'zoro_hair',
    accessory: 'zoro_coat',
    expression: 'cool',
    colors: ['#165a38', '#2f7a43'],
    badge: '⚔️',
    founderOnly: true,
  },
  {
    id: 'toji',
    name: 'Toji Fushiguro',
    role: 'Co-Founder Exclusive · Rohan',
    skin: '#e8c4a6',
    torso: '#121318',
    torsoAccent: '#f8fafc',
    legs: '#f1f5f9',
    hair: '#14151c',
    shoes: '#111318',
    headgear: 'toji_hair',
    accessory: 'toji_fit',
    expression: 'cool',
    colors: ['#121318', '#f1f5f9'],
    badge: '🗡️',
    founderOnly: true,
  },
  {
    id: 'moana',
    name: 'Moana',
    role: 'Co-Founder Exclusive · Mrudula',
    skin: '#c68a5e',
    torso: '#b9382c',
    torsoAccent: '#e7d5b5',
    legs: '#d8c3a2',
    hair: '#2a1a14',
    shoes: '#b67b50',
    headgear: 'moana_hair',
    accessory: 'moana_outfit',
    expression: 'smile',
    colors: ['#b9382c', '#14b8a6'],
    badge: '🌊',
    founderOnly: true,
  },
  {
    id: 'elsa',
    name: 'Elsa',
    role: 'Co-Founder Exclusive · Mrudula',
    skin: '#f1ded2',
    torso: '#7cc6e8',
    torsoAccent: '#e0f2fe',
    legs: '#9bd5ee',
    hair: '#e8dcc0',
    shoes: '#cbd5e1',
    headgear: 'elsa_braid',
    accessory: 'elsa_gown',
    expression: 'calm',
    colors: ['#7cc6e8', '#e0f2fe'],
    badge: '❄️',
    founderOnly: true,
  },
  {
    id: 'wednesday',
    name: 'Wednesday Addams',
    role: 'Co-Founder Exclusive · Mrudula',
    skin: '#ebd8ce',
    torso: '#15161a',
    torsoAccent: '#f8fafc',
    legs: '#111216',
    hair: '#0f1014',
    shoes: '#0a0b0e',
    headgear: 'wednesday_braids',
    accessory: 'wednesday_dress',
    expression: 'cool',
    colors: ['#15161a', '#f8fafc'],
    badge: '🖤',
    founderOnly: true,
  },
  {
    id: 'maleficent',
    name: 'Maleficent',
    role: 'Co-Founder Exclusive · Mrudula',
    skin: '#ead7cd',
    torso: '#141118',
    torsoAccent: '#4c1d95',
    legs: '#120f16',
    hair: '#0c0b0f',
    shoes: '#0b0a0e',
    headgear: 'maleficent_horns',
    accessory: 'maleficent_gown',
    expression: 'cool',
    colors: ['#141118', '#10b981'],
    badge: '🐉',
    founderOnly: true,
  },
  {
    id: 'mrudula_custom',
    name: 'Red Street Style',
    role: 'Co-Founder Exclusive · Mrudula',
    skin: '#d9a47e',
    torso: '#b91c1c',
    torsoAccent: '#f8fafc',
    legs: '#3f4552',
    hair: '#221713',
    shoes: '#e5e7eb',
    headgear: 'mrudula_hair',
    accessory: 'red_street_fit',
    expression: 'cool',
    colors: ['#b91c1c', '#3f4552'],
    badge: '🍭',
    founderOnly: true,
  },
  {
    id: 'draken',
    name: 'Draken',
    role: 'Co-Founder Exclusive · Koushik',
    skin: '#e9c4a3',
    torso: '#15161b',
    torsoAccent: '#facc15',
    legs: '#14151a',
    hair: '#e6c15c',
    shoes: '#0f1014',
    headgear: 'draken_braid',
    accessory: 'draken_coat',
    expression: 'cool',
    colors: ['#15161b', '#facc15'],
    badge: '🐉',
    founderOnly: true,
  },
];

export const ALL_CHARACTER_PRESETS: CharacterPreset[] = [
  ...FOUNDER_CHARACTER_PRESETS,
  ...CHARACTER_PRESETS,
];

export function resolveExclusiveGroup(
  email?: string | null,
  roleId?: string | null
): ExclusiveMemberGroup | null {
  if (roleId) {
    const byRole = EXCLUSIVE_MEMBER_GROUPS.find((g) => g.id === roleId);
    if (byRole) return byRole;
  }
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return null;
  return EXCLUSIVE_MEMBER_GROUPS.find((g) => g.defaultEmail.toLowerCase() === cleanEmail) || null;
}

export function isFounderEmail(email?: string | null): boolean {
  return Boolean(resolveExclusiveGroup(email));
}

export function getExclusiveCharactersForUser(
  user?: { email?: string | null; exclusive_role?: string | null } | null
): { group: ExclusiveMemberGroup | null; presets: CharacterPreset[] } {
  const group = resolveExclusiveGroup(user?.email, user?.exclusive_role);
  if (!group) return { group: null, presets: [] };
  const presets = FOUNDER_CHARACTER_PRESETS.filter((p) => group.characterIds.includes(p.id));
  return { group, presets };
}

export function canUserUseCharacter(
  styleId: string,
  user?: { email?: string | null; exclusive_role?: string | null } | null
): boolean {
  const preset = ALL_CHARACTER_PRESETS.find((p) => p.id === styleId);
  if (!preset?.founderOnly) return true;
  const { group } = getExclusiveCharactersForUser(user);
  return Boolean(group && group.characterIds.includes(styleId));
}

export function getAvailableCharacters(
  email?: string | null,
  roleId?: string | null
): CharacterPreset[] {
  const { presets } = getExclusiveCharactersForUser({ email, exclusive_role: roleId });
  return presets.length > 0 ? [...presets, ...CHARACTER_PRESETS] : CHARACTER_PRESETS;
}

export function getCharacterPreset(styleId?: string): CharacterPreset {
  return ALL_CHARACTER_PRESETS.find((p) => p.id === styleId) || CHARACTER_PRESETS[0];
}
