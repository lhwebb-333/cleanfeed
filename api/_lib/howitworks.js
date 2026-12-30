// /how-it-works: how Clean Feed decides what you see, written from what the code actually does.
// If a rule changes in the code, change it here too.
const SITE = "https://thecleanfeed.app";

// Each section: a question someone would actually ask, then a few short paragraphs.
const SECTIONS = [
  ["Who picks the stories?", [
    "Nobody. Headlines come straight from Reuters, AP, BBC, NPR, Bloomberg, PBS, France 24, DW, The Hill, the Christian Science Monitor and a few science, health and tech outlets.",
    "Every headline and summary is the outlet's own, word for word. Nothing is rewritten or written by AI.",
  ]],
  ["Why is it in this order?", [
    "Newest first. There's no ranking, so everyone sees the same page.",
  ]],
  ["What gets left out?", [
    "Opinion pieces, editorials, columns, podcasts, quizzes and paywalled teasers.",
  ]],
  ["What does \"5 outlets\" mean?", [
    "Five outlets covered the same story. Tap Compare headlines to see how each one worded it.",
  ]],
  ["How does a story get its topic?", [
    "Usually from the section the outlet filed it under. Tap a topic at the top of Every story to see just that one.",
  ]],
  ["What are Today's biggest stories?", [
    "The five stories the most outlets covered in the last 24 hours. The morning edition and the 7 am email are the same list, frozen at 7 am Eastern.",
  ]],
  ["What's \"Who wrote it?\"", [
    "A daily puzzle: match each headline to the outlet that wrote it.",
  ]],
  ["What do you know about me?", [
    "Very little. No accounts, ads, tracking or cookies, and nothing gets sold. Your settings stay in your browser.",
    "To count visitors, your browser sends one word a day: new or returning. Your location is only used to look up the weather and isn't saved.",
  ]],
  ["What if it gets something wrong?", [
    "Sometimes a story lands in the wrong topic. I check every week and fix it.",
  ]],
];

const h = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function renderHowItWorks(req, res) {
  const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>How Clean Feed works | Clean Feed</title>
<meta name="description" content="Who picks the stories on Clean Feed, why they're in that order, what gets left out, and what the site knows about you.">
<link rel="canonical" href="${SITE}/how-it-works">
<meta property="og:title" content="How Clean Feed works">
<meta property="og:description" content="Who picks the stories, why they're in that order, and what the site knows about you.">
<meta property="og:image" content="${SITE}/og-image-3.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap" rel="stylesheet">
<style>
:root { --bg:#F1F2EE; --border:#D8DCD5; --text:#26313B; --strong:#17222D; --muted:#56616B; --faint:#7A848D; --accent:#1E6F66; color-scheme: light dark;
  --serif:'Newsreader', Georgia, serif; --mono:'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; }
@media (prefers-color-scheme: dark) { :root { --bg:#0F161D; --border:#26323D; --text:#D9DED9; --strong:#F2F3EE; --muted:#A2ACB4; --faint:#7D8892; --accent:#72C2B4; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--serif); -webkit-text-size-adjust: 100%; }
.wrap { max-width: 680px; margin: 0 auto; padding: 36px 20px 56px; }
.brand { font-size: 30px; font-weight: 600; letter-spacing: -0.028em; color: var(--strong); text-decoration: none; }
h1 { margin: 22px 0 8px; font-size: 27px; font-weight: 500; letter-spacing: -0.015em; color: var(--strong); line-height: 1.15; }
.lede { margin: 0 0 8px; font-size: 16.5px; line-height: 1.55; color: var(--muted); }
.toc { margin: 16px 0 0; font: 11px/2 var(--mono); }
.toc a { color: var(--accent); margin-right: 14px; white-space: nowrap; }
h2 { margin: 32px 0 10px; font-size: 20px; font-weight: 500; color: var(--strong); }
p { margin: 0 0 12px; font-size: 16.5px; line-height: 1.6; }
.foot { margin-top: 34px; padding-top: 18px; border-top: 1px solid var(--border); font: 12px/1.8 var(--mono); color: var(--faint); }
.foot a { color: var(--accent); margin-right: 14px; }
</style></head><body><div class="wrap">
<a class="brand" href="/">Clean Feed</a>
<h1>How Clean Feed works</h1>
<p class="lede">I built Clean Feed for the news without the ads, the outrage bait and the fluff. Here's how it works.</p>
${SECTIONS.map(([t, paras], i) => `<h2 id="r${i}">${h(t)}</h2>${paras.map((x) => `<p>${h(x)}</p>`).join("")}`).join("")}
<p class="foot"><a href="/">The feed</a> <a href="/edition">Morning edition</a> <a href="/about">About</a> <a href="/day">Past days</a></p>
</div></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
  res.end(html);
}
