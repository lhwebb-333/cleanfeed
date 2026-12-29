// "Who wrote it?": one puzzle a day, the same for everyone. Four (or three) real headlines
// about one story; match each to the outlet that wrote it. Picked from the live feed the
// first time it's asked for each Eastern-time day, then saved so everyone gets the same one.
// Light stories only: nothing about deaths, violence or war.
import { getRedis } from "./archive.js";

const SITE = "https://thecleanfeed.app";
const memory = new Map(); // local preview only

const etDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
const HEAVY = /(^|[^a-z])(kill|killed|kills|dead|death|deaths|dies|died|shooting|shot|war|wars|attack|attacks|strike|strikes|struck|bomb|bombing|crash|murder|abuse|assault|disaster|hostage|missile|troops|military|massacre|wounded|injured|victim|victims|stabbing|gunmen|suicide|overdose|flood|earthquake|hurricane|storm)(?![a-z])/i;
// Prefixes that give the outlet away ("WATCH:" is PBS, "Live:" is France 24).
const GIVEAWAY = /^(watch live|watch|live updates|live|video|explainer|analysis|exclusive|breaking|update|news wrap)\s*[:|-]\s*/i;
const words = (t) => new Set(t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 2));
function similar(a, b) {
  const x = words(a), y = words(b);
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / Math.max(1, Math.min(x.size, y.size));
}

function combos(list, k, start = 0, acc = []) {
  if (acc.length === k) return [acc];
  const out = [];
  for (let i = start; i < list.length && out.length < 60; i++) out.push(...combos(list, k, i + 1, [...acc, list[i]]));
  return out;
}

export function puzzleCandidates(articles) {
  const LIGHT = { entertainment: 3, science: 3, sports: 2, tech: 2, health: 1, financial: 1 };
  const candidates = [];
  for (const a of articles) {
    const seen = new Set();
    const versions = [];
    for (const sl of a.sourceLinks || []) {
      if (!sl.title || seen.has(sl.source)) continue;
      seen.add(sl.source);
      const title = sl.title.replace(GIVEAWAY, "").trim();
      // A headline that names its own outlet would give the answer away.
      if (title.toLowerCase().includes(sl.source.toLowerCase().split(" ")[0])) continue;
      versions.push({ source: sl.source, title, link: sl.link });
    }
    if (versions.length < 3) continue;
    if (versions.some((v) => HEAVY.test(v.title)) || HEAVY.test(a.description || "")) continue;
    // Too alike to tell apart is no puzzle: use the most distinct four (or three) versions.
    let picked = null, maxSim = 1;
    for (const size of [4, 3]) {
      for (const combo of combos(versions, size)) {
        let m = 0;
        for (let i = 0; i < combo.length; i++) for (let j = i + 1; j < combo.length; j++) m = Math.max(m, similar(combo[i].title, combo[j].title));
        if (m < maxSim) { maxSim = m; picked = combo; }
      }
      if (picked && maxSim <= 0.8) break;
    }
    if (!picked || maxSim > 0.8) continue;
    const score = picked.length * 10 + (LIGHT[a.category] || 0) * 3 - maxSim * 10;
    candidates.push({
      id: a.title.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60),
      score, versions: picked, links: (a.sourceLinks || []).map((sl) => sl.link).filter(Boolean),
      recap: (a.description || "").slice(0, 220), category: a.category, seen: etDay(),
    });
  }
  return candidates.sort((x, y) => y.score - x.score);
}

// Every feed build files good puzzle stories away, so a day without a fresh one can use
// an earlier day's. Kept three weeks.
const POOL_DAYS = 21;
export async function savePuzzleCandidates(articles) {
  const found = puzzleCandidates(articles);
  if (!found.length) return;
  const redis = await getRedis();
  const fields = Object.fromEntries(found.map((c) => [c.id, JSON.stringify(c)]));
  if (redis) {
    const p = redis.pipeline();
    p.hset("puzzle:pool", fields);
    p.expire("puzzle:pool", POOL_DAYS * 86400);
    await p.exec();
  } else for (const [k, v] of Object.entries(fields)) memory.set(`pool:${k}`, v);
}

