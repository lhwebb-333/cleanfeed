import { ArticleCard } from "./ArticleCard";
import { FinancialCard } from "./FinancialCard";
import { useState } from "react";
import { ShareIcon } from "./Icons";
import { caughtUpText, shareOrCopy } from "../utils/share";
import { timeAgo } from "../utils/time";

// The feed is strictly chronological, so we set it in time: every run of stories
// published within the same clock hour sits under one hour mark.
function hourKey(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return "unknown";
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`;
}

function hourLabel(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return { hour: "Earlier", suffix: "", day: "" };
  const h = d.getHours();
  const hour = String(h % 12 === 0 ? 12 : h % 12);
  const suffix = h < 12 ? "am" : "pm";
  const today = new Date();
  const yest = new Date(); yest.setDate(today.getDate() - 1);
  const same = (a, b) => a.toDateString() === b.toDateString();
  const day = same(d, today) ? "Today" : same(d, yest) ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "long" });
  return { hour, suffix, day };
}

function groupByHour(articles) {
  const groups = [];
  for (const a of articles) {
    const k = hourKey(a.pubDate);
    const last = groups[groups.length - 1];
    if (last && last.key === k) last.items.push(a);
    else groups.push({ key: k, items: [a] });
  }
  return groups;
}

export function FeedList({ articles, loading, error, onRetry, more = null, hoursWindow = 3, lastSeen = null }) {
  const [note, setNote] = useState("");
  if (loading) {
    return (
      <div className="cf-feed-state" aria-live="polite">
        <div className="cf-skeleton" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="cf-skeleton-row">
              <span style={{ width: "22%" }} />
              <span style={{ width: "86%", height: 18 }} />
              <span style={{ width: "64%", height: 18 }} />
            </div>
          ))}
        </div>
        <p className="cf-state-text">Gathering the latest from the wires</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="cf-feed-state" role="alert">
        <p className="cf-state-text cf-state-error">{error}</p>
        <button className="cf-btn" onClick={onRetry}>Try again</button>
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="cf-feed-state">
        <p className="cf-state-text">Nothing matches your filters. Widen the time window or unmute a topic.</p>
      </div>
    );
  }

  const groups = groupByHour(articles);
  let lastDay = null;
  // The first story you'd already have seen on your last visit (only when there's
  // something new above it).
  const seenIdx = lastSeen ? articles.findIndex((a) => new Date(a.pubDate).getTime() <= lastSeen) : -1;
  const seenFrom = seenIdx > 0 ? articles[seenIdx] : null;

  return (
    <div className="cf-feed">
      {groups.map((g) => {
        const { hour, suffix, day } = hourLabel(g.items[0].pubDate);
        const showDay = day !== lastDay;
        lastDay = day;
        return (
          <section key={g.key} className="cf-hour" aria-label={`${day}, ${hour} ${suffix}`}>
            <div className="cf-hour-mark">
              <div className="cf-hour-sticky">
                {showDay && <span className="cf-hour-day">{day}</span>}
                <span className="cf-hour-num">{hour}<span className="cf-hour-suffix">{suffix}</span></span>
                <span className="cf-hour-count">{g.items.length} {g.items.length === 1 ? "story" : "stories"}</span>
              </div>
            </div>
            <div className="cf-hour-items">
              {g.items.map((article, i) => [
                article === seenFrom && (
                  <div key="seen" className="cf-seen" role="note">
                    <span className="cf-seen-label">Your last visit, {timeAgo(new Date(lastSeen).toISOString())}</span>
                    <span className="cf-seen-sub">You've seen everything below this line.</span>
                  </div>
                ),
                article.type === "financial-data" ? (
                  <FinancialCard key={article.id || i} item={article} />
                ) : (
                  <ArticleCard key={article.id || article.link || i} article={article} />
                ),
              ])}
            </div>
          </section>
        );
      })}
      <div className="cf-caught-up">
        <span className="cf-caught-up-rule" aria-hidden="true" />
        <p className="cf-caught-up-title">You're caught up.</p>
        <p className="cf-caught-up-sub">That's everything the wires have published in this window. Go enjoy your day.</p>
        <div className="cf-caught-up-actions">
          <button className="cf-btn cf-btn-quiet" onClick={async () => {
            const text = caughtUpText(articles, hoursWindow);
            const r = await shareOrCopy({ title: "Clean Feed", text, url: window.location.origin });
            if (r === "copied") { setNote("Copied"); setTimeout(() => setNote(""), 1800); }
          }}>
            <ShareIcon size={15} /> {note || "Share that you're caught up"}
          </button>
          <a className="cf-textbtn" href="#digest">Get this every morning at 7 am</a>
        </div>
      </div>
      {more}
    </div>
  );
}
