import { useState, useEffect, useRef } from "react";
import { useTheme } from "../hooks/useTheme";
import { DisclosureIcon } from "./Icons";
import { WanderCard } from "./WanderCard";
import { SOURCES, ALL_SUBSOURCE_NAMES, getSourceColor } from "../utils/sources";
import { resolveState, US_STATES, LOCAL_COLOR } from "../utils/stateSources";
import { POLITICS_WORDS, FAMILY_WORDS } from "../utils/setup";
import { Puzzle } from "./Puzzle";

const API_BASE = import.meta.env.VITE_API_URL || "";

const LEAGUE_COLORS = {
  NFL: "#013369", NBA: "#C9082A", MLB: "#002D72", NHL: "#A2AAAD",
  NCAAM: "#FF6B00", NCAAF: "#FF6B00", EPL: "#3D195B", F1: "#E10600", PGA: "#00543E",
};
function leagueColor(league, fallback) { return LEAGUE_COLORS[league] || fallback; }

const SUB_SET = new Set(ALL_SUBSOURCE_NAMES);

export function SourceRibbon({
  enabledSources, toggleSource, enableAllSources, disableAllSources, sourceCounts, selectedState,
}) {
  const { theme } = useTheme();
  const localName = selectedState ? `Local ${selectedState}` : null;
  const primarySources = SOURCES;
  const allSources = localName
    ? [...primarySources, { key: "local", name: localName, color: getSourceColor(localName) }]
    : primarySources;

  return (
    <div style={{
            borderBottom: `1px solid ${theme.colors.border}`,
    }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 5,
        padding: `3px ${theme.spacing.lg}px`,
        overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        minHeight: 44,
      }}>
        <span style={lblStyle(theme)}>Sources</span>
        {allSources.map((s) => {
          const on = enabledSources.has(s.name);
          return (
            <button key={s.key} onClick={() => toggleSource(s.name)} style={{
              ...pillBase(theme),
              border: on ? `1px solid ${s.color}50` : `1px solid ${theme.colors.border}`,
              background: on ? s.color + "15" : "transparent",
              color: on ? s.color : theme.colors.textFaint,
              opacity: on ? 1 : 0.5,
            }}>
              {s.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// "Halftime" while live, "Final" (plus the day if it wasn't today), or the local kickoff time.
function gameStatus(g) {
  if (g.isLive) return g.statusDetail || "Live";
  const d = new Date(g.startTime);
  if (isNaN(d)) return g.statusDetail || "";
  const today = new Date().toDateString() === d.toDateString();
  const day = d.toLocaleDateString("en-US", { weekday: "short" });
  if (g.isComplete) return today ? "Final" : `Final, ${day}`;
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(" AM", " am").replace(" PM", " pm");
  return today ? time : `${day} ${time}`;
}

export function TopicRibbon({
  enabledSources, toggleSource, enableAllSources, disableAllSources, sourceCounts, selectedState,
  disabledSubSources,
}) {
  const { theme } = useTheme();
  const [openSection, setOpenSection] = useState(null); // "sources" | "scores" | null (topics live in the toolbar rail)
  const [expandedLeague, setExpandedLeague] = useState(null);
  const [scores, setScores] = useState(null);

  const localName = selectedState ? `Local ${selectedState}` : null;
  const primarySources = SOURCES;
  const allSources = localName
    ? [...primarySources, { key: "local", name: localName, color: getSourceColor(localName) }]
    : primarySources;

  const activeSourceCount = allSources.filter((s) => enabledSources.has(s.name)).length;
  // Count active sub-sources too (specialty outlets shown in topic dropdowns)
  const activeSubSourceCount = ALL_SUBSOURCE_NAMES.filter((n) => !disabledSubSources?.has(n)).length;
  const totalActiveSourceCount = activeSourceCount + activeSubSourceCount;
  const totalSourceCount = allSources.length + ALL_SUBSOURCE_NAMES.length;

  // Fetch scores
  useEffect(() => {
    let c = false;
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/api/scores`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && !c) setScores(data);
      } catch {}
    }
    load();
    const i = setInterval(load, 2 * 60 * 1000);
    return () => { c = true; clearInterval(i); };
  }, []);

  // This week only: anything live, finals from the last 3 days, games in the next 4.
  // Live first, then upcoming soonest, then the most recent finals.
  const now = Date.now();
  const DAY = 24 * 60 * 60 * 1000;
  const inWeek = (g) => {
    if (g.isLive) return true;
    const t = new Date(g.startTime).getTime();
    if (isNaN(t)) return true;
    return g.isComplete ? t >= now - 3 * DAY : t <= now + 4 * DAY && t >= now - DAY;
  };
  const rank = (g) => (g.isLive ? 0 : g.isComplete ? 2 : 1);
  const gamesByLeague = {};
  for (const g of (scores?.games || []).filter(inWeek)) {
    if (!gamesByLeague[g.league]) gamesByLeague[g.league] = [];
    gamesByLeague[g.league].push(g);
  }
  for (const list of Object.values(gamesByLeague)) {
    list.sort((a, b) => {
      const r = rank(a) - rank(b);
      if (r) return r;
      const ta = new Date(a.startTime).getTime(), tb = new Date(b.startTime).getTime();
      return a.isComplete ? tb - ta : ta - tb;
    });
  }
  const hasScores = Object.keys(gamesByLeague).length > 0;

  function toggle(section) {
    setOpenSection(openSection === section ? null : section);
    if (section !== "scores") setExpandedLeague(null);
  }


  return (
    <div style={{
            borderBottom: `1px solid ${theme.colors.border}`,
    }}>
      {/* Main ribbon — labels only, slightly larger than bottom ribbons */}
      <div style={{
        display: "flex", alignItems: "center", gap: 0,
        minHeight: 44,
      }}>
        <button className="ribbon-label" onClick={() => toggle("sources")} aria-expanded={openSection === "sources"} style={{
          ...lblStyle(theme), fontSize: 11, background: "none", border: "none", cursor: "pointer",
          padding: `3px 8px 3px ${theme.spacing.lg}px`, display: "inline-flex", alignItems: "center", gap: 5,
        }}>
          <DisclosureIcon open={openSection === "sources"} />
          Sources
          <span className="ribbon-count" style={{ fontSize: 11, fontWeight: 400, color: theme.colors.textFaint }}>
            {totalActiveSourceCount}/{totalSourceCount}
          </span>
        </button>

        {hasScores && (
          <>
            <span style={{ width: 1, height: 14, background: theme.colors.border, flexShrink: 0, margin: "0 4px" }} />
            <button className="ribbon-label" onClick={() => toggle("scores")} aria-expanded={openSection === "scores"} style={{
              ...lblStyle(theme), fontSize: 11, background: "none", border: "none", cursor: "pointer",
              padding: "3px 12px", display: "inline-flex", alignItems: "center", gap: 5,
            }}>
              <DisclosureIcon open={openSection === "scores"} />
              Sports
              <span className="ribbon-count" style={{ fontSize: 11, fontWeight: 400, color: theme.colors.textFaint }}>
                {Object.keys(gamesByLeague).length}
              </span>
            </button>
          </>
        )}
      </div>

      {/* SOURCES dropdown */}
      {openSection === "sources" && (
        <div className="ribbon-dropdown" style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: `10px ${theme.spacing.lg}px 14px`,
          borderTop: `1px solid ${theme.colors.border}`,
          overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        }}>
          {allSources.map((s) => {
            const on = enabledSources.has(s.name);
            return (
              <button key={s.key} onClick={() => toggleSource(s.name)} aria-pressed={on}
                className={`cf-outlet${on ? " is-on" : ""}`} style={{ "--src": s.color }}>
                <span className="cf-outlet-dot" aria-hidden="true" />{s.name}
                {sourceCounts?.[s.name] ? <span className="cf-tab-n">{sourceCounts[s.name]}</span> : null}
              </button>
            );
          })}
        </div>
      )}

      {/* SPORTS dropdown: league chips, then this week's games as a horizontal row */}
      {openSection === "scores" && hasScores && (
        <div className="ribbon-dropdown cf-sports">
          <div className="cf-sports-leagues">
            {Object.entries(gamesByLeague).map(([league, games]) => {
              const liveCount = games.filter((g) => g.isLive).length;
              const isExp = expandedLeague === league;
              return (
                <button key={league} onClick={() => setExpandedLeague(isExp ? null : league)} aria-pressed={isExp}
                  className={`cf-outlet${isExp ? " is-on" : ""}`} style={{ "--src": leagueColor(league, theme.colors.textFaint) }}>
                  <span className="cf-outlet-dot" aria-hidden="true" />{league}
                  <span className="cf-tab-n">{games.length}</span>
                  {liveCount > 0 && <span className="cf-game-live">{liveCount} live</span>}
                </button>
              );
            })}
          </div>
          {expandedLeague && gamesByLeague[expandedLeague] && (
            <div className="cf-games" role="list" aria-label={`${expandedLeague} games this week`}>
              {gamesByLeague[expandedLeague].map((g) =>
                g.type === "golf" ? (
                  <div key={g.id} role="listitem" className="cf-game cf-game-golf">
                    <div className="cf-game-event">{g.eventName}</div>
                    {(g.leaderboard || []).slice(0, 5).map((pl, i) => (
                      <div key={i} className={`cf-game-row${i === 0 ? " is-winner" : ""}`}>
                        <span className="cf-game-team">{i + 1}. {pl.name}</span><span className="cf-game-score">{pl.score}</span>
                      </div>
                    ))}
                    <div className={`cf-game-status${g.isLive ? " is-live" : ""}`}>{gameStatus(g)}</div>
                  </div>
                ) : (
                  <div key={g.id} role="listitem" className={`cf-game${g.isLive ? " is-live" : ""}`}>
                    {[g.away, g.home].map((t, i) => (
                      <div key={i} className={`cf-game-row${t.winner ? " is-winner" : ""}`} title={t.name}>
                        <span className="cf-game-team">{t.abbrev}</span>
                        <span className="cf-game-score">{g.isLive || g.isComplete ? t.score ?? "" : ""}</span>
                      </div>
                    ))}
                    <div className={`cf-game-status${g.isLive ? " is-live" : ""}`}>{gameStatus(g)}</div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function FilterRibbon({
  mutedKeywords, onAddMuted, onRemoveMuted, onClearMuted,
  selectedState, onSelectState, onClearState,
}) {
  const { theme } = useTheme();
  const [open, setOpen] = useState(false);
  const prevKeywordCount = useRef(null); // null = hasn't mounted yet

  // React to keyword changes from feed header preset buttons.
  // Skip the initial mount (localStorage load) — only respond to user actions.
  useEffect(() => {
    if (prevKeywordCount.current === null) {
      // First render — record initial state, don't open
      prevKeywordCount.current = mutedKeywords.length;
      return;
    }
    const prev = prevKeywordCount.current;
    const curr = mutedKeywords.length;
    if (curr > prev) {
      setOpen(true);  // keywords added — show the pills
    } else if (curr === 0 && prev > 0) {
      setOpen(false); // all keywords removed — collapse
    }
    prevKeywordCount.current = curr;
  }, [mutedKeywords.length]);
  const [muteInput, setMuteInput] = useState("");
  const [stateInput, setStateInput] = useState("");

  const handleMute = (e) => { e.preventDefault(); onAddMuted(muteInput); setMuteInput(""); };
  const handleState = (e) => { e.preventDefault(); const code = resolveState(stateInput); if (code) { onSelectState(code); setStateInput(""); } };

  // Build compact summary
  const parts = [];
  if (selectedState) parts.push(selectedState);
  if (mutedKeywords.length > 0) parts.push(`${mutedKeywords.length} muted`);
  const summary = parts.length > 0 ? parts.join(" · ") : "none";

  return (
    <div style={{
            borderBottom: `1px solid ${theme.colors.border}`,
    }}>
      {/* Collapsed bar */}
      <button className="ribbon-label" onClick={() => setOpen(!open)} style={{
        ...lblStyle(theme), background: "none", border: "none", cursor: "pointer",
        display: "flex", alignItems: "center", gap: 6, width: "100%",
        padding: `3px ${theme.spacing.lg}px`, textAlign: "left", minHeight: 44,
      }}>
        <DisclosureIcon open={open} />
        Filters
        <span style={{ fontSize: 11, fontWeight: 400, color: theme.colors.textFaint }}>
          {summary}
        </span>
      </button>

      {/* Expanded */}
      {open && (
        <div className="ribbon-dropdown" style={{
          display: "flex", alignItems: "center", gap: 6,
          padding: `10px ${theme.spacing.lg}px 14px`,
          borderTop: `1px solid ${theme.colors.border}`,
          overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
        }}>
          {/* LOCAL */}
          <span style={{ ...lblStyle(theme), color: LOCAL_COLOR }}>Local</span>
          {!selectedState ? (
            <form onSubmit={handleState} style={{ flexShrink: 0 }}>
              <input type="text" value={stateInput} onChange={(e) => setStateInput(e.target.value)}
                placeholder="Add a state" style={inputStyle(theme, LOCAL_COLOR + "30")} />
            </form>
          ) : (
            <button onClick={onClearState} title="Remove" style={{
              ...pillBase(theme), padding: "5px 12px",
              background: LOCAL_COLOR + "12", border: `1px solid ${LOCAL_COLOR}40`, color: LOCAL_COLOR,
            }}>
              {US_STATES[selectedState]} ({selectedState}) <span style={{ opacity: 0.5, marginLeft: 2 }}>×</span>
            </button>
          )}

          <span style={{ width: 1, height: 12, background: theme.colors.border, flexShrink: 0 }} />

          {/* MUTE */}
          <span style={lblStyle(theme)}>Mute</span>
          <form onSubmit={handleMute} style={{ flexShrink: 0 }}>
            <input type="text" value={muteInput} onChange={(e) => setMuteInput(e.target.value)}
              placeholder="Mute a word" style={inputStyle(theme)} />
          </form>
          {/* Quick presets */}
          {/* Quick presets — toggle on/off */}
          {(() => {
            const politicsWords = POLITICS_WORDS;
            const familyWords = FAMILY_WORDS;
            const politicsOn = mutedKeywords.some((kw) => politicsWords.includes(kw));
            const familyOn = mutedKeywords.some((kw) => familyWords.includes(kw));
            return (
              <>
                <button onClick={() => {
                  if (politicsOn) { politicsWords.forEach((kw) => onRemoveMuted(kw)); }
                  else { politicsWords.forEach((kw) => onAddMuted(kw)); }
                }} style={{
                  ...pillBase(theme), padding: "5px 12px",
                  background: politicsOn ? "rgba(239,83,80,0.08)" : "transparent",
                  border: `1px solid ${politicsOn ? "rgba(239,83,80,0.3)" : theme.colors.border}`,
                  color: politicsOn ? "var(--down)" : theme.colors.textFaint, letterSpacing: "0",
                }}>
                  {politicsOn ? "Politics muted ×" : "Mute politics"}
                </button>
                <button onClick={() => {
                  if (familyOn) { familyWords.forEach((kw) => onRemoveMuted(kw)); }
                  else { familyWords.forEach((kw) => onAddMuted(kw)); }
                }} style={{
                  ...pillBase(theme), padding: "5px 12px",
                  background: familyOn ? "rgba(76,175,80,0.08)" : "transparent",
                  border: `1px solid ${familyOn ? "rgba(76,175,80,0.3)" : theme.colors.border}`,
                  color: familyOn ? "var(--up)" : theme.colors.textFaint, letterSpacing: "0",
                }}>
                  {familyOn ? "Family mode on ×" : "Family mode"}
                </button>
              </>
            );
          })()}
          {mutedKeywords.map((kw) => (
            <button key={kw} onClick={() => onRemoveMuted(kw)} title="Unmute" style={{
              ...pillBase(theme), padding: "5px 12px",
              background: theme.colors.error + "12", border: `1px solid ${theme.colors.error}40`, color: theme.colors.error,
            }}>
              {kw} <span style={{ opacity: 0.5, marginLeft: 2 }}>×</span>
            </button>
          ))}
          {mutedKeywords.length > 0 && (
            <button onClick={onClearMuted} style={{
              ...pillBase(theme), padding: "5px 12px",
              background: "transparent", border: `1px solid ${theme.colors.border}`, color: theme.colors.textGhost,
            }}>Clear</button>
          )}
        </div>
      )}
    </div>
  );
}

// Middle dot separator, built from its code point.
const SEP = ` ${String.fromCharCode(0xb7)} `;

// "6:55:12 AM" -> "6:55 am"
const clock = (t = "") => String(t).replace(/:\d\d(?=\s*[AP]M)/i, "").replace(/\s*AM$/i, " am").replace(/\s*PM$/i, " pm");

export function TodayRibbon({ place = "" }) {
  const { theme } = useTheme();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);

  // "Who wrote it?" lives in this panel: open it on request (a locked story card, or /who).
  useEffect(() => {
    const show = () => {
      setOpen(true);
      let tries = 0;
      const t = setInterval(() => {
        const el = document.getElementById("who");
        if (el || ++tries > 40) { clearInterval(t); el?.scrollIntoView({ behavior: "smooth", block: "center" }); }
      }, 150);
    };
    window.addEventListener("cleanfeed:puzzle", show);
    if (window.location.pathname === "/who") setTimeout(show, 600);
    return () => window.removeEventListener("cleanfeed:puzzle", show);
  }, []);

  useEffect(() => {
    async function load() {
      try {
        // Get lat/lon from localStorage (shared with weather)
        let params = "";
        try {
          const loc = JSON.parse(localStorage.getItem("cleanfeed-weather-loc"));
          if (loc) params = `?lat=${loc.lat}&lon=${loc.lon}`;
        } catch {}
        const res = await fetch(`${API_BASE}/api/today${params}`);
        if (!res.ok) return;
        const d = await res.json();
        if (d.ok) setData(d);
      } catch {}
    }
    load();
  }, []);

  if (!data) return null;

  const { date, sun, moon, calendar, history } = data;

  // Collapsed: just the date and where you are. Everything else is one tap away.

  return (
    <div className="cf-today-row" style={{
            borderBottom: `1px solid ${theme.colors.border}`,
    }}>
      <button className="ribbon-label" onClick={() => setOpen(!open)} style={{
        ...lblStyle(theme), background: "none", border: "none", cursor: "pointer",
        display: "flex", alignItems: "center", gap: 6, width: "100%",
        padding: `3px ${theme.spacing.lg}px`, textAlign: "left", minHeight: 44,
      }}>
        <DisclosureIcon open={open} />
        Today
        <span style={{
          fontFamily: theme.fonts.mono, fontSize: 11,
          color: theme.colors.textFaint,
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          flex: 1, minWidth: 0,
        }}>
          {date.short}
          {place && <span className="cf-today-place">{SEP}{place}</span>}
        </span>
      </button>

      {open && (
        <div className="ribbon-dropdown" style={{
          padding: `4px ${theme.spacing.lg}px 8px`,
          borderTop: `1px solid ${theme.colors.border}`,
          display: "flex", flexDirection: "column", gap: 6,
        }}>
          {/* Date + Sun + Moon */}
          <div style={{
            fontFamily: theme.fonts.mono, fontSize: 11,
            display: "flex", gap: 12, flexWrap: "wrap", color: theme.colors.textMuted,
          }}>
            <span style={{ color: theme.colors.textStrong, fontWeight: 600 }}>{date.full}</span>
            {sun && <span>Sunrise {clock(sun.sunrise)}</span>}
            {sun && <span>Sunset {clock(sun.sunset)}</span>}
            {moon && <span>{moon}</span>}
          </div>

          {/* Calendar events */}
          {calendar.length > 0 && (
            <div style={{
              fontFamily: theme.fonts.mono, fontSize: 11,
              display: "flex", gap: 8, flexWrap: "wrap",
            }}>
              {calendar.map((e, i) => (
                <span key={i} style={{
                  padding: "4px 10px", borderRadius: 3,
                  background: e.type === "fomc" ? "var(--accent-soft)" : "rgba(100,100,255,0.08)",
                  border: `1px solid ${e.type === "fomc" ? "var(--accent-line)" : "rgba(100,100,255,0.2)"}`,
                  color: e.type === "fomc" ? "var(--accent)" : theme.colors.textMuted,
                  fontSize: 11, fontWeight: 600,
                }}>
                  {e.text}
                </span>
              ))}
            </div>
          )}

          {/* Something different: one long read a day, and Wikipedia's featured article.
              (Top stories moved out of this panel: they are pinned above the feed.) */}
          {(data.worth || data.featured) && (
            <div className="cf-discover">
              {data.worth && (
                <a className="cf-discover-item" href={data.worth.link} target="_blank" rel="noopener noreferrer">
                  <span className="cf-discover-label">Worth your time{SEP}{data.worth.source}</span>
                  <span className="cf-discover-title">{data.worth.title}</span>
                  {data.worth.description && <span className="cf-discover-text">{data.worth.description}</span>}
                </a>
              )}
              {data.featured && (
                <a className="cf-discover-item" href={data.featured.link} target="_blank" rel="noopener noreferrer">
                  <span className="cf-discover-label">From Wikipedia{SEP}Today's featured article</span>
                  <span className="cf-discover-title">{data.featured.title}</span>
                  {data.featured.extract && <span className="cf-discover-text">{data.featured.extract}</span>}
                </a>
              )}
            </div>
          )}

          <Puzzle />

          <WanderCard state={data.wander} />

          {/* This Day in History */}
          {history.length > 0 && (
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={{
                fontFamily: theme.fonts.mono, fontSize: 11, fontWeight: 600,
                color: theme.colors.textGhost, letterSpacing: "0",
              }}>On this day</span>
              {history.map((h, i) => (
                <p key={i} style={{
                  fontFamily: theme.fonts.serif, fontSize: 11, lineHeight: 1.4,
                  color: i === 0 ? theme.colors.text : theme.colors.textMuted,
                  margin: 0,
                }}>
                  <span style={{ fontFamily: theme.fonts.mono, fontSize: 11, fontWeight: 600, color: theme.colors.textStrong, marginRight: 6 }}>
                    {h.year}
                  </span>
                  {h.text}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// Shared styles
function lblStyle(theme) {
  return {
    fontFamily: theme.fonts.sans, fontSize: 11, fontWeight: 600,
    color: theme.colors.textStrong, letterSpacing: "0", flexShrink: 0,
  };
}

function pillBase(theme) {
  return {
    fontFamily: theme.fonts.sans, fontSize: 11, fontWeight: 500,
    padding: "5px 12px", borderRadius: theme.radii.pill, cursor: "pointer",
    whiteSpace: "nowrap", flexShrink: 0, letterSpacing: "0",
    transition: theme.transitions.fast, lineHeight: 1.3,
  };
}

function inputStyle(theme, borderColor) {
  return {
    fontFamily: theme.fonts.sans, fontSize: 11, padding: "5px 12px", width: 140,
    background: theme.colors.surface, border: `1px solid ${borderColor || theme.colors.border}`,
    borderRadius: theme.radii.pill, color: theme.colors.text, outline: "none",
  };
}
