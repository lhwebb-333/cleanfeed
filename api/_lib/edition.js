// Daily digest: the morning email, laid out like the site.
// Masthead, markets, Today's biggest stories (2px verdigris rules), yesterday's biggest story
// in each topic (one line each), then the Today discoveries (Worth your time, From Wikipedia, Wander).
// It reads the site's own feed, so the recaps, outlet headlines and topics match what
// readers see on thecleanfeed.app.
// No tracking pixels. No click tracking. No engagement metrics.

import { CATEGORIES } from "./shared.js";
import { getDay, getRedis } from "./archive.js";
import WANDER_SITES from "./wander-sites.js";
import { SOURCE_COLOR_MAP } from "../../src/utils/sources.js";

const SITE = "https://thecleanfeed.app";
const TZ = "America/New_York";

// In-memory cache: survives across warm Vercel invocations
const cache = { data: null, ts: 0 };
const CACHE_TTL = 10 * 60 * 1000;

// Site tokens (src/styles/theme.js), light and dark.
const C = {
  bg: "#F1F2EE", surface: "#FAFAF7", border: "#D8DCD5", borderSubtle: "#E4E7E1",
  text: "#26313B", strong: "#17222D", muted: "#56616B", faint: "#7A848D",
  accent: "#1E6F66", up: "#2E7D4F", down: "#B2433B",
};
const D = {
  bg: "#0F161D", surface: "#16202A", border: "#26323D", borderSubtle: "#1D2832",
  text: "#D9DED9", strong: "#F2F3EE", muted: "#A2ACB4", faint: "#7D8892",
  accent: "#72C2B4", up: "#6CC08B", down: "#E8817A",
};
const SERIF = "'Newsreader', Georgia, 'Times New Roman', serif";
const MONO = "'JetBrains Mono', 'SF Mono', ui-monospace, Menlo, Consolas, monospace";
const FONT_LINK = "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap";

const CAT_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

function esc(str) {
  return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function trim(text, max) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[,;:.\s]+$/, "")}&hellip;`;
}

const color = (source) => SOURCE_COLOR_MAP[source] || "#6B7F8C";
const outletCount = (a) => a.n || new Set((a.sourceLinks || []).map((sl) => sl.source)).size;

function clock(dateStr) {
  return new Date(dateStr).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ })
    .replace(" AM", " am").replace(" PM", " pm");
}
function etDate(ms) {
  return new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
}
// Signed link to the story's share page, which lays out how each outlet headlined it.
function compareUrl(a) {
  if (!a.shareKey) return null;
  const others = (a.sourceLinks || []).filter((sl) => sl.source !== a.source);
  const payload = {
    t: a.title, s: a.source, u: a.link, p: a.pubDate,
    r: (a.description || "").slice(0, 240),
    o: others.map((o) => [o.source, o.title || "", o.link]),
  };
  return `${SITE}/s?d=${Buffer.from(JSON.stringify(payload)).toString("base64url")}&k=${a.shareKey}`;
}

async function getJson(path) {
  try {
    const res = await fetch(`${SITE}${path}`, { headers: { "user-agent": "cleanfeed-digest" } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// ---------- Pieces ----------

const rule = (w, cls, c) => `<div class="${cls}" style="height:${w}px;line-height:${w}px;font-size:0;background:${c};">&nbsp;</div>`;

function card(a, { dekMax, first }) {
  const n = outletCount(a);
  const cat = CAT_LABEL[a.category] || "";
  const dek = a.description ? trim(a.description, dekMax) : "";
  const cmp = a.compare || null;
  const dots = n >= 2
    ? (a.outlets || []).slice(0, 6).map((s, i) =>
      `<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${color(s)};${i ? "margin-left:-2px;" : ""}border:2px solid ${C.bg};vertical-align:middle;" class="cf-dot"></span>`).join("")
    : "";
  return `
  <tr><td class="${first ? "" : "cf-line-subtle"}" style="padding:20px 0 22px;${first ? "" : `border-top:1px solid ${C.borderSubtle};`}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family:${MONO};font-size:11px;font-weight:500;"><tr>
      <td style="color:${color(a.source)};font-weight:600;white-space:nowrap;">
        <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${color(a.source)};margin-right:6px;vertical-align:middle;"></span>${esc(a.source)}${cat ? `<span class="cf-faint" style="color:${C.faint};font-weight:500;margin-left:12px;">${esc(cat)}</span>` : ""}
      </td>
      <td class="cf-faint" align="right" style="color:${C.faint};white-space:nowrap;">${clock(a.pubDate)}</td>
    </tr></table>
    <a href="${esc(a.link)}" class="cf-strong" style="display:block;margin-top:9px;font-family:${SERIF};font-size:19px;font-weight:500;font-variation-settings:'opsz' 36,'wght' 500;line-height:1.24;letter-spacing:-0.014em;color:${C.strong};text-decoration:none;">${esc(a.title)}</a>
    ${dek ? `<p class="cf-muted" style="margin:9px 0 0;font-family:${SERIF};font-size:14px;font-variation-settings:'opsz' 16,'wght' 400;line-height:1.55;color:${C.muted};">${dek}</p>` : ""}
    ${n >= 2 ? `<p style="margin:12px 0 0;font-family:${MONO};font-size:11px;font-weight:500;">
      ${dots}<span class="cf-accent" style="color:${C.accent};font-weight:600;margin-left:8px;vertical-align:middle;">${n} outlets</span>${cmp ? `<a href="${esc(cmp)}" class="cf-muted" style="color:${C.muted};margin-left:12px;vertical-align:middle;text-decoration:underline;text-underline-offset:3px;">Compare headlines</a>` : ""}
    </p>` : ""}
  </td></tr>`;
}

