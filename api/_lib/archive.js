// Daily archive: thecleanfeed.app/day/2026-12-28, /day (index), /day/sitemap.xml
//
// Each feed rebuild saves that day's stories into a Redis hash per Eastern-time date
// (one field per story, keyed by outlet and headline, so re-saving is harmless and a story
// first seen with a Google News link is replaced once its real publisher link is known).
// Pages are rendered from that store. Without Redis configured (local preview), an
// in-memory store stands in so the pages can still be checked.
import { createHash } from "node:crypto";

const SITE = "https://thecleanfeed.app";
const KEEP_SECONDS = 400 * 24 * 60 * 60;
const memory = new Map(); // local preview only: date -> Map(id -> story)

let redisPromise = null;
export function getRedis() {
  // The project's Upstash keys may use either naming (Vercel KV integration: KV_REST_API_*).
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return Promise.resolve(null);
  if (!redisPromise) redisPromise = import("@upstash/redis").then(({ Redis }) => Redis.fromEnv()).catch(() => null);
  return redisPromise;
}

export function etDate(d) {
  const dt = new Date(d);
  if (isNaN(dt)) return null;
  return dt.toLocaleDateString("en-CA", { timeZone: "America/New_York" }); // YYYY-MM-DD
}

const isGoogleLink = (u = "") => /^https?:\/\/news\.google\.com\//.test(u);
const headlineKey = (s, t) => `${s}|${String(t || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60)}`;
const storyId = (a) => createHash("sha1").update(headlineKey(a.source, a.title)).digest("hex").slice(0, 12);
const compact = (a) => ({
  t: a.title, s: a.source, u: a.link, c: a.category || "world", p: a.pubDate,
  n: a.sourceLinks?.length > 1 ? a.sourceLinks.length : undefined,
});

// Save today's and yesterday's stories from a fresh feed build.
export async function archiveStories(articles) {
  const today = etDate(Date.now());
  const yesterday = etDate(Date.now() - 24 * 60 * 60 * 1000);
  const byDay = {};
  for (const a of articles) {
    if (!a.title || !a.link || a.type === "financial-data") continue;
    const day = etDate(a.pubDate);
    if (day !== today && day !== yesterday) continue;
    (byDay[day] ||= {})[storyId(a)] = JSON.stringify(compact(a));
  }
  const redis = await getRedis();
  for (const [day, fields] of Object.entries(byDay)) {
    if (redis) {
      // Never let a Google News link overwrite a real publisher link saved earlier.
      const googleIds = Object.keys(fields).filter((id) => isGoogleLink(JSON.parse(fields[id]).u));
      if (googleIds.length) {
        const got = (await redis.hmget(`day:${day}`, ...googleIds)) || {};
        googleIds.forEach((id, i) => {
          const prev = Array.isArray(got) ? got[i] : got[id];
          const saved = typeof prev === "string" ? JSON.parse(prev) : prev;
          if (saved?.u && !isGoogleLink(saved.u)) delete fields[id];
        });
      }
      // One round trip to save, then record the day's story count so the index and
      // sitemap can read every count in a single call.
      const p = redis.pipeline();
      p.hset(`day:${day}`, fields);
      p.expire(`day:${day}`, KEEP_SECONDS);
      p.zadd("days", { score: Date.parse(`${day}T12:00:00Z`), member: day });
      p.hlen(`day:${day}`);
      const results = await p.exec();
      await redis.hset("daycounts", { [day]: results[3] || 0 });
    } else {
      const m = memory.get(day) || new Map();
      for (const [id, v] of Object.entries(fields)) m.set(id, v);
      memory.set(day, m);
    }
  }
}

// Raw counts for one day, before duplicates are merged (used by the weekly check).
export async function dayStats(day) {
  const redis = await getRedis();
  const values = redis ? Object.values((await redis.hgetall(`day:${day}`)) || {}) : [...(memory.get(day)?.values() || [])];
  const rows = values.map((v) => (typeof v === "string" ? JSON.parse(v) : v)).filter((r) => r && r.t);
  const keys = new Set(rows.map((r) => headlineKey(r.s, r.t)));
  return { saved: rows.length, stories: keys.size, repeats: rows.length - keys.size, googleLinks: rows.filter((r) => isGoogleLink(r.u)).length };
}

