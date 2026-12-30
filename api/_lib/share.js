// Story share links: thecleanfeed.app/s?d=<payload>&k=<signature>
//
// The feed signs each story (headline, outlet, link, and the other outlets' versions)
// when it serves it. The share page only renders a payload whose signature checks out,
// so nobody can mint a "Clean Feed" page with a made-up headline. No storage needed.
import { createHmac, timingSafeEqual } from "node:crypto";
import { getSourceColor } from "../../src/utils/sources.js";

const SITE = "https://thecleanfeed.app";
// Signing key. The built-in fallback is for local previews only: on Vercel, with no key
// configured, signing is switched off rather than done with a publicly known key.
const SECRET = process.env.SHARE_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
  || (process.env.VERCEL ? null : "cleanfeed-local-preview");

// The recap (first 240 characters) is signed too, so it can't be swapped either.
export const RECAP_MAX = 240;
function canonical(title, source, link, others, recap = "") {
  return [title, source, link, ...others.flatMap((o) => [o.source, o.title || "", o.link]), String(recap).slice(0, RECAP_MAX)].join("\n");
}

export function signStory(a) {
  if (!SECRET) return null;
  const others = (a.sourceLinks || []).filter((sl) => sl.source !== a.source);
  return createHmac("sha256", SECRET).update(canonical(a.title, a.source, a.link, others, a.description || "")).digest("base64url").slice(0, 22);
}

// Adds a short signature to every story in a feed response (about 22 bytes each).
export function signArticles(articles) {
  for (const a of articles) {
    const key = a.title && a.link ? signStory(a) : null;
    if (key) a.shareKey = key;
  }
}

function decode(d) {
  try {
    const p = JSON.parse(Buffer.from(String(d), "base64url").toString("utf8"));
    if (!p || typeof p.t !== "string" || typeof p.u !== "string") return null;
    return {
      title: p.t,
      source: String(p.s || ""),
      link: p.u,
      pubDate: p.p || null,
      recap: String(p.r || "").slice(0, RECAP_MAX),
      others: (Array.isArray(p.o) ? p.o : []).filter(Array.isArray).map(([source, title, link]) => ({ source: String(source || ""), title: String(title || ""), link: String(link || "") })),
    };
  } catch {
    return null;
  }
}

function verified(story, key) {
  if (!SECRET || !story || typeof key !== "string") return false;
  const expected = signStory({ title: story.title, source: story.source, link: story.link, description: story.recap, sourceLinks: [{ source: story.source }, ...story.others] });
  const a = Buffer.from(expected), b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b) && /^https:\/\//.test(story.link) && story.others.every((o) => /^https:\/\//.test(o.link));
}

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function when(pubDate) {
  const d = new Date(pubDate);
  if (isNaN(d)) return "";
  return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York", timeZoneName: "short" });
}

// Public, aggregate count of visits that arrived through a shared link. No cookies, no IDs.
async function countShareVisit(fromEmbed = false) {
  try {
    const { Redis } = await import("@upstash/redis");
    const redis = Redis.fromEnv();
    const day = new Date().toISOString().split("T")[0];
    await redis.incr(`shareviews:${day}`);
    await redis.expire(`shareviews:${day}`, 60 * 60 * 24 * 40);
    if (fromEmbed) {
      // Clicks that came from the embeddable strip on other sites (aggregate only).
      await redis.incr(`embedclicks:${day}`);
      await redis.expire(`embedclicks:${day}`, 60 * 60 * 24 * 40);
    }
  } catch {}
}

