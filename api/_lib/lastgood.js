// When Google News refuses a request (it rate-limits with "429 Too Many Requests"), the
// Reuters or AP feed can come back empty or thin. Rather than drop the outlet, the feed
// tops up from the last good fetch, kept for six hours. Stories older than two days are
// left out, and duplicates are removed later in the feed like any others.
import { getRedis } from "./archive.js";

const KEEP = 6 * 3600;
const HEALTHY = 20; // a fetch with at least this many stories is saved as the new last good

export async function withLastGood(key, articles) {
  const redis = await getRedis();
  if (!redis) return { articles, toppedUp: 0 };
  const name = `lastgood:${key}`;
  try {
    if (articles.length >= HEALTHY) {
      await redis.set(name, JSON.stringify(articles), { ex: KEEP });
      return { articles, toppedUp: 0 };
    }
    let saved = await redis.get(name);
    if (typeof saved === "string") saved = JSON.parse(saved);
    if (!Array.isArray(saved) || saved.length <= articles.length) return { articles, toppedUp: 0 };
    const cutoff = Date.now() - 48 * 3600e3;
    const have = new Set(articles.map((a) => a.link));
    const extra = saved.filter((a) => !have.has(a.link) && new Date(a.pubDate).getTime() >= cutoff);
    return { articles: [...articles, ...extra], toppedUp: extra.length };
  } catch {
    return { articles, toppedUp: 0 };
  }
}
