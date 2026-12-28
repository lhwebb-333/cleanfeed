import { useState, useEffect } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";

export function LiveCounter() {
  const [stats, setStats] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`${API_BASE}/api/subscribe`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.ok) setStats(data);
      } catch {}
    }
    load();
    const i = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(i);
  }, []);

  if (!stats?.views) return null;

  const rows = [
    ["Today", stats.views.today],
    ["Yesterday", stats.views.yesterday],
    ["This week", stats.views.week],
    ...(stats.subscribers > 0 ? [["Digest subscribers", stats.subscribers]] : []),
  ];

  return (
    <div className="cf-live-wrap">
      <button
        className="cf-live"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title="Public visitor count. We see the same numbers you do."
      >
        <span className="cf-live-dot" aria-hidden="true" />
        {(stats.views.today || 0).toLocaleString()} <span className="cf-live-label">today</span>
      </button>

      {open && (
        <div className="cf-popover cf-popover-live" role="dialog" aria-label="Visitor counts">
          <p className="cf-popover-note">Public visitor count. We see the same numbers you do.</p>
          {rows.map(([label, value]) => (
            <div key={label} className="cf-popover-row">
              <span>{label}</span>
              <strong>{(value || 0).toLocaleString()}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
