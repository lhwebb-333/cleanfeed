import { useState, useEffect, useCallback, useRef } from "react";
import { LiveCounter } from "./LiveCounter";
import { InfoIcon, ReaderIcon, SunIcon, MoonIcon, RefreshIcon } from "./Icons";
import { formatPlace } from "../utils/place";

const API_BASE = import.meta.env.VITE_API_URL || "";
const LOC_KEY = "cleanfeed-weather-loc";
const UNIT_KEY = "cleanfeed-weather-unit";

function loadLoc() { try { return JSON.parse(localStorage.getItem(LOC_KEY)); } catch { return null; } }
function saveLoc(c) { try { localStorage.setItem(LOC_KEY, JSON.stringify(c)); } catch {} }
function getUnit() { try { return localStorage.getItem(UNIT_KEY) || "F"; } catch { return "F"; } }
function toC(f) { return Math.round((f - 32) * 5 / 9); }
function wxIcon(short) {
  if (!short) return "";
  const s = short.toLowerCase();
  if (s.includes("snow") || s.includes("blizzard")) return "\u2744";
  if (s.includes("thunder") || s.includes("storm")) return "\u26A1";
  if (s.includes("rain") || s.includes("shower") || s.includes("drizzle")) return "\u2602";
  if (s.includes("fog") || s.includes("haze") || s.includes("mist")) return "\u2601";
  if (s.includes("cloud") || s.includes("overcast")) return "\u2601";
  if (s.includes("partly")) return "\u26C5";
  if (s.includes("sunny") || s.includes("clear")) return "\u2600";
  return "\u2600";
}

export function Header({ refreshing, onRefresh, mode, onToggleTheme, onAbout, onDetectState, onPlace }) {
  const [weather, setWeather] = useState(null);
  const [unit, setUnit] = useState(getUnit);
  const [forecastOpen, setForecastOpen] = useState(false);

  // With coordinates when the phone shares them; otherwise the server's approximate city.
  const precise = useRef(false);
  const fetchWeather = useCallback(async (lat, lon) => {
    const exact = lat != null;
    try {
      const res = await fetch(lat != null ? `${API_BASE}/api/weather?lat=${lat}&lon=${lon}` : `${API_BASE}/api/weather`);
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) {
        // An approximate answer that arrives late never replaces an exact one.
        if (!exact && precise.current) return;
        if (exact) precise.current = true;
        setWeather(data);
        onPlace?.(formatPlace(data.location));
        // Auto-detect state from weather location
        if (data.location?.state && data.source === "nws" && onDetectState) {
          onDetectState(data.location.state);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    const saved = loadLoc();
    if (saved) { fetchWeather(saved.lat, saved.lon); return; }
    // Show the approximate city right away, then sharpen it if the phone shares its location.
    fetchWeather();
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => { const c = { lat: pos.coords.latitude, lon: pos.coords.longitude }; saveLoc(c); fetchWeather(c.lat, c.lon); },
      () => {},
      { timeout: 10000, maximumAge: 300000 }
    );
  }, [fetchWeather]);

  useEffect(() => {
    const saved = loadLoc();
    if (!saved) return;
    const i = setInterval(() => fetchWeather(saved.lat, saved.lon), 15 * 60 * 1000);
    return () => clearInterval(i);
  }, [fetchWeather]);

  function toggleUnit() {
    const next = unit === "F" ? "C" : "F";
    setUnit(next);
    try { localStorage.setItem(UNIT_KEY, next); } catch {}
  }

  function displayTemp(f) {
    if (f == null) return "";
    return unit === "C" ? `${toC(f)}\u00B0C` : `${f}\u00B0F`;
  }

  const iconBtns = [
    { Icon: InfoIcon, onClick: onAbout, label: "About Clean Feed" },
    { Icon: ReaderIcon, onClick: () => window.open("/api/reader", "_blank"), label: "Open reader mode" },
    { Icon: mode === "light" ? MoonIcon : SunIcon, onClick: onToggleTheme, label: mode === "light" ? "Switch to dark mode" : "Switch to light mode" },
    { Icon: RefreshIcon, onClick: onRefresh, disabled: refreshing, spin: refreshing, label: "Refresh the feed" },
  ];

  return (
    <header className="cf-masthead">
      <div className="cf-masthead-inner">
        <div className="cf-brand">
          <h1 className="cf-wordmark">Clean Feed</h1>
          <p className="cf-tagline">News with nothing else.</p>
        </div>

        <div className="cf-utilities">
          {weather && (
            <button
              className="cf-weather"
              onClick={() => setForecastOpen(!forecastOpen)}
              aria-expanded={forecastOpen}
              title={weather.current.short || "Weather"}
            >
              <span className="cf-weather-icon" aria-hidden="true">{wxIcon(weather.current.short)}</span>
              <span className="cf-weather-temp">{displayTemp(weather.current.temp)}</span>
              <span className="cf-weather-city">{formatPlace(weather.location)}</span>
            </button>
          )}
          <LiveCounter />
          <div className="cf-iconbar">
            {iconBtns.map(({ Icon, onClick, label, disabled, spin }) => (
              <button
                key={label}
                className="cf-iconbtn"
                onClick={onClick}
                disabled={disabled}
                aria-label={label}
                title={label}
              >
                <span style={{ display: "inline-flex", animation: spin ? "spin 1s linear infinite" : "none" }}>
                  <Icon />
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {forecastOpen && weather?.upcoming?.length > 0 && (
        <div className="cf-forecast">
          {weather.upcoming.filter((p) => p.isDaytime).slice(0, 3).map((p, i) => (
            <div key={i} className="cf-forecast-day">
              <span className="cf-forecast-name">{p.name}</span>
              <span className="cf-forecast-temp">
                <span aria-hidden="true">{wxIcon(p.short)}</span> {displayTemp(p.temp)}
              </span>
              <span className="cf-forecast-short">{p.short}</span>
            </div>
          ))}
          <button className="cf-forecast-unit" onClick={toggleUnit} aria-label={`Show temperatures in ${unit === "F" ? "Celsius" : "Fahrenheit"}`}>
            {unit === "F" ? "°C" : "°F"}
          </button>
        </div>
      )}
    </header>
  );
}
