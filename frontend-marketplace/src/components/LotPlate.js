"use client";

const PALETTES = [
  { bg: "#1B1A18", fg: "#E8E0D0", accent: "#B84A27", grid: "#33302B" },
  { bg: "#14241E", fg: "#E5DFD3", accent: "#D4A359", grid: "#253D34" },
  { bg: "#221D1A", fg: "#EDE6D8", accent: "#C95D3A", grid: "#3D3530" },
  { bg: "#191B20", fg: "#E7E2D8", accent: "#B84A27", grid: "#2E313A" },
];

export default function LotPlate({ lotId = 1, title = "Lot", compact = false }) {
  const palette = PALETTES[(Number(lotId) - 1) % PALETTES.length];
  const lotCode = `LOT ${String(lotId).padStart(3, "0")}`;
  const variant = Number(lotId) % 4;

  return (
    <div
      className="relative w-full overflow-hidden border border-[#141413]/15 select-none"
      style={{
        backgroundColor: palette.bg,
        aspectRatio: compact ? "4 / 3" : "16 / 11",
      }}
    >
      <svg
        viewBox="0 0 640 440"
        className="h-full w-full"
        aria-label={`Archival plate for ${title}`}
      >
        <defs>
          <pattern
            id={`grid-${lotId}`}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 32 0 L 0 0 0 32"
              fill="none"
              stroke={palette.grid}
              strokeWidth="0.8"
            />
          </pattern>
        </defs>
        <rect width="640" height="440" fill={`url(#grid-${lotId})`} />

        {/* Registration crosshairs */}
        <path
          d="M28 28 H52 M40 16 V40 M588 28 H612 M600 16 V40 M28 412 H52 M40 400 V424 M588 412 H612 M600 400 V424"
          stroke={palette.fg}
          strokeOpacity="0.35"
          strokeWidth="1"
        />

        {variant === 1 && (
          <g>
            <circle cx="320" cy="220" r="134" fill="none" stroke={palette.fg} strokeWidth="1.4" />
            <circle cx="320" cy="220" r="102" fill="none" stroke={palette.accent} strokeWidth="2.5" strokeDasharray="8 6" />
            <circle cx="320" cy="220" r="46" fill={palette.accent} fillOpacity="0.18" stroke={palette.fg} strokeWidth="1" />
            <line x1="320" y1="86" x2="320" y2="220" stroke={palette.fg} strokeWidth="2.2" />
            <line x1="320" y1="220" x2="404" y2="262" stroke={palette.accent} strokeWidth="3" />
            <circle cx="320" cy="220" r="6" fill={palette.fg} />
          </g>
        )}

        {variant === 2 && (
          <g>
            <polygon points="320,76 476,220 320,364 164,220" fill="none" stroke={palette.fg} strokeWidth="1.5" />
            <rect x="236" y="136" width="168" height="168" fill={palette.accent} fillOpacity="0.16" stroke={palette.accent} strokeWidth="2" />
            <circle cx="320" cy="220" r="38" fill="none" stroke={palette.fg} strokeWidth="1.5" />
            <line x1="120" y1="220" x2="520" y2="220" stroke={palette.fg} strokeOpacity="0.4" strokeDasharray="4 4" />
          </g>
        )}

        {variant === 3 && (
          <g>
            <rect x="150" y="96" width="340" height="248" fill="none" stroke={palette.fg} strokeWidth="1.5" />
            <rect x="190" y="132" width="140" height="176" fill={palette.accent} fillOpacity="0.22" stroke={palette.accent} strokeWidth="2" />
            <rect x="350" y="132" width="100" height="84" fill="none" stroke={palette.fg} strokeWidth="1.4" />
            <rect x="350" y="232" width="100" height="76" fill={palette.fg} fillOpacity="0.1" stroke={palette.fg} strokeWidth="1" />
          </g>
        )}

        {variant === 0 && (
          <g>
            <path d="M130 290 Q240 120 340 230 T510 170" fill="none" stroke={palette.accent} strokeWidth="3.5" />
            <path d="M130 318 Q240 148 340 258 T510 198" fill="none" stroke={palette.fg} strokeOpacity="0.45" strokeWidth="1.2" />
            <circle cx="340" cy="230" r="14" fill={palette.bg} stroke={palette.fg} strokeWidth="2" />
            <circle cx="510" cy="170" r="8" fill={palette.accent} />
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
        <span className="bg-[#F4F0E8] text-[#141413] px-2.5 py-1 text-[11px] font-mono-tabular font-semibold tracking-widest uppercase border border-[#141413]">
          {lotCode}
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 text-[10px] font-mono-tabular tracking-[0.2em] uppercase text-[#E8E0D0]/70">
        ARCHIVAL PLATE // VERIFIED
      </div>
    </div>
  );
}
