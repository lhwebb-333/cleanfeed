import { useEffect, useState } from "react";
import { SOURCE_COLOR_MAP } from "../utils/sources";
import { shareOrCopy } from "../utils/share";
import { setPuzzleLock, loadPuzzle, answeredKey, puzzleWanted } from "../utils/puzzleLock";

// "Who wrote it?": match each real headline to the outlet that wrote it. One a day,
// the same for everyone. Your answers stay in this browser.
export function Puzzle() {
  const [p, setP] = useState(null);
  const [picks, setPicks] = useState({});
  const [checked, setChecked] = useState(false);
  const [note, setNote] = useState("");
  // Folded to one line in the Today panel until you tap Play (or arrive via /who).
  const [open, setOpen] = useState(puzzleWanted);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener("cleanfeed:puzzle", show);
    return () => window.removeEventListener("cleanfeed:puzzle", show);
  }, []);

  useEffect(() => {
    let live = true;
    loadPuzzle().then((d) => {
      if (!live || !d) return;
      setP(d);
      try {
        const saved = JSON.parse(localStorage.getItem(answeredKey(d.day)) || "null");
        if (saved) { setPicks(saved); setChecked(true); }
      } catch {}
    });
    return () => { live = false; };
  }, []);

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
    try { localStorage.setItem(answeredKey(p.day), JSON.stringify(picks)); } catch {}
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
    <section id="who" className="cf-who cf-who-panel" aria-labelledby="cf-who-title">
      <div className="cf-who-mark">
        <span id="cf-who-title" className="cf-discover-label">Who wrote it?</span>
        <p className="cf-who-intro">One story, {n} outlets. Match each headline to the outlet that wrote it. A new one every day.</p>
      </div>
      {!open ? (
        <div className="cf-who-fold">
          <button className="cf-btn" onClick={() => setOpen(true)}>{checked ? `You got ${score} of ${n}. See the answers` : "Play today's"}</button>
        </div>
      ) : (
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
      )}
    </section>
  );
}
