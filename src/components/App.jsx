import { useState, useEffect, useRef } from "react";
import { Header } from "./Header";
import { FeedList } from "./FeedList";
import { About } from "./About";
import { DataBars } from "./DataBars";
import { TopicRibbon, FilterRibbon, TodayRibbon } from "./RibbonBar";
import { InstallPrompt } from "./InstallPrompt";
import { DigestSignup } from "./DigestSignup";
import { TopicRail } from "./TopicRail";
import { TopStories } from "./TopStories";
import { FrontPage } from "./FrontPage";
import { SetupShare, SetupOffer } from "./Setup";
import { POLITICS_WORDS, FAMILY_WORDS } from "../utils/setup";
import { loadPuzzle } from "../utils/puzzleLock";
import { SearchIcon, CloseIcon, DisclosureIcon } from "./Icons";
import { timeAgo } from "../utils/time";
import { useFeed } from "../hooks/useFeed";
import { usePullToRefresh } from "../hooks/usePullToRefresh";
import { useTheme } from "../hooks/useTheme";

export default function App() {
  const { theme, mode, toggle: toggleTheme } = useTheme();
  const [aboutOpen, setAboutOpen] = useState(false);
  const {
    articles, loading, refreshing, error, lastUpdated,
    enabledSources, toggleSource, enableAllSources, disableAllSources, sourceCounts,
    enabledCategories, toggleCategory, enableAllCats, topicCounts, topStories, beatStories, newCount, lastSeen,
    disabledSubSources, toggleSubSource,
    mutedKeywords, addMutedKeyword, removeMutedKeyword, clearMutedKeywords,
    selectedState, selectState, clearState,
    searchQuery, setSearchQuery, refresh,
    loadMore, hasMore, hoursWindow, setBriefMode,
    degradedSources,
  } = useFeed();

  const { pulling, pullDistance, triggered } = usePullToRefresh(refresh);
  const feedRef = useRef(null);
  const searchRef = useRef(null);
  const [tucked, setTucked] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [place, setPlace] = useState("");
  // The narrowest phones get a shorter search placeholder so it never clips.
  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 360px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 360px)");
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  const [toolbarH, setToolbarH] = useState(76);

  // Trial: a short front page first, with the full feed one tap away.
  const [view, setViewState] = useState(() => {
    try { return localStorage.getItem("cleanfeed-view") || "front"; } catch { return "front"; }
  });
  // Today's "Who wrote it?" loads with the page, so its story's comparison can stay shut
  // until it's played. thecleanfeed.app/who opens the Today panel at the puzzle.
  useEffect(() => { loadPuzzle(); }, []);
  const setView = (v) => {
    setViewState(v);
    try { localStorage.setItem("cleanfeed-view", v); } catch {}
    window.scrollTo({ top: Math.min(window.scrollY, (feedRef.current?.offsetTop || 0)), behavior: "smooth" });
  };
  // Searching always shows the full feed.
  const showFront = view === "front" && !searchQuery;

  // "/" jumps to search from anywhere; Escape clears it.
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // On phones the toolbar slides away while you read down and returns as soon as
  // you scroll up, so the controls stay one flick away without covering stories.
  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = window.scrollY;
        // Measure from the panel above: a stuck sticky bar reports its stuck position.
        const panel = document.querySelector(".cf-panel");
        const barH = feedRef.current?.offsetHeight || 0;
        const phone = window.matchMedia("(max-width: 640px)").matches;
        const pastBar = panel ? y > panel.offsetTop + panel.offsetHeight + barH + 120 : y > 400;
        const searching = document.activeElement === searchRef.current;
        if (!phone || !pastBar || searching) setTucked(false);
        else if (y > lastY + 6) setTucked(true);
        else if (y < lastY - 6) setTucked(false);
        lastY = y;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); };
  }, []);

  // The hour marks stick just below the toolbar, whatever height it wraps to.
  useEffect(() => {
    const el = feedRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setToolbarH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (searchQuery && feedRef.current) {
      feedRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [searchQuery]);

  const politicsWords = POLITICS_WORDS;
  const familyWords = FAMILY_WORDS;
  const politicsOn = mutedKeywords.some((kw) => politicsWords.includes(kw));
  const familyOn = mutedKeywords.some((kw) => familyWords.includes(kw));
  const togglePreset = (on, words) => (on ? words.forEach((kw) => removeMutedKeyword(kw)) : words.forEach((kw) => addMutedKeyword(kw)));

  // Design tokens -> CSS custom properties, so the stylesheet follows the theme.
  const c = theme.colors;
  const cssVars = {
    "--bg": c.bg, "--surface": c.surface, "--surface-hover": c.surfaceHover, "--raised": c.raised,
    "--border": c.border, "--border-subtle": c.borderSubtle,
    "--text": c.text, "--text-strong": c.textStrong, "--text-muted": c.textMuted, "--text-faint": c.textFaint, "--text-ghost": c.textGhost,
    "--accent": c.accent, "--accent-soft": c.accentSoft, "--accent-line": c.accentLine,
    "--up": c.up, "--down": c.down, "--warn": c.warn, "--error": c.error, "--glass": c.glass,
    "--serif": theme.fonts.serif, "--sans": theme.fonts.sans,
    "--toolbar-h": `${toolbarH}px`,
  };

  const presets = (
    <>
      <button className={`cf-chip${politicsOn ? " is-on" : ""}`} aria-pressed={politicsOn}
        onClick={() => togglePreset(politicsOn, politicsWords)}>
        <span className="cf-switch" aria-hidden="true" />Mute politics
      </button>
      <button className={`cf-chip${familyOn ? " is-on" : ""}`} aria-pressed={familyOn}
        onClick={() => togglePreset(familyOn, familyWords)}>
        <span className="cf-switch" aria-hidden="true" />Family mode
      </button>
    </>
  );

  const [shareNote, setShareNote] = useState("");
  const share = () => {
    const text = "I switched to Clean Feed: chronological news from Reuters, AP, BBC and NPR. No algorithm, no ads, no account. https://thecleanfeed.app";
    if (navigator.share) {
      navigator.share({ title: "Clean Feed", text, url: "https://thecleanfeed.app" }).catch(() => {});
    } else {
      navigator.clipboard.writeText(text).then(() => { setShareNote("Link copied"); setTimeout(() => setShareNote(""), 1800); });
    }
  };

  return (
    <div className={`cf-app cf-${mode}`} style={cssVars}>
      {pulling && (
        <div className="cf-pull" style={{ paddingTop: pullDistance - 30 }}>
          <div className={`cf-pull-dot${triggered ? " is-ready" : ""}`} style={{ transform: `rotate(${pullDistance * 3}deg)` }}>
            ↻
          </div>
        </div>
      )}

      <About open={aboutOpen} onClose={() => setAboutOpen(false)} />
      <SetupOffer />

      <Header
        refreshing={refreshing} onRefresh={refresh}
        mode={mode} onToggleTheme={toggleTheme} onAbout={() => setAboutOpen(true)}
        onPlace={setPlace}
        onDetectState={(stateCode) => {
          // Auto-select local state if not already set
          if (!selectedState) selectState(stateCode);
        }}
      />

      {/* Briefing panel: sources/topics/sports, markets, today, filters */}
      <div className={`cf-panel${panelOpen ? " is-open" : ""}`}>
        {/* Phones: the panel folds into one row so the first story shows on the first screen. */}
        <button className="cf-panel-toggle" aria-expanded={panelOpen} onClick={() => setPanelOpen((o) => !o)}>
          <DisclosureIcon open={panelOpen} />
          <span className="cf-panel-toggle-label">Markets, scores and filters</span>
          {mutedKeywords.length > 0 && <span className="cf-panel-toggle-note">{mutedKeywords.length} muted</span>}
        </button>
        <TopicRibbon
          enabledSources={enabledSources} toggleSource={toggleSource}
          enableAllSources={enableAllSources} disableAllSources={disableAllSources}
          sourceCounts={sourceCounts} selectedState={selectedState}
          disabledSubSources={disabledSubSources}
        />
        <DataBars />
        <TodayRibbon place={place} />
        <FilterRibbon
          mutedKeywords={mutedKeywords} onAddMuted={addMutedKeyword}
          onRemoveMuted={removeMutedKeyword} onClearMuted={clearMutedKeywords}
          selectedState={selectedState} onSelectState={selectState} onClearState={clearState}
        />
      </div>

      {/* Sticky toolbar */}
      <div className={`cf-toolbar${tucked ? " is-tucked" : ""}`} ref={feedRef}>
        <div className="cf-toolbar-inner">
          <label className="cf-search">
            <SearchIcon />
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { setSearchQuery(""); e.currentTarget.blur(); } }}
              placeholder={narrow ? "Search" : "Search headlines"}
              aria-label="Search headlines"
            />
            {searchQuery && (
              <button className="cf-search-clear" onClick={() => setSearchQuery("")} aria-label="Clear search">
                <CloseIcon />
              </button>
            )}
          </label>

          <div className="cf-toolbar-right">
            <span className="cf-presets-top">{presets}</span>
            {!showFront && <div className="cf-segmented" role="group" aria-label="Time window">
              {[3, 12, 24].map((h) => (
                <button key={h} className={hoursWindow === h ? "is-on" : ""} aria-pressed={hoursWindow === h}
                  onClick={() => setBriefMode(h)}>
                  {h}h
                </button>
              ))}
            </div>}
          </div>
        </div>
        <div className="cf-views" role="tablist" aria-label="View">
          <button role="tab" aria-selected={showFront} className={showFront ? "is-on" : ""} onClick={() => { setSearchQuery(""); setView("front"); }}>Front page</button>
          <button role="tab" aria-selected={!showFront} className={!showFront ? "is-on" : ""} onClick={() => setView("all")}>
            Every story{newCount > 0 && <span className="cf-views-new">{newCount > 99 ? "99+" : newCount} new</span>}
          </button>
          {/* A page of its own: this morning's edition, to read, print or follow by RSS. */}
          <a className="cf-views-link" href="/edition">Morning edition</a>
        </div>
        {!showFront && <TopicRail
          enabledCategories={enabledCategories} toggleCategory={toggleCategory} showAll={enableAllCats}
          counts={topicCounts} disabledSubSources={disabledSubSources} toggleSubSource={toggleSubSource}
          presets={presets}
        />}
      </div>

      {degradedSources.length > 0 && (
        <div className="cf-notice" role="status">
          {degradedSources.join(", ")} {degradedSources.length === 1 ? "is" : "are"} temporarily unavailable. Every other source is live.
        </div>
      )}

      <main className="cf-main">
        {showFront ? (
          <>
            <TopStories stories={topStories} />
            <FrontPage beats={beatStories.picks} total={beatStories.total} onEverything={() => setView("all")} />
          </>
        ) : (<>
        <div className="cf-feed-head">
          <h2 className="cf-feed-title">
            {searchQuery
              ? <>{articles.length} {articles.length === 1 ? "result" : "results"} for “{searchQuery}”</>
              : hoursWindow <= 3 ? "The last 3 hours" : hoursWindow <= 12 ? "The last 12 hours" : "The last 24 hours"}
          </h2>
          <p className="cf-feed-sub">
            {searchQuery ? "Matching headlines, newest first." : "Every story, newest first."}
            {lastUpdated && (
              <>
                {" "}
                <button className="cf-updated" onClick={refresh} disabled={refreshing} title="Refresh now">
                  {refreshing ? "Refreshing…" : `Updated ${timeAgo(lastUpdated.toISOString())}`}
                </button>
              </>
            )}
          </p>
        </div>

        <FeedList
          articles={articles} loading={loading} error={error} onRetry={refresh} hoursWindow={hoursWindow} lastSeen={lastSeen}
          more={hasMore && !loading ? (
            <div className="cf-more">
              <button className="cf-btn" onClick={loadMore}>Load earlier stories</button>
            </div>
          ) : null}
        />
        </>)}
      </main>

      <footer className="cf-footer">
        <div className="cf-footer-inner">
          <div className="cf-footer-col cf-footer-pledge">
            <p className="cf-footer-wordmark">Clean Feed</p>
            <p className="cf-footer-lede">No ads, no algorithm, no account. Everyone sees the same feed, in the order it was published.</p>
            <p className="cf-footer-small">
              Refreshes every 5 minutes. Opinion pieces are filtered out.{" "}
              <a href="/api/reader" target="_blank" rel="noopener noreferrer">Reader mode</a>
              {" · "}
              <a href="/edition">Morning edition</a>
              {" · "}
              <a href="/day">Past days</a>
              {" · "}
              <a href="/wander">Wander</a>
              {" · "}
              <a href="/how-it-works">How it works</a>
              {" · "}
              <a href="/classroom">For classrooms</a>
              {" · "}
              <a href="/embed/code">Put this on your site</a>
              {" · "}
              <SetupShare />
            </p>
          </div>
          <div className="cf-footer-col">
            <DigestSignup />
          </div>
        </div>
        <div className="cf-footer-inner cf-footer-base">
          <p className="cf-footer-sources">
            Reuters, AP News, BBC, NPR, The Hill, PBS, CSM, Bloomberg, DW, France 24, Ars Technica, MIT Tech Review, Nature, Phys.org, STAT News, KFF Health, FRED, SEC, BLS, Treasury, Fed{selectedState ? `, Local ${selectedState}` : ""}
          </p>
          <div className="cf-footer-actions">
            <a className="cf-btn cf-btn-quiet" href="https://buymeacoffee.com/lhwebb" target="_blank" rel="noopener noreferrer">Support Clean Feed</a>
            <button className="cf-btn cf-btn-quiet" onClick={share}>Share Clean Feed</button>
            <span className="cf-share-note" aria-live="polite">{shareNote}</span>
          </div>
        </div>
      </footer>

      <InstallPrompt />
    </div>
  );
}
