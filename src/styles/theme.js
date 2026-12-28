// Clean Feed design tokens.
// Ink on cool paper (light) / paper on ink-night (dark). One accent: verdigris.
// Type: Newsreader for headlines, recaps and hour marks; JetBrains Mono, Clean Feed's
// original voice, for the wire layer (sources, times, labels, controls), set at
// readable sizes in sentence case. `fonts.mono` and `fonts.sans` both point at it.
const UI = "'JetBrains Mono', 'SF Mono', ui-monospace, Menlo, Consolas, monospace";

const shared = {
  fonts: {
    mono: UI,
    sans: UI,
    serif: "'Newsreader', Georgia, 'Times New Roman', serif",
  },
  fontImport:
    "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap",
  radii: { sm: 6, md: 10, lg: 14, pill: 999 },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 56 },
  maxWidth: 1080,
  readWidth: 680,
  transitions: { fast: "0.15s ease", normal: "0.25s ease" },
};

const dark = {
  ...shared,
  colors: {
    bg: "#0F161D",
    surface: "#16202A",
    surfaceHover: "#1A2530",
    raised: "#1C2833",
    border: "#26323D",
    borderSubtle: "#1D2832",
    text: "#D9DED9",
    textStrong: "#F2F3EE",
    textMuted: "#A2ACB4",
    textFaint: "#7D8892",
    textGhost: "#5C6772",
    accent: "#72C2B4",
    accentSoft: "rgba(114,194,180,0.12)",
    accentLine: "rgba(114,194,180,0.38)",
    up: "#6CC08B",
    down: "#E8817A",
    warn: "#E0A458",
    error: "#E8817A",
    toggleBg: "#26323D",
    glass: "rgba(15,22,29,0.82)",
  },
};

const light = {
  ...shared,
  colors: {
    bg: "#F1F2EE",
    surface: "#FAFAF7",
    surfaceHover: "#F7F8F4",
    raised: "#FFFFFF",
    border: "#D8DCD5",
    borderSubtle: "#E4E7E1",
    text: "#26313B",
    textStrong: "#17222D",
    textMuted: "#56616B",
    textFaint: "#7A848D",
    textGhost: "#A3ABB2",
    accent: "#1E6F66",
    accentSoft: "rgba(30,111,102,0.08)",
    accentLine: "rgba(30,111,102,0.32)",
    up: "#2E7D4F",
    down: "#B2433B",
    warn: "#A8641B",
    error: "#B2433B",
    toggleBg: "#E4E7E1",
    glass: "rgba(241,242,238,0.84)",
  },
};

export const themes = { dark, light };
// Default export for backwards compat during migration
export const theme = dark;
