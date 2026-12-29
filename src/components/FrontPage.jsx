import { SOURCE_COLOR_MAP } from "../utils/sources";
import { timeAgo } from "../utils/time";

// Front page (trial): one line per topic with its top story, then a clear end.
export function FrontPage({ beats, total, onEverything }) {
  return (
    <>
      {beats.length > 0 && (
        <section className="cf-beats" aria-labelledby="cf-beats-title">
          <div className="cf-beats-mark">
            <h2 id="cf-beats-title" className="cf-top-title">Across the beats</h2>
            <p className="cf-top-sub">The top story in each topic, last 24 hours.</p>
          </div>
          <ol className="cf-beats-list">
            {beats.map(({ label, article: a }) => {
              const n = new Set((a.sourceLinks || []).map((sl) => sl.source)).size;
              return (
                <li key={label} className="cf-beat">
                  <div className="cf-beat-meta">
                    <span className="cf-beat-topic">{label}</span>
                    <span className="cf-source" style={{ "--src": SOURCE_COLOR_MAP[a.source] || "#6B7F8C" }}>
                      <span className="cf-source-dot" aria-hidden="true" />{a.source}
                    </span>
                    {n >= 2 && <span className="cf-beat-n">{n} outlets</span>}
                    <span className="cf-time">{timeAgo(a.pubDate)}</span>
                  </div>
                  <a className="cf-beat-title" href={a.link} target="_blank" rel="noopener noreferrer">{a.title}</a>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <div className="cf-front-end">
        <p className="cf-front-end-title">That's the front page.</p>
        <p className="cf-front-end-sub">Want more? {total} stories from the last 24 hours are in Every story, newest first.</p>
        <div className="cf-front-end-actions">
          <button className="cf-btn" onClick={onEverything}>See every story</button>
          <a className="cf-textbtn" href="/edition">Today's morning edition, to read or print</a>
        </div>
      </div>
    </>
  );
}
