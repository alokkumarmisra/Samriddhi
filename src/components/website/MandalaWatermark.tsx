import React from 'react';

interface MandalaWatermarkProps {
  className?: string;
}

export const MandalaWatermark: React.FC<MandalaWatermarkProps> = ({
  className = 'w-80 h-80 text-amber-200/20 pointer-events-none select-none',
}) => {
  const petals = Array.from({ length: 12 }, (_, idx) => idx * 30);
  return (
    <svg
      viewBox="0 0 240 240"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
      <circle cx="120" cy="120" r="88" stroke="currentColor" strokeWidth="1.2" />
      <circle cx="120" cy="120" r="56" stroke="currentColor" strokeWidth="1" />
      <circle cx="120" cy="120" r="24" stroke="currentColor" strokeWidth="1.2" />
      {petals.map((deg) => (
        <g key={deg} transform={`rotate(${deg} 120 120)`}>
          <path
            d="M120 14 C132 38 132 62 120 82 C108 62 108 38 120 14 Z"
            stroke="currentColor"
            strokeWidth="1.1"
          />
          <path
            d="M120 42 C126 56 126 70 120 84 C114 70 114 56 120 42 Z"
            stroke="currentColor"
            strokeWidth="0.9"
          />
          <circle cx="120" cy="28" r="2.2" fill="currentColor" />
        </g>
      ))}
    </svg>
  );
};

export const AyodhyaKashiArtwork: React.FC = () => (
  <svg
    viewBox="0 0 480 360"
    preserveAspectRatio="xMidYMid slice"
    className="w-full h-full object-cover"
    role="img"
    aria-label="Sacred temple spires and Saryu evening diyas artwork for Ayodhya, Kashi & Prayagraj tour"
  >
    <defs>
      <linearGradient id="kashiSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#1E293B" />
        <stop offset="48%" stopColor="#9A3412" />
        <stop offset="82%" stopColor="#EA580C" />
        <stop offset="100%" stopColor="#F59E0B" />
      </linearGradient>
      <linearGradient id="kashiWater" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0F4C5C" />
        <stop offset="100%" stopColor="#082F3C" />
      </linearGradient>
    </defs>
    <rect width="480" height="250" fill="url(#kashiSky)" />
    <circle cx="372" cy="86" r="34" fill="#FDE68A" opacity="0.9" />
    {/* Temple Shikharas & Ghats silhouette */}
    <path
      d="M0 245 L0 210 L46 210 L62 155 L78 210 L118 210 L132 136 L146 210 L185 210 L212 96 L239 210 L276 210 L292 148 L308 210 L365 210 L376 174 L388 210 L480 210 L480 245 Z"
      fill="#1F1209"
      opacity="0.88"
    />
    {/* Ghat steps */}
    <rect y="232" width="480" height="10" fill="#7C2D12" />
    <rect y="242" width="480" height="10" fill="#431407" />
    {/* River */}
    <rect y="252" width="480" height="108" fill="url(#kashiWater)" />
    {/* Glowing diyas & water shimmer */}
    {[72, 148, 212, 286, 360, 420].map((x, idx) => (
      <g key={x}>
        <ellipse cx={x} cy={276 + (idx % 2) * 18} rx="14" ry="2.5" fill="#FBBF24" opacity="0.55" />
        <circle cx={x} cy={272 + (idx % 2) * 18} r="3.5" fill="#FDE68A" />
      </g>
    ))}
    <rect x="195" y="258" width="34" height="3" rx="1.5" fill="#F59E0B" opacity="0.65" />
    <rect x="202" y="294" width="24" height="3" rx="1.5" fill="#F59E0B" opacity="0.45" />
  </svg>
);

export const NainitalCorbettArtwork: React.FC = () => (
  <svg
    viewBox="0 0 480 360"
    preserveAspectRatio="xMidYMid slice"
    className="w-full h-full object-cover"
    role="img"
    aria-label="Kumaon emerald lake and pine forest hills artwork for Nainital & Jim Corbett tour"
  >
    <defs>
      <linearGradient id="kumaonSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0F4C5C" />
        <stop offset="55%" stopColor="#2A7B88" />
        <stop offset="100%" stopColor="#FDE68A" />
      </linearGradient>
      <linearGradient id="kumaonLake" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0D5C63" />
        <stop offset="100%" stopColor="#083B44" />
      </linearGradient>
    </defs>
    <rect width="480" height="240" fill="url(#kumaonSky)" />
    <circle cx="118" cy="82" r="28" fill="#FEF3C7" opacity="0.92" />
    {/* Himalayan Ridges */}
    <path d="M0 210 L88 122 L176 176 L278 96 L390 168 L480 118 L480 240 L0 240 Z" fill="#134E4A" opacity="0.78" />
    <path d="M0 236 L112 162 L214 202 L322 146 L422 198 L480 174 L480 240 L0 240 Z" fill="#0B3948" />
    {/* Pine tree line */}
    {[32, 62, 92, 344, 382, 418, 452].map((x) => (
      <polygon
        key={x}
        points={`${x},184 ${x - 14},232 ${x + 14},232`}
        fill="#062934"
      />
    ))}
    {/* Naini Lake */}
    <rect y="232" width="480" height="128" fill="url(#kumaonLake)" />
    {/* Sailboat silhouette */}
    <path d="M210 282 L274 282 L262 296 L220 296 Z" fill="#D95D14" />
    <polygon points="240,242 240,280 264,278" fill="#FFFBF5" opacity="0.92" />
    <rect x="180" y="308" width="90" height="2.5" rx="1.2" fill="#FDE68A" opacity="0.45" />
    <rect x="200" y="324" width="54" height="2" rx="1" fill="#FDE68A" opacity="0.3" />
  </svg>
);
