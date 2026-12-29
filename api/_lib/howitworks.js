// /how-it-works: how Clean Feed decides what you see, written from what the code actually does.
// If a rule changes in the code, change it here too.
const SITE = "https://thecleanfeed.app";

// Each section: a question someone would actually ask, then a few short paragraphs.
const SECTIONS = [
  ["Who picks the stories?", [
    "Nobody. The site pulls headlines from Reuters, AP, BBC, NPR, Bloomberg, PBS, France 24, DW, The Hill and the Christian Science Monitor, plus a handful of science, health and tech outlets like Nature, STAT and Ars Technica. Whatever they publish shows up.",
    "The headline and the line or two under it belong to the outlet, word for word. I don't rewrite anything, and AI doesn't write or summarize anything here.",
    "Reuters and AP don't offer public feeds, so their stories come in through Google News. The site follows each link back to Reuters or AP so you end up on the real article.",
  ]],
  ["Why is it in this order?", [
    "Newest on top, by when each story first came out. If Reuters updates a story six hours later, it stays where it was instead of jumping back to the top.",
    "There's no ranking, so there's nothing about you to rank by. You and I see the same page.",
  ]],
  ["What gets left out?", [
    "Opinion pieces, editorials, columns and anything an outlet labels as analysis. Also podcasts, quizzes, crosswords, horoscopes and paywalled teasers.",
    "The filter goes by each outlet's own labels and by the section a story is filed under, so once in a while one slips through.",
  ]],
  ["What does \"5 outlets\" mean?", [
    "Five outlets ran their own version of the same story within a day. The site matches them by the less common words their headlines share. On a day when 40 headlines mention Cuba, that word alone won't tie two stories together. Something rarer has to match too.",
    "Headlines with different numbers, say 18 dead and 8 dead, are usually two different events, so they stay apart.",
    "If the site isn't sure, it leaves them separate. I'd rather show you the same story twice than bury one story inside another. Tap Compare headlines to see how each outlet worded it.",
  ]],
  ["How does a story get its topic?", [
    "Mostly from where the outlet filed it. A story at reuters.com/sports goes under Sports. When the link doesn't say, the words in the headline and the first line decide.",
    "A few fixed rules sit on top. A deadly crowd crush at a concert is news, not Entertainment. A Phys.org story stays in Science. A story only goes under U.S. when it's plainly about America, so \"US strikes Cuba\" is World.",
  ]],
  ["What are Today's biggest stories?", [
    "The five stories the most outlets covered in the last 24 hours. It's a count, and it's the same for everyone.",
    "The morning edition and the 7 am email use the same list, frozen at 7 am Eastern, along with the top story from each topic.",
  ]],
  ["What's \"Who wrote it?\"", [
    "Once a day the site picks a story that three or more outlets covered and asks you to match each headline to the outlet that wrote it.",
    "It skips anything about deaths, violence or war. Those don't belong in a game.",
  ]],
  ["What do you know about me?", [
    "Very little. There are no accounts, ads, tracking pixels or analytics cookies, and nothing gets sold. Your settings stay in your browser.",
    "To count visitors, your browser sends one word a day: new, back within a week, or back after longer. The count is public, at the top of the page.",
    "For the weather, your location goes to the National Weather Service to look up the forecast and isn't saved. If you don't share it, the site guesses your city from your connection and doesn't save that either.",
  ]],
  ["What if it gets something wrong?", [
    "It will, now and then. Every Monday a check runs over the feed and emails me anything that looks off, like an outlet attached to the wrong story or a tragedy filed under Sports. Then I fix it.",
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
<meta property="og:image" content="${SITE}/og-image-2.png">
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
<p class="lede">I built Clean Feed for the news without the ads, the outrage bait and the fluff. Here's how it decides what you see. If the site ever does something this page doesn't describe, that's a bug.</p>
${SECTIONS.map(([t, paras], i) => `<h2 id="r${i}">${h(t)}</h2>${paras.map((x) => `<p>${h(x)}</p>`).join("")}`).join("")}
<p class="foot"><a href="/">The feed</a> <a href="/edition">Morning edition</a> <a href="/about">About</a> <a href="/day">Past days</a></p>
</div></body></html>`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
  res.end(html);
}
