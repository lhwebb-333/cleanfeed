// Weekly check: looks over the live feed and yesterday's archive for signs that story
// grouping, topic labels or duplicate handling have drifted, and emails a short report.
// Runs on Mondays alongside the morning email (see api/send-digest.js).
import { sameStoryTest } from "./cluster.js";
import { topicScores, isHardNews, CATEGORIES } from "./shared.js";
import { dayStats } from "./archive.js";

const SITE = "https://thecleanfeed.app";
const LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));
const esc = (s = "") => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const etDate = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const isGoogle = (u = "") => /^https?:\/\/news\.google\.com\//.test(u);
const normTitle = (t = "") => t.toLowerCase().replace(/[^a-z0-9]/g, "");

// 1. Grouping: every outlet in a group should match the lead headline directly. A member that
// only got in through another member is the first sign of groups drifting off topic.
function checkGrouping(articles) {
  const groups = articles.filter((a) => (a.sourceLinks || []).length >= 2);
  const pool = [];
  const seen = new Set();
  for (const a of articles) for (const sl of a.sourceLinks?.length ? a.sourceLinks : [a]) {
    const k = normTitle(sl.title || a.title);
    if (!seen.has(k)) { seen.add(k); pool.push({ title: sl.title || a.title }); }
  }
  const index = new Map(pool.map((p, i) => [normTitle(p.title), i]));
  const test = sameStoryTest(pool);
  const loose = [];
  for (const g of groups) {
    const lead = index.get(normTitle(g.title));
    const strays = g.sourceLinks.filter((sl) => sl.title && normTitle(sl.title) !== normTitle(g.title) && !test.match(lead, index.get(normTitle(sl.title))));
    if (strays.length) loose.push({ lead: `${g.source}: ${g.title}`, strays: strays.map((s) => `${s.source}: ${s.title}`) });
  }
  // Identical headlines from different outlets that were left ungrouped.
  const byTitle = new Map();
  for (const a of articles) {
    const k = normTitle(a.title);
    if (k.length < 25) continue;
    if (!byTitle.has(k)) byTitle.set(k, []);
    byTitle.get(k).push(a);
  }
  const missed = [...byTitle.values()].filter((list) => new Set(list.map((a) => a.source)).size > 1).map((list) => list.map((a) => `${a.source}: ${a.title}`).join(" / "));
  return { groups: groups.length, biggest: Math.max(0, ...groups.map((g) => g.sourceLinks.length)), loose, missed };
}

// 2. Topics: hard news filed under a soft topic, labels the keywords strongly disagree with,
// and a lopsided mix (a topic with nothing in it, or World swallowing everything).
function checkTopics(articles) {
  const counts = {};
  for (const a of articles) counts[a.category] = (counts[a.category] || 0) + 1;
  const hardNews = articles.filter((a) => ["entertainment", "sports", "financial"].includes(a.category) && isHardNews(a.category, a.title))
    .map((a) => `${LABEL[a.category]}: ${a.source}: ${a.title}`);
  const disagree = [];
  for (const a of articles) {
    const s = topicScores(a.title, a.description);
    const [best, score] = Object.entries(s).sort((x, y) => y[1] - x[1])[0];
    const own = s[a.category === "us" ? "world" : a.category] || 0;
    if (best !== "world" && best !== a.category && score - own >= 3) disagree.push(`${LABEL[a.category] || a.category}, keywords say ${LABEL[best]}: ${a.source}: ${a.title}`);
  }
  const total = articles.length || 1;
  const empty = CATEGORIES.filter((c) => !counts[c.key]).map((c) => c.label);
  const worldShare = Math.round(((counts.world || 0) / total) * 100);
  return { counts, hardNews, disagree, empty, worldShare };
}

// 3. Duplicates and links: repeats in yesterday's archive, and how many Reuters/AP stories
// are still on Google News links or missing a recap.
async function checkDuplicates(articles) {
  let archive = null;
  try { archive = await dayStats(etDate(Date.now() - 86400e3)); } catch {}
  const google = articles.filter((a) => isGoogle(a.link)).length;
  const noRecap = articles.filter((a) => !a.description || a.description.length < 40).length;
  return { archive, googleShare: Math.round((google / (articles.length || 1)) * 100), noRecapShare: Math.round((noRecap / (articles.length || 1)) * 100) };
}

