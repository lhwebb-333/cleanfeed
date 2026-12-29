// Embeddable strip for other sites: thecleanfeed.app/embed (the widget, for an <iframe>)
// and thecleanfeed.app/embed/code (copy-paste instructions with a live preview).
//
// Shows today's biggest stories (most outlets in the last 24 hours). No cookies, no
// scripts, no third-party requests (system fonts), so it is safe for school and library
// sites. Each headline opens the story's comparison page on Clean Feed.

const SITE = "https://thecleanfeed.app";
const FEED_URL = process.env.EMBED_FEED_URL || `${SITE}/api/feed?limit=1000`;

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const outletCount = (a) => new Set((a.sourceLinks || []).map((sl) => sl.source)).size;

function shareLink(a) {
  const others = (a.sourceLinks || []).filter((sl) => sl.source !== a.source);
  const payload = { t: a.title, s: a.source, u: a.link, p: a.pubDate, r: (a.description || "").slice(0, 240), o: others.map((o) => [o.source, o.title || "", o.link]) };
  const d = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${SITE}/s?d=${d}&k=${a.shareKey}&from=embed`;
}

async function biggestStories(n) {
  const res = await fetch(FEED_URL, { headers: { "User-Agent": "CleanFeed-embed" } });
  const { articles = [] } = await res.json();
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return articles
    .filter((a) => a.shareKey && outletCount(a) >= 2 && new Date(a.pubDate).getTime() >= cutoff)
    .sort((a, b) => outletCount(b) - outletCount(a) || new Date(b.pubDate) - new Date(a.pubDate))
    .slice(0, n);
}

const PALETTE = {
  light: "--bg:#FAFAF7;--border:#D8DCD5;--strong:#17222D;--muted:#56616B;--faint:#7A848D;--accent:#1E6F66;",
  dark: "--bg:#16202A;--border:#26323D;--strong:#F2F3EE;--muted:#A2ACB4;--faint:#7D8892;--accent:#72C2B4;",
};

function widget(stories, theme) {
  const vars = theme === "dark" ? PALETTE.dark : PALETTE.light;
  const auto = theme === "auto" ? `@media (prefers-color-scheme: dark) { :root { ${PALETTE.dark} } }` : "";
  const items = stories.map((a) => `
    <li><span class="n">${outletCount(a)} outlets</span><a href="${esc(shareLink(a))}" target="_blank" rel="noopener">${esc(a.title)}</a></li>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Today's biggest stories | Clean Feed</title>
<style>
  :root { ${vars} }
  ${auto}
  * { box-sizing: border-box; }
  html, body { margin: 0; background: transparent; }
  .box { background: var(--bg); border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px 12px; font: 13px/1.45 ui-monospace, Menlo, Consolas, monospace; color: var(--muted); }
  .top { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
  .brand { font: 600 18px Georgia, 'Times New Roman', serif; color: var(--strong); text-decoration: none; }
  .label { font-size: 12px; color: var(--faint); }
  ol { list-style: none; margin: 10px 0 0; padding: 0; }
  li { padding: 9px 0; border-top: 1px solid var(--border); }
  .n { display: block; font-size: 11.5px; font-weight: 600; color: var(--accent); }
  li a { display: block; margin-top: 2px; font: 16px/1.3 Georgia, 'Times New Roman', serif; color: var(--strong); text-decoration: none; }
  li a:hover { text-decoration: underline; text-underline-offset: 3px; }
  .foot { display: flex; justify-content: space-between; gap: 10px; padding-top: 9px; border-top: 1px solid var(--border); font-size: 11.5px; color: var(--faint); }
  .foot a { color: var(--accent); text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<div class="box">
  <div class="top"><a class="brand" href="${SITE}" target="_blank" rel="noopener">Clean Feed</a><span class="label">Today's biggest stories</span></div>
  ${stories.length ? `<ol>${items}</ol>` : `<p>No widely covered stories yet today.</p>`}
  <div class="foot"><span>Ranked by how many outlets covered each story</span><a href="${SITE}" target="_blank" rel="noopener">thecleanfeed.app</a></div>
</div>
</body>
</html>`;
}

function codePage(origin) {
  const snippet = `<iframe src="${SITE}/embed" title="Today's biggest stories from Clean Feed" width="100%" height="330" style="border:0;max-width:520px" loading="lazy"></iframe>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Put today's biggest stories on your site | Clean Feed</title>
<meta name="description" content="A free box for your website showing the day's most widely covered stories. No cookies, no tracking, no ads.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,400..600&family=JetBrains+Mono:wght@400..700&display=swap">
<style>
  :root { --bg: #F1F2EE; --surface: #FAFAF7; --border: #D8DCD5; --strong: #17222D; --muted: #56616B; --faint: #7A848D; --accent: #1E6F66; }
  @media (prefers-color-scheme: dark) { :root { --bg: #0F161D; --surface: #16202A; --border: #26323D; --strong: #F2F3EE; --muted: #A2ACB4; --faint: #7D8892; --accent: #72C2B4; } }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--muted); font: 400 13.5px/1.6 'JetBrains Mono', ui-monospace, Menlo, monospace; }
  .wrap { max-width: 680px; margin: 0 auto; padding: 28px 18px 64px; }
  .brand { font: 600 26px 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 72, "wght" 600; color: var(--strong); text-decoration: none; }
  h1 { font: 500 30px/1.2 'Newsreader', Georgia, serif; font-variation-settings: "opsz" 36, "wght" 500; color: var(--strong); margin: 32px 0 10px; }
  h2 { font: 500 18px 'Newsreader', Georgia, serif; color: var(--strong); margin: 30px 0 8px; }
  pre { white-space: pre-wrap; word-break: break-all; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px; color: var(--strong); font-size: 12.5px; }
  code { color: var(--strong); }
  button { margin-top: 8px; min-height: 40px; padding: 0 16px; border-radius: 999px; border: 1px solid var(--border); background: var(--surface); color: var(--strong); font: 600 13px 'JetBrains Mono', monospace; cursor: pointer; }
  ul { padding-left: 18px; }
  a { color: var(--accent); }
</style>
</head>
<body>
<div class="wrap">
  <a class="brand" href="/">Clean Feed</a>
  <h1>Put today's biggest stories on your site</h1>
  <p>A small box showing the day's most widely covered stories, ranked by how many outlets reported each one. Free for classrooms, libraries, newsletters and personal sites.</p>
  <ul>
    <li>No cookies, no scripts, no tracking, no ads.</li>
    <li>It loads nothing from anyone but Clean Feed.</li>
    <li>It updates itself through the day.</li>
  </ul>
  <h2>Copy this into your page</h2>
  <pre id="code">${esc(snippet)}</pre>
  <button onclick="navigator.clipboard.writeText(document.getElementById('code').textContent).then(()=>{this.textContent='Copied'})">Copy code</button>
  <h2>Options</h2>
  <p>Add <code>?theme=dark</code> or <code>?theme=light</code> to the address to fix the colors (it follows the visitor's setting by default), and <code>&amp;n=5</code> to show five stories instead of three.</p>
  <h2>Preview</h2>
  <iframe src="${esc(origin)}/embed" title="Today's biggest stories from Clean Feed" width="100%" height="330" style="border:0;max-width:520px" loading="lazy"></iframe>
</div>
</body>
</html>`;
}

export async function renderEmbed(req, res) {
  if (req.query.embed === "code") {
    const host = req.headers?.["x-forwarded-host"] || req.headers?.host;
    const origin = host && !/thecleanfeed\.app$/.test(host) ? `https://${host}` : SITE;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=86400");
    return res.send ? res.send(codePage(origin)) : res.end(codePage(origin));
  }
  const n = Math.min(Math.max(parseInt(req.query.n, 10) || 3, 1), 5);
  const theme = ["dark", "light"].includes(req.query.theme) ? req.query.theme : "auto";
  let stories = [];
  try { stories = await biggestStories(n); } catch {}
  const html = widget(stories, theme);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  // Meant to be framed by other sites.
  res.setHeader("Content-Security-Policy", "frame-ancestors *");
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=1200");
  return res.send ? res.send(html) : res.end(html);
}
