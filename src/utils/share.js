// Share links for stories, plus the "caught up" line.
// A story link carries the headline, outlet, link and the other outlets' versions,
// with the signature the feed attached (article.shareKey), so the share page can trust it.

function base64url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function storyShareUrl(article) {
  if (!article?.shareKey) return null;
  const others = (article.sourceLinks || []).filter((sl) => sl.source !== article.source);
  const payload = {
    t: article.title,
    s: article.source,
    u: article.link,
    p: article.pubDate,
    r: (article.description || "").slice(0, 240),
    o: others.map((o) => [o.source, o.title || "", o.link]),
  };
  return `${window.location.origin}/s?d=${base64url(JSON.stringify(payload))}&k=${article.shareKey}`;
}

// Uses the phone's share sheet when there is one, otherwise copies to the clipboard.
// Resolves to "shared", "copied", or "" (cancelled or unavailable).
export async function shareOrCopy({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (e) {
      if (e?.name === "AbortError") return "";
    }
  }
  try {
    await navigator.clipboard.writeText([text, url].filter(Boolean).join(" "));
    return "copied";
  } catch {
    return "";
  }
}

export function caughtUpText(articles, hoursWindow) {
  const outlets = new Set(articles.map((a) => a.source)).size;
  const day = new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const span = hoursWindow <= 3 ? "the last 3 hours" : hoursWindow <= 12 ? "the last 12 hours" : "the last 24 hours";
  return `Caught up on ${day}: ${articles.length} stories from ${outlets} outlets in ${span}. No ads, no algorithm.`;
}
