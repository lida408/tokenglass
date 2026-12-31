import { useId } from 'react';

interface CinnabarSealSvgProps {
  /** 1 to 4 Chinese characters (e.g. '渡劫', '鸿蒙道祖', '验讫') */
  text: string;
  size?: number;
  variant?: 'yang' | 'yin';
  animate?: boolean;
  className?: string;
}

/**
 * Authentic carved-stone mineral cinnabar seal (朱砂篆刻残印).
 * Uses inline SVG feTurbulence + feDisplacementMap combined with a true transparent
 * erosion mask so dry-paste stone chipping reveals the live backdrop cleanly in both
 * Day (yin / 白文印) and Night (yang / 朱文印) atmospheres — zero external fonts or images.
 */
export function CinnabarSealSvg({
  text,
  size = 54,
  variant = 'yang',
  animate = false,
  className = '',
}: CinnabarSealSvgProps) {
  const uid = useId().replace(/:/g, '');
  const filterId = `tg-seal-erode-${uid}`;
  const maskId = `tg-seal-voids-${uid}`;
  const gradId = `tg-seal-ink-${uid}`;
  const chars = Array.from(text.trim()).slice(0, 4);
  const count = chars.length;

  const isYin = variant === 'yin';
  const glyphFill = isYin ? '#F9F4EA' : '#FF766D';
  const auraShadow = isYin
    ? 'drop-shadow(0 2px 6px rgba(168, 34, 28, 0.16))'
    : 'drop-shadow(0 0 10px rgba(242, 95, 86, 0.28))';

  return (
    <svg
      data-testid="cinnabar-seal"
      width={size}
      height={size}
      viewBox="0 0 88 88"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={text}
      className={`${animate ? 'tg-seal-stamp' : ''} select-none ${className}`}
      style={{ overflow: 'visible', filter: auraShadow }}
    >
      <defs>
        {/* Subtle stone-chisel organic edge perturbation */}
        <filter id={filterId} x="-12%" y="-12%" width="124%" height="124%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.125"
            numOctaves="3"
            seed="19"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="2.2"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        {/* Mineral cinnabar ink paste tonal richness */}
        <linearGradient id={gradId} x1="8" y1="6" x2="80" y2="82" gradientUnits="userSpaceOnUse">
          {isYin ? (
            <>
              <stop offset="0%" stopColor="#BD2F28" />
              <stop offset="52%" stopColor="#A9231E" />
              <stop offset="100%" stopColor="#921B17" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FF7A71" />
              <stop offset="50%" stopColor="#F25F56" />
              <stop offset="100%" stopColor="#DD473F" />
            </>
          )}
        </linearGradient>

        {/* True transparent dry-paste & stone-chip erosion mask (飞白残破) */}
        <mask id={maskId}>
          <rect x="-10" y="-10" width="108" height="108" fill="white" />
          {/* Chiseled stone edge notches */}
          <path d="M36 4 L43 8 L39 10 Z" fill="black" fillOpacity="0.88" />
          <path d="M81 45 L84 53 L78 50 Z" fill="black" fillOpacity="0.82" />
          <path d="M18 82 L26 80 L23 85 Z" fill="black" fillOpacity="0.84" />
          <path d="M4 27 L9 30 L5 34 Z" fill="black" fillOpacity="0.78" />
          {/* Micro dry-ink voids */}
          <circle cx="13.5" cy="13.5" r="1.5" fill="black" fillOpacity="0.72" />
          <circle cx="74.5" cy="71" r="1.9" fill="black" fillOpacity="0.68" />
          <circle cx="67" cy="14" r="1.2" fill="black" fillOpacity="0.62" />
          <circle cx="15" cy="65" r="1.35" fill="black" fillOpacity="0.6" />
          <ellipse cx="52" cy="78" rx="2.6" ry="1.1" transform="rotate(-14 52 78)" fill="black" fillOpacity="0.7" />
          {/* Whisper dry-fiber streaks */}
          <path d="M22 20 L31 18" stroke="black" strokeWidth="0.9" strokeOpacity="0.45" />
          <path d="M60 62 L71 65" stroke="black" strokeWidth="1.0" strokeOpacity="0.48" />
        </mask>
      </defs>

      <g filter={`url(#${filterId})`} mask={`url(#${maskId})`} transform="rotate(-2.4 44 44)">
        {isYin ? (
          <>
            {/* Yin seal (白文印): solid mineral cinnabar block with hand-chiseled contour */}
            <path
              d="M11 6.5 L76.5 6 C80 6.2 82 8.2 81.8 11.8 L81.4 76.2 C81.2 79.8 79.2 81.8 75.8 81.8 L11.5 81.4 C8 81.2 6.2 79.2 6.4 75.6 L6.8 11.4 C7 8.1 8.4 6.6 11 6.5 Z"
              fill={`url(#${gradId})`}
              fillOpacity="0.94"
            />
            <rect
              x="10.5"
              y="10.5"
              width="67"
              height="67"
              rx="2.6"
              stroke="#FAF4E8"
              strokeOpacity="0.32"
              strokeWidth="1.05"
            />
          </>
        ) : (
          <>
            {/* Yang seal (朱文印): bright mineral vermilion (#F25F56) carved border for moonlit obsidian */}
            <path
              d="M11 6.5 L76.5 6 C80 6.2 82 8.2 81.8 11.8 L81.4 76.2 C81.2 79.8 79.2 81.8 75.8 81.8 L11.5 81.4 C8 81.2 6.2 79.2 6.4 75.6 L6.8 11.4 C7 8.1 8.4 6.6 11 6.5 Z"
              fill="#D9453D"
              fillOpacity="0.18"
              stroke={`url(#${gradId})`}
              strokeWidth="4.3"
              strokeLinejoin="round"
            />
            <rect
              x="12.5"
              y="12.5"
              width="63"
              height="63"
              rx="2.2"
              stroke="#F25F56"
              strokeWidth="1.15"
              strokeOpacity="0.52"
            />
          </>
        )}

        {/* Carved glyph composition (classic Chinese seal grid: 1, 2, 3, or 4 chars) */}
        {count === 1 && (
          <text
            x="44"
            y="58"
            textAnchor="middle"
            fill={glyphFill}
            fontSize="43"
            fontWeight="900"
            fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
          >
            {chars[0]}
          </text>
        )}

        {count === 2 && (
          <>
            <text
              x="44"
              y="38.5"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="26.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[0]}
            </text>
            <text
              x="44"
              y="69.5"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="26.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[1]}
            </text>
          </>
        )}

        {count === 3 && (
          <>
            {/* Right column 2 chars, left column 1 char — authentic Chinese seal balance */}
            <text
              x="60"
              y="38"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[0]}
            </text>
            <text
              x="60"
              y="68"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[1]}
            </text>
            <text
              x="28"
              y="54.5"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="26.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[2]}
            </text>
          </>
        )}

        {count >= 4 && (
          <>
            <text
              x="59"
              y="38"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[0]}
            </text>
            <text
              x="59"
              y="68"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[1]}
            </text>
            <text
              x="29"
              y="38"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[2]}
            </text>
            <text
              x="29"
              y="68"
              textAnchor="middle"
              fill={glyphFill}
              fontSize="23.5"
              fontWeight="900"
              fontFamily='"Songti SC", "STSong", "Noto Serif SC", Georgia, serif'
            >
              {chars[3]}
            </text>
          </>
        )}
      </g>
    </svg>
  );
}
