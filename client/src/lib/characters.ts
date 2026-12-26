export const FOUNDER_EMAIL = 'anikda9945@gmail.com';

export type HeadgearType =
  | 'swept'
  | 'wavy'
  | 'spiky'
  | 'beret'
  | 'cap'
  | 'helmet'
  | 'curly'
  | 'slick'
  | 'sukuna_hair'
  | 'gojo_hair'
  | 'mikey_hair';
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
  | 'mikey_toman';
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
    torso: '#111318',
    torsoAccent: '#d4a373',
    legs: '#14161d',
    hair: '#e6c97a',
    shoes: '#0b0c10',
    headgear: 'mikey_hair',
    accessory: 'mikey_toman',
    expression: 'cool',
    colors: ['#111318', '#d4a373'],
    badge: '👑',
    founderOnly: true,
  },
];

export const ALL_CHARACTER_PRESETS: CharacterPreset[] = [
  ...FOUNDER_CHARACTER_PRESETS,
  ...CHARACTER_PRESETS,
];

export function isFounderEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === FOUNDER_EMAIL;
}

export function getAvailableCharacters(email?: string | null): CharacterPreset[] {
  return isFounderEmail(email)
    ? [...FOUNDER_CHARACTER_PRESETS, ...CHARACTER_PRESETS]
    : CHARACTER_PRESETS;
}

export function getCharacterPreset(styleId?: string): CharacterPreset {
  return ALL_CHARACTER_PRESETS.find((p) => p.id === styleId) || CHARACTER_PRESETS[0];
}
