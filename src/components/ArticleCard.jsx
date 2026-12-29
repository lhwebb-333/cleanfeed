import { useState } from "react";
import { LayersIcon, ChevronIcon, ShareIcon } from "./Icons";
import { storyShareUrl, shareOrCopy } from "../utils/share";
import { timeAgo } from "../utils/time";
import { getSourceColor } from "../utils/sources";
import { CATEGORIES } from "../utils/sources";
import { usePuzzleLocked } from "../utils/puzzleLock";

const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

const SOURCE_INFO = {
  "Reuters": "International wire service, founded 1851. Part of Thomson Reuters. Governed by the Thomson Reuters Trust Principles.",
  "AP News": "Independent, non-profit wire service, founded 1846. Cooperative owned by its member newspapers and broadcasters.",
  "BBC": "British Broadcasting Corporation. Public service broadcaster funded by UK license fees. Editorially independent from government.",
  "NPR": "National Public Radio. Non-profit media organization funded by member stations, grants, and listeners.",
  "Phys.org": "Science news aggregator publishing press releases from universities and research institutions.",
  "Nature": "Premier peer-reviewed scientific journal, published since 1869. Part of Springer Nature.",
  "KFF Health": "Kaiser Family Foundation Health News. Non-profit, non-partisan health policy journalism.",
  "STAT News": "Health and medicine newsroom covering pharma, biotech, and health policy.",
  "Ars Technica": "Technology publication known for in-depth, technically accurate reporting. Founded 1998.",
  "MIT Tech Review": "Published by MIT since 1899. Covers emerging technologies and their impact.",
  "FRED": "Federal Reserve Economic Data. Official data from the St. Louis Federal Reserve Bank.",
  "BLS": "Bureau of Labor Statistics. U.S. government agency tracking employment, prices, and productivity.",
  "Treasury": "U.S. Department of the Treasury. Official fiscal data and interest rate information.",
  "SEC": "Securities and Exchange Commission. U.S. government agency overseeing markets and protecting investors.",
  "Fed": "Federal Reserve System. U.S. central bank responsible for monetary policy.",
  "Smithsonian": "Smithsonian Magazine. Published by the Smithsonian Institution. Covers history, science, culture, and innovation.",
  "Atlas Obscura": "The definitive guide to the world's hidden wonders. Covers curious places, unexpected history, and gastronomy.",
  "CSM": "The Christian Science Monitor. Nonprofit, secular newsroom founded 1908. Consistently rated center on media bias charts. Known for context-heavy, adjective-neutral reporting.",
  "Bloomberg": "Bloomberg News. Data-driven financial and economic wire service. Prioritizes speed and raw data over narrative.",
  "The Hill": "The Hill. Premier US politics and policy publication. Rated Center by Ad Fontes, AllSides, and MBFC — consensus center across all three major raters.",
  "PBS": "PBS NewsHour. Publicly funded US broadcaster. Rated Center / High Reliability. Long-form reporting that other outlets cite.",
  "DW": "Deutsche Welle. Germany's international broadcaster. Editorially independent by law. Non-Anglosphere perspective on world events.",
  "France 24": "France 24. French public broadcaster (France Medias Monde). Strong coverage of Middle East, Africa, and the Americas.",
};

function descriptionDuplicatesTitle(title = "", desc = "") {
  if (!desc || !title) return false;
  const normTitle = title.toLowerCase().replace(/[^a-z0-9]/g, "");
  const normDesc = desc.toLowerCase().replace(/[^a-z0-9]/g, "");
  // Only suppress if description is essentially JUST the title (within 30 chars extra)
  if (normTitle.length > 15 && normDesc.startsWith(normTitle) && normDesc.length < normTitle.length + 30) return true;
  return false;
}

function clockTime(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d)) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
}

