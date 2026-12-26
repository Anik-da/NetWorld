export type HeadgearType = 'swept' | 'wavy' | 'spiky' | 'beret' | 'cap' | 'helmet' | 'curly' | 'slick';
export type AccessoryType = 'glasses' | 'sunglasses' | 'headphones' | 'scarf' | 'strap' | 'emblem' | 'badge' | 'tie';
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

export function getCharacterPreset(styleId?: string): CharacterPreset {
  return CHARACTER_PRESETS.find((p) => p.id === styleId) || CHARACTER_PRESETS[0];
}