function sectionHead(title, sub) {
  return `
  <tr><td style="padding:20px 0 4px;">
    <h2 class="cf-strong" style="margin:0;font-family:${SERIF};font-size:19px;font-weight:500;font-variation-settings:'opsz' 24,'wght' 500;line-height:1.15;letter-spacing:-0.01em;color:${C.strong};">${esc(title)}</h2>
    ${sub ? `<p class="cf-faint" style="margin:7px 0 0;font-family:${MONO};font-size:11px;line-height:1.5;color:${C.faint};">${sub}</p>` : ""}
  </td></tr>`;
}

function discoverItem(label, title, text, link) {
  return `
  <tr><td style="padding:0 0 10px;">
    <a href="${esc(link)}" class="cf-surface" style="display:block;padding:13px 15px;border:1px solid ${C.border};border-radius:10px;background:${C.surface};text-decoration:none;">
      <span class="cf-accent" style="display:block;font-family:${MONO};font-size:11px;font-weight:600;color:${C.accent};">${esc(label)}</span>
      <span class="cf-strong" style="display:block;margin-top:5px;font-family:${SERIF};font-size:16px;font-weight:500;font-variation-settings:'opsz' 18,'wght' 500;line-height:1.3;color:${C.strong};">${esc(title)}</span>
      ${text ? `<span class="cf-muted" style="display:block;margin-top:5px;font-family:${SERIF};font-size:13px;line-height:1.45;color:${C.muted};">${trim(text, 170)}</span>` : ""}
    </a>
  </td></tr>`;
}

function marketsRow(m) {
  if (!m?.ok || !m.indices?.length) return "";
  const items = m.indices.slice(0, 6).map((idx) => {
    const up = idx.direction === "up", down = idx.direction === "down";
    const c = up ? C.up : down ? C.down : C.faint;
    const cls = up ? "cf-up" : down ? "cf-down" : "cf-faint";
    const price = idx.price >= 1000 ? idx.price.toLocaleString("en-US", { maximumFractionDigits: 0 }) : idx.price.toFixed(2);
    return `<span style="display:inline-block;margin:0 16px 4px 0;white-space:nowrap;"><span class="cf-faint" style="color:${C.faint};">${esc(idx.short)}</span> <span class="cf-strong" style="color:${C.strong};font-weight:600;">${price}</span> <span class="${cls}" style="color:${c};">${up ? "&#9650;" : down ? "&#9660;" : ""}${Math.abs(idx.changePct || 0).toFixed(1)}%</span></span>`;
  }).join("");
  const state = { REGULAR: "Market open", PRE: "Pre-market", POST: "After hours" }[m.marketState] || "Market closed";
  return `
  <tr><td class="cf-line" style="padding:12px 0 8px;border-top:1px solid ${C.border};font-family:${MONO};font-size:11px;line-height:1.7;">
    ${items}<span class="cf-faint" style="display:inline-block;color:${C.faint};">${state}</span>
  </td></tr>`;
}

// Same rule as the site's pinned section: the stories the most outlets covered in 24 hours.
// Always 5, the same rule as the site: most outlets in the last 24 hours (newest breaks
// ties), then 48 hours, then the newest stories with a summary.
function pickTop(articles, now) {
  const within = (a, hours) => now - new Date(a.pubDate).getTime() < hours * 3600e3;
  const newest = (a, b) => new Date(b.pubDate) - new Date(a.pubDate);
  const byCoverage = (a, b) => outletCount(b) - outletCount(a) || newest(a, b);
  const pool = articles.filter((a) => a.type !== "financial-data" && within(a, 48));
  const picks = [];
  const fill = (list) => { for (const a of list) if (picks.length < 5 && !picks.includes(a)) picks.push(a); };
  fill(pool.filter((a) => within(a, 24) && outletCount(a) >= 2).sort(byCoverage));
  fill(pool.filter((a) => outletCount(a) >= 2).sort(byCoverage));
  fill(pool.filter((a) => within(a, 24) && a.description).sort(newest));
  return picks;
}

