export const SOURCES = [
  // Wire services
  { key: "reuters", name: "Reuters", color: "#C9782E" },
  { key: "ap", name: "AP News", color: "#4A7FC1" },
  { key: "bbc", name: "BBC", color: "#B9474E" },
  { key: "npr", name: "NPR", color: "#3F9A66" },
  // Center-rated editorial
  { key: "thehill", name: "The Hill", color: "#5279C9" },
  { key: "pbs", name: "PBS", color: "#3C70B3" },
  { key: "csm", name: "CSM", color: "#5A67B3" },
  { key: "bloomberg", name: "Bloomberg", color: "#8058B8" },
  // International public broadcasters
  { key: "dw", name: "DW", color: "#2F919B" },
  { key: "france24", name: "France 24", color: "#558C41" },
];

export const LOCAL_COLOR = "#9b59b6";

export const SOURCE_COLOR_MAP = {
  Reuters: "#C9782E",
  "AP News": "#4A7FC1",
  BBC: "#B9474E",
  NPR: "#3F9A66",
  "Phys.org": "#3E93B5",
  Nature: "#C0504A",
  "KFF Health": "#9A5BB0",
  "STAT News": "#2D9AA5",
  "Ars Technica": "#CB6B45",
  "MIT Tech Review": "#C2557E",
  Smithsonian: "#A8822F",
  "Atlas Obscura": "#B57A4C",
  CSM: "#5A67B3",
  Bloomberg: "#8058B8",
  "The Hill": "#5279C9",
  PBS: "#3C70B3",
  DW: "#2F919B",
  "France 24": "#558C41",
  FRED: "#6B7F8C",
  SEC: "#6B7F8C",
  BLS: "#6B7F8C",
  Treasury: "#6B7F8C",
  Fed: "#6B7F8C",
};

// Expandable sub-sources for secondary categories
// All sub-source pills use the same accent color as category buttons
const SUB_COLOR = "#2F8F84";

export const CATEGORY_SUBSOURCES = {
  world: [
    { name: "The Hill", color: SUB_COLOR },
    { name: "PBS", color: SUB_COLOR },
    { name: "CSM", color: SUB_COLOR },
    { name: "DW", color: SUB_COLOR },
    { name: "France 24", color: SUB_COLOR, short: "FR24" },
  ],
  science: [
    { name: "Phys.org", color: SUB_COLOR },
    { name: "Nature", color: SUB_COLOR },
    { name: "Smithsonian", color: SUB_COLOR },
    { name: "Atlas Obscura", color: SUB_COLOR },
  ],
  health: [
    { name: "KFF Health", color: SUB_COLOR },
    { name: "STAT News", color: SUB_COLOR },
  ],
  tech: [
    { name: "Ars Technica", color: SUB_COLOR, short: "Ars" },
    { name: "MIT Tech Review", color: SUB_COLOR, short: "MIT" },
    { name: "Bloomberg", color: SUB_COLOR },
  ],
  financial: [
    { name: "Bloomberg", color: SUB_COLOR },
    { name: "The Hill", color: SUB_COLOR },
    { name: "FRED", color: SUB_COLOR },
    { name: "SEC", color: SUB_COLOR },
    { name: "BLS", color: SUB_COLOR },
    { name: "Treasury", color: SUB_COLOR },
    { name: "Fed", color: SUB_COLOR },
  ],
};

export const ALL_SUBSOURCE_NAMES = Object.values(CATEGORY_SUBSOURCES)
  .flat()
  .map((s) => s.name);

// Returns color for a source name, including dynamic "Local XX" sources
export function getSourceColor(name) {
  if (SOURCE_COLOR_MAP[name]) return SOURCE_COLOR_MAP[name];
  if (name.startsWith("Local ")) return LOCAL_COLOR;
  return "#7A848D";
}

export const CATEGORIES = [
  { key: "world", label: "World" },
  { key: "us", label: "U.S." },
  { key: "sports", label: "Sports" },
  { key: "entertainment", label: "Entertainment" },
  { key: "financial", label: "Financial" },
  { key: "tech", label: "Tech" },
  { key: "science", label: "Science" },
  { key: "health", label: "Health" },
];
