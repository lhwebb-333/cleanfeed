import { useState } from "react";
import { WANDER_SITES, nextWander } from "../utils/wander";

const API_BASE = import.meta.env.VITE_API_URL || "";

// Wander: a random hand-picked corner of the web, in the spirit of the old StumbleUpon.
// `state` comes with the Today data: sites approved from reader suggestions, and sites
// hidden because they stopped loading.
export function WanderCard({ state }) {
  const down = new Set(state?.down || []);
  // Phones skip sites that need a mouse or keyboard, or that push visitors to an app store.
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const list = [...WANDER_SITES, ...(state?.added || [])].filter((s) => !down.has(s.url) && !(touch && s.desktop));
  const [last, setLast] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState("");

  if (!list.length) return null;

  const go = () => {
    const site = nextWander(list);
    setLast(site);
    window.open(site.url, "_blank", "noopener");
  };

  const send = async (e) => {
    e.preventDefault();
    setStatus("sending");
    try {
      const res = await fetch(`${API_BASE}/api/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suggest: url }),
      });
      const data = await res.json();
      if (data.ok) { setStatus("thanks"); setUrl(""); }
      else setStatus(data.error || "That didn't go through. Try again.");
    } catch {
      setStatus("That didn't go through. Try again.");
    }
  };

  return (
    <div className="cf-wander">
      <div className="cf-wander-main">
        <span className="cf-discover-label">Wander</span>
        <p className="cf-wander-line">
          {last
            ? <>Last stop: <a href={last.url} target="_blank" rel="noopener noreferrer">{last.name}</a>. {last.about}</>
            : `One of ${list.length} hand-picked corners of the web, at random.`}
        </p>
      </div>
      <button className="cf-btn cf-wander-go" onClick={go}>{last ? "Somewhere else" : "Take me somewhere"}</button>
      <div className="cf-wander-suggest">
        {!suggesting ? (
          <>
            <a className="cf-textbtn" href="/wander">See all {list.length}</a>
            <button className="cf-textbtn" onClick={() => setSuggesting(true)}>Suggest a site</button>
          </>
        ) : status === "thanks" ? (
          <span>Thanks. Suggestions are reviewed once a month.</span>
        ) : (
          <form className="cf-suggest" onSubmit={send}>
            <input type="text" inputMode="url" autoComplete="off" placeholder="Site address" aria-label="Site address"
              value={url} onChange={(e) => { setUrl(e.target.value); if (status !== "sending") setStatus(""); }} required maxLength={300} />
            <button className="cf-textbtn" type="submit" disabled={status === "sending"}>Send</button>
            {status && status !== "sending" && <span className="cf-suggest-error" role="status">{status}</span>}
          </form>
        )}
      </div>
    </div>
  );
}