// Headline words that carry the story (for telling two headlines about the same event apart).
const STOP = new Set("the a an and or but in on at to for of is are was were has have had not its it with from by as this that says said say new after over into about than what how why who will would could more amid live updates watch".split(" "));
const keyWords = (title) => new Set(String(title).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/)
  .map((w) => w.replace(/'s$|s$/, "")).filter((w) => w.length > 2 && !STOP.has(w)));
function sameStory(a, b) {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  return shared >= 3 || (shared >= 2 && shared / Math.min(a.size, b.size) >= 0.5);
}

// Yesterday's biggest story in each topic (U.S., World, Sports, Tech...), skipping anything
// already in Today's biggest stories. "Biggest" = most outlets, then how many other headlines
// that day were about the same thing.
function pickByTopic(day, top) {
  const topWords = top.map((a) => keyWords(a.title));
  const used = [...topWords];
  const words = new Map(day.map((a) => [a, keyWords(a.title)]));
  const echo = (a) => day.reduce((n, b) => n + (b !== a && sameStory(words.get(a), words.get(b)) ? 1 : 0), 0);
  const picks = [];
  for (const { key, label } of CATEGORIES) {
    const best = day
      .filter((a) => a.category === key && !used.some((u) => sameStory(u, words.get(a))))
      .map((a) => ({ a, score: outletCount(a) * 10 + echo(a) }))
      .sort((x, y) => y.score - x.score || new Date(y.a.pubDate) - new Date(x.a.pubDate))[0];
    if (!best) continue;
    used.push(words.get(best.a));
    picks.push({ label, a: best.a });
  }
  return picks;
}

// Yesterday's stories: the archive has the whole day; the live feed adds outlet links where it overlaps.
async function yesterdayStories(articles, yesterday) {
  let saved = [];
  try { saved = await getDay(yesterday); } catch {}
  const byLink = new Map();
  for (const s of saved) {
    byLink.set(s.u, { title: s.t, source: s.s, link: s.u, category: s.c, pubDate: s.p, n: s.n || 1 });
  }
  for (const a of articles) if (etDate(new Date(a.pubDate).getTime()) === yesterday) byLink.set(a.link, a);
  return [...byLink.values()].filter((a) => a.title && a.link && a.type !== "financial-data");
}

function topicRow(label, a, first) {
  const n = outletCount(a);
  return `
  <tr><td class="${first ? "" : "cf-line-subtle"}" style="padding:13px 0 14px;${first ? "" : `border-top:1px solid ${C.borderSubtle};`}">
    <div style="font-family:${MONO};font-size:11px;font-weight:500;">
      <span class="cf-accent" style="color:${C.accent};font-weight:600;">${esc(label)}</span>
      <span style="color:${color(a.source)};font-weight:600;margin-left:12px;">${esc(a.source)}</span>${n >= 2 ? `<span class="cf-faint" style="color:${C.faint};margin-left:12px;">${n} outlets</span>` : ""}
    </div>
    <a href="${esc(a.link)}" class="cf-strong" style="display:block;margin-top:6px;font-family:${SERIF};font-size:16px;font-weight:500;font-variation-settings:'opsz' 24,'wght' 500;line-height:1.3;letter-spacing:-0.01em;color:${C.strong};text-decoration:none;">${esc(a.title)}</a>
  </td></tr>`;
}

// One Wander stop a day, the same for every reader. Skips sites that need a mouse or keyboard.
function wanderStop(day, down) {
  const list = WANDER_SITES.filter((s) => !s.desktop && !down.has(s.url));
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}

const DARK_CSS = `
:root { color-scheme: light dark; supported-color-schemes: light dark; }
@media (prefers-color-scheme: dark) {
  .cf-bg { background: ${D.bg} !important; }
  .cf-surface { background: ${D.surface} !important; border-color: ${D.border} !important; }
  .cf-strong { color: ${D.strong} !important; }
  .cf-text { color: ${D.text} !important; }
  .cf-muted { color: ${D.muted} !important; }
  .cf-faint { color: ${D.faint} !important; }
  .cf-accent { color: ${D.accent} !important; }
  .cf-up { color: ${D.up} !important; }
  .cf-down { color: ${D.down} !important; }
  .cf-line { border-color: ${D.border} !important; }
  .cf-line-subtle { border-color: ${D.borderSubtle} !important; }
  .cf-rule { background: ${D.accent} !important; }
  .cf-dot { border-color: ${D.bg} !important; }
}`;

// The morning edition's content, as plain data: the email and the web page both render it.
// `at` (ms) rebuilds it as it would have looked at that moment, for previews.
const slim = (a) => ({
  title: a.title, source: a.source, category: a.category, pubDate: a.pubDate, link: a.link,
  description: a.description || "", n: outletCount(a), compare: outletCount(a) >= 2 ? compareUrl(a) : null,
  outlets: [...new Set((a.sourceLinks || []).map((sl) => sl.source))],
});

export async function assembleEdition({ at } = {}) {
  const [feed, markets, today] = await Promise.all([getJson("/api/feed?limit=1000"), getJson("/api/markets"), getJson("/api/today")]);
  const articles = (feed?.articles || []).filter((a) => a.title && a.link && a.pubDate && new Date(a.pubDate).getTime() <= (at || Infinity));
  if (!articles.length) throw new Error("feed unavailable");

  const now = at || Date.now();
  const day = etDate(now);
  const yesterday = etDate(now - 86400e3);
  const top = pickTop(articles, now);
  const byTopic = pickByTopic(await yesterdayStories(articles, yesterday), top);
  const stop = wanderStop(day, new Set(today?.wander?.down || []));
  return {
    day,
    builtAt: new Date(now).toISOString(),
    dateLabel: new Date(now).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: TZ }),
    yesterday,
    yesterdayLabel: new Date(now - 86400e3).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: TZ }),
    storyCount: articles.length,
    outletCount: new Set(articles.map((a) => a.source)).size,
    markets: markets?.ok ? { indices: (markets.indices || []).slice(0, 6), marketState: markets.marketState } : null,
    top: top.map(slim),
    beats: byTopic.map((t) => ({ label: t.label, ...slim(t.a) })),
    worth: today?.worth?.link ? today.worth : null,
    featured: today?.featured?.link ? today.featured : null,
    wander: stop ? { name: stop.name, about: stop.about, url: stop.url } : null,
  };
}

