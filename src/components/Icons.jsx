// Small stroke icons, drawn on a 20px grid. Color follows currentColor.
const base = (size) => ({
  width: size, height: size, viewBox: "0 0 20 20", fill: "none",
  stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round",
  "aria-hidden": true, focusable: false,
});

export const SearchIcon = ({ size = 16 }) => (
  <svg {...base(size)}><circle cx="8.75" cy="8.75" r="5.25" /><path d="M12.6 12.6 16.5 16.5" /></svg>
);
export const SunIcon = ({ size = 18 }) => (
  <svg {...base(size)}><circle cx="10" cy="10" r="3.4" /><path d="M10 2.5v1.6M10 15.9v1.6M2.5 10h1.6M15.9 10h1.6M4.7 4.7l1.1 1.1M14.2 14.2l1.1 1.1M4.7 15.3l1.1-1.1M14.2 5.8l1.1-1.1" /></svg>
);
export const MoonIcon = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M15.8 12.4A6.4 6.4 0 0 1 7.6 4.2a6.4 6.4 0 1 0 8.2 8.2Z" /></svg>
);
export const RefreshIcon = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M16 10a6 6 0 1 1-1.76-4.24" /><path d="M16.2 3.6v3.2H13" /></svg>
);
export const ReaderIcon = ({ size = 18 }) => (
  <svg {...base(size)}><path d="M3 4.5h5.2c1 0 1.8.8 1.8 1.8v9.4c0-.8-.7-1.5-1.5-1.5H3V4.5ZM17 4.5h-5.2c-1 0-1.8.8-1.8 1.8v9.4c0-.8.7-1.5 1.5-1.5H17V4.5Z" /></svg>
);
export const InfoIcon = ({ size = 18 }) => (
  <svg {...base(size)}><circle cx="10" cy="10" r="7" /><path d="M10 9v4.5M10 6.4v.1" /></svg>
);
export const CloseIcon = ({ size = 14 }) => (
  <svg {...base(size)}><path d="M5 5l10 10M15 5 5 15" /></svg>
);
export const ChevronIcon = ({ size = 12, open = false }) => (
  <svg {...base(size)} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.2s ease", flexShrink: 0 }}>
    <path d="M5 7.5 10 12.5 15 7.5" />
  </svg>
);
export const ShareIcon = ({ size = 16 }) => (
  <svg {...base(size)}><path d="M10 12.5V3.2M6.6 6.4 10 3l3.4 3.4" /><path d="M5.5 9.5H4.8c-.7 0-1.3.6-1.3 1.3v4.9c0 .7.6 1.3 1.3 1.3h10.4c.7 0 1.3-.6 1.3-1.3v-4.9c0-.7-.6-1.3-1.3-1.3h-.7" /></svg>
);
// Disclosure chevron: points right when closed, turns down when open.
export const DisclosureIcon = ({ size = 13, open = false }) => (
  <svg {...base(size)} style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform 0.2s ease", flexShrink: 0, opacity: 0.7 }}>
    <path d="M7.5 5 12.5 10 7.5 15" />
  </svg>
);
export const LayersIcon = ({ size = 14 }) => (
  <svg {...base(size)}><path d="M10 3 17 7l-7 4-7-4 7-4Z" /><path d="M3 11l7 4 7-4" /></svg>
);