async function readPool(redis) {
  const raw = redis ? Object.values((await redis.hgetall("puzzle:pool")) || {}) : [...memory.entries()].filter(([k]) => k.startsWith("pool:")).map(([, v]) => v);
  const oldest = new Date(Date.now() - POOL_DAYS * 86400e3).toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return raw.map((v) => (typeof v === "string" ? JSON.parse(v) : v)).filter((c) => c && c.versions && c.seen >= oldest);
}

// Same shuffle for everyone on a given day.
function shuffle(list, seedText) {
  let h = 2166136261;
  for (const c of seedText) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function getPuzzle() {
  const day = etDay();
  const key = `puzzle:${day}`;
  const redis = await getRedis();
  let saved = redis ? await redis.get(key) : memory.get(key);
  if (typeof saved === "string") saved = JSON.parse(saved);
  if (!saved) {
    const feed = await (await fetch(`${SITE}/api/feed?limit=1000`, { headers: { "user-agent": "cleanfeed-puzzle" } })).json();
    const all = feed.articles || [];
    // Today's biggest stories (the site's rule: the 5 most-covered in 24 hours) are skipped
    // when possible, since their "Compare headlines" sits right on the front page.
    const outlets = (a) => new Set((a.sourceLinks || []).map((sl) => sl.source)).size;
    const topLinks = new Set(all.filter((a) => new Date(a.pubDate).getTime() >= Date.now() - 86400e3 && outlets(a) >= 3)
      .sort((a, b) => outlets(b) - outlets(a) || new Date(b.pubDate) - new Date(a.pubDate)).slice(0, 5)
      .flatMap((a) => (a.sourceLinks || []).map((sl) => sl.link)));
    const notTop = (c) => !c.links.some((l) => topLinks.has(l));
    const used = new Set(redis ? (await redis.smembers("puzzle:used")) || [] : []);
    const fresh = puzzleCandidates(all.filter((a) => new Date(a.pubDate).getTime() >= Date.now() - 48 * 3600e3));
    // 1. A fresh story that isn't a top story. 2. An earlier day's story from the pool.
    // 3. A fresh top story (its comparison stays shut on the site until the puzzle is played).
    const pool = (await readPool(redis)).filter((c) => !used.has(c.id) && notTop(c)).sort((x, y) => y.score - x.score || y.seen.localeCompare(x.seen));
    const pick = fresh.find((c) => notTop(c) && !used.has(c.id)) || pool[0] || fresh.find((c) => !used.has(c.id)) || fresh[0] || null;
    saved = pick ? { day, ...pick } : { day, none: true };
    if (pick && redis) { await redis.sadd("puzzle:used", pick.id); await redis.expire("puzzle:used", 120 * 86400); }
    if (redis) {
      // First one saved wins, so two simultaneous first visitors still agree.
      await redis.set(key, JSON.stringify(saved), { nx: true, ex: 3 * 86400 });
      const again = await redis.get(key);
      saved = typeof again === "string" ? JSON.parse(again) : again || saved;
    } else memory.set(key, saved);
  }
  if (saved.none) return { ok: false, day };
  const headlines = shuffle(saved.versions, day).map((v) => ({ title: v.title, link: v.link, source: v.source }));
  const outlets = [...saved.versions.map((v) => v.source)].sort();
  return { ok: true, day, recap: saved.recap, outlets, headlines, storyLinks: saved.links || saved.versions.map((v) => v.link) };
}

export async function renderPuzzle(req, res) {
  try {
    const p = await getPuzzle();
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
    res.json(p);
  } catch (e) {
    res.status(500).json({ ok: false, error: "No puzzle right now" });
  }
}