export async function getDay(day) {
  const redis = await getRedis();
  let values = [];
  if (redis) {
    const h = (await redis.hgetall(`day:${day}`)) || {};
    values = Object.values(h);
  } else {
    values = [...(memory.get(day)?.values() || [])];
  }
  // One entry per outlet and headline, preferring the real publisher link (older saves were
  // keyed by link, so the same story can be stored twice).
  const best = new Map();
  for (const s of values.map((v) => (typeof v === "string" ? JSON.parse(v) : v))) {
    if (!s || !s.t || !s.u) continue;
    const k = headlineKey(s.s, s.t);
    const prev = best.get(k);
    if (!prev || (isGoogleLink(prev.u) && !isGoogleLink(s.u))) best.set(k, s);
  }
  return [...best.values()].sort((a, b) => new Date(a.p) - new Date(b.p));
}

async function listDays(limit = 90) {
  const redis = await getRedis();
  if (redis) {
    // Two calls in total, however many days are listed.
    const days = (await redis.zrange("days", 0, limit - 1, { rev: true })) || [];
    if (!days.length) return [];
    const got = (await redis.hmget("daycounts", ...days)) || {};
    const countOf = (d, i) => Number(Array.isArray(got) ? got[i] : got[d]) || 0;
    return days.map((d, i) => ({ day: d, count: countOf(d, i) })).filter((x) => x.count > 0);
  }
  return [...memory.entries()].map(([day, m]) => ({ day, count: m.size })).sort((a, b) => b.day.localeCompare(a.day));
}

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const longDate = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const shiftDay = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const hourOf = (p) => new Date(p).toLocaleTimeString("en-US", { hour: "numeric", timeZone: "America/New_York" }).replace(" AM", " am").replace(" PM", " pm");
const timeOf = (p) => new Date(p).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/New_York" }).replace(" AM", " am").replace(" PM", " pm");
const TOPIC = { world: "World", us: "U.S.", financial: "Financial", tech: "Tech", sports: "Sports", entertainment: "Entertainment", science: "Science", health: "Health" };

