import { PlayerSkin } from '../game/types';

interface PlayerAvatarProps {
  skin: PlayerSkin;
  size?: number;
  className?: string;
}

function darkenHex(hex: string, amount = 0.22): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `rgb(${r}, ${g}, ${b})`;
}

export function PlayerAvatar({ skin, size = 160, className = '' }: PlayerAvatarProps) {
  const skinShadow = darkenHex(skin.skinTone, 0.16);
  const shirtShadow = darkenHex(skin.shirtColor, 0.22);
  const shortsShadow = darkenHex(skin.shortsColor, 0.2);
  const hatShadow = darkenHex(skin.hatColor, 0.24);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 180"
      className={className}
      aria-label="Prévia do personagem"
    >
      <defs>
        <linearGradient id="avatarBgSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3c32" />
          <stop offset="68%" stopColor="#2f5642" />
          <stop offset="100%" stopColor="#182a21" />
        </linearGradient>
      </defs>

      {/* Scenic riverside backdrop */}
      <rect x="0" y="0" width="160" height="180" rx="14" fill="url(#avatarBgSky)" />
      <circle cx="122" cy="40" r="18" fill="#f3c978" opacity="0.28" />
      <path d="M0 142 Q40 132 80 140 T160 138 L160 180 L0 180 Z" fill="#18382c" />
      <rect x="0" y="152" width="160" height="28" fill="#4f3822" />
      <line x1="0" y1="158" x2="160" y2="158" stroke="#3b2817" strokeWidth="1.5" />

      {/* Tiny decorative bamboo rod behind shoulder */}
      <line x1="118" y1="154" x2="146" y2="28" stroke="#c8a056" strokeWidth="3.5" strokeLinecap="round" />
      <line x1="146" y1="28" x2="144" y2="70" stroke="#e9eee6" strokeWidth="0.9" opacity="0.85" />

      {/* Boots / Legs */}
      <rect x="61" y="138" width="14" height="26" rx="4" fill={skin.skinTone} />
      <rect x="85" y="138" width="14" height="26" rx="4" fill={skin.skinTone} />
      <rect x="59" y="156" width="18" height="10" rx="4" fill="#3a2a1e" />
      <rect x="83" y="156" width="18" height="10" rx="4" fill="#3a2a1e" />

      {/* Shorts */}
      <rect x="54" y="114" width="52" height="30" rx="6" fill={skin.shortsColor} />
      <rect x="78" y="128" width="4" height="16" fill={shortsShadow} />
      <rect x="54" y="114" width="52" height="6" rx="2" fill="#2c2219" />
      <rect x="74" y="114" width="12" height="6" rx="1" fill="#d9ad55" />

      {/* Arms */}
      <rect x="38" y="76" width="16" height="44" rx="7" fill={skin.skinTone} />
      <rect x="106" y="76" width="16" height="44" rx="7" fill={skin.skinTone} />

      {/* Shirt sleeves */}
      <rect x="37" y="72" width="18" height="20" rx="6" fill={skin.shirtColor} />
      <rect x="105" y="72" width="18" height="20" rx="6" fill={skin.shirtColor} />

      {/* Torso / Shirt */}
      <rect x="52" y="70" width="56" height="48" rx="9" fill={skin.shirtColor} />
      <path d="M52 108 L108 108 L108 116 L52 116 Z" fill={shirtShadow} opacity="0.45" />
      {/* Collar & pocket */}
      <polygon points="71,70 89,70 80,83" fill={skinShadow} />
      <rect x="60" y="88" width="13" height="11" rx="2" fill={shirtShadow} opacity="0.55" />
      <line x1="80" y1="82" x2="80" y2="114" stroke={shirtShadow} strokeWidth="1.5" opacity="0.6" />

      {/* Neck */}
      <rect x="71" y="61" width="18" height="14" rx="4" fill={skinShadow} />

      {/* Ears */}
      <circle cx="53" cy="48" r="5" fill={skinShadow} />
      <circle cx="107" cy="48" r="5" fill={skinShadow} />

      {/* Head */}
      <rect x="54" y="26" width="52" height="40" rx="15" fill={skin.skinTone} />

      {/* Hair (back/top) */}
      <path
        d="M54 42 Q54 22 80 22 Q106 22 106 42 Q102 31 80 31 Q58 31 54 42 Z"
        fill={skin.hairColor}
      />

      {/* Eyes & friendly smile */}
      {skin.glasses ? (
        <g>
          <rect x="61" y="42" width="15" height="9" rx="3" fill="#181c1f" stroke="#c99f4c" strokeWidth="1.5" />
          <rect x="84" y="42" width="15" height="9" rx="3" fill="#181c1f" stroke="#c99f4c" strokeWidth="1.5" />
          <line x1="76" y1="46" x2="84" y2="46" stroke="#c99f4c" strokeWidth="1.8" />
          <line x1="63" y1="45" x2="67" y2="45" stroke="#fff" strokeWidth="1.2" opacity="0.4" strokeLinecap="round" />
          <line x1="86" y1="45" x2="90" y2="45" stroke="#fff" strokeWidth="1.2" opacity="0.4" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <circle cx="68" cy="46" r="3" fill="#1a1510" />
          <circle cx="92" cy="46" r="3" fill="#1a1510" />
          <circle cx="69" cy="45" r="1" fill="#fff" opacity="0.7" />
          <circle cx="93" cy="45" r="1" fill="#fff" opacity="0.7" />
        </g>
      )}
      <path d="M72 56 Q80 61 88 56" fill="none" stroke="#5c3622" strokeWidth="2.2" strokeLinecap="round" />

      {/* Hat styles */}
      {skin.hatStyle === 'palha' && (
        <g>
          <ellipse cx="80" cy="30" rx="44" ry="8" fill={skin.hatColor} />
          <ellipse cx="80" cy="31" rx="44" ry="5" fill={hatShadow} opacity="0.28" />
          <path d="M55 30 Q57 12 80 12 Q103 12 105 30 Z" fill={skin.hatColor} />
          <rect x="55" y="24" width="50" height="5" fill="#703624" rx="1" />
        </g>
      )}
      {skin.hatStyle === 'bone' && (
        <g>
          <path d="M53 33 Q55 15 80 15 Q105 15 107 33 Z" fill={skin.hatColor} />
          <path d="M53 31 L117 34 Q115 39 102 38 L53 34 Z" fill={hatShadow} />
          <circle cx="80" cy="15" r="2.5" fill={hatShadow} />
        </g>
      )}
      {skin.hatStyle === 'pescador' && (
        <g>
          <path d="M40 35 Q80 28 120 35 L112 27 L48 27 Z" fill={hatShadow} />
          <path d="M52 28 L57 14 Q80 10 103 14 L108 28 Z" fill={skin.hatColor} />
          <rect x="54" y="24" width="52" height="3.5" fill="#1e1a16" opacity="0.65" />
        </g>
      )}
    </svg>
  );
}