export async function runWeeklyCheck({ send = true, feed = null } = {}) {
  if (!feed) feed = await (await fetch(`${SITE}/api/feed?limit=1000`, { headers: { "user-agent": "cleanfeed-weekly-check" } })).json();
  const cutoff = Date.now() - 24 * 3600e3;
  const articles = (feed.articles || []).filter((a) => a.title && new Date(a.pubDate).getTime() >= cutoff);

  const g = checkGrouping(articles);
  const t = checkTopics(articles);
  const d = await checkDuplicates(articles);

  // Thresholds for "take a look". Kept loose so a normal week reads all clear.
  const flags = [];
  if (g.loose.length > Math.max(2, g.groups * 0.1)) flags.push(`${g.loose.length} groups have an outlet that doesn't match the lead headline`);
  if (g.missed.length > 2) flags.push(`${g.missed.length} identical headlines from different outlets weren't grouped`);
  if (t.hardNews.length) flags.push(`${t.hardNews.length} deaths or disasters filed under a soft topic`);
  if (t.disagree.length > 5) flags.push(`${t.disagree.length} topic labels the keywords strongly disagree with`);
  if (t.empty.length) flags.push(`No stories in: ${t.empty.join(", ")}`);
  if (t.worldShare > 55) flags.push(`World is ${t.worldShare}% of the feed`);
  if (d.archive && d.archive.repeats > 0) flags.push(`${d.archive.repeats} repeated stories in yesterday's archive`);
  if (d.googleShare > 10) flags.push(`${d.googleShare}% of stories still link through Google News`);
  if (d.noRecapShare > 15) flags.push(`${d.noRecapShare}% of stories have no recap`);

  const list = (items, max = 8) => items.length ? `<ul style="padding-left:18px;margin:6px 0 14px">${items.slice(0, max).map((x) => `<li style="margin:0 0 6px">${esc(x)}</li>`).join("")}${items.length > max ? `<li style="color:#7A848D">and ${items.length - max} more</li>` : ""}</ul>` : `<p style="margin:6px 0 14px;color:#7A848D">None.</p>`;
  const mix = CATEGORIES.map((c) => `${c.label} ${t.counts[c.key] || 0}`).join(", ");
  const html = `<div style="font:15px/1.5 Georgia,serif;color:#17222D;max-width:600px">
    <p style="font-size:20px;margin:0 0 4px"><strong>Clean Feed weekly check</strong></p>
    <p style="margin:0 0 18px;color:#56616B">${articles.length} stories from the last 24 hours, checked ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" })}.</p>
    ${flags.length ? `<p style="margin:0 0 6px"><strong>Worth a look</strong></p>${list(flags, 20)}` : `<p><strong>All clear.</strong> Nothing has drifted past the thresholds.</p>`}
    <p style="margin:18px 0 0"><strong>Story grouping</strong></p>
    <p style="margin:4px 0 0;color:#56616B">${g.groups} stories grouped across outlets; the biggest has ${g.biggest}. Outlets that joined a group without matching its lead headline:</p>
    ${list(g.loose.map((x) => `${x.lead}  joined by  ${x.strays.join("; ")}`))}
    <p style="margin:0;color:#56616B">Identical headlines left ungrouped:</p>${list(g.missed)}
    <p style="margin:18px 0 0"><strong>Topics</strong></p>
    <p style="margin:4px 0 0;color:#56616B">Mix: ${esc(mix)}. Deaths or disasters under Entertainment, Sports or Financial:</p>${list(t.hardNews)}
    <p style="margin:0;color:#56616B">Labels the keywords strongly disagree with:</p>${list(t.disagree)}
    <p style="margin:18px 0 0"><strong>Duplicates and links</strong></p>
    <p style="margin:4px 0 14px;color:#56616B">${d.archive ? `Yesterday's archive: ${d.archive.stories} stories, ${d.archive.repeats} repeats, ${d.archive.googleLinks} on Google News links.` : "Yesterday's archive couldn't be read."} In the feed: ${d.googleShare}% on Google News links, ${d.noRecapShare}% without a recap.</p>
  </div>`;

  let emailed = false;
  const to = process.env.WANDER_REVIEW_EMAIL;
  if (send && to && process.env.RESEND_API_KEY) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "Clean Feed <digest@thecleanfeed.app>", to, subject: flags.length ? `Clean Feed weekly check: ${flags.length} to look at` : "Clean Feed weekly check: all clear", html }),
      });
      emailed = r.ok;
    } catch {}
  }
  return { stories: articles.length, flags, emailed, html };
}