// ---- Per-story preview image (1200x630), drawn in Clean Feed's own type ----
// Fonts come from Google Fonts as TrueType, subset to just the characters drawn.
// axes like "wght@500" or "opsz,wght@72,600" (pins Newsreader's optical size the way the site does).
async function loadFont(family, axes, text) {
  const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:${axes}&text=${encodeURIComponent(text)}`)).text();
  const url = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
  if (!url) throw new Error(`No TrueType source for ${family} ${axes}`);
  return (await fetch(url)).arrayBuffer();
}

const el = (type, style, ...children) => ({ type, props: { style, children: children.length === 1 ? children[0] : children } });
// Outlet names are darkened for contrast, as on the site (.cf-source: 82% color, 18% black).
const labelColor = (hex) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.8).toString(16).padStart(2, "0")).join("");

export async function renderShareImage(req, res) {
  const story = decode(req.query.d);
  if (!verified(story, req.query.k)) {
    res.writeHead(302, { Location: "/og-image-3.png" });
    return res.end();
  }
  const { ImageResponse } = await import("@vercel/og");

  const title = story.title.length > 150 ? story.title.slice(0, 147).trimEnd() + "…" : story.title;
  // Recap under the headline, unless it only repeats the headline. Longer headlines leave less room.
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  let recap = story.recap && !norm(story.recap).startsWith(norm(story.title).slice(0, 40)) ? story.recap : "";
  const recapMax = title.length < 60 ? 190 : title.length < 95 ? 150 : 105;
  if (recap.length > recapMax) recap = recap.slice(0, recapMax).replace(/\s+\S*$/, "") + "…";
  const size = recap
    ? (title.length < 60 ? 60 : title.length < 95 ? 52 : title.length < 125 ? 46 : 42)
    : (title.length < 60 ? 70 : title.length < 95 ? 60 : title.length < 125 ? 52 : 46);
  const day = story.pubDate ? new Date(story.pubDate).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }) : "";
  const outlets = [story.source, ...story.others.map((o) => o.source)].filter(Boolean);
  const reported = outlets.length > 1
    ? `Reported by ${outlets.slice(0, 3).join(", ")}${outlets.length > 3 ? ` and ${outlets.length - 3} more` : ""}`
    : `From ${story.source}`;

  // Three or more outlets: the card shows how each one headlined it (one line each),
  // which is the part people actually want to show someone.
  const versions = [{ source: story.source, title: story.title }, ...story.others].filter((v) => v.title);
  const compareMode = versions.length >= 3;
  const oneLine = (t) => (t.length > 70 ? t.slice(0, 69).replace(/\s+\S*$/, "") + "…" : t);
  const rows = compareMode ? versions.slice(0, 4).map((v) => ({ source: v.source, title: oneLine(v.title) })) : [];
  const compareFoot = "How each outlet headlined it";

  const serifText = `${title}${recap}${rows.map((r) => r.title).join("")}`;
  const monoText = `${story.source}${day}${reported}thecleanfeed.app${outlets.length} outlets${compareFoot}${rows.map((r) => r.source).join("")}`;
  const [brand, tagline, serif400, serif500, mono400, mono600] = await Promise.all([
    loadFont("Newsreader", "opsz,wght@72,600", "Clean Feed"),
    loadFont("Newsreader", "ital,opsz,wght@1,18,400", "News with nothing else."),
    loadFont("Newsreader", "wght@400", serifText), loadFont("Newsreader", "wght@500", serifText),
    loadFont("JetBrains+Mono", "wght@400", monoText), loadFont("JetBrains+Mono", "wght@600", monoText),
  ]);

  // The site's pieces: masthead, the teal rule over the front page, outlet labels in their
  // colors, and the overlapping outlet dots next to "N outlets".
  const ink = "#17222D", muted = "#56616B", faint = "#7A848D", accent = "#1E6F66", bg = "#F1F2EE";
  const brandRow = el("div", { display: "flex", justifyContent: "space-between", alignItems: "baseline" },
    el("div", { display: "flex", fontFamily: "Brand", fontWeight: 600, fontSize: 44, letterSpacing: "-0.028em", color: ink }, "Clean Feed"),
    el("div", { display: "flex", fontFamily: "Tagline", fontStyle: "italic", fontSize: 25, color: muted }, "News with nothing else."));
  const rule = (marginTop) => el("div", { display: "flex", width: "100%", height: 3, background: accent, marginTop });
  const sourceLabel = (name, size) => {
    const color = getSourceColor(name), dot = Math.round(size * 0.42);
    return el("div", { display: "flex", alignItems: "center", fontSize: size, fontWeight: 600, color: labelColor(color) },
      el("div", { display: "flex", width: dot, height: dot, borderRadius: dot, background: color, marginRight: Math.round(size * 0.42) }), name);
  };
  const dateLabel = (size) => el("div", { display: "flex", marginLeft: 18, fontSize: size, color: faint }, day);
  const footer = (text) => el("div", { display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: "auto", fontSize: 22 },
    el("div", { display: "flex", color: accent, fontWeight: 600 }, text),
    el("div", { display: "flex", color: ink }, "thecleanfeed.app"));

  const compareTree = compareMode && el("div", { display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "54px 72px 52px", background: bg, fontFamily: "Mono", color: ink },
    brandRow,
    rule(28),
    el("div", { display: "flex", alignItems: "center", marginTop: 22, fontSize: 22 },
      el("div", { display: "flex", marginRight: 12 }, ...outlets.slice(0, 5).map((src, i) =>
        el("div", { display: "flex", width: 20, height: 20, borderRadius: 20, background: getSourceColor(src), border: `3px solid ${bg}`, marginLeft: i ? -7 : -3 }))),
      el("div", { display: "flex", color: accent, fontWeight: 600 }, `${outlets.length} outlets`),
      ...(day ? [dateLabel(22)] : [])),
    ...rows.map((r, i) => el("div", { display: "flex", flexDirection: "column", marginTop: i === 0 ? 20 : 15 },
      sourceLabel(r.source, 19),
      el("div", { display: "flex", marginTop: 4, fontFamily: "Serif", fontWeight: 500, fontSize: 31, lineHeight: 1.15, letterSpacing: "-0.005em", maxWidth: 1056, whiteSpace: "nowrap", overflow: "hidden" }, r.title))),
    footer(compareFoot));

  const tree = compareTree || el("div", { display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "58px 72px 56px", background: bg, fontFamily: "Mono", color: ink },
    brandRow,
    rule(40),
    el("div", { display: "flex", alignItems: "center", marginTop: 30 }, sourceLabel(story.source, 24), ...(day ? [dateLabel(24)] : [])),
    el("div", { display: "flex", marginTop: 14, fontFamily: "Serif", fontWeight: 500, fontSize: size, lineHeight: 1.14, letterSpacing: "-0.01em", maxWidth: 1040 }, title),
    ...(recap ? [el("div", { display: "flex", marginTop: 18, fontFamily: "Serif", fontWeight: 400, fontSize: 27, lineHeight: 1.38, color: muted, maxWidth: 1000 }, recap)] : []),
    footer(reported));

  const img = new ImageResponse(tree, {
    width: 1200, height: 630,
    fonts: [
      { name: "Brand", data: brand, weight: 600, style: "normal" },
      { name: "Tagline", data: tagline, weight: 400, style: "italic" },
      { name: "Serif", data: serif400, weight: 400, style: "normal" },
      { name: "Serif", data: serif500, weight: 500, style: "normal" },
      { name: "Mono", data: mono400, weight: 400, style: "normal" },
      { name: "Mono", data: mono600, weight: 600, style: "normal" },
    ],
  });
  const buf = Buffer.from(await img.arrayBuffer());
  res.setHeader("Content-Type", "image/png");
  res.setHeader("Cache-Control", "public, s-maxage=604800, max-age=86400, immutable");
  res.end(buf);
}

export function renderShare(req, res) {
  const story = decode(req.query.d);
  if (!verified(story, req.query.k)) {
    res.writeHead(302, { Location: "/" });
    return res.end();
  }
  countShareVisit(req.query.from === "embed");

  const all = [{ source: story.source, title: story.title, link: story.link }, ...story.others];
  const outlets = all.map((o) => o.source).filter(Boolean);
  // Link previews show this text under the image: the recap says the most.
  const desc = story.recap ? story.recap : outlets.length > 1
    ? `Reported by ${outlets.join(", ")}. See how each outlet headlined it, on Clean Feed: the news in the order it happened, with nothing else.`
    : `From ${story.source}, on Clean Feed: the news in the order it happened, with nothing else.`;
  const qs = `d=${encodeURIComponent(req.query.d)}&k=${encodeURIComponent(req.query.k)}`;
  const url = `${SITE}/s?${qs}`;
  const imageUrl = `${SITE}/s/og?${qs}`;

  const compare = all.length > 1 ? `
    <section class="compare" aria-label="How each outlet headlined it">
      <h2>How each outlet headlined it</h2>
      <ol>${all.map((o) => `
        <li><span class="src">${esc(o.source)}</span><a href="${esc(o.link)}" rel="noopener">${esc(o.title || o.source)}</a></li>`).join("")}
      </ol>
    </section>` : "";

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(story.title)} | Clean Feed</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Clean Feed">
<meta property="og:title" content="${esc(story.title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(imageUrl)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(story.title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(imageUrl)}">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#F1F2EE" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0F161D" media="(prefers-color-scheme: dark)">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap">
<style>
  :root { --bg: #F1F2EE; --surface: #FAFAF7; --border: #D8DCD5; --text: #26313B; --strong: #17222D; --muted: #56616B; --faint: #7A848D; --accent: #1E6F66; --accent-soft: rgba(30,111,102,0.08); }
  @media (prefers-color-scheme: dark) { :root { --bg: #0F161D; --surface: #16202A; --border: #26323D; --text: #D9DED9; --strong: #F2F3EE; --muted: #A2ACB4; --faint: #7D8892; --accent: #72C2B4; --accent-soft: rgba(114,194,180,0.12); } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 400 14px/1.5 'JetBrains Mono', ui-monospace, Menlo, monospace; }
  .wrap { max-width: 680px; margin: 0 auto; padding: 32px 20px 56px; }
  .brand { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; text-decoration: none; color: var(--strong); }
  .brand b { font: 600 26px/1 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 72, "wght" 600; }
  .brand span { color: var(--faint); font-size: 12px; }
  article { margin-top: 36px; padding-top: 24px; border-top: 1px solid var(--border); }
  .meta { color: var(--faint); font-size: 12.5px; display: flex; gap: 10px; flex-wrap: wrap; }
  .meta .src { color: var(--strong); font-weight: 600; }
  h1 { font: 500 30px/1.2 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 36, "wght" 500; color: var(--strong); margin: 10px 0 14px; letter-spacing: -0.01em; }
  .dek { font: 400 18px/1.5 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 16, "wght" 400; color: var(--muted); margin: 0 0 22px; }
  .read { display: inline-flex; align-items: center; min-height: 44px; padding: 0 20px; border-radius: 999px; background: var(--strong); color: var(--bg); text-decoration: none; font-weight: 600; font-size: 13.5px; }
  .compare { margin-top: 34px; }
  .compare h2 { font: 500 18px 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 18, "wght" 500; color: var(--strong); margin: 0 0 10px; }
  .compare ol { list-style: none; margin: 0; padding: 0; border-top: 1px solid var(--border); }
  .compare li { padding: 12px 0; border-bottom: 1px solid var(--border); }
  .compare .src { display: block; color: var(--faint); font-size: 12px; margin-bottom: 3px; }
  .compare a { font: 400 17px/1.35 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 16, "wght" 400; color: var(--strong); text-decoration: none; }
  .compare a:hover { text-decoration: underline; }
  .cta { margin-top: 44px; padding: 20px; border-radius: 14px; background: var(--surface); border: 1px solid var(--border); }
  .cta p { margin: 0 0 14px; color: var(--muted); }
  .cta a { color: var(--accent); font-weight: 600; text-decoration: none; }
</style>
</head>
<body>
<div class="wrap">
  <a class="brand" href="/"><b>Clean Feed</b><span>News with nothing else.</span></a>
  <article>
    <div class="meta"><span class="src">${esc(story.source)}</span><span>${esc(when(story.pubDate))}</span></div>
    <h1>${esc(story.title)}</h1>
    ${story.recap ? `<p class="dek">${esc(story.recap)}</p>` : ""}
    <a class="read" href="${esc(story.link)}" rel="noopener">Read it at ${esc(story.source)}</a>
    ${compare}
  </article>
  <div class="cta">
    <p>Clean Feed shows every story from Reuters, AP, BBC, NPR and more, in the order it happened. No ads, no algorithm, no account.</p>
    <a href="/">Open Clean Feed</a>
  </div>
</div>
</body>
</html>`;

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=86400");
  res.send ? res.send(html) : res.end(html);
}
