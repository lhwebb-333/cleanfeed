// The morning email (see _lib/edition.js). send-digest fetches this with ?format=json.
// It renders the day's saved morning edition, so the email matches thecleanfeed.app/edition.
import { getEdition, renderEmail } from "./_lib/edition.js";

const cache = { data: null, ts: 0 };
const CACHE_TTL = 10 * 60 * 1000;

export default async function handler(req, res) {
  try {
    const format = req.query.format || "html";
    if (!cache.data || Date.now() - cache.ts >= CACHE_TTL) {
      const d = await getEdition(null, { create: true });
      const html = renderEmail(d);
      cache.data = { html, json: { ok: true, articleCount: d.storyCount, html } };
      cache.ts = Date.now();
    }
    if (format === "json") return res.json(cache.data.json);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "s-maxage=900, stale-while-revalidate=1800");
    res.send(cache.data.html);
  } catch (err) {
    console.error("[Digest] Error:", err.message);
    res.status(500).json({ ok: false, error: "Failed to generate digest" });
  }
}
