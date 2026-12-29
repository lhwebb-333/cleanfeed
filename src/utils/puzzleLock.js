// While today's "Who wrote it?" is unplayed, its story's "Compare headlines" stays shut
// (it would show the answers). Puzzle.jsx sets this; ArticleCard reads it.
import { useSyncExternalStore } from "react";

let state = { links: new Set(), answered: true };
const listeners = new Set();

export function setPuzzleLock(links, answered) {
  state = { links: new Set(links || []), answered };
  listeners.forEach((l) => l());
}

const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };
const snapshot = () => state;

export function usePuzzleLocked(article) {
  const s = useSyncExternalStore(subscribe, snapshot, snapshot);
  if (s.answered || !s.links.size) return false;
  return [article?.link, ...(article?.sourceLinks || []).map((sl) => sl.link)].some((l) => l && s.links.has(l));
}
