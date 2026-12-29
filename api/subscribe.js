// Email digest subscription — stores email for daily delivery
// Privacy: email stored only for delivery, never shared, one-click unsubscribe
// Storage: Upstash Redis (free tier: 10K commands/day, 256MB)

import { Redis } from "@upstash/redis";
import crypto from "crypto";
import { suggestSite } from "./_lib/wander.js";

// Initialize Redis — uses UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
// from Vercel environment variables (auto-added when you connect the database)
let redis;
try {
  redis = Redis.fromEnv();
} catch {
  console.warn("[Subscribe] Upstash not configured — falling back to in-memory (data will not persist)");
  redis = null;
}

// In-memory fallback for local dev / before Upstash is connected
const memoryFallback = new Map();

async function getSubscriber(email) {
  if (redis) {
    return redis.get(`sub:${email}`);
  }
  return memoryFallback.get(email) || null;
}

async function setSubscriber(email, data) {
  if (redis) {
    // Store subscriber data + add to the subscriber set for enumeration
    await redis.set(`sub:${email}`, data);
    await redis.sadd("subscribers", email);
  } else {
    memoryFallback.set(email, data);
  }
}

async function deleteSubscriber(email) {
  if (redis) {
    await redis.del(`sub:${email}`);
    await redis.srem("subscribers", email);
  } else {
    memoryFallback.delete(email);
  }
}

async function getSubscriberCount() {
  if (redis) {
    return redis.scard("subscribers");
  }
  return memoryFallback.size;
}

async function getAllSubscribers() {
  if (redis) {
    const emails = await redis.smembers("subscribers");
    return emails || [];
  }
  return [...memoryFallback.keys()];
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function generateUnsubToken(email) {
  return crypto.createHash("sha256").update(email + (process.env.UNSUB_SALT || "cleanfeed")).digest("hex").slice(0, 16);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "https://thecleanfeed.app");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    if (req.method === "POST") {
      // Wander: a reader suggesting a site (the small box in the Today panel).
      if (req.body && req.body.suggest !== undefined) {
        const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || "";
        const r = await suggestSite({ url: req.body.suggest, note: req.body.note }, ip);
        return res.status(r.ok ? 200 : 400).json(r);
      }
      // Visit count: once a day the browser says whether this is a new, returning or lapsed
      // visit (see src/utils/visit.js). Each address is counted once a day, by a hash that's
      // thrown away after two days.
      if (req.body && req.body.visit !== undefined) {
        const kind = ["new", "back", "lapsed"].includes(req.body.visit) ? req.body.visit : "new";
        if (redis) try {
          const day = new Date().toISOString().split("T")[0];
          const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
          const hash = crypto.createHash("sha256").update(ip + day).digest("hex").slice(0, 12);
          const isNew = await redis.sadd(`visitors:${day}`, hash);
          if (isNew) {
            const p = redis.pipeline();
            p.incr(`views:${day}`);
            p.hincrby(`visits:${day}`, kind, 1);
            p.expire(`visits:${day}`, 60 * 60 * 24 * 60);
            p.expire(`visitors:${day}`, 172800);
            await p.exec();
          }
        } catch (e) {
          console.warn("[Visit] not counted:", e.message);
        }
        return res.json({ ok: true });
      }

      const { email } = req.body || {};

      if (!email || !isValidEmail(email)) {
        return res.status(400).json({ ok: false, error: "Valid email required" });
      }

      const normalized = email.trim().toLowerCase();

      // Check if already subscribed
      const existing = await getSubscriber(normalized);
      if (existing) {
        return res.json({ ok: true, message: "Already subscribed" });
      }

      const token = generateUnsubToken(normalized);
      await setSubscriber(normalized, {
        email: normalized,
        subscribedAt: new Date().toISOString(),
        unsubToken: token,
      });

      const count = await getSubscriberCount();
      console.log(`[Subscribe] New: ${normalized} (total: ${count})`);

      return res.json({
        ok: true,
        message: "Subscribed. You'll receive the daily digest at 7:00 AM ET.",
      });
    }

    // Unsubscribe via GET (for email link clicks)
    if (req.method === "GET") {
      const { unsub, email } = req.query;
      if (unsub && email) {
        const normalized = email.trim().toLowerCase();
        const expectedToken = generateUnsubToken(normalized);

        if (unsub === expectedToken) {
          await deleteSubscriber(normalized);
          console.log(`[Subscribe] Unsubscribed: ${normalized}`);
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          return res.send(`<!DOCTYPE html><html><body style="font-family:Georgia,serif;max-width:400px;margin:60px auto;text-align:center;color:#ddd;background:#0d0d0d;padding:20px;">
            <h1 style="font-family:monospace;font-size:14px;letter-spacing:0.15em;">CLEAN FEED</h1>
            <p style="margin-top:20px;">You've been unsubscribed.</p>
            <p style="color:#888;font-size:13px;">No hard feelings. The feed is always here.</p>
            <a href="https://thecleanfeed.app" style="color:#888;font-size:12px;">Back to Clean Feed</a>
          </body></html>`);
        }
        return res.status(400).send("Invalid unsubscribe link");
      }

      // Health check mode — /api/subscribe?health
      const queryKeys = Object.keys(req.query || {});
      if (queryKeys.includes("health")) {
        return runHealthCheck(res);
      }

      // Stats endpoint — subscriber count + page view analytics
      const count = await getSubscriberCount();
      let views = {};
      let returning = null;
      if (redis) {
        try {
          const today = new Date().toISOString().split("T")[0];
          const yesterday = new Date(Date.now() - 86400000).toISOString().split("T")[0];
          const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0];
          const [todayViews, yesterdayViews] = await Promise.all([
            redis.get(`views:${today}`),
            redis.get(`views:${yesterday}`),
          ]);
          // Get last 7 days
          const days = [];
          for (let i = 0; i < 7; i++) {
            const d = new Date(Date.now() - i * 86400000).toISOString().split("T")[0];
            days.push(d);
          }
          const dayCounts = await Promise.all(days.map((d) => redis.get(`views:${d}`)));
          const weekTotal = dayCounts.reduce((sum, v) => sum + (parseInt(v) || 0), 0);
          // Share of this week's visits that came back within a week of the last one.
          const kinds = await Promise.all(days.map((d) => redis.hgetall(`visits:${d}`)));
          const sum = (k) => kinds.reduce((t, h) => t + (parseInt(h?.[k]) || 0), 0);
          const counted = sum("new") + sum("back") + sum("lapsed");
          returning = counted ? { week: Math.round((sum("back") / counted) * 100), counted } : null;
          views = {
            today: parseInt(todayViews) || 0,
            yesterday: parseInt(yesterdayViews) || 0,
            week: weekTotal,
            daily: Object.fromEntries(days.map((d, i) => [d, parseInt(dayCounts[i]) || 0])),
          };
        } catch {}
      }
      return res.json({
        ok: true,
        subscribers: count,
        persistent: !!redis,
        views,
        returning,
      });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    console.error("[Subscribe] Error:", err.message);
    res.status(500).json({ ok: false, error: "Subscription failed" });
  }
}

