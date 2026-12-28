import { useState, useEffect } from "react";
import { useTheme } from "../hooks/useTheme";
import { DisclosureIcon } from "./Icons";

const API_BASE = import.meta.env.VITE_API_URL || "";
const MARKETS_REFRESH = 2 * 60 * 1000;
const INDICATORS_REFRESH = 5 * 60 * 1000;

function dirColor(d) {
  if (d === "up") return "var(--up)";
  if (d === "down") return "var(--down)";
  return "#888";
}
function dirArrow(d) {
  if (d === "up") return "\u25B2";
  if (d === "down") return "\u25BC";
  return "";
}

function formatPrice(n) {
  if (n == null) return "\u2014";
  if (n >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  return n.toFixed(2);
}

function formatIndicator(value, unit) {
  if (value == null) return "\u2014";
  const num = typeof value === "number" ? value : parseFloat(value);
  if (isNaN(num)) return "\u2014";
  if (unit === "%") return `${num.toFixed(1)}%`;
  if (unit === "K") return `${num.toFixed(0)}K`;
  return num.toFixed(2);
}

export function DataBars() {
  const { theme } = useTheme();
  const [markets, setMarkets] = useState(null);
  const [indicators, setIndicators] = useState([]);
  const [marketsOpen, setMarketsOpen] = useState(false);

  useEffect(() => {
    let c = false;
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/api/markets`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && !c) setMarkets(data);
      } catch {}
    }
    load();
    const i = setInterval(load, MARKETS_REFRESH);
    return () => { c = true; clearInterval(i); };
  }, []);

  useEffect(() => {
    let c = false;
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/api/financial-feed?indicators=true`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok && !c) setIndicators(data.indicators || []);
      } catch {}
    }
    load();
    const i = setInterval(load, INDICATORS_REFRESH);
    return () => { c = true; clearInterval(i); };
  }, []);

  const hasMarkets = markets?.indices?.length > 0;
  const hasIndicators = indicators.length > 0;

  if (!hasMarkets && !hasIndicators) return null;

  const labelStyle = {
    fontFamily: theme.fonts.mono, fontSize: 12, fontWeight: 600,
    color: theme.colors.textMuted, letterSpacing: "0", flexShrink: 0, padding: 0,
  };

  return (
    <div style={{
            borderBottom: `1px solid ${theme.colors.border}`,
    }}>
      {/* MARKETS bar */}
      <button
        className="ribbon-label"
        onClick={() => setMarketsOpen(!marketsOpen)}
        style={{
          ...labelStyle,
          display: "flex", alignItems: "center", gap: 6, width: "100%",
          padding: `3px ${theme.spacing.lg}px`, background: "transparent",
          border: "none", cursor: "pointer", textAlign: "left",
          overflow: "hidden", minHeight: 44,
        }}
      >
        <DisclosureIcon open={marketsOpen} />
        Markets
        {hasMarkets && markets.indices.slice(0, 3).map((idx) => (
          <span key={idx.symbol} style={{
            fontFamily: theme.fonts.mono, fontSize: 12, color: theme.colors.textStrong,
            flexShrink: 0, display: "flex", alignItems: "baseline", gap: 3,
          }}>
            <span style={{ color: theme.colors.textMuted, fontSize: 12 }}>{idx.short}</span>
            <span style={{ fontWeight: 600, color: theme.colors.textStrong, fontSize: 12 }}>
              {formatPrice(idx.price)}
            </span>
            <span style={{ fontSize: 12, color: dirColor(idx.direction) }}>
              {dirArrow(idx.direction)}{idx.changePct != null ? ` ${Math.abs(idx.changePct).toFixed(1)}%` : ""}
            </span>
          </span>
        ))}
      </button>

      {/* MARKETS expanded */}
      {marketsOpen && (
        <div style={{
          padding: `4px ${theme.spacing.lg}px 6px`,
          borderTop: `1px solid ${theme.colors.border}`,
          display: "flex", flexWrap: "wrap", gap: 10, alignItems: "baseline",
        }}>
          {hasMarkets && markets.indices.map((idx) => (
            <span key={idx.symbol} style={{
              fontFamily: theme.fonts.mono, display: "inline-flex", alignItems: "baseline", gap: 4,
            }}>
              <span style={{ fontSize: 12, color: theme.colors.textGhost }}>{idx.label}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: theme.colors.textStrong }}>
                {formatPrice(idx.price)}
              </span>
              <span style={{ fontSize: 12, color: dirColor(idx.direction) }}>
                {idx.change > 0 ? "+" : ""}{idx.change != null ? idx.change.toFixed(2) : ""} ({Math.abs(idx.changePct || 0).toFixed(1)}%)
              </span>
            </span>
          ))}
          {hasMarkets && hasIndicators && (
            <span style={{ width: 1, height: 10, background: theme.colors.border }} />
          )}
          {indicators.map((ind) => (
            <span key={ind.key} style={{
              fontFamily: theme.fonts.mono, display: "inline-flex", alignItems: "baseline", gap: 3,
            }}>
              <span style={{ fontSize: 12, color: theme.colors.textGhost }}>{ind.label}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: theme.colors.textStrong }}>
                {formatIndicator(ind.value, ind.unit)}
              </span>
              {ind.direction !== "flat" && (
                <span style={{ fontSize: 12, color: dirColor(ind.direction) }}>{dirArrow(ind.direction)}</span>
              )}
            </span>
          ))}
          {hasMarkets && markets.marketState && (
            <span style={{
              fontFamily: theme.fonts.mono, fontSize: 12, fontWeight: 600,
              color: markets.marketState === "REGULAR" ? "var(--up)" : theme.colors.textGhost,
            }}>
              {markets.marketState === "REGULAR" ? "Market open" : markets.marketState === "PRE" ? "Pre-market" : markets.marketState === "POST" ? "After hours" : "Market closed"}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