function page({ title, description, canonical, body, noindex = false }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
${noindex ? '<meta name="robots" content="noindex">' : ""}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Clean Feed">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${SITE}/og-image-2.png">
<meta name="theme-color" content="#F1F2EE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0F161D" media="(prefers-color-scheme: dark)">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap">
<style>
  :root { --bg: #F1F2EE; --surface: #FAFAF7; --border: #D8DCD5; --text: #26313B; --strong: #17222D; --muted: #56616B; --faint: #7A848D; --accent: #1E6F66; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0F161D; --surface: #16202A; --border: #26323D; --text: #D9DED9; --strong: #F2F3EE; --muted: #A2ACB4; --faint: #7D8892; --accent: #72C2B4; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 13.5px/1.5 'JetBrains Mono', ui-monospace, Menlo, monospace; }
  a { color: inherit; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 28px 18px 64px; }
  .brand { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; text-decoration: none; color: var(--strong); }
  .brand b { font: 600 26px/1 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 72, "wght" 600; }
  .brand span { color: var(--faint); font-size: 12px; }
  h1 { font: 500 34px/1.15 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 36, "wght" 500; color: var(--strong); margin: 36px 0 6px; letter-spacing: -0.01em; }
  .sub { color: var(--muted); margin: 0 0 18px; }
  .daynav { display: flex; justify-content: space-between; gap: 10px; padding: 12px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
  .daynav a { text-decoration: none; color: var(--accent); font-weight: 600; min-height: 32px; display: inline-flex; align-items: center; }
  .hour { display: grid; grid-template-columns: 84px minmax(0, 1fr); gap: 0 18px; border-bottom: 1px solid var(--border); }
  .hour h2 { margin: 0; padding: 16px 0; font: 300 30px/1 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 72, "wght" 300; color: var(--strong); }
  .hour h2 small { font-size: 14px; font-style: italic; margin-left: 2px; }
  .hour ol { list-style: none; margin: 0; padding: 0; }
  .hour li { padding: 14px 0; border-top: 1px solid var(--border); }
  .hour li:first-child { border-top: 0; }
  .meta { color: var(--faint); font-size: 12px; display: flex; gap: 10px; flex-wrap: wrap; }
  .meta .src { color: var(--strong); font-weight: 600; }
  .meta .multi { color: var(--accent); font-weight: 600; }
  .hl { display: block; margin-top: 3px; font: 400 19px/1.3 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 18, "wght" 400; color: var(--strong); text-decoration: none; }
  .hl:hover { text-decoration: underline; text-underline-offset: 3px; }
  .days { list-style: none; padding: 0; margin: 18px 0 0; border-top: 1px solid var(--border); }
  .days li { border-bottom: 1px solid var(--border); }
  .days a { display: flex; justify-content: space-between; gap: 12px; padding: 13px 0; text-decoration: none; }
  .days a span:first-child { font: 400 18px 'Newsreader', Georgia, serif; color: var(--strong); }
  .days a span:last-child { color: var(--faint); }
  .cta { margin-top: 40px; padding: 18px 20px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
  .cta a { color: var(--accent); font-weight: 600; text-decoration: none; }
  @media (max-width: 560px) { .hour { grid-template-columns: minmax(0, 1fr); } .hour h2 { padding: 18px 0 4px; font-size: 26px; } h1 { font-size: 28px; } }
</style>
</head>
<body>
<div class="wrap">
  <a class="brand" href="/"><b>Clean Feed</b><span>News with nothing else.</span></a>
  ${body}
  <p class="cta">Clean Feed shows every story from Reuters, AP, BBC, NPR and more, in the order it happened. No ads, no algorithm, no account. <a href="/">Open the live feed</a></p>
</div>
</body>
</html>`;
}

function send(res, html, maxAge, type = "text/html; charset=utf-8") {
  res.setHeader("Content-Type", type);
  res.setHeader("Cache-Control", `s-maxage=${maxAge}, stale-while-revalidate=${maxAge}`);
  res.send ? res.send(html) : res.end(html);
}

export async function renderArchive(req, res) {
  const q = String(req.query.day || "");
  const today = etDate(Date.now());

  if (req.query.sitemap) {
    const days = await listDays(400);
    const urls = [`${SITE}/day`, ...days.map((d) => `${SITE}/day/${d.day}`)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`;
    return send(res, xml, 3600, "application/xml; charset=utf-8");
  }

  if (!q || q === "index") {
    const days = await listDays(90);
    const body = `
  <h1>The archive</h1>
  <p class="sub">Every day's headlines, in the order they happened.</p>
  ${days.length ? `<ul class="days">${days.map((d) => `<li><a href="/day/${d.day}"><span>${esc(longDate(d.day))}</span><span>${d.count} stories</span></a></li>`).join("")}</ul>` : `<p class="sub">The archive starts today. Check back tomorrow.</p>`}`;
    return send(res, page({ title: "Archive | Clean Feed", description: "Every day's headlines from Reuters, AP, BBC, NPR and more, in the order they happened.", canonical: `${SITE}/day`, body }), 3600);
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(q) || isNaN(Date.parse(q))) {
    res.writeHead(302, { Location: "/day" });
    return res.end();
  }

  const stories = await getDay(q);
  // That morning's edition opens the day, when there is one.
  let edition = false;
  try { const r = await getRedis(); edition = r ? Boolean(await r.exists(`edition:${q}`)) : false; } catch {}
  const outlets = [...new Set(stories.map((s) => s.s))];
  const named = outlets.slice(0, 4).join(", ") + (outlets.length > 4 ? " and more" : "");
  const hours = [];
  for (const s of stories) {
    const h = hourOf(s.p);
    if (!hours.length || hours[hours.length - 1].h !== h) hours.push({ h, items: [] });
    hours[hours.length - 1].items.push(s);
  }
  const prev = shiftDay(q, -1), next = shiftDay(q, 1);
  const body = `
  <h1>What happened on ${esc(longDate(q))}</h1>
  <p class="sub">${stories.length ? `${stories.length} stories from ${outlets.length} outlets, in the order they happened. Times are Eastern.` : "Nothing was saved for this day."}</p>
  ${edition ? `<p class="sub"><a href="/edition/${q}">The morning edition for this day</a>: the biggest stories and the top story on each beat, as of 7 am.</p>` : ""}
  <nav class="daynav" aria-label="Other days"><a href="/day/${prev}">Previous day</a><a href="/day">All days</a>${next <= today ? `<a href="/day/${next}">Next day</a>` : `<a href="/">Live feed</a>`}</nav>
  ${hours.map((g) => {
    const [num, suffix] = g.h.split(" ");
    return `<section class="hour" aria-label="${esc(g.h)}"><h2>${esc(num)}<small>${esc(suffix || "")}</small></h2><ol>${g.items.map((s) => `
      <li><div class="meta"><span class="src">${esc(s.s)}</span><span>${esc(TOPIC[s.c] || "World")}</span><span>${esc(timeOf(s.p))}</span>${s.n ? `<span class="multi">Reported by ${s.n} outlets</span>` : ""}</div>
      <a class="hl" href="${esc(s.u)}" rel="noopener">${esc(s.t)}</a></li>`).join("")}</ol></section>`;
  }).join("")}`;

  const description = stories.length
    ? `${stories.length} headlines from ${named} on ${longDate(q)}, in the order they happened. No ads, no algorithm.`
    : `Headlines for ${longDate(q)} on Clean Feed.`;
  return send(res, page({ title: `What happened on ${longDate(q)} | Clean Feed`, description, canonical: `${SITE}/day/${q}`, body, noindex: !stories.length }), q === today ? 600 : 86400);
}