// The email (inline styles and tables, so it holds up in mail apps).
export function renderEmail(d) {
  const top = d.top, byTopic = d.beats.map((b) => ({ label: b.label, a: b }));
  const dateStr = d.dateLabel, yesterday = d.yesterday, yesterdayLabel = d.yesterdayLabel;
  const markets = d.markets ? { ok: true, ...d.markets } : null;
  const today = { worth: d.worth, featured: d.featured };
  const stop = d.wander;
  let rows = "";
  // Masthead
  rows += `
  <tr><td style="padding:0 0 20px;">
    <div class="cf-strong" style="font-family:${SERIF};font-size:32px;font-weight:600;font-variation-settings:'opsz' 72,'wght' 600;line-height:0.95;letter-spacing:-0.028em;color:${C.strong};">Clean Feed</div>
    <div class="cf-muted" style="margin-top:9px;font-family:${SERIF};font-size:14px;font-style:italic;font-variation-settings:'opsz' 18,'wght' 400;color:${C.muted};">Your morning briefing. News with nothing else.</div>
    <div class="cf-faint" style="margin-top:12px;font-family:${MONO};font-size:11px;color:${C.faint};">${esc(dateStr)}</div>
  </td></tr>`;

  rows += marketsRow(markets);

  // Today's biggest stories, between two accent rules
  if (top.length) {
    rows += `<tr><td style="padding-top:18px;">${rule(2, "cf-rule", C.accent)}</td></tr>`;
    rows += sectionHead("Today's biggest stories", `The ${top.length} stories the most outlets covered in the last 24 hours.`);
    rows += `<tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${top.map((a, i) => card(a, { dekMax: 200, first: i === 0 })).join("")}</table></td></tr>`;
    rows += `<tr><td>${rule(2, "cf-rule", C.accent)}</td></tr>`;
  }

  // Yesterday's biggest story in each topic, one line each
  if (byTopic.length) {
    rows += sectionHead("Across the beats", "The top stories, by topic");
    rows += `<tr><td style="padding-top:8px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${byTopic.map((t, i) => topicRow(t.label, t.a, i === 0)).join("")}</table></td></tr>`;
  }

  // Today: something different
  const disc = [];
  if (today?.worth?.link) disc.push(discoverItem(`Worth your time${today.worth.source ? `, from ${today.worth.source}` : ""}`, today.worth.title, today.worth.description, today.worth.link));
  if (today?.featured?.link) disc.push(discoverItem("From Wikipedia", today.featured.title, today.featured.extract, today.featured.link));
  if (stop) disc.push(discoverItem("Wander", stop.name, stop.about, stop.url));
  if (disc.length) {
    rows += `<tr><td class="cf-line" style="padding-top:8px;border-top:1px solid ${C.border};"></td></tr>`;
    rows += sectionHead("Something different", "One long read, Wikipedia's article of the day, and a corner of the web worth a look.");
    rows += `<tr><td style="padding-top:14px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${disc.join("")}</table></td></tr>`;
  }

  // Footer
  const link = (href, text) => `<a href="${href}" class="cf-accent" style="color:${C.accent};text-decoration:underline;text-underline-offset:3px;">${text}</a>`;
  rows += `
  <tr><td class="cf-line" style="padding:22px 0 0;border-top:1px solid ${C.border};">
    <p class="cf-text" style="margin:0 0 10px;font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.text};">
      Scores, weather and markets update live on ${link(SITE, "thecleanfeed.app")}. Every story from yesterday, in the order it happened: ${link(`${SITE}/day/${yesterday}`, esc(yesterdayLabel))}.
    </p>
    <p class="cf-text" style="margin:0 0 16px;font-family:${SERIF};font-size:15px;line-height:1.5;color:${C.text};">
      Know someone who's had enough of the noise? Forward this to them. They can get their own at ${link(`${SITE}/#digest`, "thecleanfeed.app")}.
    </p>
    <p class="cf-faint" style="margin:0;font-family:${MONO};font-size:11px;line-height:1.8;color:${C.faint};">
      ${d.storyCount} stories from ${d.outletCount} outlets &middot;
      <a href="${SITE}/edition/${d.day}" class="cf-muted" style="color:${C.muted};">Read on the web</a> &middot;
      <a href="${SITE}" class="cf-muted" style="color:${C.muted};">Full feed</a> &middot;
      <a href="${SITE}/api/reader" class="cf-muted" style="color:${C.muted};">Reader mode</a> &middot;
      <a href="%%UNSUB_URL%%" class="cf-muted" style="color:${C.muted};">Unsubscribe</a>
    </p>
    <p class="cf-faint" style="margin:14px 0 0;font-family:${SERIF};font-size:13px;font-style:italic;line-height:1.5;color:${C.faint};">
      This email has no tracking pixels and no click tracking.
    </p>
  </td></tr>`;

  const preheader = top[0] ? esc(top[0].title) : "Your morning briefing.";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>Clean Feed, ${esc(dateStr)}</title>
<link href="${FONT_LINK}" rel="stylesheet">
<style>${DARK_CSS}
a { color: inherit; }
</style>
</head>
<body class="cf-bg" style="margin:0;padding:0;background:${C.bg};color:${C.text};-webkit-text-size-adjust:100%;text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${preheader}</div>
<table role="presentation" class="cf-bg" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
  <tr><td align="center" style="padding:32px 20px 40px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
${rows}
    </table>
  </td></tr>
</table>
</body>
</html>`;

  return html;
}

