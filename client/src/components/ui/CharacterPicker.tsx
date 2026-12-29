import { useState } from 'react';
import { Check, Crown, Sparkles, X } from 'lucide-react';
import {
  CHARACTER_PRESETS,
  getExclusiveCharactersForUser,
  type CharacterPreset,
} from '@/lib/characters';

interface CharacterPickerProps {
  currentStyle?: string;
  userEmail?: string | null;
  exclusiveRole?: string | null;
  onSelect: (preset: CharacterPreset) => Promise<void> | void;
  onClose?: () => void;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  required?: boolean;
}

/** Crisp SVG portrait preview of each glossy brick-minifigure character type! */
function MinifigPortrait({ preset }: { preset: CharacterPreset }) {
  return (
    <svg viewBox="0 0 120 150" className="w-20 h-24 mx-auto drop-shadow-lg">
      {/* Hair / Headgear */}
      {preset.headgear === 'helmet' && (
        <circle cx="60" cy="40" r="24" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="2" />
      )}
      {preset.headgear === 'curly' && (
        <>
          <circle cx="44" cy="24" r="11" fill={preset.hair} />
          <circle cx="60" cy="18" r="13" fill={preset.hair} />
          <circle cx="76" cy="24" r="11" fill={preset.hair} />
          <circle cx="38" cy="34" r="9" fill={preset.hair} />
          <circle cx="82" cy="34" r="9" fill={preset.hair} />
        </>
      )}
      {/* Top brick stud */}
      {preset.headgear !== 'helmet' && (
        <rect x="52" y="14" width="16" height="8" rx="2" fill={preset.skin} />
      )}
      {/* Head cylinder */}
      <rect x="41" y="21" width="38" height="34" rx="10" fill={preset.skin} />
      {/* Glossy highlight stripe */}
      <rect x="45" y="25" width="6" height="22" rx="3" fill="#ffffff" opacity="0.28" />

      {/* Top Molded Hair / Cap / Beret */}
      {preset.headgear === 'cap' && (
        <>
          <path d="M39 30 Q60 12 81 30 Z" fill={preset.torso} />
          <rect x="42" y="27" width="36" height="6" rx="2" fill={preset.torsoAccent} />
        </>
      )}
      {preset.headgear === 'beret' && (
        <ellipse cx="57" cy="22" rx="22" ry="8" transform="rotate(-10 57 22)" fill="#9f3a38" />
      )}
      {preset.headgear === 'spiky' && (
        <path d="M40 31 L48 14 L56 26 L62 12 L68 26 L75 15 L81 31 Z" fill={preset.hair} />
      )}
      {preset.headgear === 'sukuna_hair' && (
        <>
          <path d="M36 33 L42 15 L50 24 L56 10 L62 23 L69 9 L75 24 L82 14 L85 33 Z" fill={preset.hair} />
          <path d="M38 30 Q60 22 82 30 L80 35 Q60 28 40 35 Z" fill="#18181b" opacity="0.25" />
        </>
      )}
      {preset.headgear === 'gojo_hair' && (
        <path d="M36 34 L39 10 L48 21 L53 4 L60 19 L67 4 L73 20 L82 9 L85 34 Z" fill={preset.hair} stroke="#cbd5e1" strokeWidth="1" />
      )}
      {preset.headgear === 'mikey_hair' && (
        <>
          <path d="M36 46 L34 26 Q48 10 60 14 Q72 10 86 26 L84 46 Q78 36 73 27 Q66 22 60 28 Q54 22 47 27 Q42 36 36 46 Z" fill={preset.hair} />
          <path d="M36 44 L29 52 L39 50 Z M84 44 L91 52 L81 50 Z" fill={preset.hair} />
        </>
      )}
      {(preset.headgear === 'swept' || preset.headgear === 'wavy' || preset.headgear === 'slick') && (
        <path d="M39 32 Q42 14 62 15 Q82 16 81 32 Q70 24 58 26 Q46 27 39 32 Z" fill={preset.hair} />
      )}
      {preset.headgear === 'helmet' && (
        <rect x="42" y="26" width="36" height="22" rx="10" fill="#d97706" opacity="0.72" />
      )}
      {preset.headgear === 'spidey_mask' && (
        <>
          <path d="M41 35 H79 M60 21 V55 M44 26 L76 50 M76 26 L44 50" stroke="#7f1d1d" strokeWidth="1" opacity="0.55" />
          <path d="M45 33 Q52 29 58 37 Q51 43 45 33 Z" fill="#ffffff" stroke="#090b10" strokeWidth="2.5" />
          <path d="M75 33 Q68 29 62 37 Q69 43 75 33 Z" fill="#ffffff" stroke="#090b10" strokeWidth="2.5" />
        </>
      )}
      {preset.headgear === 'thor_hair' && (
        <>
          <path d="M36 44 L34 26 Q48 12 60 14 Q72 12 86 26 L84 44 Q77 30 60 28 Q43 30 36 44 Z" fill={preset.hair} />
          <path d="M35 28 L27 22 L33 34 Z M85 28 L93 22 L87 34 Z" fill="#cbd5e1" />
        </>
      )}
      {preset.headgear === 'luffy_hat' && (
        <>
          <ellipse cx="60" cy="28" rx="34" ry="8" fill="#eab308" />
          <path d="M40 28 Q43 10 60 11 Q77 10 80 28 Z" fill="#eab308" />
          <rect x="40" y="23" width="40" height="5" fill="#dc2626" />
        </>
      )}
      {preset.headgear === 'zoro_hair' && (
        <path d="M36 36 L34 22 L45 20 L52 10 L60 18 L68 10 L75 20 L86 22 L84 36 Q68 25 36 36 Z" fill="#2f7a43" />
      )}
      {preset.headgear === 'toji_hair' && (
        <path d="M36 38 L35 20 Q50 11 66 13 L85 22 L84 38 L74 28 L63 35 L56 28 L46 35 Z" fill="#14151c" />
      )}
      {preset.headgear === 'moana_hair' && (
        <>
          <path d="M33 56 Q28 24 44 13 Q60 6 76 13 Q92 24 87 56 L80 54 Q82 28 60 24 Q38 28 40 54 Z" fill="#2a1a14" />
          <circle cx="80" cy="27" r="5" fill="#fb7185" />
          <circle cx="80" cy="27" r="2" fill="#facc15" />
        </>
      )}
      {preset.headgear === 'elsa_braid' && (
        <>
          <path d="M35 38 Q35 12 60 12 Q85 12 85 38 Q74 24 60 25 Q46 24 35 38 Z" fill="#e8dcc0" />
          <path d="M77 36 Q84 48 80 62 Q76 74 79 84" stroke="#d8c8a2" strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle cx="77" cy="40" r="2" fill="#e0f2fe" />
        </>
      )}
      {preset.headgear === 'wednesday_braids' && (
        <>
          <path d="M36 38 Q36 13 60 13 Q84 13 84 38 Q72 22 60 24 Q48 22 36 38 Z" fill="#0f1014" />
          <path d="M40 36 L37 78" stroke="#0f1014" strokeWidth="7" strokeLinecap="round" />
          <path d="M80 36 L83 78" stroke="#0f1014" strokeWidth="7" strokeLinecap="round" />
          <circle cx="37" cy="70" r="2" fill="#475569" />
          <circle cx="83" cy="70" r="2" fill="#475569" />
        </>
      )}
      {preset.headgear === 'maleficent_horns' && (
        <>
          <path d="M36 42 Q34 15 60 15 Q86 15 84 42 Q76 23 60 23 Q44 23 36 42 Z" fill="#0c0b0f" />
          <path d="M43 22 Q24 14 26 2 Q34 12 48 16 Z" fill="#18161d" stroke="#3f3f46" strokeWidth="1" />
          <path d="M77 22 Q96 14 94 2 Q86 12 72 16 Z" fill="#18161d" stroke="#3f3f46" strokeWidth="1" />
        </>
      )}
      {preset.headgear === 'mrudula_hair' && (
        <>
          <path d="M34 52 Q30 19 60 13 Q90 19 86 52 L80 48 Q80 26 60 24 Q40 26 40 48 Z" fill="#221713" />
          <path d="M41 44 L51 68 M79 44 L69 68" stroke="#f8fafc" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="66" y1="49" x2="80" y2="53" stroke="#f8fafc" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="81" cy="53" r="4.2" fill="#e11d48" stroke="#fecdd3" strokeWidth="1" />
        </>
      )}
      {preset.headgear === 'draken_braid' && (
        <>
          {/* Shaved sides + swept golden-blonde top braid */}
          <path d="M39 30 Q43 13 60 12 Q77 13 81 30 Q70 22 60 22 Q50 22 39 30 Z" fill="#e6c15c" />
          <path d="M46 15 Q60 6 74 15" stroke="#ca8a04" strokeWidth="2.5" fill="none" />
          {/* Iconic black dragon tattoo on left temple (viewer's right) */}
          <path d="M75 30 Q81 34 76 41 Q82 44 77 50" stroke="#111318" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </>
      )}
      {preset.headgear === 'putin_hair' && (
        <path d="M40 31 Q44 17 60 18 Q76 17 80 31 L81 36 Q74 22 60 22 Q46 22 39 36 Z" fill="#b8aa92" />
      )}
      {preset.headgear === 'hajime_hair' && (
        <path d="M35 36 L30 22 L44 20 L52 10 L62 18 L74 11 L79 22 L90 25 L84 38 Q68 26 35 36 Z" fill="#e5e7eb" />
      )}
      {preset.headgear === 'jinwoo_hair' && (
        <path d="M36 38 L34 22 Q50 11 66 13 L84 24 L82 40 L74 30 L64 36 L58 28 L46 37 Z" fill="#0f121a" />
      )}
      {preset.headgear === 'jethalal_hair' && (
        <path d="M38 33 Q40 13 60 15 Q80 13 82 33 Q72 24 60 25 Q48 24 38 33 Z" fill="#151518" />
      )}
      {preset.headgear === 'mrbeast_hair' && (
        <path d="M38 34 Q42 12 60 14 Q79 13 82 34 L82 40 Q74 26 60 27 Q46 26 38 40 Z" fill="#6e5236" />
      )}
      {preset.headgear === 'messi_hair' && (
        <path d="M38 34 Q40 13 60 14 Q80 14 82 34 L82 42 Q76 29 60 27 Q44 29 38 42 Z" fill="#4a3222" />
      )}
      {preset.headgear === 'modi_hair' && (
        <path d="M39 32 Q42 14 60 15 Q78 14 81 32 Q70 25 60 26 Q50 25 39 32 Z" fill="#e2e8f0" />
      )}
      {preset.headgear === 'shinchan_buzz' && (
        <>
          <path d="M39 30 Q42 15 60 15 Q78 15 81 30 Z" fill="#0c0d10" />
          {/* Signature puffy Shinchan side cheeks */}
          <circle cx="40" cy="45" r="7" fill={preset.skin} />
          <circle cx="80" cy="45" r="7" fill={preset.skin} />
        </>
      )}
      {preset.headgear === 'samay_curly' && (
        <g fill="#1b1411">
          <circle cx="44" cy="24" r="9" />
          <circle cx="56" cy="18" r="10" />
          <circle cx="68" cy="19" r="10" />
          <circle cx="77" cy="26" r="8.5" />
          <circle cx="39" cy="32" r="7.5" />
          <circle cx="81" cy="33" r="7.5" />
        </g>
      )}
      {preset.headgear === 'ironman_helmet' && (
        <>
          <rect x="40" y="20" width="40" height="36" rx="9" fill="#b91c1c" />
          <path d="M45 25 H75 V48 L67 54 H53 L45 48 Z" fill="#eab308" stroke="#78350f" strokeWidth="1" />
          <rect x="48" y="34" width="9" height="4" rx="1.5" fill="#7dd3fc" />
          <rect x="63" y="34" width="9" height="4" rx="1.5" fill="#7dd3fc" />
          <line x1="54" y1="47" x2="66" y2="47" stroke="#92400e" strokeWidth="2" strokeLinecap="round" />
        </>
      )}

      {/* Face features */}
      {preset.headgear !== 'helmet' && preset.headgear !== 'spidey_mask' && preset.headgear !== 'ironman_helmet' && preset.accessory === 'gojo_blindfold' && (
        <>
          <rect x="40" y="27" width="40" height="15" rx="3" fill="#0b0d12" />
          <rect x="43" y="29" width="10" height="3" rx="1.5" fill="#334155" opacity="0.65" />
          <path d="M52 48 Q60 52 68 47" stroke="#18181b" strokeWidth="2.3" fill="none" strokeLinecap="round" />
        </>
      )}
      {preset.headgear !== 'helmet' && preset.headgear !== 'spidey_mask' && preset.headgear !== 'ironman_helmet' && preset.accessory === 'sukuna_marks' && (
        <>
          {/* Forehead markings + nose/cheek tattoos */}
          <path d="M52 24 H68 M55 29 H65" stroke="#111114" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M44 43 L49 45 M76 43 L71 45" stroke="#111114" strokeWidth="2" strokeLinecap="round" />
          {/* Crimson eyes + closed second eyes */}
          <ellipse cx="52" cy="36" rx="3.2" ry="2.2" fill="#dc2626" />
          <ellipse cx="68" cy="36" rx="3.2" ry="2.2" fill="#dc2626" />
          <line x1="49" y1="41" x2="54" y2="41.5" stroke="#111114" strokeWidth="1.5" />
          <line x1="66" y1="41.5" x2="71" y2="41" stroke="#111114" strokeWidth="1.5" />
          <path d="M50 47 Q60 54 71 46" stroke="#111114" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </>
      )}
      {preset.headgear !== 'helmet' && preset.headgear !== 'spidey_mask' && preset.headgear !== 'ironman_helmet' && preset.accessory === 'shinchan_outfit' && (
        <>
          {/* Iconic HUGE thick black Shinchan eyebrows! */}
          <rect x="42" y="24" width="16" height="7" rx="3.5" fill="#090a0d" />
          <rect x="62" y="24" width="16" height="7" rx="3.5" fill="#090a0d" />
          {/* Big round eyes */}
          <circle cx="51" cy="36" r="4.8" fill="#ffffff" stroke="#090a0d" strokeWidth="1.5" />
          <circle cx="51" cy="36" r="3" fill="#090a0d" />
          <circle cx="69" cy="36" r="4.8" fill="#ffffff" stroke="#090a0d" strokeWidth="1.5" />
          <circle cx="69" cy="36" r="3" fill="#090a0d" />
          {/* Rosy cheeks + goofy oval laughing mouth */}
          <ellipse cx="44" cy="45" rx="4.5" ry="2.8" fill="#f87171" opacity="0.45" />
          <ellipse cx="76" cy="45" rx="4.5" ry="2.8" fill="#f87171" opacity="0.45" />
          <ellipse cx="62" cy="48" rx="6.5" ry="4" fill="#ef4444" stroke="#090a0d" strokeWidth="1.5" />
        </>
      )}
      {preset.headgear !== 'helmet' && preset.headgear !== 'spidey_mask' && preset.headgear !== 'ironman_helmet' && preset.accessory !== 'gojo_blindfold' && preset.accessory !== 'sukuna_marks' && preset.accessory !== 'shinchan_outfit' && (
        <>
          <circle cx="52" cy="37" r="3" fill="#18181b" />
          {preset.expression === 'wink' ? (
            <path d="M64 37 Q68 33 72 37" stroke="#18181b" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          ) : (
            <circle cx="68" cy="37" r="3" fill={preset.accessory === 'thor_armor' ? '#38bdf8' : '#18181b'} />
          )}
          {preset.accessory === 'hajime_coat' && (
            <>
              <line x1="39" y1="24" x2="81" y2="41" stroke="#111216" strokeWidth="2.5" />
              <rect x="44" y="30" width="14" height="11" rx="2.5" fill="#0e0f14" />
              <circle cx="69" cy="36" r="3.2" fill="#dc2626" />
            </>
          )}
          {preset.accessory === 'jinwoo_cloak' && (
            <>
              <ellipse cx="52" cy="36" rx="4.2" ry="2.2" fill="#38bdf8" />
              <ellipse cx="68" cy="36" rx="4.2" ry="2.2" fill="#818cf8" />
            </>
          )}
          {preset.accessory === 'jethalal_shirt' && (
            <rect x="49" y="42" width="22" height="5" rx="2" fill="#141210" />
          )}
          {preset.accessory === 'mrbeast_hoodie' && (
            <path d="M44 43 Q46 56 60 56 Q74 56 76 43 Q69 50 60 50 Q51 50 44 43 Z" fill="#6e5236" opacity="0.72" />
          )}
          {preset.accessory === 'messi_kit' && (
            <path d="M43 42 Q44 56 60 57 Q76 56 77 42 Q69 49 60 49 Q51 49 43 42 Z" fill="#4a3222" />
          )}
          {preset.accessory === 'modi_jacket' && (
            <>
              {/* Realistic layered silver-white beard, mustache, gold-bridge spectacles & warm smile */}
              <path d="M41 40 Q42 58 60 59 Q78 58 79 40 Q70 49 60 49 Q50 49 41 40 Z" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="1" />
              <ellipse cx="55" cy="46" rx="6" ry="2.2" fill="#f8fafc" />
              <ellipse cx="65" cy="46" rx="6" ry="2.2" fill="#f8fafc" />
              <rect x="43" y="32" width="14" height="9" rx="1.5" fill="#e0f2fe" fillOpacity="0.25" stroke="#94a3b8" strokeWidth="1.2" />
              <rect x="63" y="32" width="14" height="9" rx="1.5" fill="#e0f2fe" fillOpacity="0.25" stroke="#94a3b8" strokeWidth="1.2" />
              <line x1="57" y1="36" x2="63" y2="36" stroke="#b8925a" strokeWidth="1.5" />
            </>
          )}
          {preset.accessory === 'samay_flannel' && (
            <path d="M44 43 Q46 56 60 56 Q74 56 76 43 Q69 49 60 49 Q51 49 44 43 Z" fill="#1b1411" />
          )}
          {preset.accessory === 'thor_armor' && (
            <path d="M43 44 Q46 57 60 57 Q74 57 77 44 Q69 50 60 50 Q51 50 43 44 Z" fill="#a37b36" />
          )}
          <path d="M51 46 Q60 53 69 46" stroke="#18181b" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          {preset.accessory === 'glasses' && (
            <>
              <circle cx="52" cy="37" r="6" fill="none" stroke="#3b2416" strokeWidth="2" />
              <circle cx="68" cy="37" r="6" fill="none" stroke="#3b2416" strokeWidth="2" />
              <line x1="58" y1="37" x2="62" y2="37" stroke="#3b2416" strokeWidth="2" />
            </>
          )}
          {preset.accessory === 'sunglasses' && (
            <>
              <rect x="44" y="32" width="14" height="9" rx="3" fill="#111827" />
              <rect x="62" y="32" width="14" height="9" rx="3" fill="#111827" />
              <line x1="58" y1="35" x2="62" y2="35" stroke="#111827" strokeWidth="2" />
            </>
          )}
        </>
      )}

      {/* Arms + Iconic C-Clamp Hands */}
      <rect x="20" y="61" width="13" height="36" rx="6" fill={preset.torso} />
      <rect x="87" y="61" width="13" height="36" rx="6" fill={preset.torso} />
      <path d="M21 97 A7 7 0 1 0 32 97" stroke={preset.skin} strokeWidth="4.5" fill="none" strokeLinecap="round" />
      <path d="M88 97 A7 7 0 1 0 99 97" stroke={preset.skin} strokeWidth="4.5" fill="none" strokeLinecap="round" />

      {/* Torso */}
      <rect x="35" y="57" width="50" height="44" rx="5" fill={preset.torso} />
      {/* Accent detail */}
      {preset.accessory === 'tie' && (
        <>
          <polygon points="48,57 72,57 60,78" fill="#f8fafc" />
          <polygon points="57,59 63,59 62,84 60,90 58,84" fill={preset.torsoAccent} />
        </>
      )}
      {preset.accessory === 'glasses' && (
        <>
          <polygon points="49,57 71,57 60,82" fill="#1e293b" />
          <rect x="66" y="72" width="11" height="12" rx="1.5" fill={preset.torsoAccent} />
        </>
      )}
      {preset.accessory === 'sunglasses' && <rect x="52" y="57" width="16" height="44" fill={preset.torsoAccent} />}
      {preset.accessory === 'headphones' && (
        <text x="60" y="81" textAnchor="middle" fill={preset.torsoAccent} fontSize="14" fontWeight="bold" fontFamily="monospace">{'</>'}</text>
      )}
      {preset.accessory === 'scarf' && (
        <>
          <rect x="44" y="57" width="32" height="10" rx="3" fill={preset.torsoAccent} />
          <rect x="54" y="65" width="12" height="22" rx="3" fill={preset.torsoAccent} />
        </>
      )}
      {preset.accessory === 'strap' && (
        <line x1="40" y1="57" x2="80" y2="101" stroke="#4a321f" strokeWidth="6" />
      )}
      {preset.accessory === 'emblem' && (
        <rect x="49" y="68" width="22" height="16" rx="3" fill="#334155" />
      )}
      {preset.accessory === 'badge' && (
        <>
          <rect x="51" y="57" width="18" height="44" fill={preset.torsoAccent} />
          <circle cx="75" cy="70" r="4.5" fill="#f8fafc" />
        </>
      )}
      {preset.accessory === 'sukuna_marks' && (
        <>
          <polygon points="44,57 76,57 60,82" fill="#18181b" />
          <polygon points="48,57 72,57 60,77" fill={preset.skin} />
          <rect x="35" y="88" width="50" height="10" fill="#18181b" />
          <rect x="35" y="92" width="50" height="3" fill={preset.torsoAccent} />
        </>
      )}
      {preset.accessory === 'gojo_blindfold' && (
        <>
          <rect x="45" y="54" width="30" height="8" rx="3" fill="#0b0d12" />
          <line x1="60" y1="62" x2="60" y2="101" stroke={preset.torsoAccent} strokeWidth="2" opacity="0.6" />
          <circle cx="60" cy="70" r="3" fill="#d4a373" />
        </>
      )}
      {preset.accessory === 'mikey_toman' && (
        <>
          {/* Popped black Toman floating coat shoulders & upturned collar */}
          <path d="M27 56 L36 44 L45 57 L45 96 L24 94 Z M93 56 L84 44 L75 57 L75 96 L96 94 Z" fill="#151821" stroke="#eab308" strokeWidth="1.2" />
          {/* White wrapped stomach bandage (sarashi) */}
          <rect x="44" y="79" width="32" height="13" fill="#f8fafc" />
          <line x1="44" y1="84" x2="76" y2="85" stroke="#cbd5e1" strokeWidth="1.2" />
          <line x1="44" y1="88" x2="76" y2="87" stroke="#cbd5e1" strokeWidth="1.2" />
          {/* White belt & silver buckle */}
          <rect x="42" y="92" width="36" height="6" fill="#f1f5f9" />
          <rect x="56" y="91" width="8" height="8" rx="1" fill="#94a3b8" />
        </>
      )}
      {preset.accessory === 'spidey_suit' && (
        <>
          <rect x="35" y="75" width="12" height="26" fill={preset.torsoAccent} />
          <rect x="73" y="75" width="12" height="26" fill={preset.torsoAccent} />
          <path d="M35 66 H85 M60 57 V101" stroke="#7f1d1d" strokeWidth="1" opacity="0.55" />
          <ellipse cx="60" cy="76" rx="5.5" ry="7.5" fill="#090b10" />
          <path d="M55 71 L49 65 M55 75 L47 75 M55 79 L49 85 M65 71 L71 65 M65 75 L73 75 M65 79 L71 85" stroke="#090b10" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {preset.accessory === 'thor_armor' && (
        <>
          {/* Crimson cape shoulders */}
          <path d="M27 56 L42 54 L42 98 L22 98 Z M93 56 L78 54 L78 98 L98 98 Z" fill="#b91c1c" />
          {/* 6 silver chest discs */}
          <circle cx="51" cy="67" r="4" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
          <circle cx="69" cy="67" r="4" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
          <circle cx="52" cy="79" r="4" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
          <circle cx="68" cy="79" r="4" fill="#cbd5e1" stroke="#38bdf8" strokeWidth="1" />
          {/* Mjölnir hammer in right hand */}
          <rect x="85" y="72" width="4" height="18" fill="#5c3d28" />
          <rect x="78" y="62" width="18" height="11" rx="2" fill="#94a3b8" stroke="#38bdf8" strokeWidth="1" />
        </>
      )}
      {preset.accessory === 'luffy_outfit' && (
        <>
          <rect x="35" y="57" width="17" height="36" fill="#dc2626" />
          <rect x="68" y="57" width="17" height="36" fill="#dc2626" />
          <path d="M53 64 L67 80 M67 64 L53 80" stroke="#7c2d12" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="35" y="92" width="50" height="8" fill="#eab308" />
        </>
      )}
      {preset.accessory === 'zoro_coat' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#165a38" />
          <polygon points="48,57 72,57 60,78" fill={preset.skin} />
          <rect x="35" y="88" width="50" height="12" fill="#991b1b" />
          <rect x="85" y="38" width="3" height="48" fill="#e2e8f0" />
          <rect x="81" y="72" width="11" height="3" fill="#eab308" />
        </>
      )}
      {preset.accessory === 'toji_fit' && (
        <>
          <rect x="35" y="57" width="50" height="40" fill="#121318" />
          <rect x="35" y="96" width="50" height="5" fill="#f1f5f9" />
          <polygon points="86,44 92,76 80,76" fill="#cbd5e1" />
        </>
      )}
      {preset.accessory === 'moana_outfit' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill={preset.skin} />
          <rect x="35" y="64" width="50" height="17" fill="#b9382c" />
          <rect x="35" y="70" width="50" height="4" fill="#e7d5b5" />
          <rect x="35" y="88" width="50" height="13" fill="#d8c3a2" />
          <circle cx="60" cy="61" r="4" fill="#14b8a6" stroke="#0f172a" strokeWidth="0.8" />
          <line x1="90" y1="42" x2="90" y2="96" stroke="#6b4226" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}
      {preset.accessory === 'elsa_gown' && (
        <>
          <path d="M26 57 L94 57 L100 101 L20 101 Z" fill="#bae6fd" opacity="0.55" />
          <rect x="35" y="57" width="50" height="44" fill="#7cc6e8" />
          <path d="M35 57 Q60 72 85 57" fill="#e0f2fe" />
          <path d="M60 68 L60 98 M46 78 L74 78" stroke="#e0f2fe" strokeWidth="1.8" opacity="0.85" />
          <circle cx="91" cy="70" r="6" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="1.2" />
        </>
      )}
      {preset.accessory === 'wednesday_dress' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#15161a" />
          <polygon points="47,57 60,67 51,69" fill="#f8fafc" />
          <polygon points="73,57 60,67 69,69" fill="#f8fafc" />
          <line x1="60" y1="67" x2="60" y2="101" stroke="#3f3f46" strokeWidth="1.6" />
          <rect x="82" y="70" width="12" height="16" rx="1" fill="#27272a" stroke="#52525b" strokeWidth="0.8" />
        </>
      )}
      {preset.accessory === 'maleficent_gown' && (
        <>
          <path d="M10 46 L42 64 L42 94 L16 88 Z M110 46 L78 64 L78 94 L104 88 Z" fill="#18141e" />
          <rect x="35" y="57" width="50" height="44" fill="#141118" />
          <polygon points="50,57 70,57 60,88" fill="#4c1d95" />
          <circle cx="60" cy="63" r="3" fill="#cbd5e1" />
          <line x1="92" y1="36" x2="92" y2="98" stroke="#27272a" strokeWidth="3" />
          <circle cx="92" cy="34" r="5" fill="#10b981" stroke="#6ee7b7" strokeWidth="1" />
        </>
      )}
      {preset.accessory === 'red_street_fit' && (
        <>
          <rect x="35" y="57" width="50" height="33" fill="#b91c1c" />
          <rect x="35" y="90" width="50" height="12" fill="#3f4552" />
          <path d="M46 57 L60 76 L74 57" fill="none" stroke="#f8fafc" strokeWidth="1.8" />
          <line x1="60" y1="76" x2="60" y2="96" stroke="#f8fafc" strokeWidth="1.8" />
        </>
      )}
      {preset.accessory === 'draken_coat' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#15161b" />
          <polygon points="48,57 72,57 60,82" fill="#f8fafc" />
          <line x1="42" y1="62" x2="42" y2="96" stroke="#facc15" strokeWidth="2.4" strokeDasharray="3 2" />
          <line x1="78" y1="62" x2="78" y2="96" stroke="#facc15" strokeWidth="2.4" strokeDasharray="3 2" />
          <rect x="35" y="92" width="50" height="5" fill="#f8fafc" />
          <rect x="55" y="91" width="10" height="7" fill="#cbd5e1" />
        </>
      )}
      {preset.accessory === 'putin_suit' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#162032" />
          <polygon points="48,57 72,57 60,84" fill="#f8fafc" />
          <polygon points="57,57 63,57 65,81 60,87 55,81" fill="#991b1b" />
          <rect x="68" y="68" width="9" height="3" fill="#f8fafc" />
          <circle cx="71" cy="63" r="1.5" fill="#eab308" />
        </>
      )}
      {preset.accessory === 'hajime_coat' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#171820" />
          <polygon points="48,57 72,57 60,82" fill="#991b1b" />
          <line x1="47" y1="57" x2="57" y2="101" stroke="#dc2626" strokeWidth="2" />
          <line x1="73" y1="57" x2="63" y2="101" stroke="#dc2626" strokeWidth="2" />
          <rect x="26" y="64" width="9" height="28" rx="3" fill="#94a3b8" />
          <rect x="84" y="76" width="13" height="6" rx="1" fill="#1e2028" />
        </>
      )}
      {preset.accessory === 'jinwoo_cloak' && (
        <>
          <rect x="35" y="57" width="50" height="44" fill="#0b0e17" />
          <line x1="49" y1="57" x2="49" y2="101" stroke="#6366f1" strokeWidth="2" />
          <line x1="71" y1="57" x2="71" y2="101" stroke="#22d3ee" strokeWidth="2" />
          <polygon points="28,60 32,84 24,84" fill="#22d3ee" />
          <polygon points="92,60 96,84 88,84" fill="#818cf8" />
        </>
      )}
      {preset.accessory === 'jethalal_shirt' && (
        <>
          {/* Bright blue shirt with turquoise diamond chest bands & white button placket */}
          <rect x="35" y="57" width="50" height="44" fill="#0284c7" />
          <rect x="35" y="65" width="50" height="7" fill="#0d9488" />
          <rect x="35" y="74" width="50" height="7" fill="#14b8a6" />
          <rect x="56" y="57" width="8" height="44" fill="#0284c7" stroke="#e0f2fe" strokeWidth="1" />
          <circle cx="60" cy="67" r="1.4" fill="#ffffff" />
          <circle cx="60" cy="79" r="1.4" fill="#ffffff" />
          <circle cx="60" cy="91" r="1.4" fill="#ffffff" />
        </>
      )}
      {preset.accessory === 'mrbeast_hoodie' && (
        <>
          {/* Black MrBeast hoodie with cyan/pink panther emblem & green cash stack */}
          <rect x="35" y="57" width="50" height="44" fill="#14161c" />
          <polygon points="48,72 60,65 72,72 69,85 60,91 51,85" fill="#06b6d4" />
          <path d="M66 64 L57 77 H63 L55 91" stroke="#ec4899" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <rect x="82" y="74" width="12" height="16" rx="2" fill="#16a34a" />
          <rect x="82" y="80" width="12" height="4" fill="#fbbf24" />
        </>
      )}
      {preset.accessory === 'messi_kit' && (
        <>
          {/* Argentina #10 sky-blue & white stripes, gold WC badge, #10 & soccer ball */}
          <rect x="35" y="57" width="50" height="44" fill="#ffffff" />
          <rect x="35" y="57" width="11" height="44" fill="#38bdf8" />
          <rect x="55" y="57" width="10" height="44" fill="#38bdf8" />
          <rect x="74" y="57" width="11" height="44" fill="#38bdf8" />
          <rect x="56" y="64" width="8" height="10" rx="1.5" fill="#eab308" />
          <text x="60" y="92" textAnchor="middle" fontSize="14" fontWeight="900" fill="#0f172a">10</text>
          <rect x="36" y="122" width="22" height="14" fill="#38bdf8" />
          <rect x="62" y="122" width="22" height="14" fill="#38bdf8" />
          <circle cx="88" cy="92" r="8" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
          <circle cx="88" cy="92" r="3" fill="#0f172a" />
        </>
      )}
      {preset.accessory === 'modi_jacket' && (
        <>
          {/* Tailored saffron khadi Nehru waistcoat, buttons, pockets & crisp tri-fold white pocket square */}
          <rect x="37" y="57" width="46" height="44" fill="#ea580c" />
          <rect x="54" y="57" width="12" height="9" fill="#f8fafc" />
          <line x1="60" y1="66" x2="60" y2="101" stroke="#9a3412" strokeWidth="1.6" />
          <circle cx="60" cy="71" r="1.7" fill="#fde68a" />
          <circle cx="60" cy="80" r="1.7" fill="#fde68a" />
          <circle cx="60" cy="89" r="1.7" fill="#fde68a" />
          <circle cx="60" cy="97" r="1.7" fill="#fde68a" />
          <rect x="41" y="88" width="13" height="2.2" fill="#c2410c" />
          <rect x="66" y="88" width="13" height="2.2" fill="#c2410c" />
          <polygon points="68,72 72,64 76,72" fill="#e2e8f0" />
          <polygon points="71,72 75,63 79,72" fill="#ffffff" />
        </>
      )}
      {preset.accessory === 'shinchan_outfit' && (
        <>
          {/* Bright red tee + bright yellow shorts waistband + white socks */}
          <rect x="35" y="57" width="50" height="34" fill="#ef4444" />
          <path d="M49 57 Q60 66 71 57 Z" fill={preset.skin} />
          <rect x="35" y="91" width="50" height="10" fill="#facc15" />
          <rect x="36" y="130" width="22" height="7" fill="#f8fafc" />
          <rect x="62" y="130" width="22" height="7" fill="#f8fafc" />
        </>
      )}
      {preset.accessory === 'samay_flannel' && (
        <>
          {/* Red-and-black buffalo plaid flannel */}
          <rect x="35" y="57" width="50" height="44" fill="#b91c1c" />
          <rect x="44" y="57" width="10" height="44" fill="#111318" opacity="0.78" />
          <rect x="66" y="57" width="10" height="44" fill="#111318" opacity="0.78" />
          <rect x="35" y="68" width="50" height="9" fill="#111318" opacity="0.78" />
          <rect x="35" y="86" width="50" height="9" fill="#111318" opacity="0.78" />
          {/* Stand-up mic in hand */}
          <rect x="83" y="68" width="4" height="16" rx="1" fill="#18181b" />
          <circle cx="85" cy="64" r="5" fill="#94a3b8" />
        </>
      )}
      {preset.accessory === 'ironman_armor' && (
        <>
          <polygon points="42,57 78,57 72,86 48,86" fill="#991b1b" />
          <rect x="39" y="84" width="42" height="9" rx="2" fill={preset.torsoAccent} />
          <polygon points="60,62 69,75 51,75" fill="#e0f2fe" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="60" cy="71" r="4" fill="#38bdf8" />
        </>
      )}

      {/* Glossy torso highlight */}
      <rect x="39" y="61" width="5" height="32" rx="2.5" fill="#ffffff" opacity="0.18" />

      {/* Hips & Blocky Hinged Legs */}
      <rect x="36" y="102" width="48" height="10" rx="2" fill={preset.legs} />
      <rect x="36" y="113" width="22" height="26" rx="3" fill={preset.legs} />
      <rect x="62" y="113" width="22" height="26" rx="3" fill={preset.legs} />
      <rect x="35" y="136" width="24" height="8" rx="2" fill={preset.shoes} />
      <rect x="61" y="136" width="24" height="8" rx="2" fill={preset.shoes} />
    </svg>
  );
}

