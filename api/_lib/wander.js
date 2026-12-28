// Wander upkeep:
//  - suggestSite(): readers suggest a site (stored in Redis, rate-limited, no personal data kept).
//  - runMonthly(): on the 1st, check every site (hide the ones that stopped loading) and email
//    the month's suggestions for review, each with a one-tap "Add it" link.
//  - renderWanderAdd(): that link. Verifies the signature, then adds the site.
//  - wanderState(): approved additions and hidden sites, sent to the page with the Today data.
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import BASE_SITES from "./wander-sites.js";

const SITE = "https://thecleanfeed.app";
// Signing key. The built-in fallback is for local previews only: on Vercel, with no key
// configured, signing is switched off rather than done with a publicly known key.
const SECRET = process.env.SHARE_SECRET || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN
  || (process.env.VERCEL ? null : "cleanfeed-local-preview");
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

let redisPromise = null;
function getRedis() {
  // The project's Upstash keys may use either naming (Vercel KV integration: KV_REST_API_*).
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return Promise.resolve(null);
  if (!redisPromise) redisPromise = import("@upstash/redis").then(({ Redis }) => Redis.fromEnv()).catch(() => null);
  return redisPromise;
}
const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v);
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function normalizeUrl(raw = "") {
  let s = String(raw).trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".") || s.length > 300) return null;
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

// ---- Suggestions ----
export async function suggestSite({ url, note }, ip = "") {
  const clean = normalizeUrl(url);
  if (!clean) return { ok: false, error: "That doesn't look like a web address." };
  const redis = await getRedis();
  if (!redis) return { ok: true }; // local preview: accept and drop
  // At most 5 suggestions per visitor per day. The IP is hashed with the date and not stored.
  const day = new Date().toISOString().slice(0, 10);
  const who = createHash("sha256").update(`${ip}${day}wander`).digest("hex").slice(0, 16);
  const n = await redis.incr(`wander:rate:${day}:${who}`);
  await redis.expire(`wander:rate:${day}:${who}`, 60 * 60 * 26);
  if (n > 5) return { ok: false, error: "Thanks, that's plenty for today." };
  await redis.lpush("wander:suggestions", JSON.stringify({ url: clean, note: String(note || "").slice(0, 200), at: Date.now() }));
  await redis.ltrim("wander:suggestions", 0, 499);
  return { ok: true };
}

// ---- State sent to the page ----
export async function wanderState() {
  const redis = await getRedis();
  if (!redis) return { added: [], down: [] };
  try {
    const [approved, down] = await Promise.all([redis.hgetall("wander:approved"), redis.smembers("wander:down")]);
    return { added: Object.values(approved || {}).map(parse).filter((s) => s && s.url), down: down || [] };
  } catch {
    return { added: [], down: [] };
  }
}

// ---- Link checking ----
// A site counts as down only for real failures: no connection, not found, gone, or a
// parked domain. Bot challenges (Cloudflare's "Just a moment", 403, 429) mean it is up.
export async function probe(url) {
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { redirect: "follow", signal: controller.signal, headers: { "User-Agent": BROWSER_UA, Accept: "text/html,*/*" } });
    const status = res.status;
    let body = "";
    try { body = (await res.text()).slice(0, 8000); } catch {}
    const title = (body.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1] || "";
    const description = (body.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i) || body.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)/i) || [])[1] || "";
    const parked = /domain (is|may be) for sale|buy this domain|parked free|domain has expired/i.test(body);
    // Hard failures hide a site now. Server errors are "soft": scripts sometimes get them
    // from sites that work fine in a browser, so they only count if they repeat next month.
    const down = status === 404 || status === 410 || parked;
    const soft = !down && status >= 500;
    return { down, soft, status, title: title.trim(), description: description.trim() };
  } catch (e) {
    const code = e?.cause?.code || "";
    // Gone for real: the domain no longer exists, nothing is listening, or the certificate
    // has expired (visitors would hit a browser warning). Anything else (a closed socket,
    // a timeout) is what bot-wary sites do to scripts, so it is only "soft".
    const down = ["ENOTFOUND", "ECONNREFUSED", "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID"].includes(code);
    return { down, soft: !down, status: 0, title: "", description: "" };
  } finally {
    clearTimeout(t);
  }
}

async function pool(items, worker, size = 12) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await worker(items[k]); }
  }));
  return out;
}

// ---- One-tap approval links ----
const sign = (payload) => createHmac("sha256", SECRET).update(`wander-add\n${payload}`).digest("base64url").slice(0, 22);
function addLink(site) {
  const d = Buffer.from(JSON.stringify(site)).toString("base64url");
  return `${SITE}/wander/add?d=${d}&k=${sign(d)}`;
}