// Kept for the preview scripts: the email as it would have looked at a moment.
export async function buildDigest({ at } = {}) {
  const d = await assembleEdition({ at });
  return { html: renderEmail(d), articleCount: d.storyCount };
}

// ---------- The saved edition: frozen each morning at 7 Eastern ----------
// The first request after 7 am (or the morning email) builds the day's edition and saves
// it, so the web page, the email and the RSS item all show the same thing, all day.
const editionMemory = new Map(); // local preview only
const KEEP = 400 * 86400;
const etHour = (ms) => Number(new Date(ms).toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: TZ })) % 24;
const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v || null);

async function loadEdition(redis, day) {
  return redis ? parse(await redis.get(`edition:${day}`)) : editionMemory.get(day) || null;
}

async function saveEdition(redis, d) {
  if (!redis) { editionMemory.set(d.day, d); return d; }
  await redis.set(`edition:${d.day}`, JSON.stringify(d), { nx: true, ex: KEEP });
  await redis.zadd("editions", { score: Date.parse(`${d.day}T12:00:00Z`), member: d.day });
  return (await loadEdition(redis, d.day)) || d;
}

async function editionDays(redis, limit = 400) {
  if (!redis) return [...editionMemory.keys()].sort().reverse().slice(0, limit);
  return (await redis.zrange("editions", 0, limit - 1, { rev: true })) || [];
}

// day = "YYYY-MM-DD", or null for the latest. create: build today's even before 7 am.
export async function getEdition(day = null, { create = false } = {}) {
  const redis = await getRedis();
  const now = Date.now();
  const today = etDate(now);
  // Frozen from 7 am Eastern (6 am for the morning email, which goes out at 7 or 8 depending
  // on daylight time). Anything earlier gets a fresh, unsaved copy.
  const hour = etHour(now);
  const due = hour >= 7 || (create && hour >= 6);
  if (!day) {
    const saved = await loadEdition(redis, today);
    if (saved) return saved;
    if (create && !due) return assembleEdition();
    if (due) return saveEdition(redis, await assembleEdition());
    const [latest] = await editionDays(redis, 1);
    return latest ? loadEdition(redis, latest) : saveEdition(redis, await assembleEdition());
  }
  const saved = await loadEdition(redis, day);
  if (saved) return saved;
  if (day === today && due) return saveEdition(redis, await assembleEdition());
  return null;
}

