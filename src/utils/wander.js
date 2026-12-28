// Wander: hand-picked corners of the web worth a visit. One opens at random from the
// Today panel. The list lives in api/_lib/wander-sites.js (one copy, shared with the
// monthly check). Reader suggestions are emailed for review once a month, and approved
// sites are added without a code change; sites that stop loading are hidden.
import sites from "../../api/_lib/wander-sites.js";

export const WANDER_SITES = sites;

const DECK_KEY = "cleanfeed-wander-deck";

// A shuffled deck per device: every site comes up once before any repeats.
export function nextWander(list) {
  const urls = list.map((s) => s.url);
  let deck = [];
  try { deck = JSON.parse(localStorage.getItem(DECK_KEY) || "[]").filter((u) => urls.includes(u)); } catch {}
  if (!deck.length) {
    deck = [...urls];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
  }
  const url = deck.shift();
  try { localStorage.setItem(DECK_KEY, JSON.stringify(deck)); } catch {}
  return list.find((s) => s.url === url) || list[0];
}