export async function renderWanderAdd(req, res) {
  const d = String(req.query.d || ""), k = String(req.query.k || "");
  const expected = SECRET ? sign(d) : "";
  const ok = !!SECRET && k.length > 0 && k.length === expected.length && timingSafeEqual(Buffer.from(k), Buffer.from(expected));
  let site = null;
  try { site = ok ? JSON.parse(Buffer.from(d, "base64url").toString("utf8")) : null; } catch {}
  let message;
  if (!site || !normalizeUrl(site.url)) {
    message = "That link isn't valid. Nothing was added.";
  } else {
    const redis = await getRedis();
    if (redis) {
      await redis.hset("wander:approved", { [site.url]: JSON.stringify({ tag: "reader", name: site.name, url: site.url, about: site.about }) });
      await redis.srem("wander:down", site.url);
    }
    message = `Added ${site.name} to Wander. It can come up for readers right away.`;
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Wander | Clean Feed</title>
<style>body{margin:0;background:#F1F2EE;color:#17222D;font:15px/1.6 Georgia,serif}main{max-width:520px;margin:15vh auto;padding:0 20px}a{color:#1E6F66}</style></head>
<body><main><p><strong>Clean Feed</strong></p><p>${esc(message)}</p><p><a href="${SITE}">Back to Clean Feed</a></p></main></body></html>`;
  return res.send ? res.send(html) : res.end(html);
}

// ---- The monthly run ----
export async function runMonthly() {
  const redis = await getRedis();
  const state = await wanderState();
  const all = [...BASE_SITES, ...state.added];

  // 1. Check every site; anything that fails is checked again a moment later.
  //    Hard failures twice in a row: hidden now. Soft failures: noted, and hidden only if
  //    the site was also noted last month.
  const first = await pool(all, (s) => probe(s.url));
  const retryIdx = all.map((_, i) => i).filter((i) => first[i].down || first[i].soft);
  const second = await pool(retryIdx.map((i) => all[i]), (s) => probe(s.url), 6);
  const lastSuspects = new Set(redis ? (await redis.smembers("wander:suspect")) || [] : []);
  const down = [], suspects = [];
  retryIdx.forEach((i, k) => {
    const url = all[i].url, r = second[k];
    if (r.down) down.push(url);
    else if (r.soft) { suspects.push(url); if (lastSuspects.has(url)) down.push(url); }
  });
  if (redis) {
    await redis.del("wander:down", "wander:suspect");
    if (down.length) await redis.sadd("wander:down", ...down);
    if (suspects.length) await redis.sadd("wander:suspect", ...suspects);
  }

  // 2. Gather this month's suggestions, skip ones already on the list, look each one up.
  let suggestions = [];
  if (redis) {
    suggestions = ((await redis.lrange("wander:suggestions", 0, -1)) || []).map(parse).filter(Boolean);
    await redis.del("wander:suggestions");
  }
  const known = new Set(all.map((s) => s.url.replace(/\/$/, "")));
  const unique = [];
  for (const s of suggestions) {
    const key = s.url.replace(/\/$/, "");
    if (known.has(key) || unique.some((u) => u.url.replace(/\/$/, "") === key)) continue;
    unique.push(s);
  }
  const looked = await pool(unique, async (s) => ({ ...s, ...(await probe(s.url)) }), 6);
  const reviewable = looked.filter((s) => !s.down);

  // 3. Email the review list (if anything to review and an address is configured).
  let emailed = false;
  const to = process.env.WANDER_REVIEW_EMAIL;
  if (to && process.env.RESEND_API_KEY && (reviewable.length || down.length)) {
    const month = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
    const items = reviewable.map((s) => {
      const name = s.title ? s.title.replace(/\s+/g, " ").slice(0, 80) : new URL(s.url).hostname;
      const about = (s.note || s.description || "").slice(0, 160);
      return `<li style="margin:0 0 18px"><a href="${esc(s.url)}" style="color:#17222D;font-weight:bold">${esc(name)}</a><br>
        <span style="color:#56616B">${esc(s.url)}</span>${about ? `<br><span style="color:#56616B">${esc(about)}</span>` : ""}<br>
        <a href="${esc(addLink({ name, url: s.url, about: about || name }))}" style="color:#1E6F66;font-weight:bold">Add it to Wander</a></li>`;
    }).join("");
    const html = `<div style="font:15px/1.5 Georgia,serif;color:#17222D;max-width:560px">
      <p><strong>Wander review, ${esc(month)}</strong></p>
      ${reviewable.length ? `<p>${reviewable.length} site${reviewable.length === 1 ? "" : "s"} suggested by readers this month. Tap "Add it to Wander" on any you like; nothing is added otherwise.</p><ol style="padding-left:18px">${items}</ol>` : "<p>No new suggestions this month.</p>"}
      <p style="color:#56616B">Link check: ${all.length - down.length} of ${all.length} sites load. ${down.length ? `Hidden until they come back: ${down.map(esc).join(", ")}` : "None hidden."}</p></div>`;
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "Clean Feed <digest@thecleanfeed.app>", to, subject: `Wander review: ${month}`, html }),
      });
      emailed = r.ok;
    } catch {}
  }
  return { checked: all.length, hidden: down.length, suggestions: suggestions.length, reviewable: reviewable.length, emailed };
}
