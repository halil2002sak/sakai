// icons.tsx - kucuk cizgi ikonlar
type P = { size?: number; className?: string };

function s(size: number) {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
}

export function Logo({ size = 22 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="6" />
      <path d="M16 8.7c-.5-1.4-2-2.1-4-2.1s-3.8.9-3.8 2.6c0 1.6 1.6 2.2 3.8 2.6s3.8 1 3.8 2.6c0 1.7-1.8 2.6-3.8 2.6s-3.5-.7-4-2.1" />
    </svg>
  );
}

export function Plus({ size = 16 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function Close({ size = 16 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function Trash({ size = 14 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M4 7h16M9 7V5h6v2M6 7l1 12h10l1-12" />
    </svg>
  );
}

export function Settings({ size = 16 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="17" r="2" />
    </svg>
  );
}

export function Send({ size = 16 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

export function ImageIcon({ size = 15 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M4 17l5-5 4 4 3-3 4 4" />
    </svg>
  );
}

export function VideoIcon({ size = 15 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <rect x="3" y="6" width="12" height="12" rx="2.5" />
      <path d="M15 11l6-3v8l-6-3" />
    </svg>
  );
}

export function AudioIcon({ size = 15 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M4 10v4M8 7v10M12 9v6M16 5v14M20 10v4" />
    </svg>
  );
}

export function LogIcon({ size = 15 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M5 6h14M5 12h14M5 18h9" />
    </svg>
  );
}

export function PanelIcon({ size = 16 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
    </svg>
  );
}

export function Check({ size = 14 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M5 12.5l4 4 10-10" />
    </svg>
  );
}

export function Search({ size = 15 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <circle cx="11" cy="11" r="6" />
      <path d="M16 16l4 4" />
    </svg>
  );
}

export function Spark({ size = 14 }: P) {
  return (
    <svg {...s(size)} aria-hidden="true">
      <path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5" />
    </svg>
  );
}
