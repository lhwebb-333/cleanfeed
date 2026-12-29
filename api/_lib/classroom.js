// /classroom: one story a week, as headlined by several outlets side by side, with
// discussion questions and room to write your own headline. For teachers and librarians;
// free, no accounts, no student data. Prints on one sheet.
//
// Every feed build files away stories that four or more outlets covered; the week's story
// is the one with the most outlets and the most varied headlines, picked the first time the
// page is opened that week and then kept, so a class sees the same thing all week.
import { getRedis } from "./archive.js";

const SITE = "https://thecleanfeed.app";
const TZ = "America/New_York";
const POOL = "compare:pool";
const memory = new Map(); // local preview only
const etDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: TZ });
const h = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 2));
function similarity(a, b) {
  const x = words(a), y = words(b);
  let n = 0;
  for (const w of x) if (y.has(w)) n++;
  return n / Math.max(1, Math.min(x.size, y.size));
}

// The Monday that starts this week (Eastern), as YYYY-MM-DD.
function weekOf(ms = Date.now()) {
  const d = new Date(`${etDate(ms)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function candidates(articles) {
  const out = [];
  for (const a of articles) {
    const seen = new Set();
    const versions = [];
    for (const sl of a.sourceLinks || []) {
      if (!sl.title || seen.has(sl.source)) continue;
      seen.add(sl.source);
      versions.push({ source: sl.source, title: sl.title, link: sl.link });
    }
    if (versions.length < 4) continue;
    const picked = versions.slice(0, 6);
    let total = 0, pairs = 0;
    for (let i = 0; i < picked.length; i++) for (let j = i + 1; j < picked.length; j++) { total += similarity(picked[i].title, picked[j].title); pairs++; }
    const sameness = total / Math.max(1, pairs);
    if (sameness > 0.7) continue; // near-identical headlines leave nothing to discuss
    out.push({
      id: a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60),
      score: picked.length * 10 - sameness * 20, versions: picked,
      recap: (a.description || "").slice(0, 300), recapSource: a.source, seen: etDate(Date.now()),
    });
  }
  return out.sort((x, y) => y.score - x.score);
}

export async function saveCompareCandidates(articles) {
  const found = candidates(articles);
  if (!found.length) return;
  const redis = await getRedis();
  const fields = Object.fromEntries(found.map((c) => [c.id, JSON.stringify(c)]));
  if (!redis) { for (const [k, v] of Object.entries(fields)) memory.set(`pool:${k}`, v); return; }
  const p = redis.pipeline();
  p.hset(POOL, fields);
  p.expire(POOL, 21 * 86400);
  await p.exec();
}

const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v || null);

async function getWeek(week) {
  const redis = await getRedis();
  const key = `classroom:${week}`;
  let saved = redis ? parse(await redis.get(key)) : parse(memory.get(key));
  if (saved || week !== weekOf()) return saved;
  // First visit this week: the best story filed away in the last seven days, or, right
  // after launch, the best one in the live feed.
  const since = etDate(Date.now() - 7 * 86400e3);
  const raw = redis ? Object.values((await redis.hgetall(POOL)) || {}) : [...memory.entries()].filter(([k]) => k.startsWith("pool:")).map(([, v]) => v);
  let pool = raw.map(parse).filter((c) => c?.versions && c.seen >= since).sort((x, y) => y.score - x.score);
  if (!pool.length) {
    const feed = await (await fetch(`${SITE}/api/feed?limit=1000`, { headers: { "user-agent": "cleanfeed-classroom" } })).json();
    pool = candidates(feed.articles || []);
  }
  if (!pool.length) return null;
  saved = { week, ...pool[0] };
  if (redis) {
    await redis.set(key, JSON.stringify(saved), { nx: true, ex: 400 * 86400 });
    await redis.zadd("classroom:weeks", { score: Date.parse(`${week}T12:00:00Z`), member: week });
    saved = parse(await redis.get(key)) || saved;
  } else memory.set(key, JSON.stringify(saved));
  return saved;
}

async function pastWeeks() {
  const redis = await getRedis();
  return redis ? (await redis.zrange("classroom:weeks", 0, 11, { rev: true })) || [] : [];
}

const QUESTIONS = [
  "Read every headline before the story itself. Which words are different from one headline to the next, and what does each choice put first?",
  "Which headline tells you the most about what happened? Which tells you the least?",
  "Is any headline's tone stronger or softer than the facts in the recap? Point to the word that does it.",
  "If this were the only headline you saw today, what would you believe happened? Would you believe something different after reading another one?",
  "Who or what is the subject of each headline? Does that change who seems responsible?",
];

export async function renderClassroom(req, res) {
  try {
    const q = String(req.query.classroom || "current");
    const week = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : weekOf();
    const story = await getWeek(week);
    const weeks = (await pastWeeks()).filter((w) => w !== week);
    const label = new Date(`${week}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    const body = story ? `
  <p class="week mono">Week of ${h(label)}</p>
  <h2>One story, ${story.versions.length} headlines</h2>
  <p class="note">Every headline below is the outlet's own, word for word.</p>
  <table class="heads">${story.versions.map((v) => `<tr><th class="mono">${h(v.source)}</th><td><a href="${h(v.link)}">${h(v.title)}</a></td></tr>`).join("")}</table>
  ${story.recap ? `<h3>What happened</h3><p class="recap">${h(story.recap)}<span class="cite mono"> From ${h(story.recapSource)}'s report.</span></p>` : ""}
  <h3>Talk about it</h3>
  <ol class="qs">${QUESTIONS.map((x) => `<li>${h(x)}</li>`).join("")}</ol>
  <h3>Write your own</h3>
  <p class="note">A headline for this story in 12 words or fewer that a reader on any side would call fair.</p>
  <div class="lines"><span></span><span></span></div>` : `<p class="note">This week's story isn't ready yet. It appears once four or more outlets cover the same story with different headlines, usually within a day.</p>`;
    const html = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Headline comparison for classrooms${story ? `, week of ${h(label)}` : ""} | Clean Feed</title>
<meta name="description" content="A free weekly news-literacy exercise: one story as headlined by several outlets, side by side, with discussion questions. No accounts, no student data, prints on one page.">
<link rel="canonical" href="${SITE}/classroom${q === "current" ? "" : `/${week}`}">
<meta property="og:title" content="One story, many headlines: a weekly classroom exercise">
<meta property="og:image" content="${SITE}/og-image-2.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300..700;1,6..72,300..600&family=JetBrains+Mono:wght@400..700&display=swap" rel="stylesheet">
<style>
:root { --bg:#F1F2EE; --border:#D8DCD5; --subtle:#E4E7E1; --text:#26313B; --strong:#17222D; --muted:#56616B; --faint:#7A848D; --accent:#1E6F66; color-scheme: light dark;
  --serif:'Newsreader', Georgia, serif; --mono:'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace; }
@media (prefers-color-scheme: dark) { :root { --bg:#0F161D; --border:#26323D; --subtle:#1D2832; --text:#D9DED9; --strong:#F2F3EE; --muted:#A2ACB4; --faint:#7D8892; --accent:#72C2B4; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font-family: var(--serif); -webkit-text-size-adjust: 100%; }
.wrap { max-width: 720px; margin: 0 auto; padding: 36px 20px 56px; }
.mono { font-family: var(--mono); font-size: 11px; }
.brand { font-size: 30px; font-weight: 600; letter-spacing: -0.028em; color: var(--strong); text-decoration: none; }
h1 { margin: 22px 0 8px; font-size: 27px; font-weight: 500; letter-spacing: -0.015em; color: var(--strong); line-height: 1.15; }
.lede { margin: 0 0 12px; font-size: 16px; line-height: 1.55; color: var(--muted); }
.tools { margin: 0 0 6px; } .tools a, .tools button { font: 500 12px var(--mono); color: var(--accent); background: none; border: 0; padding: 0; margin-right: 16px; cursor: pointer; text-decoration: underline; text-underline-offset: 3px; }
.week { margin: 26px 0 0; padding-top: 16px; border-top: 2px solid var(--accent); color: var(--accent); font-weight: 600; }
h2 { margin: 6px 0 4px; font-size: 21px; font-weight: 500; color: var(--strong); }
h3 { margin: 26px 0 8px; font-size: 17px; font-weight: 500; color: var(--strong); }
.note { margin: 0 0 12px; font-size: 14.5px; line-height: 1.5; color: var(--faint); }
.heads { width: 100%; border-collapse: collapse; }
.heads th { width: 110px; padding: 12px 12px 12px 0; text-align: left; vertical-align: top; color: var(--accent); font-weight: 600; border-top: 1px solid var(--subtle); }
.heads td { padding: 10px 0; border-top: 1px solid var(--subtle); font-size: 18px; line-height: 1.3; font-weight: 500; color: var(--strong); }
.heads tr:first-child th, .heads tr:first-child td { border-top: 0; }
.heads a { color: inherit; text-decoration: none; }
.recap { margin: 0; font-size: 15.5px; line-height: 1.55; color: var(--muted); }
.cite { color: var(--faint); }
.qs { margin: 0; padding-left: 22px; } .qs li { margin: 0 0 10px; font-size: 15.5px; line-height: 1.5; }
.lines span { display: block; height: 34px; border-bottom: 1px solid var(--border); }
.past { margin-top: 30px; font-size: 14px; color: var(--muted); } .past a { color: var(--accent); margin-right: 12px; }
.foot { margin-top: 30px; padding-top: 16px; border-top: 1px solid var(--border); font-size: 14px; line-height: 1.55; color: var(--muted); }
.foot a { color: var(--accent); }
.printonly { display: none; }
@media (max-width: 520px) { .heads th { display: block; width: auto; padding: 12px 0 0; border: 0; } .heads td { display: block; padding: 2px 0 12px; border-top: 0; border-bottom: 1px solid var(--subtle); } }
@media print {
  @page { margin: 12mm 14mm; }
  :root { --bg:#fff; --text:#111; --strong:#000; --muted:#333; --faint:#555; --accent:#1E6F66; --border:#999; --subtle:#ccc; }
  .wrap { max-width: none; padding: 0; } .noprint { display: none !important; } .printonly { display: block; }
  .brand { font-size: 18pt; } h1 { font-size: 16pt; margin: 6pt 0 4pt; } .lede { font-size: 10pt; margin-bottom: 4pt; }
  .week { margin-top: 8pt; padding-top: 6pt; } h2 { font-size: 13pt; } h3 { font-size: 11.5pt; margin: 10pt 0 4pt; }
  .heads td { font-size: 11.5pt; padding: 5pt 0; } .heads th { padding: 6pt 8pt 6pt 0; }
  .recap, .qs li, .note { font-size: 10pt; } .qs li { margin-bottom: 4pt; } .lines span { height: 22pt; }
}
</style></head><body><div class="wrap">
<a class="brand" href="/">Clean Feed</a>
<h1>One story, many headlines</h1>
<p class="lede">A weekly news-literacy exercise for classrooms and libraries. The same story as each outlet headlined it, side by side, with questions to talk through. Free, no accounts, no student data. Project it, or print it on one page.</p>
<p class="tools noprint"><button type="button" onclick="window.print()">Print this week's sheet</button><a href="/how-it-works">How stories are grouped</a></p>
${body}
${weeks.length ? `<p class="past noprint">Earlier weeks: ${weeks.map((w) => `<a href="/classroom/${w}">${h(new Date(`${w}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }))}</a>`).join("")}</p>` : ""}
<p class="foot noprint">A new story every Monday. Clean Feed is a free news page with no ads, no algorithm and no account: <a href="/">thecleanfeed.app</a>.</p>
<p class="printonly mono">thecleanfeed.app/classroom: a new story every Monday. Free, no ads, no accounts.</p>
</div></body></html>`;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", q === "current" ? "public, s-maxage=1800, stale-while-revalidate=3600" : "public, s-maxage=86400");
    res.end(html);
  } catch (e) {
    console.error("[Classroom]", e.message);
    res.writeHead(302, { Location: "/" });
    res.end();
  }
}