// Health check — verifies all critical feeds are working
// Pings healthchecks.io on success, /fail on degraded
const HC_PING = "https://hc-ping.com/c701a064-53bd-44d0-b6a4-96ee4ace9552";

async function runHealthCheck(res) {
  const { fetchSource, SOURCES } = await import("./_lib/shared.js");
  const start = Date.now();
  const checks = [];
  const failures = [];

  for (const key of Object.keys(SOURCES)) {
    try {
      const articles = await fetchSource(key);
      checks.push({ source: key, ok: articles.length > 0, count: articles.length });
      if (articles.length === 0) failures.push(`${key}: 0 articles`);
    } catch (err) {
      checks.push({ source: key, ok: false, error: err.message });
      failures.push(`${key}: ${err.message}`);
    }
  }

  try {
    const marketsRes = await fetch("https://thecleanfeed.app/api/markets");
    const markets = await marketsRes.json();
    checks.push({ source: "markets", ok: markets.ok, count: markets.indices?.length || 0 });
    if (!markets.ok) failures.push("markets: not ok");
  } catch (err) {
    checks.push({ source: "markets", ok: false, error: err.message });
    failures.push(`markets: ${err.message}`);
  }

  const duration = Date.now() - start;
  const allOk = failures.length === 0;

  try {
    if (allOk) {
      await fetch(HC_PING);
    } else {
      await fetch(`${HC_PING}/fail`, {
        method: "POST",
        body: failures.join("\n"),
        headers: { "Content-Type": "text/plain" },
      });
    }
  } catch {}

  console.log(`[Health] ${allOk ? "healthy" : "degraded"} — ${duration}ms, failures: ${failures.length}`);
  res.setHeader("Cache-Control", "no-store");
  return res.json({ ok: allOk, status: allOk ? "healthy" : "degraded", duration: `${duration}ms`, failures, checks });
}

// Export for use by the digest cron job
export { getAllSubscribers, getSubscriber, generateUnsubToken };