// ---------- The web page ----------
const PAGE_CSS = `
:root { --bg:#F1F2EE; --surface:#FAFAF7; --border:#D8DCD5; --subtle:#E4E7E1; --text:#26313B; --strong:#17222D; --muted:#56616B; --faint:#7A848D; --accent:#1E6F66; --up:#2E7D4F; --down:#B2433B;
  --serif:'Newsreader', Georgia, 'Times New Roman', serif; --mono:'JetBrains Mono', 'SF Mono', ui-monospace, Menlo, Consolas, monospace; color-scheme: light dark; }
@media (prefers-color-scheme: dark) { :root { --bg:#0F161D; --surface:#16202A; --border:#26323D; --subtle:#1D2832; --text:#D9DED9; --strong:#F2F3EE; --muted:#A2ACB4; --faint:#7D8892; --accent:#72C2B4; --up:#6CC08B; --down:#E8817A; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--serif); -webkit-text-size-adjust: 100%; }
a { color: inherit; }
.wrap { max-width: 680px; margin: 0 auto; padding: 36px 20px 56px; }
.mono { font-family: var(--mono); font-size: 11px; }
.brand { font-size: 34px; font-weight: 600; font-variation-settings: "opsz" 72, "wght" 600; letter-spacing: -0.028em; line-height: 0.95; color: var(--strong); text-decoration: none; }
.kicker { margin: 10px 0 0; font-style: italic; color: var(--muted); font-size: 15px; }
.date { margin: 12px 0 0; color: var(--faint); }
.nav { display: flex; justify-content: space-between; gap: 12px; margin-top: 14px; color: var(--muted); }
.nav a { color: var(--accent); }
.markets { margin-top: 18px; padding: 12px 0 8px; border-top: 1px solid var(--border); line-height: 1.8; }
.markets span.i { display: inline-block; margin: 0 16px 2px 0; white-space: nowrap; }
.up { color: var(--up); } .down { color: var(--down); } .faint { color: var(--faint); } .muted { color: var(--muted); } .strong { color: var(--strong); font-weight: 600; }
.rule { height: 2px; background: var(--accent); margin-top: 18px; }
h2 { margin: 22px 0 4px; font-size: 20px; font-weight: 500; font-variation-settings: "opsz" 24, "wght" 500; color: var(--strong); letter-spacing: -0.01em; }
.sub { margin: 0; color: var(--faint); line-height: 1.5; }
.card { padding: 18px 0 20px; border-top: 1px solid var(--subtle); }
.card:first-of-type { border-top: 0; }
.meta { display: flex; justify-content: space-between; gap: 12px; font-weight: 500; }
.src { font-weight: 600; } .src i { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
.cat { color: var(--faint); margin-left: 12px; font-weight: 500; }
.headline { display: block; margin-top: 8px; font-size: 19.5px; font-weight: 500; font-variation-settings: "opsz" 36, "wght" 500; line-height: 1.24; letter-spacing: -0.014em; color: var(--strong); text-decoration: none; }
.headline:hover { text-decoration: underline; text-decoration-color: var(--accent); text-underline-offset: 4px; }
.dek { margin: 8px 0 0; font-size: 15px; line-height: 1.55; color: var(--muted); }
.cov { margin: 10px 0 0; }
.cov b { color: var(--accent); font-weight: 600; } .cov a { color: var(--muted); margin-left: 12px; text-underline-offset: 3px; }
.beat { padding: 12px 0 13px; border-top: 1px solid var(--subtle); }
.beat:first-of-type { border-top: 0; }
.beat .t { color: var(--accent); font-weight: 600; }
.beat a.h { display: block; margin-top: 5px; font-size: 16.5px; font-weight: 500; font-variation-settings: "opsz" 24, "wght" 500; line-height: 1.3; color: var(--strong); text-decoration: none; }
.disc { display: block; margin: 0 0 10px; padding: 13px 15px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface); text-decoration: none; }
.disc .l { color: var(--accent); font-weight: 600; } .disc .h { display: block; margin-top: 4px; font-size: 16px; font-weight: 500; color: var(--strong); }
.disc .x { display: block; margin-top: 4px; font-size: 13.5px; line-height: 1.45; color: var(--muted); }
.end { margin-top: 26px; padding-top: 22px; border-top: 2px solid var(--accent); }
.end p { margin: 0 0 10px; font-size: 15.5px; line-height: 1.5; }
.end .links { margin-top: 14px; line-height: 2; }
.end .links a { color: var(--accent); margin-right: 14px; }
.printonly { display: none; }
@media print {
  @page { margin: 10mm 13mm; }
  :root { --bg:#fff; --surface:#fff; --text:#111; --strong:#000; --muted:#333; --faint:#555; --accent:#1E6F66; --border:#bbb; --subtle:#ddd; }
  body { font-size: 10pt; }
  .wrap { max-width: none; padding: 0; }
  .noprint { display: none !important; }
  .printonly { display: block; }
  .brand { font-size: 22pt; } .kicker { font-size: 10pt; margin-top: 4pt; } .date { margin-top: 4pt; }
  .markets { margin-top: 6pt; padding: 4pt 0; } .rule { margin-top: 6pt; }
  h2 { font-size: 13pt; margin: 8pt 0 2pt; }
  .card { padding: 4pt 0; break-inside: avoid; } .headline { font-size: 11.5pt; margin-top: 1pt; }
  .dek { font-size: 9pt; margin-top: 1pt; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .cov { display: none; }
  .beats { columns: 2; column-gap: 18pt; }
  .beat { padding: 3pt 0; break-inside: avoid; border-top: 0; } .beat a.h { font-size: 10pt; margin-top: 1pt; }
  .end { margin-top: 6pt; padding-top: 4pt; } .end p { font-size: 9pt; margin: 0 0 3pt; }
  a { text-decoration: none; }
}`;

