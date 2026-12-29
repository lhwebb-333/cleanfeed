// Groups headlines from different outlets that report the same event, so the feed can show
// "N outlets" and let readers compare how each one headlined it.
//
// Two headlines are the same story when they share words that are rare that day. Counting
// shared words alone breaks on big news days: when 40 headlines mention "Cuba", "strikes" and
// "military", any two of them share three words, and unrelated stories (an airspace ban and a
// legal-experts letter) got merged, hiding one of them. So each word is weighted by how few of
// today's headlines use it, and a match needs at least two shared words that are uncommon today.

const STOP = new Set(("the a an and or but in on at to for of is are was were be been being has have had do does did " +
  "will would could should may might can shall not no its it he she they we you i my your his her their our this that " +
  "these those with from by as into about over after before between under during up down out off than too very just " +
  "also now new says said say watch live updates update video latest breaking report reports amid what how why who " +
  "more most first last year years week day days today").split(" "));

// Combining accent marks (after NFKD) and possessives with straight or curly apostrophes.
const ACCENTS = new RegExp("[" + String.fromCharCode(0x300) + "-" + String.fromCharCode(0x36f) + "]", "g");
const POSSESSIVE = new RegExp("['" + String.fromCharCode(0x2018, 0x2019) + "]s(?![a-z])", "g");

// Lowercase, strip accents and punctuation, and fold simple plurals ("strikes" -> "strike").
// "1,000" stays one number.
function normalize(title) {
  return String(title || "").normalize("NFKD").replace(ACCENTS, "").toLowerCase()
    .replace(POSSESSIVE, "").replace(/(\d),(\d)/g, "$1$2");
}
export function headlineWords(title) {
  const out = new Set();
  for (let w of normalize(title).replace(/[^a-z0-9]+/g, " ").split(" ")) {
    if (!w || STOP.has(w)) continue;
    if (/^\d+$/.test(w)) { if (w.length >= 2) out.add(w); continue; }
    if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
    if (w.length > 2 && !STOP.has(w)) out.add(w);
  }
  return out;
}
// Every number in a headline, single digits included ("kills 4", "at least 41").
const headlineNumbers = (title) => new Set(normalize(title).match(/\d+/g) || []);

const DAY_MS = 24 * 60 * 60 * 1000;

export function sameStoryTest(articles) {
  const words = articles.map((a) => headlineWords(a.title));
  const numbers = articles.map((a) => headlineNumbers(a.title));
  const df = new Map();
  for (const ws of words) for (const w of ws) df.set(w, (df.get(w) || 0) + 1);
  const n = Math.max(articles.length, 1);
  // A word is "uncommon today" when only a handful of headlines use it: about 1.2% of them,
  // and at least 8, so a story that six or seven outlets covered keeps its key words.
  const rareMax = Math.max(8, Math.round(n * 0.012));
  const idf = (w) => Math.log(n / (df.get(w) || 1));
  const weight = words.map((ws) => [...ws].reduce((s, w) => s + idf(w), 0));

  // How much two headlines have in common: shared words weighted by rarity (cosine-style,
  // so a short headline can't match a long one on two generic words), and how many of the
  // shared words are uncommon today.
  function overlap(i, j) {
    const a = words[i], b = words[j];
    let shared = 0, rare = 0, count = 0;
    for (const w of a) {
      if (!b.has(w)) continue;
      count++;
      shared += idf(w);
      if (df.get(w) <= rareMax) rare++;
    }
    return { rare, count, score: shared / Math.sqrt(weight[i] * weight[j] || 1) };
  }

  return {
    rareWithPrimary: (i, j) => overlap(i, j).rare,
    match(i, j) {
      if (words[i].size < 3 || words[j].size < 3) return false;
      const { rare, count, score } = overlap(i, j);
      // Enough uncommon words in common: three at a moderate score, or two at a high one.
      // A big story's own words get common because it's big, so five or more shared words
      // at a high score also count.
      const enough = (rare >= 3 && score >= 0.33) || (rare >= 2 && score >= 0.4) || (count >= 5 && score >= 0.5);
      if (!enough) return false;
      // Different counts with no number in common ("kill 18 in Nigeria" vs "kill 8 in
      // Mozambique") usually mean different events, so ask for more evidence.
      const na = numbers[i], nb = numbers[j];
      if (na.size && nb.size && ![...na].some((x) => nb.has(x))) return rare >= 3 && score >= 0.45;
      return true;
    },
  };
}

// Marks each multi-outlet story's primary article (multiSource, sourceCount, coveredBy,
// sourceLinks with every outlet's own headline) and drops the other copies.
export function groupStories(articles) {
  const test = sameStoryTest(articles);
  const clustered = new Set();
  const drop = new Set();

  for (let i = 0; i < articles.length; i++) {
    if (clustered.has(i)) continue;
    const a = articles[i];
    const aTime = new Date(a.pubDate).getTime();
    const members = [];
    const sources = new Set([a.source]);
    for (let j = i + 1; j < articles.length; j++) {
      if (clustered.has(j)) continue;
      const b = articles[j];
      if (Math.abs(aTime - new Date(b.pubDate).getTime()) > DAY_MS) continue;
      // Matches the lead headline, or matches another outlet's version already in the group
      // and still shares an uncommon word with the lead (so groups can't drift off topic).
      const joins = test.match(i, j) || (test.rareWithPrimary(i, j) >= 1 && members.some((m) => test.match(m, j)));
      if (!joins) continue;
      members.push(j);
      sources.add(b.source);
    }
    if (sources.size < 2) continue;

    clustered.add(i);
    a.multiSource = true;
    a.sourceCount = sources.size;
    a.coveredBy = [...sources];
    // One entry per outlet (an outlet can appear in a cluster more than once).
    a.sourceLinks = [{ source: a.source, link: a.link, title: a.title, pubDate: a.pubDate }];
    for (const j of members) {
      const b = articles[j];
      clustered.add(j);
      drop.add(j);
      if (b.link && !a.sourceLinks.some((sl) => sl.source === b.source)) {
        a.sourceLinks.push({ source: b.source, link: b.link, title: b.title, pubDate: b.pubDate });
      }
    }
  }
  return articles.filter((_, idx) => !drop.has(idx));
}
