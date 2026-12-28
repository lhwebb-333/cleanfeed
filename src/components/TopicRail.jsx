import { CATEGORIES, CATEGORY_SUBSOURCES } from "../utils/sources";

// One-tap topic filter that lives in the sticky toolbar.
// "All" clears the filter. With "All" on, tapping a topic shows only that topic;
// further taps add or remove topics. Counts follow the time window, mutes and search,
// so each chip says exactly how many stories tapping it will show.
export function TopicRail({
  enabledCategories, toggleCategory, showAll, counts,
  disabledSubSources, toggleSubSource, presets,
}) {
  const allOn = enabledCategories === null;
  const single = !allOn && enabledCategories.size === 1 ? [...enabledCategories][0] : null;
  const outlets = single ? CATEGORY_SUBSOURCES[single] : null;

  return (
    <div className="cf-rail">
      <div className="cf-rail-track" role="group" aria-label="Topics">
        <button className={`cf-tab${allOn ? " is-on" : ""}`} aria-pressed={allOn} onClick={showAll}>
          All<span className="cf-tab-n">{counts.all || 0}</span>
        </button>
        {CATEGORIES.map((c) => {
          const on = !allOn && enabledCategories.has(c.key);
          const n = counts[c.key] || 0;
          return (
            <button key={c.key} className={`cf-tab${on ? " is-on" : ""}${n === 0 && !on ? " is-empty" : ""}`}
              aria-pressed={on} onClick={() => toggleCategory(c.key)}>
              {c.label}<span className="cf-tab-n">{n}</span>
            </button>
          );
        })}

        {outlets && (
          <span className="cf-rail-group" role="group" aria-label="Specialist outlets for this topic">
            <span className="cf-rail-sep" aria-hidden="true" />
            {outlets.map((o) => {
              const on = !disabledSubSources?.has(o.name);
              return (
                <button key={o.name} className={`cf-outlet${on ? " is-on" : ""}`} style={{ "--src": o.color }}
                  aria-pressed={on} title={o.name} onClick={() => toggleSubSource?.(o.name)}>
                  <span className="cf-outlet-dot" aria-hidden="true" />{o.short || o.name}
                </button>
              );
            })}
          </span>
        )}

        {presets && (
          <span className="cf-rail-presets">
            <span className="cf-rail-sep" aria-hidden="true" />
            {presets}
          </span>
        )}
      </div>
    </div>
  );
}
