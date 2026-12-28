import { useState } from "react";
import { ArticleCard } from "./ArticleCard";

const HIDE_KEY = "cleanfeed-top-hidden";

// Today's biggest stories, pinned above the hour-by-hour feed: the stories the most
// outlets covered in the last 24 hours. Readers who check in often can fold it away.
export function TopStories({ stories }) {
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(HIDE_KEY) === "1"; } catch { return false; }
  });
  if (!stories.length) return null;

  const toggle = () => {
    const next = !hidden;
    setHidden(next);
    try { next ? localStorage.setItem(HIDE_KEY, "1") : localStorage.removeItem(HIDE_KEY); } catch {}
  };

  return (
    <section className={`cf-top${hidden ? " is-hidden" : ""}`} aria-labelledby="cf-top-title">
      <div className="cf-top-mark">
        <h2 id="cf-top-title" className="cf-top-title">Today's biggest stories</h2>
        <p className="cf-top-sub">The {stories.length} stories the most outlets covered in the last 24 hours.</p>
        <button className="cf-textbtn cf-top-toggle" onClick={toggle} aria-expanded={!hidden}>
          {hidden ? "Show" : "Hide"}
        </button>
      </div>
      {!hidden && (
        <div className="cf-top-items">
          {stories.map((a) => <ArticleCard key={a.id || a.link} article={a} compact />)}
        </div>
      )}
    </section>
  );
}
