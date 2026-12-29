// Counts this visit once a day as "new", "back" (within 7 days) or "lapsed" (longer).
// The only thing kept is the date of the last visit, in this browser. Nothing identifying
// is sent: just the one word, which the server adds to the day's totals.
const API_BASE = import.meta.env.VITE_API_URL || "";
const KEY = "cleanfeed-last-visit";

function localDay(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function recordVisit() {
  const today = localDay();
  let last = null;
  try { last = localStorage.getItem(KEY); } catch {}
  if (last === today) return;
  let visit = "new";
  if (last) {
    const days = (Date.parse(`${today}T12:00:00`) - Date.parse(`${last}T12:00:00`)) / 86400000;
    visit = days <= 7 ? "back" : "lapsed";
  }
  try { localStorage.setItem(KEY, today); } catch {}
  try {
    await fetch(`${API_BASE}/api/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visit }),
      keepalive: true,
    });
  } catch {}
}