export function ArticleCard({ article, compact = false }) {
  const [arcOpen, setArcOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const color = getSourceColor(article.source) || article.color || "#7A848D";
  // One entry per outlet: the feed can list the same outlet more than once for a story.
  const links = [];
  for (const sl of article.sourceLinks || []) if (!links.some((x) => x.source === sl.source)) links.push(sl);
  const others = links.filter((sl) => sl.source !== article.source);
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  const canCompare = others.length > 0 && links.every((sl) => sl.title);
  // Today's "Who wrote it?" story keeps its comparison shut until the puzzle is played.
  const locked = usePuzzleLocked(article);
  const shareUrl = storyShareUrl(article);
  const onShare = async (e) => {
    stop(e);
    const result = await shareOrCopy({ title: article.title, text: `${article.title} (${article.source})`, url: shareUrl });
    if (result === "copied") { setShareNote("Link copied"); setTimeout(() => setShareNote(""), 1800); }
  };

  return (
    <article className={`cf-card${compact ? " cf-card-compact" : ""}`} style={{ "--src": color }}>
      <div className="cf-meta">
        <span className="cf-source" title={SOURCE_INFO[article.source] || ""}>
          <span className="cf-source-dot" aria-hidden="true" />
          {article.source}
        </span>
        {article.category && <span className="cf-category">{CATEGORY_LABEL[article.category] || article.category}</span>}
        {article.serendipity && <span className="cf-badge cf-badge-discover">Discover</span>}
        <time className="cf-time" dateTime={article.pubDate} title={clockTime(article.pubDate)}>
          {timeAgo(article.pubDate)}
        </time>
        {shareUrl && (
          <button className="cf-share" onClick={onShare} aria-label="Share this story" title="Share this story">
            <ShareIcon />
            {shareNote && <span className="cf-card-note" role="status">{shareNote}</span>}
          </button>
        )}
      </div>

      <h2 className="cf-headline">
        <a href={article.link} target="_blank" rel="noopener noreferrer" className="cf-headline-link">
          {article.title}
        </a>
      </h2>

      {article.description && !descriptionDuplicatesTitle(article.title, article.description) && (
        <p className="cf-dek">
          {article.description}
          {article.description.length >= 240 ? "…" : ""}
        </p>
      )}

      {links.length > 1 && (
        <div className="cf-coverage">
          {canCompare && locked ? (
            <a className="cf-coverage-btn" href="#who" onClick={(e) => { stop(e); e.preventDefault(); document.getElementById("who")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
              <span className="cf-dots" aria-hidden="true">
                {links.slice(0, 5).map((sl) => <span key={sl.source} style={{ "--src": getSourceColor(sl.source) }} />)}
              </span>
              <span className="cf-coverage-n">{links.length} outlets</span>
              <span className="cf-coverage-cta">Answers in today's Who wrote it?</span>
            </a>
          ) : canCompare ? (
            // One control: the outlets' colours, the count, and a way in to compare.
            <button className="cf-coverage-btn" aria-expanded={compareOpen}
              aria-label={`Compare how ${links.length} outlets headlined this story`}
              onClick={(e) => { stop(e); setCompareOpen(!compareOpen); }}>
              <span className="cf-dots" aria-hidden="true">
                {links.slice(0, 5).map((sl) => <span key={sl.source} style={{ "--src": getSourceColor(sl.source) }} />)}
              </span>
              <span className="cf-coverage-n">{links.length} outlets</span>
              <span className="cf-coverage-cta">Compare headlines</span>
              <ChevronIcon open={compareOpen} />
            </button>
          ) : (
            <>
              <span className="cf-coverage-count"><LayersIcon /> Reported by {links.length} outlets</span>
              {others.map((sl) => (
                <a key={sl.source} href={sl.link} target="_blank" rel="noopener noreferrer"
                  className="cf-coverage-link" style={{ "--src": getSourceColor(sl.source) }}>
                  {sl.source}
                </a>
              ))}
            </>
          )}
          {compareOpen && !locked && (
            <ol className="cf-compare">
              {links.map((sl) => (
                <li key={sl.source} style={{ "--src": getSourceColor(sl.source) }}>
                  <span className="cf-compare-src"><span className="cf-source-dot" aria-hidden="true" />{sl.source}
                    {sl.pubDate && <span className="cf-compare-time">{timeAgo(sl.pubDate)}</span>}
                  </span>
                  <a href={sl.link} target="_blank" rel="noopener noreferrer">{sl.title}</a>
                </li>
              ))}
              <li className="cf-compare-share">
                {shareUrl && (
                  <button className="cf-btn cf-btn-quiet" onClick={async (e) => {
                    stop(e);
                    const names = links.map((sl) => sl.source);
                    const who = names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", ").replace(/, ([^,]*)$/, " and $1");
                    const r = await shareOrCopy({ title: article.title, text: `How ${who} headlined it:`, url: shareUrl });
                    if (r === "copied") { setShareNote("Link copied"); setTimeout(() => setShareNote(""), 1800); }
                  }}>
                    <ShareIcon size={15} /> Share this comparison
                  </button>
                )}
                <button className="cf-textbtn" onClick={(e) => {
                  stop(e);
                  // One at a time, so the browser's popup blocker lets them through.
                  links.forEach((sl, i) => setTimeout(() => window.open(sl.link, "_blank"), i * 300));
                }}>
                  Open all {links.length}
                </button>
              </li>
            </ol>
          )}
        </div>
      )}

      {article.storyArc && (
        <div className="cf-arc">
          <button className="cf-arc-toggle" onClick={(e) => { stop(e); setArcOpen(!arcOpen); }} aria-expanded={arcOpen}>
            Developing story: {article.storyArc.dayCount} days, {article.storyArc.articleCount} reports
            <ChevronIcon open={arcOpen} />
          </button>
          {arcOpen && (
            <ol className="cf-arc-list">
              {article.storyArc.timeline.map((t, i) => (
                <li key={i}>
                  <span className="cf-arc-date">{t.date}</span>
                  <a href={t.link} target="_blank" rel="noopener noreferrer">{t.title}</a>
                  <span className="cf-arc-src">{t.source}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </article>
  );
}
