import { useEffect, useRef, useState } from 'react';

interface RobotMascotSvgProps {
  visorOpen: boolean;
  onToggleVisor: () => void;
  sizeClass?: string;
}

export function RobotMascotSvg({
  visorOpen,
  onToggleVisor,
  sizeClass = 'max-w-[196px]',
}: RobotMascotSvgProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [headOffset, setHeadOffset] = useState({ x: 0, y: 0, rot: 0 });
  const [blinking, setBlinking] = useState(false);
  const [waving, setWaving] = useState(false);

  useEffect(() => {
    const blinkInterval = window.setInterval(() => {
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 140);
    }, 5200);

    const waveInterval = window.setInterval(() => {
      setWaving(true);
      window.setTimeout(() => setWaving(false), 1400);
    }, 9000);

    return () => {
      window.clearInterval(blinkInterval);
      window.clearInterval(waveInterval);
    };
  }, []);

  return (
    <div
      ref={boxRef}
      role="button"
      tabIndex={0}
      aria-pressed={visorOpen}
      aria-label="ZIV Companion Robot, tap to lift visor"
      onClick={onToggleVisor}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggleVisor();
        } else if (e.key === 'Escape' && visorOpen) {
          e.preventDefault();
          onToggleVisor();
        }
      }}
      onPointerMove={(e) => {
        const el = boxRef.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const nx = ((e.clientX - r.left) / r.width - 0.5) * 2;
        const ny = ((e.clientY - r.top) / r.height - 0.5) * 2;
        setHeadOffset({
          x: Number((nx * 5).toFixed(1)),
          y: Number((ny * 4).toFixed(1)),
          rot: Number((nx * 7).toFixed(1)),
        });
      }}
      onPointerLeave={() => setHeadOffset({ x: 0, y: 0, rot: 0 })}
      className={`relative mx-auto w-full ${sizeClass} aspect-[4/5] rounded-2xl bg-app-secondary/60 cursor-pointer select-none flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
        visorOpen ? 'robot-open' : ''
      }`}
    >
      <svg
        viewBox="0 0 360 440"
        className="w-full h-full robot-breathe"
        role="img"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="mobFloorShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#000000" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="mobShellGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="65%" stopColor="#f1f5f9" />
            <stop offset="100%" stopColor="#dbe2ea" />
          </linearGradient>
          <linearGradient id="mobMetalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3a3b40" />
            <stop offset="100%" stopColor="#222327" />
          </linearGradient>
          <linearGradient id="mobGlassGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#141418" />
            <stop offset="50%" stopColor="#060608" />
            <stop offset="100%" stopColor="#0b0b0e" />
          </linearGradient>
        </defs>

        {/* Ground Contact Shadow */}
        <ellipse cx="180" cy="404" rx="100" ry="15" fill="url(#mobFloorShadow)" />

        {/* Two-Wheel Base & Axle */}
        <rect x="116" y="346" width="128" height="14" rx="7" fill="#2b2c30" />
        <g>
          <rect
            x="86"
            y="318"
            width="28"
            height="72"
            rx="14"
            fill="#151516"
            stroke="#2b2c30"
            strokeWidth="2"
          />
          <rect x="82" y="330" width="8" height="48" rx="4" fill="#f4f4f1" />
          <circle
            cx="86"
            cy="354"
            r="14"
            fill="none"
            stroke="#ff8a1f"
            strokeWidth="2.5"
            opacity="0.9"
          />
        </g>
        <g>
          <rect
            x="246"
            y="318"
            width="28"
            height="72"
            rx="14"
            fill="#151516"
            stroke="#2b2c30"
            strokeWidth="2"
          />
          <rect x="270" y="330" width="8" height="48" rx="4" fill="#f4f4f1" />
          <circle
            cx="274"
            cy="354"
            r="14"
            fill="none"
            stroke="#ff8a1f"
            strokeWidth="2.5"
            opacity="0.9"
          />
        </g>

        {/* Ceramic Torso */}
        <path
          d="M122 222 Q122 210 136 210 L224 210 Q238 210 238 222 L248 326 Q248 342 232 342 L128 342 Q112 342 112 326 Z"
          fill="url(#mobShellGrad)"
          stroke="#94a3b8"
          strokeWidth="2"
        />
        <line
          x1="120"
          y1="292"
          x2="240"
          y2="292"
          stroke="#64748b"
          strokeWidth="1.5"
          opacity="0.35"
        />
        <rect x="150" y="242" width="60" height="7" rx="3.5" fill="#ff8a1f" />

        {/* Left Arm */}
        <g>
          <circle cx="104" cy="228" r="12" fill="url(#mobMetalGrad)" />
          <rect
            x="82"
            y="226"
            width="24"
            height="58"
            rx="12"
            fill="url(#mobShellGrad)"
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          <circle cx="94" cy="290" r="9" fill="url(#mobMetalGrad)" />
          <rect
            x="84"
            y="294"
            width="20"
            height="34"
            rx="10"
            fill="url(#mobShellGrad)"
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          <rect x="87" y="330" width="4" height="12" rx="2" fill="#2b2c30" />
          <rect x="93" y="332" width="4" height="12" rx="2" fill="#2b2c30" />
          <rect x="99" y="330" width="4" height="12" rx="2" fill="#2b2c30" />
        </g>

        {/* Right Arm (Waves) */}
        <g className={waving ? 'robot-arm-wave' : ''}>
          <circle cx="256" cy="228" r="12" fill="url(#mobMetalGrad)" />
          <rect
            x="254"
            y="226"
            width="24"
            height="58"
            rx="12"
            fill="url(#mobShellGrad)"
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          <circle cx="266" cy="290" r="9" fill="url(#mobMetalGrad)" />
          <rect
            x="256"
            y="294"
            width="20"
            height="34"
            rx="10"
            fill="url(#mobShellGrad)"
            stroke="#94a3b8"
            strokeWidth="1.5"
          />
          <rect x="259" y="330" width="4" height="12" rx="2" fill="#2b2c30" />
          <rect x="265" y="332" width="4" height="12" rx="2" fill="#2b2c30" />
          <rect x="271" y="330" width="4" height="12" rx="2" fill="#2b2c30" />
        </g>

        {/* Neck & Cables */}
        <rect x="158" y="186" width="44" height="26" rx="8" fill="url(#mobMetalGrad)" />
        <path
          d="M158 198 Q144 202 152 212"
          stroke="#151516"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M202 198 Q216 202 208 212"
          stroke="#151516"
          strokeWidth="4"
          fill="none"
          strokeLinecap="round"
        />

        {/* Head Group (Pointer Tracking) */}
        <g
          style={{
            transformOrigin: '180px 140px',
            transition: 'transform 0.16s ease-out',
            transform: `translate(${headOffset.x}px, ${headOffset.y}px) rotate(${headOffset.rot}deg)`,
          }}
        >
          {/* Side Sensors */}
          <rect x="66" y="114" width="20" height="44" rx="10" fill="url(#mobMetalGrad)" />
          <rect x="274" y="114" width="20" height="44" rx="10" fill="url(#mobMetalGrad)" />
          <circle cx="72" cy="136" r="10" fill="#060608" stroke="#ff8a1f" strokeWidth="2" />
          <circle cx="288" cy="136" r="10" fill="#060608" stroke="#ff8a1f" strokeWidth="2" />

          {/* Head Shell */}
          <rect
            x="82"
            y="84"
            width="196"
            height="108"
            rx="34"
            fill="url(#mobShellGrad)"
            stroke="#94a3b8"
            strokeWidth="2"
          />

          {/* Inner Screen (Revealed when visor lifts) */}
          <rect
            x="98"
            y="98"
            width="164"
            height="80"
            rx="16"
            fill="#050506"
            stroke="#2b2c30"
            strokeWidth="2"
          />
          <g className="robot-inner-screen">
            <rect
              x="114"
              y="116"
              width="38"
              height="38"
              rx="9"
              fill="rgba(255,255,255,0.04)"
              stroke="#ff8a1f"
              strokeWidth="2.2"
            />
            <rect x="125" y="125" width="5" height="12" rx="2.5" fill="#ff8a1f" />
            <rect x="136" y="125" width="5" height="12" rx="2.5" fill="#ff8a1f" />
            <rect x="127" y="142" width="3" height="2" fill="#ff8a1f" />
            <rect x="131.5" y="142" width="3" height="2" fill="#ff8a1f" />
            <rect x="136" y="142" width="3" height="2" fill="#ff8a1f" />
            <text
              x="164"
              y="138"
              fill="#ff8a1f"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontSize="22"
              fontWeight="800"
              letterSpacing="1.5"
            >
              ZIV
            </text>
            <text
              x="164"
              y="153"
              fill="#ff8a1f"
              fontFamily="Source Code Pro, monospace"
              fontSize="8"
              fontWeight="500"
              letterSpacing="2.2"
              opacity="0.9"
            >
              ASSISTANT
            </text>
          </g>

          {/* Liftable Faceplate */}
          <g className="robot-faceplate">
            <rect
              x="88"
              y="90"
              width="184"
              height="96"
              rx="26"
              fill="url(#mobShellGrad)"
              stroke="#94a3b8"
              strokeWidth="2"
            />
            <rect
              x="98"
              y="98"
              width="164"
              height="80"
              rx="20"
              fill="url(#mobGlassGrad)"
              stroke="#2b2c30"
              strokeWidth="1.5"
            />
            <path
              d="M114 107 Q180 101 246 107"
              stroke="#ffffff"
              strokeOpacity="0.16"
              strokeWidth="2.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Amber LED Capsule Eyes */}
            <rect
              x="148"
              y="122"
              width="12"
              height="26"
              rx="6"
              fill="#ff8a1f"
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center center',
                transition: 'transform 0.12s',
                transform: blinking ? 'scaleY(0.12)' : 'scaleY(1)',
              }}
            />
            <rect
              x="200"
              y="122"
              width="12"
              height="26"
              rx="6"
              fill="#ff8a1f"
              style={{
                transformBox: 'fill-box',
                transformOrigin: 'center center',
                transition: 'transform 0.12s',
                transform: blinking ? 'scaleY(0.12)' : 'scaleY(1)',
              }}
            />

            {/* Three-Segment Status Bar */}
            <rect x="166" y="159" width="7" height="3" rx="1.5" fill="#ff8a1f" opacity="0.85" />
            <rect x="176.5" y="159" width="7" height="3" rx="1.5" fill="#ff8a1f" />
            <rect x="187" y="159" width="7" height="3" rx="1.5" fill="#ff8a1f" opacity="0.85" />
          </g>
        </g>
      </svg>
    </div>
  );
}
