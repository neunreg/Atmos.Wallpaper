import { useId } from 'react';

export function AtmosLogo({ className = 'h-5 w-5' }: { className?: string }) {
  const id = useId();
  const clipId = `${id}-badge-clip`;
  const skyId = `${id}-sky`;
  const bloomId = `${id}-bloom`;
  const orbId = `${id}-orb`;
  const wave1Id = `${id}-wave-1`;
  const wave2Id = `${id}-wave-2`;
  const wave3Id = `${id}-wave-3`;
  const crest1Id = `${id}-crest-1`;
  const crest2Id = `${id}-crest-2`;
  const rimId = `${id}-rim`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="16" y="16" width="480" height="480" rx="112" ry="112" />
        </clipPath>

        <linearGradient id={skyId} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#0a1128" />
          <stop offset="42%" stopColor="#17305c" />
          <stop offset="78%" stopColor="#2a6f97" />
          <stop offset="100%" stopColor="#62b6cb" />
        </linearGradient>

        <radialGradient id={bloomId} cx="68%" cy="28%" r="44%">
          <stop offset="0%" stopColor="#ffe5b4" stopOpacity="0.92" />
          <stop offset="28%" stopColor="#ffbe76" stopOpacity="0.52" />
          <stop offset="65%" stopColor="#f08a5d" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#f08a5d" stopOpacity="0" />
        </radialGradient>

        <linearGradient id={orbId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff8e1" />
          <stop offset="100%" stopColor="#ffd17a" />
        </linearGradient>

        <linearGradient id={wave1Id} x1="0" y1="0" x2="1" y2="0.8">
          <stop offset="0%" stopColor="#90e0ef" stopOpacity="0.72" />
          <stop offset="55%" stopColor="#48cae4" stopOpacity="0.62" />
          <stop offset="100%" stopColor="#ffb870" stopOpacity="0.58" />
        </linearGradient>

        <linearGradient id={wave2Id} x1="0" y1="0.1" x2="1" y2="0.9">
          <stop offset="0%" stopColor="#2a6f97" stopOpacity="0.88" />
          <stop offset="50%" stopColor="#1d4e89" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#4ea8de" stopOpacity="0.82" />
        </linearGradient>

        <linearGradient id={wave3Id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0f2547" stopOpacity="0.96" />
          <stop offset="60%" stopColor="#0a1730" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#060d1f" stopOpacity="1" />
        </linearGradient>

        <linearGradient id={crest1Id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#ffe8c2" stopOpacity="0.45" />
        </linearGradient>

        <linearGradient id={crest2Id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#90e0ef" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#e0fbfc" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#90e0ef" stopOpacity="0.2" />
        </linearGradient>

        <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#caf0f8" stopOpacity="0.38" />
          <stop offset="50%" stopColor="#90e0ef" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#050b18" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="16" y="16" width="480" height="480" fill={`url(#${skyId})`} />
        <rect x="16" y="16" width="480" height="480" fill={`url(#${bloomId})`} />
        <circle cx="344" cy="146" r="46" fill={`url(#${orbId})`} opacity="0.95" />

        <path
          d="M 16 258 C 118 194, 214 202, 312 246 C 390 280, 446 268, 496 232 L 496 496 L 16 496 Z"
          fill={`url(#${wave1Id})`}
        />
        <path
          d="M 16 258 C 118 194, 214 202, 312 246 C 390 280, 446 268, 496 232"
          fill="none"
          stroke={`url(#${crest1Id})`}
          strokeWidth="6"
          strokeLinecap="round"
        />

        <path
          d="M 16 322 C 104 358, 188 264, 294 294 C 382 320, 442 296, 496 266 L 496 496 L 16 496 Z"
          fill={`url(#${wave2Id})`}
        />
        <path
          d="M 16 322 C 104 358, 188 264, 294 294 C 382 320, 442 296, 496 266"
          fill="none"
          stroke={`url(#${crest2Id})`}
          strokeWidth="6"
          strokeLinecap="round"
        />

        <path
          d="M 16 376 C 128 324, 232 394, 344 366 C 414 348, 460 356, 496 372 L 496 496 L 16 496 Z"
          fill={`url(#${wave3Id})`}
        />
        <path
          d="M 16 376 C 128 324, 232 394, 344 366 C 414 348, 460 356, 496 372"
          fill="none"
          stroke="#48cae4"
          strokeOpacity="0.48"
          strokeWidth="5"
          strokeLinecap="round"
        />
      </g>

      <rect
        x="18"
        y="18"
        width="476"
        height="476"
        rx="110"
        ry="110"
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="4"
      />
    </svg>
  );
}
