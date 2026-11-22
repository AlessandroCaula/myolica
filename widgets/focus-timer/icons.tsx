// The timer's button icons, drawn inline in the text's colour (no icon font or image), sized with the text.
// biome-ignore-all lint/a11y/noSvgWithoutTitle: every icon is aria-hidden (BOX); the button around it has the name

const BOX = { width: "1.15em", height: "1.15em", viewBox: "0 0 16 16", "aria-hidden": true } as const;

export const PlayIcon = () => (
  <svg {...BOX}>
    <path d="M4.5 2.8v10.4L13 8z" fill="currentColor" />
  </svg>
);

export const PauseIcon = () => (
  <svg {...BOX}>
    <rect x="3.5" y="2.8" width="3" height="10.4" rx="0.8" fill="currentColor" />
    <rect x="9.5" y="2.8" width="3" height="10.4" rx="0.8" fill="currentColor" />
  </svg>
);

export const SkipIcon = () => (
  <svg {...BOX}>
    <path d="M3 2.8v10.4L10.5 8z" fill="currentColor" />
    <rect x="11" y="2.8" width="2.2" height="10.4" rx="0.8" fill="currentColor" />
  </svg>
);

export const ResetIcon = () => (
  <svg {...BOX} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5" />
    <path d="M3.2 2.6v2.6h2.6" />
  </svg>
);