export default function CharacterPicker({
  currentStyle,
  userEmail,
  exclusiveRole,
  onSelect,
  onClose,
  title = 'Choose Your Character',
  subtitle = 'Pick your brick-minifigure persona for The Solarium. You can switch anytime from the bottom dock.',
  ctaLabel = 'Enter The Solarium',
  required = false,
}: CharacterPickerProps) {
  const { group: exclusiveGroup, presets: exclusivePresets } = getExclusiveCharactersForUser({
    email: userEmail,
    exclusive_role: exclusiveRole,
  });
  const available = exclusivePresets.length > 0 ? [...exclusivePresets, ...CHARACTER_PRESETS] : CHARACTER_PRESETS;
  const initial = available.some((p) => p.id === currentStyle) ? currentStyle! : CHARACTER_PRESETS[0].id;
  const [selectedId, setSelectedId] = useState(initial);
  const [saving, setSaving] = useState(false);

  const selected = available.find((p) => p.id === selectedId) || CHARACTER_PRESETS[0];

  async function confirm() {
    setSaving(true);
    try {
      await onSelect(selected);
    } finally {
      setSaving(false);
    }
  }

  const renderCard = (p: CharacterPreset) => {
    const active = p.id === selectedId;
    return (
      <button
        key={p.id}
        onClick={() => setSelectedId(p.id)}
        className={`relative p-3 rounded-2xl border text-center transition-all duration-150 ${
          active
            ? 'border-[#d4a373] bg-[#d4a373]/15 ring-2 ring-[#d4a373]/40 scale-[1.02]'
            : p.founderOnly
            ? 'border-amber-400/35 bg-gradient-to-b from-amber-500/10 to-white/5 hover:border-amber-300/60'
            : 'border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/25'
        }`}
      >
        {active && (
          <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#d4a373] text-slate-950 flex items-center justify-center shadow">
            <Check className="w-3 h-3 stroke-[3]" />
          </span>
        )}
        {p.founderOnly && !active && (
          <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-[9px] font-bold text-amber-200 flex items-center gap-0.5">
            <Crown className="w-2.5 h-2.5" /> VIP
          </span>
        )}
        <MinifigPortrait preset={p} />
        <div className="text-xs font-semibold text-white mt-1.5">{p.name}</div>
        <div className="text-[10px] text-slate-400 mt-0.5">{p.role}</div>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 pointer-events-auto">
      <div className="w-full max-w-3xl max-h-[90vh] rounded-3xl border border-[#d4a373]/35 bg-slate-950/92 backdrop-blur-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 text-[#f3dfb8]">
              <Sparkles className="w-4 h-4 text-[#d4a373]" />
              <span className="text-[11px] font-semibold uppercase tracking-widest">Character Wardrobe</span>
            </div>
            <h2 className="text-xl font-bold text-white mt-1">{title}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
          </div>
          {!required && onClose && (
            <button onClick={onClose} className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {exclusiveGroup && exclusivePresets.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <Crown className="w-4 h-4 text-amber-300" />
                <span className="text-[11px] font-bold uppercase tracking-widest text-amber-200">
                  {exclusiveGroup.label}
                </span>
              </div>
              <div className={`grid gap-2.5 sm:gap-3 ${exclusivePresets.length === 2 ? 'grid-cols-2 max-w-md' : 'grid-cols-2 sm:grid-cols-3'}`}>
                {exclusivePresets.map(renderCard)}
              </div>
              <div className="border-t border-white/10 pt-3">
                <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 px-1">
                  Standard Collection
                </span>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CHARACTER_PRESETS.map(renderCard)}
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-white/10 bg-white/[0.02]">
          <div className="text-xs text-slate-300">
            Selected: <span className="font-semibold text-[#f3dfb8]">{selected.name}</span> · {selected.role}
          </div>
          <button
            onClick={confirm}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d4a373] to-[#c48d55] hover:brightness-110 text-slate-950 text-xs font-bold shadow-lg transition disabled:opacity-60"
          >
            {saving ? 'Saving…' : ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
