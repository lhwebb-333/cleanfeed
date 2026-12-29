// "New since you last looked": the time this browser last had Clean Feed open.
// Read once when the page loads, so the marker stays put while you read; saved again
// whenever you leave the page. It never leaves this device.
const KEY = "cleanfeed-last-seen";

function read() {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v > 0 && v < Date.now() ? v : null;
  } catch {
    return null;
  }
}

export const LAST_SEEN = typeof window === "undefined" ? null : read();

if (typeof window !== "undefined") {
  const save = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch {} };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") save(); });
  window.addEventListener("pagehide", save);
}
