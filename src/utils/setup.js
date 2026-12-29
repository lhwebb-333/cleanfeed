// "Set it up for someone": a link that carries Clean Feed settings (muted words, family
// mode, local news, topics, sources, light or dark). The settings travel in the link
// itself; nothing is stored on a server. Whoever opens it sees the list and chooses.
import { CATEGORIES, SOURCES } from "./sources";
import { US_STATES } from "./stateSources";

export const POLITICS_WORDS = ["trump", "biden", "election", "democrat", "republican", "congress", "senate", "partisan", "gop", "liberal", "conservative"];
export const FAMILY_WORDS = ["killed", "murder", "shooting", "stabbing", "assault", "rape", "abuse", "gunman", "massacre", "execution", "torture", "fentanyl", "overdose", "suicide", "bomb", "bombing", "terrorist", "hostage", "graphic", "explicit", "violence"];

const CAT_KEYS = CATEGORIES.map((c) => c.key);
const SRC_NAMES = SOURCES.map((s) => s.name);
const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const json = (k, fallback) => { try { const v = JSON.parse(get(k)); return v ?? fallback; } catch { return fallback; } };
const strings = (v, max = 60) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x.length <= 40).slice(0, max) : []);

// This browser's settings, keeping only what differs from the standard feed.
export function currentSetup() {
  const s = {};
  const muted = strings(json("cleanfeed-muted", []));
  if (muted.length) s.m = muted;
  const state = get("cleanfeed-state");
  if (state && US_STATES[state]) s.s = state;
  const cats = strings(json("cleanfeed-categories", null));
  if (cats.length && cats.length < CAT_KEYS.length) s.c = cats.filter((c) => CAT_KEYS.includes(c));
  const enabled = json("cleanfeed-sources", null);
  if (Array.isArray(enabled)) {
    const off = SRC_NAMES.filter((n) => !enabled.includes(n));
    if (off.length) s.o = off;
  }
  const sub = strings(json("cleanfeed-disabled-subsources", []));
  if (sub.length) s.d = sub;
  const theme = get("cleanfeed-theme");
  if (theme === "light" || theme === "dark") s.t = theme;
  return s;
}

const meaningful = (s) => Boolean(s.m || s.s || s.c || s.o || s.d);

export function setupLink(s) {
  const bytes = new TextEncoder().encode(JSON.stringify(s));
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const code = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${window.location.origin}/?setup=${code}`;
}

export function readSetupFromUrl() {
  try {
    const code = new URLSearchParams(window.location.search).get("setup");
    if (!code || code.length > 3000) return null;
    const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    const s = {};
    const m = strings(raw.m).map((w) => w.toLowerCase().trim()).filter(Boolean);
    if (m.length) s.m = m;
    if (typeof raw.s === "string" && US_STATES[raw.s]) s.s = raw.s;
    const c = strings(raw.c).filter((k) => CAT_KEYS.includes(k));
    if (c.length) s.c = c;
    const o = strings(raw.o).filter((n) => SRC_NAMES.includes(n));
    if (o.length && o.length < SRC_NAMES.length) s.o = o;
    const d = strings(raw.d);
    if (d.length) s.d = d;
    if (raw.t === "light" || raw.t === "dark") s.t = raw.t;
    return Object.keys(s).length ? s : null;
  } catch {
    return null;
  }
}

export function clearSetupFromUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("setup");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

// Plain-English list of what the settings do.
export function describeSetup(s) {
  const lines = [];
  const muted = s.m || [];
  const politics = POLITICS_WORDS.every((w) => muted.includes(w));
  const family = FAMILY_WORDS.every((w) => muted.includes(w));
  if (politics) lines.push("Politics muted");
  if (family) lines.push("Family mode on (hides stories about violence)");
  const extra = muted.filter((w) => !(politics && POLITICS_WORDS.includes(w)) && !(family && FAMILY_WORDS.includes(w)));
  if (extra.length) lines.push(`Muted words: ${extra.join(", ")}`);
  if (s.s) lines.push(`Local news from ${US_STATES[s.s]}`);
  if (s.c) lines.push(`Only these topics: ${CATEGORIES.filter((c) => s.c.includes(c.key)).map((c) => c.label).join(", ")}`);
  if (s.o) lines.push(`Sources turned off: ${s.o.join(", ")}`);
  if (s.d) lines.push(`Also turned off: ${s.d.join(", ")}`);
  if (s.t) lines.push(s.t === "dark" ? "Dark mode" : "Light mode");
  return lines;
}

export function hasSettings(s) { return meaningful(s) || Boolean(s.t); }

// Saves the settings in this browser (the page reloads afterwards to pick them up).
export function applySetup(s) {
  const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  set("cleanfeed-muted", s.m ? JSON.stringify(s.m) : null);
  set("cleanfeed-state", s.s || null);
  set("cleanfeed-categories", s.c ? JSON.stringify(s.c) : null);
  set("cleanfeed-sources", s.o ? JSON.stringify(SRC_NAMES.filter((n) => !s.o.includes(n))) : null);
  set("cleanfeed-disabled-subsources", s.d ? JSON.stringify(s.d) : null);
  if (s.t) set("cleanfeed-theme", s.t);
}
