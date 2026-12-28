// "Something different" for the Today panel:
//  - worthReading(): one long read a day, the same for everyone, from long-form outlets.
//  - wikipediaFeatured(): Wikipedia's featured article of the day, chosen by its editors.
// Both are cached in memory for the day, so they cost a few requests per instance per day.
import Parser from "rss-parser";

const parser = new Parser({ timeout: 6000, headers: { "User-Agent": "CleanFeed/1.0 (RSS Reader)" } });

// Long-form outlets. One is chosen per day in rotation, then one recent piece from it.
const LONGFORM = [
  { name: "Aeon", url: "https://aeon.co/feed.rss" },
  { name: "Quanta Magazine", url: "https://www.quantamagazine.org/feed/" },
  { name: "Nautilus", url: "https://nautil.us/feed/" },
  { name: "The Public Domain Review", url: "https://publicdomainreview.org/rss.xml" },
  { name: "Longreads", url: "https://longreads.com/feed/" },
  { name: "Atlas Obscura", url: "https://www.atlasobscura.com/feeds/latest" },
  { name: "Smithsonian", url: "https://www.smithsonianmag.com/rss/latest_articles/" },
];

const daily = new Map(); // "kind:YYYY-MM-DD" -> value

function hash(str) {
  let h = 2166136261;
  for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const clean = (s = "") => String(s)
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ")
  .replace(/\s+/g, " ")
  // WordPress feeds append "The post <title> first appeared on <site>."
  .replace(/\s*The post .{0,300}? (?:first appeared|appeared first) on .{0,80}$/i, "")
  .trim();
function trimTo(s, n) {
  if (s.length <= n) return s;
  return s.slice(0, n).replace(/\s+\S*$/, "") + "…";
}

export async function worthReading(dateStr) {
  const key = `worth:${dateStr}`;
  if (daily.has(key)) return daily.get(key);
  const start = hash(dateStr) % LONGFORM.length;
  let pick = null;
  // Try today's outlet first; if its feed is down, move to the next one.
  for (let i = 0; i < LONGFORM.length && !pick; i++) {
    const src = LONGFORM[(start + i) % LONGFORM.length];
    try {
      const feed = await parser.parseURL(src.url);
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const items = (feed.items || [])
        .filter((it) => it.title && it.link && clean(it.title).length > 12)
        .filter((it) => !it.isoDate || new Date(it.isoDate).getTime() >= cutoff)
        .sort((a, b) => String(a.link).localeCompare(String(b.link))); // stable order across servers
      if (!items.length) continue;
      const it = items[hash(dateStr + src.name) % items.length];
      pick = {
        title: clean(it.title),
        link: it.link,
        source: src.name,
        description: trimTo(clean(it.contentSnippet || it.summary || it.content || ""), 220),
      };
    } catch {}
  }
  if (pick) daily.set(key, pick);
  return pick;
}

export async function wikipediaFeatured(dateStr) {
  const key = `wiki:${dateStr}`;
  if (daily.has(key)) return daily.get(key);
  try {
    const [y, m, d] = dateStr.split("-");
    const res = await fetch(`https://api.wikimedia.org/feed/v1/wikipedia/en/featured/${y}/${m}/${d}`, {
      headers: { "User-Agent": "CleanFeed/1.0 (contact@thecleanfeed.app)" },
    });
    if (!res.ok) return null;
    const tfa = (await res.json()).tfa;
    if (!tfa) return null;
    const value = {
      title: tfa.normalizedtitle || tfa.titles?.normalized || tfa.title,
      extract: trimTo(clean(tfa.extract || ""), 240),
      link: tfa.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(tfa.title)}`,
    };
    daily.set(key, value);
    return value;
  } catch {
    return null;
  }
}