const color2 = (s) => SOURCE_COLOR_MAP[s] || "#6B7F8C";
const pclock = (iso) => new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: TZ }).replace(" AM", " am").replace(" PM", " pm");

function pageMarkets(m) {
  if (!m?.indices?.length) return "";
  const items = m.indices.map((idx) => {
    const up = idx.direction === "up", down = idx.direction === "down";
    const price = idx.price >= 1000 ? idx.price.toLocaleString("en-US", { maximumFractionDigits: 0 }) : idx.price.toFixed(2);
    return `<span class="i"><span class="faint">${esc(idx.short)}</span> <span class="strong">${price}</span> <span class="${up ? "up" : down ? "down" : "faint"}">${up ? "&#9650;" : down ? "&#9660;" : ""}${Math.abs(idx.changePct || 0).toFixed(1)}%</span></span>`;
  }).join("");
  const state = { REGULAR: "Market open", PRE: "Pre-market", POST: "After hours" }[m.marketState] || "Market closed";
  return `<div class="markets mono">${items}<span class="faint">${state} when this edition went out</span></div>`;
}

export function renderEditionPage(d, { prev = null, next = null } = {}) {
  const url = `${SITE}/edition/${d.day}`;
  const top = d.top.map((a) => `
    <article class="card">
      <div class="meta mono"><span><span class="src" style="color:${color2(a.source)}"><i style="background:${color2(a.source)}"></i>${esc(a.source)}</span>${CAT_LABEL[a.category] ? `<span class="cat">${esc(CAT_LABEL[a.category])}</span>` : ""}</span><span class="faint">${pclock(a.pubDate)}</span></div>
      <a class="headline" href="${esc(a.link)}">${esc(a.title)}</a>
      ${a.description ? `<p class="dek">${trim(a.description, 220)}</p>` : ""}
      ${a.n >= 2 ? `<p class="cov mono"><b>${a.n} outlets</b>${a.compare ? `<a href="${esc(a.compare)}">Compare headlines</a>` : ""}</p>` : ""}
    </article>`).join("");
  const beats = d.beats.map((b) => `
    <div class="beat"><div class="mono"><span class="t">${esc(b.label)}</span> <span class="src" style="color:${color2(b.source)};margin-left:10px">${esc(b.source)}</span>${b.n >= 2 ? `<span class="faint" style="margin-left:10px">${b.n} outlets</span>` : ""}</div>
      <a class="h" href="${esc(b.link)}">${esc(b.title)}</a></div>`).join("");
  const disc = [
    d.worth && `<a class="disc" href="${esc(d.worth.link)}"><span class="l mono">Worth your time${d.worth.source ? `, from ${esc(d.worth.source)}` : ""}</span><span class="h">${esc(d.worth.title)}</span>${d.worth.description ? `<span class="x">${trim(d.worth.description, 170)}</span>` : ""}</a>`,
    d.featured && `<a class="disc" href="${esc(d.featured.link)}"><span class="l mono">From Wikipedia</span><span class="h">${esc(d.featured.title)}</span>${d.featured.extract ? `<span class="x">${trim(d.featured.extract, 170)}</span>` : ""}</a>`,
    d.wander && `<a class="disc" href="${esc(d.wander.url)}"><span class="l mono">Wander</span><span class="h">${esc(d.wander.name)}</span><span class="x">${esc(d.wander.about)}</span></a>`,
  ].filter(Boolean).join("");
  const desc = d.top.length ? `${d.dateLabel}: ${d.top.slice(0, 3).map((a) => a.title).join(" / ")}` : `The Clean Feed morning edition for ${d.dateLabel}.`;
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Morning edition, ${esc(d.dateLabel)} | Clean Feed</title>
<meta name="description" content="${esc(desc.slice(0, 300))}">
<link rel="canonical" href="${url}">
<link rel="alternate" type="application/rss+xml" title="Clean Feed morning edition" href="${SITE}/edition/rss.xml">
<meta property="og:title" content="Clean Feed morning edition, ${esc(d.dateLabel)}">
<meta property="og:description" content="${esc(desc.slice(0, 300))}">
<meta property="og:image" content="${SITE}/og-image-3.png"><meta property="og:url" content="${url}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="${FONT_LINK}" rel="stylesheet">
<style>${PAGE_CSS}</style>
</head><body><div class="wrap">
  <a class="brand" href="${SITE}">Clean Feed</a>
  <p class="kicker">The morning edition. News with nothing else.</p>
  <p class="date mono">${esc(d.dateLabel)}, as of ${d.builtAt ? new Date(d.builtAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }).replace(" AM", " am").replace(" PM", " pm") : "7 am"} Eastern</p>
  <nav class="nav mono noprint">${prev ? `<a href="/edition/${prev}">Previous edition</a>` : "<span></span>"}<span><a href="#" onclick="window.print();return false">Print</a></span>${next ? `<a href="/edition/${next}">Next edition</a>` : "<span></span>"}</nav>
  ${pageMarkets(d.markets)}
  ${d.top.length ? `<div class="rule"></div><h2>Today's biggest stories</h2><p class="sub mono">The ${d.top.length} stories the most outlets covered in the 24 hours before this edition.</p>${top}<div class="rule" style="margin-top:0"></div>` : ""}
  ${d.beats.length ? `<h2>Across the beats</h2><p class="sub mono">The top stories, by topic</p><div class="beats" style="margin-top:8px">${beats}</div>` : ""}
  ${disc ? `<div class="noprint"><h2>Something different</h2><p class="sub mono">One long read, Wikipedia's article of the day, and a corner of the web worth a look.</p><div style="margin-top:14px">${disc}</div></div>` : ""}
  <div class="end">
    <p>That's the morning edition.</p>
    <p class="muted">Every story since, newest first, is on <a href="${SITE}">thecleanfeed.app</a>. Every story from ${esc(d.yesterdayLabel)}, in the order it happened: <a href="${SITE}/day/${d.yesterday}">the archive</a>.</p>
    <p class="printonly mono">Read it free every morning at thecleanfeed.app/edition. No ads, no algorithm, no account.</p>
    <div class="links mono noprint"><a href="${SITE}/#digest">Get it by email at 7 am</a><a href="${SITE}/edition/rss.xml">RSS</a><a href="${SITE}">Full feed</a></div>
  </div>
