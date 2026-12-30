import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { CATEGORIES, SOURCES, ALL_SUBSOURCE_NAMES } from "../utils/sources";
import { LOCAL_COLOR } from "../utils/stateSources";
import { LAST_SEEN } from "../utils/lastSeen";

const API_BASE = import.meta.env.VITE_API_URL || "";
const POLL_INTERVAL = 5 * 60 * 1000;

const ALL_CAT_KEYS = CATEGORIES.map((c) => c.key);
const ALL_SRC_KEYS = SOURCES.map((s) => s.name);

function loadSet(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    if (saved) return new Set(JSON.parse(saved));
  } catch {}
  return new Set(fallback);
}

function saveSet(key, set) {
  try { localStorage.setItem(key, JSON.stringify([...set])); } catch {}
}

export function useFeed() {
  const [allArticles, setAllArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [degradedSources, setDegradedSources] = useState([]);

  // Persisted filters
  const [enabledSources, setEnabledSources] = useState(() => loadSet("cleanfeed-sources", ALL_SRC_KEYS));
  // null = "unfiltered" (all showing, nothing highlighted). A Set = explicit selection.
  // Returning users with saved prefs load their Set; fresh users get null.
  const [enabledCategories, setEnabledCategories] = useState(() => {
    try {
      const saved = localStorage.getItem("cleanfeed-categories");
      if (saved) {
        const arr = JSON.parse(saved);
        // If they had all categories saved, treat as unfiltered
        if (arr.length === ALL_CAT_KEYS.length) return null;
        return new Set(arr);
      }
    } catch {}
    return null;
  });
  // Sub-source toggles (disabled set — empty means all on)
  const [disabledSubSources, setDisabledSubSources] = useState(() => loadSet("cleanfeed-disabled-subsources", []));

  const toggleSubSource = useCallback((name) => {
    setDisabledSubSources((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      saveSet("cleanfeed-disabled-subsources", next);
      return next;
    });
  }, []);

  const [mutedKeywords, setMutedKeywords] = useState(() => {
    try {
      const saved = localStorage.getItem("cleanfeed-muted");
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  // State-level local news
  const [selectedState, setSelectedState] = useState(() => {
    try { return localStorage.getItem("cleanfeed-state") || null; } catch { return null; }
  });
  const [localArticles, setLocalArticles] = useState([]);
  const localFetchRef = useRef(null);

  // Financial data
  const [financialArticles, setFinancialArticles] = useState([]);

  const addMutedKeyword = useCallback((word) => {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) return;
    setMutedKeywords((prev) => {
      if (prev.includes(trimmed)) return prev;
      const next = [...prev, trimmed];
      try { localStorage.setItem("cleanfeed-muted", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const removeMutedKeyword = useCallback((word) => {
    setMutedKeywords((prev) => {
      const next = prev.filter((w) => w !== word);
      try { localStorage.setItem("cleanfeed-muted", JSON.stringify(next)); } catch {}
      return next;
    });
  }, []);

  const clearMutedKeywords = useCallback(() => {
    setMutedKeywords([]);
    try { localStorage.removeItem("cleanfeed-muted"); } catch {}
  }, []);

  const toggleSource = useCallback((name) => {
    setEnabledSources((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      saveSet("cleanfeed-sources", next);
      return next;
    });
  }, []);

  const enableAllSources = useCallback(() => {
    const all = new Set(ALL_SRC_KEYS);
    if (selectedState) all.add(`Local ${selectedState}`);
    setEnabledSources(all);
    saveSet("cleanfeed-sources", all);
  }, [selectedState]);

  const disableAllSources = useCallback(() => {
    setEnabledSources(new Set());
    saveSet("cleanfeed-sources", new Set());
  }, []);

  const toggleCategory = useCallback((key) => {
    setEnabledCategories((prev) => {
      // Unfiltered (null) — first click selects ONLY this topic
      if (prev === null) {
        const next = new Set([key]);
        saveSet("cleanfeed-categories", next);
        return next;
      }
      // Only one selected and clicking it — back to unfiltered
      if (prev.size === 1 && prev.has(key)) {
        localStorage.removeItem("cleanfeed-categories");
        return null;
      }
      // Normal toggle
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      saveSet("cleanfeed-categories", next);
      return next;
    });
  }, []);

  const enableAllCats = useCallback(() => {
    setEnabledCategories(null);
    localStorage.removeItem("cleanfeed-categories");
  }, []);

  const disableAllCats = useCallback(() => {
    setEnabledCategories(new Set());
    saveSet("cleanfeed-categories", new Set());
  }, []);

  const selectState = useCallback((code) => {
    setSelectedState(code);
    try { localStorage.setItem("cleanfeed-state", code); } catch {}
    // Auto-enable the local source
    setEnabledSources((prev) => {
      const next = new Set(prev);
      const localName = `Local ${code}`;
      next.add(localName);
      saveSet("cleanfeed-sources", next);
      return next;
    });
  }, []);

  const clearState = useCallback(() => {
    const prevState = selectedState;
    setSelectedState(null);
    setLocalArticles([]);
    try { localStorage.removeItem("cleanfeed-state"); } catch {}
    // Remove local source from enabled
    if (prevState) {
      setEnabledSources((prev) => {
        const next = new Set(prev);
        next.delete(`Local ${prevState}`);
        saveSet("cleanfeed-sources", next);
        return next;
      });
    }
  }, [selectedState]);

  const fetchLocalFeed = useCallback(async (stateCode) => {
    if (!stateCode) return;
    try {
      const url = `${API_BASE}/api/local-feed?state=${stateCode}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.ok) {
        setLocalArticles(data.articles);
      }
    } catch (err) {
      console.warn("[CleanFeed] Local feed error:", err);
    }
  }, []);

  const fetchFinancialFeed = useCallback(async () => {
    try {
      const url = `${API_BASE}/api/financial-feed?limit=100`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.ok) {
        setFinancialArticles(data.items || []);
      }
    } catch (err) {
      console.warn("[CleanFeed] Financial feed error:", err);
    }
  }, []);

  // Fetch local feed when state changes or on refresh
  useEffect(() => {
    if (selectedState) {
      fetchLocalFeed(selectedState);
      localFetchRef.current = selectedState;
    } else {
      setLocalArticles([]);
      localFetchRef.current = null;
    }
  }, [selectedState, fetchLocalFeed]);

  const fetchFeed = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const url = `${API_BASE}/api/feed?limit=1000`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.ok) {
        setAllArticles(data.articles);
        setLastUpdated(new Date());
        setError(null);
        setDegradedSources(data.degraded || []);
      } else {
        throw new Error(data.error || "Unknown error");
      }
    } catch (err) {
      console.error("[CleanFeed] Fetch error:", err);
      setError("Failed to load feed. Pull to refresh or try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // Also refresh local feed if a state is selected
    if (localFetchRef.current) {
      fetchLocalFeed(localFetchRef.current);
    }
    // Refresh financial data
    fetchFinancialFeed();
  }, [fetchLocalFeed, fetchFinancialFeed]);

  useEffect(() => {
    setLoading(true);
    fetchFeed();
    const interval = setInterval(() => fetchFeed(), POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchFeed]);

  // Merge national + local + financial articles
  const combinedArticles = useMemo(() => {
    const merged = [...allArticles, ...localArticles, ...financialArticles];
    // Sort by date, newest first
    merged.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
    return merged;
  }, [allArticles, localArticles, financialArticles]);

  // Time window — default 3h (quick check-in), user can expand
  // Opens wide enough to reach your last visit (if it was within a day), so the
  // "new since you last looked" line is on the page.
  const [hoursWindow, setHoursWindow] = useState(() => {
    const away = LAST_SEEN ? (Date.now() - LAST_SEEN) / 3600000 : 0;
    return away > 12 && away <= 24 ? 24 : away > 3 && away <= 12 ? 12 : 3;
  });

  const loadMore = useCallback(() => {
    setHoursWindow((prev) => prev + 24);
  }, []);

  // Client-side filtering: sources + categories + muted keywords + search + time.
  // Everything except the topic filter lives in one pass, so the topic rail can show
  // how many stories each topic would give you right now.
  const visibleAnyTopic = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const subSourceSet = new Set(ALL_SUBSOURCE_NAMES);
    const cutoff = searchQuery ? 0 : Date.now() - hoursWindow * 60 * 60 * 1000;
    return combinedArticles.filter((a) => {
      // Time window (skip when searching)
      if (!searchQuery && new Date(a.pubDate).getTime() < cutoff) return false;
      if (subSourceSet.has(a.source)) {
        if (disabledSubSources.has(a.source)) return false;
      } else {
        if (!enabledSources.has(a.source)) return false;
      }
      if (mutedKeywords.length > 0) {
        const text = `${a.title} ${a.description}`.toLowerCase();
        if (mutedKeywords.some((kw) => text.includes(kw))) return false;
      }
      if (query) {
        const text = `${a.title} ${a.description}`.toLowerCase();
        if (!text.includes(query)) return false;
      }
      return true;
    });
  }, [combinedArticles, enabledSources, disabledSubSources, mutedKeywords, searchQuery, hoursWindow]);

  const articles = useMemo(
    () => (enabledCategories === null ? visibleAnyTopic : visibleAnyTopic.filter((a) => enabledCategories.has(a.category))),
    [visibleAnyTopic, enabledCategories]
  );

  // Today's biggest stories: always 5, the stories the most outlets covered in the last 24
  // hours (most outlets first, newest breaks ties). A plain count, the same for everyone; it
  // follows the reader's own sources, mutes and topic. If those leave fewer than 5, it reaches
  // back to 48 hours, then to the newest stories with a summary.
  const topStories = useMemo(() => {
    if (searchQuery) return [];
    const subSourceSet = new Set(ALL_SUBSOURCE_NAMES);
    const now = Date.now();
    const within = (a, hours) => now - new Date(a.pubDate).getTime() < hours * 3600e3;
    const outlets = (a) => new Set((a.sourceLinks || []).map((sl) => sl.source)).size;
    const newest = (a, b) => new Date(b.pubDate) - new Date(a.pubDate);
    const byCoverage = (a, b) => outlets(b) - outlets(a) || newest(a, b);
    const pool = combinedArticles.filter((a) => {
      if (a.type === "financial-data" || !within(a, 48)) return false;
      if (subSourceSet.has(a.source) ? disabledSubSources.has(a.source) : !enabledSources.has(a.source)) return false;
      if (enabledCategories !== null && !enabledCategories.has(a.category)) return false;
      if (mutedKeywords.length > 0) {
        const text = `${a.title} ${a.description}`.toLowerCase();
        if (mutedKeywords.some((kw) => text.includes(kw))) return false;
      }
      return true;
    });
    const picks = [];
    const fill = (list) => { for (const a of list) if (picks.length < 5 && !picks.includes(a)) picks.push(a); };
    fill(pool.filter((a) => within(a, 24) && outlets(a) >= 2).sort(byCoverage));
    fill(pool.filter((a) => outlets(a) >= 2).sort(byCoverage));
    fill(pool.filter((a) => within(a, 24) && a.description).sort(newest));
    return picks;
  }, [combinedArticles, enabledSources, disabledSubSources, enabledCategories, mutedKeywords, searchQuery]);

  // Across the beats (front page trial): the top story in each topic over the last 24 hours,
  // skipping anything already in Today's biggest stories. Most outlets first, then the newest.
  const beatStories = useMemo(() => {
    if (searchQuery) return { picks: [], total: 0 };
    const subSourceSet = new Set(ALL_SUBSOURCE_NAMES);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const outlets = (a) => new Set((a.sourceLinks || []).map((sl) => sl.source)).size || 1;
    const words = (t) => new Set(String(t).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(" ").filter((w) => w.length > 3));
    const used = topStories.map((a) => words(a.title));
    const overlaps = (w) => used.some((u) => [...w].filter((x) => u.has(x)).length >= 3);
    const pool = combinedArticles.filter((a) => {
      if (a.type === "financial-data" || new Date(a.pubDate).getTime() < cutoff) return false;
      if (subSourceSet.has(a.source) ? disabledSubSources.has(a.source) : !enabledSources.has(a.source)) return false;
      if (mutedKeywords.length > 0) {
        const text = `${a.title} ${a.description}`.toLowerCase();
        if (mutedKeywords.some((kw) => text.includes(kw))) return false;
      }
      return true;
    });
    const picks = [];
    for (const { key, label } of CATEGORIES) {
      const best = pool
        .filter((a) => a.category === key && !overlaps(words(a.title)))
        .sort((a, b) => outlets(b) - outlets(a) || (b.description ? 1 : 0) - (a.description ? 1 : 0) || new Date(b.pubDate) - new Date(a.pubDate))[0];
      if (!best) continue;
      used.push(words(best.title));
      picks.push({ label, article: best });
    }
    return { picks, total: pool.length };
  }, [combinedArticles, topStories, enabledSources, disabledSubSources, mutedKeywords, searchQuery]);

  // Stories published since your last visit (following your sources and mutes).
  const newCount = useMemo(() => {
    if (!LAST_SEEN) return 0;
    const subSourceSet = new Set(ALL_SUBSOURCE_NAMES);
    return combinedArticles.filter((a) => {
      if (a.type === "financial-data" || new Date(a.pubDate).getTime() <= LAST_SEEN) return false;
      if (subSourceSet.has(a.source) ? disabledSubSources.has(a.source) : !enabledSources.has(a.source)) return false;
      if (mutedKeywords.length > 0) {
        const text = `${a.title} ${a.description}`.toLowerCase();
        if (mutedKeywords.some((kw) => text.includes(kw))) return false;
      }
      return true;
    }).length;
  }, [combinedArticles, enabledSources, disabledSubSources, mutedKeywords]);

  const topicCounts = useMemo(() => {
    const counts = { all: visibleAnyTopic.length };
    for (const a of visibleAnyTopic) counts[a.category] = (counts[a.category] || 0) + 1;
    return counts;
  }, [visibleAnyTopic]);

  // Check if there are older articles beyond the window
  const hasMore = useMemo(() => {
    if (searchQuery) return false;
    const cutoff = Date.now() - hoursWindow * 60 * 60 * 1000;
    return combinedArticles.some((a) => new Date(a.pubDate).getTime() < cutoff);
  }, [combinedArticles, hoursWindow, searchQuery]);

  const categoryCounts = useMemo(() => {
    const counts = {};
    const subSourceSet = new Set(ALL_SUBSOURCE_NAMES);
    for (const a of combinedArticles) {
      if (enabledSources.has(a.source) || subSourceSet.has(a.source)) {
        counts[a.category] = (counts[a.category] || 0) + 1;
      }
    }
    return counts;
  }, [combinedArticles, enabledSources]);

  const sourceCounts = useMemo(() => {
    const counts = {};
    for (const a of combinedArticles) {
      counts[a.source] = (counts[a.source] || 0) + 1;
    }
    return counts;
  }, [combinedArticles]);

  return {
    articles,
    loading,
    refreshing,
    error,
    lastUpdated,
    searchQuery,
    setSearchQuery,
    enabledSources,
    toggleSource,
    enableAllSources,
    disableAllSources,
    sourceCounts,
    enabledCategories,
    toggleCategory,
    enableAllCats,
    disableAllCats,
    categoryCounts,
    topicCounts,
    topStories,
    beatStories,
    newCount,
    lastSeen: LAST_SEEN,
    disabledSubSources,
    toggleSubSource,
    mutedKeywords,
    addMutedKeyword,
    removeMutedKeyword,
    clearMutedKeywords,
    selectedState,
    selectState,
    clearState,
    refresh: () => fetchFeed(true),
    loadMore,
    hasMore,
    hoursWindow,
    setBriefMode: (hours) => setHoursWindow(hours),
    degradedSources,
  };
}
