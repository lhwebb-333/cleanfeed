import { useEffect, useState } from "react";
import { SOURCE_COLOR_MAP } from "../utils/sources";
import { shareOrCopy } from "../utils/share";
import { setPuzzleLock } from "../utils/puzzleLock";

const API_BASE = import.meta.env.VITE_API_URL || "";

// "Who wrote it?": match each real headline to the outlet that wrote it. One a day,
// the same for everyone. Your answers stay in this browser.
export function Puzzle() {
  const [p, setP] = useState(null);
  const [picks, setPicks] = useState({});
  const [checked, setChecked] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`${API_BASE}/api/puzzle`).then((r) => r.json()).then((d) => {
      if (!live || !d?.ok) return;
      setP(d);
      let done = false;
      try {
        const saved = JSON.parse(localStorage.getItem(`cleanfeed-puzzle-${d.day}`) || "null");
        if (saved) { setPicks(saved); setChecked(true); done = true; }
      } catch {}
      setPuzzleLock(d.storyLinks, done);
    }).catch(() => {});
    // Off the front page there's no puzzle on screen, so nothing stays locked.
    return () => { live = false; setPuzzleLock([], true); };
  }, []);

  // thecleanfeed.app/who: once the stories above have loaded and the page has stopped
  // moving, bring the puzzle into view.
  useEffect(() => {
    if (!p || window.location.pathname !== "/who") return;
    let last = -1, steady = 0, tries = 0;
    const t = setInterval(() => {
      const el = document.getElementById("who");
      const y = el ? el.getBoundingClientRect().top + window.scrollY : -1;
      steady = y === last && document.querySelector(".cf-top, .cf-beat") ? steady + 1 : 0;
      last = y;
      if (steady >= 2 || ++tries > 40) { clearInterval(t); el?.scrollIntoView({ behavior: "smooth", block: "start" }); }
    }, 250);
    return () => clearInterval(t);
  }, [p]);

  if (!p) return null;
  const n = p.headlines.length;
  const choose = (i, outlet) => {
    if (checked) return;
    setPicks((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) if (next[k] === outlet) delete next[k];
      next[i] = outlet;
      return next;
    });
  };
  const allPicked = Object.keys(picks).length === n;
  const score = p.headlines.filter((h, i) => picks[i] === h.source).length;
  const check = () => {
    setChecked(true);
    setPuzzleLock(p.storyLinks, true);
    try { localStorage.setItem(`cleanfeed-puzzle-${p.day}`, JSON.stringify(picks)); } catch {}
  };
  const day = new Date(`${p.day}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const share = async () => {
    const r = await shareOrCopy({
      title: "Who wrote it?",
      text: `Who wrote it? ${day}: I matched ${score} of ${n} headlines to the outlets that wrote them.`,
      url: `${window.location.origin}/who`,
    });
    if (r === "copied") { setNote("Copied"); setTimeout(() => setNote(""), 1800); }
  };

  return (
    <section id="who" className="cf-who" aria-labelledby="cf-who-title">
      <div className="cf-who-mark">
        <h2 id="cf-who-title" className="cf-top-title">Who wrote it?</h2>
        <p className="cf-top-sub">One story, {n} outlets. Match each headline to the outlet that wrote it. A new one every day.</p>
      </div>
      <div className="cf-who-body">
        <ol className="cf-who-list">
          {p.headlines.map((h, i) => {
            const right = checked && picks[i] === h.source;
            return (
              <li key={i} className={`cf-who-item${checked ? (right ? " is-right" : " is-wrong") : ""}`}>
                <p className="cf-who-headline">
                  {checked ? <a href={h.link} target="_blank" rel="noopener noreferrer">{h.title}</a> : h.title}
                </p>
                {!checked ? (
                  <div className="cf-who-choices" role="group" aria-label={`Who wrote headline ${i + 1}?`}>
                    {p.outlets.map((o) => (
                      <button key={o} className={`cf-outlet${picks[i] === o ? " is-on" : ""}`} style={{ "--src": SOURCE_COLOR_MAP[o] || "#6B7F8C" }}
                        aria-pressed={picks[i] === o} onClick={() => choose(i, o)}>
                        <span className="cf-outlet-dot" aria-hidden="true" />{o}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="cf-who-answer">
                    {right ? <>Right: {h.source}</> : <>It was {h.source}. You said {picks[i] || "nothing"}.</>}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {!checked ? (
          <button className="cf-btn" disabled={!allPicked} onClick={check}>{allPicked ? "Check my answers" : `Pick an outlet for each headline`}</button>
        ) : (
          <div className="cf-who-result">
            <p className="cf-who-score">You got {score} of {n}.{score === n ? " Every one." : ""}</p>
            <div className="cf-who-actions">
              <button className="cf-btn cf-btn-quiet" onClick={share}>{note || "Share your result"}</button>
              <span className="cf-who-next">Tomorrow's story arrives at midnight Eastern.</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