</div></body></html>`;
}

// ---------- RSS: one item per morning edition ----------
const xml = (s = "") => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function renderRss(editions) {
  const items = editions.map((d) => {
    const body = `<p><strong>Today's biggest stories</strong></p><ul>${d.top.map((a) => `<li><a href="${esc(a.link)}">${esc(a.title)}</a> (${esc(a.source)}${a.n >= 2 ? `, ${a.n} outlets` : ""})</li>`).join("")}</ul>`
      + (d.beats.length ? `<p><strong>Across the beats</strong></p><ul>${d.beats.map((b) => `<li>${esc(b.label)}: <a href="${esc(b.link)}">${esc(b.title)}</a> (${esc(b.source)})</li>`).join("")}</ul>` : "");
    return `<item><title>${xml(`Morning edition, ${d.dateLabel}`)}</title><link>${SITE}/edition/${d.day}</link><guid isPermaLink="true">${SITE}/edition/${d.day}</guid><pubDate>${new Date(`${d.day}T12:00:00Z`).toUTCString()}</pubDate><description>${xml(body)}</description></item>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Clean Feed morning edition</title><link>${SITE}/edition</link>
<atom:link href="${SITE}/edition/rss.xml" rel="self" type="application/rss+xml"/>
<description>The day's biggest stories and the top story on each beat, every morning at 7 Eastern. No ads, no algorithm.</description>
<language>en-us</language>${items}
</channel></rss>`;
}

// /edition (latest), /edition/2026-12-29, /edition/rss.xml (rewritten to /api/about?edition=...)
export async function renderEdition(req, res) {
  try {
    const q = String(req.query.edition || "latest");
    const redis = await getRedis();
    if (q === "rss") {
      const days = await editionDays(redis, 15);
      const list = (await Promise.all(days.map((d) => loadEdition(redis, d)))).filter(Boolean);
      res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, s-maxage=1800, stale-while-revalidate=3600");
      return res.end(renderRss(list));
    }
    const day = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : null;
    const d = await getEdition(day);
    if (!d) {
      res.writeHead(302, { Location: day ? `/day/${day}` : "/" });
      return res.end();
    }
    const days = await editionDays(redis);
    const i = days.indexOf(d.day);
    const html = renderEditionPage(d, { next: i > 0 ? days[i - 1] : null, prev: i >= 0 && i < days.length - 1 ? days[i + 1] : null });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", day && day !== etDate(Date.now()) ? "public, s-maxage=86400" : "public, s-maxage=600, stale-while-revalidate=1800");
    res.end(html);
  } catch (e) {
    console.error("[Edition]", e.message);
    res.writeHead(302, { Location: "/" });
    res.end();
  }
}
