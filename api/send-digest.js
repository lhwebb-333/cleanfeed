// Send daily digest email to all subscribers
// Triggered by Vercel Cron at 12:00 UTC (7:00 AM ET)
// Uses Resend (free: 100 emails/day)

// Only Vercel's scheduler may trigger a send. With CRON_SECRET set in the Vercel project,
// Vercel sends it as a Bearer token on cron calls; until then, fall back to its user agent.
function fromScheduler(req) {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers?.authorization === `Bearer ${secret}`;
  return String(req.headers?.["user-agent"] || "").startsWith("vercel-cron/");
}

// One send per UTC day, however many times the endpoint is called.
async function claimToday() {
  try {
    const { Redis } = await import("@upstash/redis");
    const redis = Redis.fromEnv();
    const day = new Date().toISOString().slice(0, 10);
    const first = await redis.set(`digest:sent:${day}`, String(Date.now()), { nx: true, ex: 60 * 60 * 36 });
    return first === "OK";
  } catch (err) {
    console.error("[Digest] Could not check today's send lock:", err.message);
    return true; // never block the daily send on a lock error
  }
}

export default async function handler(req, res) {
  try {
    if (!fromScheduler(req)) {
      return res.status(401).json({ ok: false, error: "Not authorized" });
    }
    if (!(await claimToday())) {
      return res.json({ ok: true, sent: 0, skipped: "Already sent today" });
    }

    // On the 1st of the month, Wander upkeep runs alongside the digest: check every site
    // and email the month's reader suggestions for review (see _lib/wander.js).
    const monthly = new Date().getUTCDate() === 1
      ? import("./_lib/wander.js").then((m) => m.runMonthly()).catch((e) => ({ error: e.message }))
      : null;
    // On Mondays, a check that story grouping, topics and duplicates haven't drifted
    // (see _lib/quality.js); the report goes to WANDER_REVIEW_EMAIL.
    const weekly = new Date().getUTCDay() === 1
      ? import("./_lib/quality.js").then((m) => m.runWeeklyCheck()).then(({ html, ...r }) => r).catch((e) => ({ error: e.message }))
      : null;
    const finish = async (status, body) => {
      if (monthly) body.wander = await monthly;
      if (weekly) body.weekly = await weekly;
      return res.status(status).json(body);
    };

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      return finish(500, { ok: false, error: "RESEND_API_KEY not configured" });
    }

    // Get subscriber list
    const { getAllSubscribers, generateUnsubToken } = await import("./subscribe.js");
    // One email per address, whatever capitalization an old entry was stored with.
    const emails = [...new Set((await getAllSubscribers()).map((e) => String(e).trim().toLowerCase()))];

    if (emails.length === 0) {
      return finish(200, { ok: true, sent: 0, message: "No subscribers" });
    }

    // Generate digest HTML
    const digestRes = await fetch("https://thecleanfeed.app/api/digest?format=json");
    const digestData = await digestRes.json();

    if (!digestData.ok || !digestData.html) {
      return finish(500, { ok: false, error: "Failed to generate digest" });
    }

    const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    let sent = 0;
    let failed = 0;
    let lastError = null;

    // Send to each subscriber (Resend free tier: 100/day)
    for (const email of emails.slice(0, 100)) {
      try {
        const token = generateUnsubToken(email);
        const unsubUrl = `https://thecleanfeed.app/api/subscribe?unsub=${token}&email=${encodeURIComponent(email)}`;
        const html = digestData.html.replace("%%UNSUB_URL%%", unsubUrl);

        const sendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "Clean Feed <digest@thecleanfeed.app>",
            to: email,
            subject: `Clean Feed — ${today}`,
            html,
          }),
        });

        const sendBody = await sendRes.text();
        if (sendRes.ok) {
          sent++;
        } else {
          console.error(`[Digest] Failed to send to ${email}: ${sendRes.status} ${sendBody}`);
          // Include error in response for debugging
          lastError = `${sendRes.status}: ${sendBody}`;
          failed++;
        }
      } catch (err) {
        console.error(`[Digest] Error sending to ${email}: ${err.message}`);
        failed++;
      }
    }

    console.log(`[Digest] Sent: ${sent}, Failed: ${failed}, Total subscribers: ${emails.length}`);
    return finish(200, { ok: true, sent, failed, total: emails.length, ...(lastError ? { lastError } : {}) });
  } catch (err) {
    console.error("[Digest] Error:", err.message);
    res.status(500).json({ ok: false, error: "Failed to send digest" });
  }
}
