// Stories keep the time they were first published. Google's feed of Reuters and AP stories
// moves a story's time forward every time the outlet updates it, which pushed day-old
// stories back to the top of the feed and into the next day's archive. The first time
// each story is seen, its time is saved; after that the earlier time wins.
// Kept in one Redis hash per Eastern day, three days back (the feed covers two).
import { getRedis } from "./archive.js";

const etDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const keyOf = (a) => `${a.source}|${String(a.title || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60)}`;

export async function keepFirstSeen(articles) {
  const redis = await getRedis();
  if (!redis || !articles.length) return 0;
  const days = [0, 1, 2].map((n) => etDate(Date.now() - n * 86400e3));
  const keys = articles.map(keyOf);
  const p = redis.pipeline();
  for (const d of days) p.hmget(`firstseen:${d}`, ...keys);
  const results = await p.exec();
  const earliest = new Map();
  for (const got of results) {
    keys.forEach((k, i) => {
      const v = Array.isArray(got) ? got[i] : got?.[k];
      if (v && (!earliest.has(k) || v < earliest.get(k))) earliest.set(k, v);
    });
  }
  let moved = 0;
  const fresh = {};
  articles.forEach((a, i) => {
    const t = new Date(a.pubDate);
    if (isNaN(t)) return;
    const k = keys[i];
    const seen = earliest.get(k);
    const now = t.toISOString();
    if (seen && seen < now) { a.pubDate = seen; moved++; }
    else if (!seen) fresh[k] = now;
  });
  if (Object.keys(fresh).length) {
    const w = redis.pipeline();
    w.hset(`firstseen:${days[0]}`, fresh);
    w.expire(`firstseen:${days[0]}`, 4 * 86400);
    await w.exec();
  }
  return moved;
}
