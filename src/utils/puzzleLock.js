// Today's "Who wrote it?" (fetched once per page) and, while it's unplayed, the lock that
// keeps its story's "Compare headlines" shut (it would show the answers).
// Puzzle.jsx plays it; ArticleCard reads the lock; anything can ask to open it.
import { useSyncExternalStore } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";
let state = { links: new Set(), answered: true };
const listeners = new Set();
let loading = null;

export const answeredKey = (day) => `cleanfeed-puzzle-${day}`;

export function setPuzzleLock(links, answered) {
  state = { links: new Set(links || []), answered };
  listeners.forEach((l) => l());
}

export function loadPuzzle() {
  if (!loading) {
    loading = fetch(`${API_BASE}/api/puzzle`).then((r) => r.json()).then((d) => {
      if (!d?.ok) return null;
      let answered = false;
      try { answered = Boolean(localStorage.getItem(answeredKey(d.day))); } catch {}
      setPuzzleLock(d.storyLinks, answered);
      return d;
    }).catch(() => null);
  }
  return loading;
}

// Opens the Today panel at the puzzle, expanded (RibbonBar and Puzzle listen for this).
let wantOpen = typeof window !== "undefined" && window.location.pathname === "/who";
export const puzzleWanted = () => wantOpen;
export const openPuzzle = () => { wantOpen = true; window.dispatchEvent(new Event("cleanfeed:puzzle")); };

const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => state;

export function usePuzzleLocked(article) {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  if (s.answered || !s.links.size) return false;
  return [article?.link, ...(article?.sourceLinks || []).map((sl) => sl.link)].some((l) => l && s.links.has(l));
}
