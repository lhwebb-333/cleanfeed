import Parser from "rss-parser";

const parser = new Parser({
  timeout: 10000,
  headers: {
    "User-Agent": "CleanFeed/1.0 (RSS Reader)",
    Accept: "application/rss+xml, application/xml, text/xml",
  },
  customFields: { item: ["source"] },
});

// In-memory cache (persists across warm invocations on Vercel)
const cache = new Map();
const CACHE_TTL = 600 * 1000; // 10 min — reduces cold starts with 69 RSS feeds

export const SOURCES = {
  reuters: {
    name: "Reuters",
    feeds: [
      { url: "https://news.google.com/rss/search?q=when:2d+allinurl:reuters.com&ceid=US:en&hl=en-US&gl=US", category: "world" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com/sports&ceid=US:en&hl=en-US&gl=US", category: "sports" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com/business+OR+site:reuters.com/markets&ceid=US:en&hl=en-US&gl=US", category: "financial" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com/technology&ceid=US:en&hl=en-US&gl=US", category: "tech" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com+science+OR+climate+OR+space&ceid=US:en&hl=en-US&gl=US", category: "science" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com+health+OR+vaccine+OR+disease+OR+FDA&ceid=US:en&hl=en-US&gl=US", category: "health" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:reuters.com/lifestyle&ceid=US:en&hl=en-US&gl=US", category: "entertainment" },
    ],
    color: "#FF8C00",
  },
  ap: {
    name: "AP News",
    feeds: [
      { url: "https://news.google.com/rss/search?q=when:2d+allinurl:apnews.com&ceid=US:en&hl=en-US&gl=US", category: "world" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com/sports&ceid=US:en&hl=en-US&gl=US", category: "sports" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com/business&ceid=US:en&hl=en-US&gl=US", category: "financial" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com/technology&ceid=US:en&hl=en-US&gl=US", category: "tech" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com/science&ceid=US:en&hl=en-US&gl=US", category: "science" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com+health+OR+medical+OR+CDC+OR+FDA&ceid=US:en&hl=en-US&gl=US", category: "health" },
      { url: "https://news.google.com/rss/search?q=when:2d+site:apnews.com/entertainment&ceid=US:en&hl=en-US&gl=US", category: "entertainment" },
    ],
    color: "#4A90D9",
  },
  bbc: {
    name: "BBC",
    feeds: [
      { url: "https://feeds.bbci.co.uk/news/rss.xml", category: "world" },
      { url: "https://feeds.bbci.co.uk/news/world/rss.xml", category: "world" },
      { url: "https://feeds.bbci.co.uk/news/business/rss.xml", category: "financial" },
      { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", category: "tech" },
      { url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", category: "science" },
      { url: "https://feeds.bbci.co.uk/sport/rss.xml", category: "sports" },
      { url: "https://feeds.bbci.co.uk/news/health/rss.xml", category: "health" },
      { url: "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml", category: "entertainment" },
    ],
    color: "#C1272D",
  },
  npr: {
    name: "NPR",
    feeds: [
      { url: "https://feeds.npr.org/1001/rss.xml", category: "world" },
      { url: "https://feeds.npr.org/1004/rss.xml", category: "world" },
      { url: "https://feeds.npr.org/1006/rss.xml", category: "financial" },
      { url: "https://feeds.npr.org/1019/rss.xml", category: "tech" },
      { url: "https://feeds.npr.org/1007/rss.xml", category: "science" },
      { url: "https://feeds.npr.org/1128/rss.xml", category: "health" },
      { url: "https://feeds.npr.org/1048/rss.xml", category: "entertainment" },
      { url: "https://feeds.npr.org/1032/rss.xml", category: "entertainment" },
    ],
    color: "#5BBD72",
  },
};

export const CATEGORIES = [
  { key: "world", label: "World" },
  { key: "us", label: "U.S." },
  { key: "financial", label: "Financial" },
  { key: "tech", label: "Tech" },
  { key: "sports", label: "Sports" },
  { key: "entertainment", label: "Entertainment" },
  { key: "science", label: "Science" },
  { key: "health", label: "Health" },
];

const CATEGORY_KEYWORDS = {
  sports: [
    // Sports & leagues
    "football", "soccer", "rugby", "cricket", "tennis", "golf", "f1",
    "formula 1", "nba", " nfl ", " nfl,", "nhl", "mlb", "mls", "premier league",
    "champions league", "world cup", "olympics", "major league",
    // Roles
    "athlete", "coach", "referee", "quarterback", "pitcher", "rookie",
    // Structure & events
    "tournament", "fixture", "playoff", "championship", "postseason",
    "preseason", "regular season", "trade deadline", "free agency",
    "draft pick", "roster", "transfer window",
    "blockbuster trade", "traded to", "traded for",
    "contract extension", "contract worth", "year contract", "year deal",
    "free agent", "signs with", "signed with", "signing",
    "wide receiver", "quarterback", "running back", "tight end",
    "point guard", "center fielder", "shortstop", "goaltender",
    "paralympic", "paralympics", "volleyball", "basketball", "baseball", "hockey",
    "point streak", "overtime", "concussion",
    "pga tour", "lpga", "golf tour",
    "scorer", " draft ", "draft pick", "draft class",
    "edge rusher", "defensive end", "linebacker", "cornerback",
    "offensive line", "punter", "kicker",
    "cycling", "cyclist", "tour de france", "giro",
    // Results & action (specific enough to avoid false positives)
    "goal scored", "batting", "stadium", "medal", "manager sacked",
    "grand prix", "game recap", "final score", "defeats ", "routs ",
    "win over", "victory over", "loss to ", "assists",
    "touchdown", "home run", "three-pointer", "shutout",
    "halftime", "innings", "rebounds",
    // Streaks
    "win streak", "losing streak", "straight win", "straight loss",
    // Named events
    "ncaa", "march madness", "super bowl", "world series",
    "stanley cup", "all-star", "mvp", "varsity",
    // Combat sports
    "boxing", "ufc", "mma",
    // Other sports
    "horse racing", "racing", "jockey", "derby", "grand national",
    "cheltenham", "kentucky derby", "preakness", "belmont",
    // Meta
    "espn", "sports", "series win", "series loss",
    // NOTE: "former NFL reporter" / "former NBA player" in article descriptions
    // should NOT classify the article as sports. These are biographical mentions.
    // The classifier already handles this because the competing category
    // (financial/world) will have more keyword hits. But avoid adding
    // loose person-title patterns like "nfl reporter" to this list.
    // NBA teams (removed common English words: heat, magic, thunder, jazz, nets, kings, suns)
    "celtics", "knicks", "76ers", "sixers", "raptors",
    "bulls", "cavaliers", "cavs", "pistons", "pacers", "bucks",
    "hawks", "hornets", "wizards",
    "nuggets", "timberwolves", "trail blazers", "blazers",
    "warriors", "clippers", "lakers",
    "mavericks", "mavs", "rockets", "grizzlies", "pelicans", "spurs",
    // NFL teams (removed common words: bears, lions, giants, eagles, chiefs, rams, colts, titans, panthers, cardinals, saints)
    "patriots", "cowboys", "steelers", "packers",
    "49ers", "seahawks", "ravens", "broncos", "dolphins", "chargers",
    "bengals", "vikings", "buccaneers", "bucs", "falcons",
    "raiders", "texans", "jaguars",
    "commanders",
    // MLB teams (removed common words: reds, rays, twins, royals, pirates, athletics, rangers, guardians, rockies)
    "yankees", "red sox", "dodgers", "cubs", "astros", "braves",
    "phillies", "padres", "mets", "orioles", "mariners",
    "blue jays", "brewers", "diamondbacks",
    "white sox", "marlins",
    // NHL teams (removed common words: flames, lightning, hurricanes, wild, predators, avalanche)
    "bruins", "maple leafs", "canadiens", "penguins", "blackhawks",
    "red wings", "flyers", "oilers", "canucks",
    "blue jackets", "sabres",
    "islanders", "kraken",
    // Premier League teams
    "tottenham", "arsenal fc", "arteta", "gunners", "chelsea", "liverpool", "manchester united",
    "man city", "manchester city", "aston villa", "newcastle united",
    "west ham", "everton", "wolves", "wolverhampton", "crystal palace",
    "nottingham forest", "bournemouth", "fulham", "leicester",
    // Cricket
    "cricket", "wicket", "bowler", "batsman", "t20", "test match",
    "odi ", "ipl ", "ashes ", "captain steps down", "training camp",
    // Rugby
    "rugby", "scrum", "try scorer", "lineout", "six nations",
    // Women's sports — same sport, needs same classification
    "wsl ", "women's super league", "women's world cup",
    "lionesses", "matildas", "uswnt", "nwsl",
    // Athlete-specific phrases
    "steps down as captain", "retires from", "returns from injury",
    "called up to squad", "training camp",
    // Leagues & federations
    "la liga", " serie a", "bundesliga", "ligue 1",
    "eredivisie", "fifa ", "uefa ", "icc ",
    // Common sports headline phrases
    "straight game", "straight games", "relegation",
    "clean sheet", "hat-trick", "hat trick", "penalty shootout",
    "shootout", "overtime win", "power play",
  ],
  financial: [
    "stock", "share price", "shares fell", "shares rose", "shares drop",
    "shares jump", "shares surge", "shares tumble", "shares plunge", "shares climb",
    "shares slump", "shares sink", "shares slip", "shares gain", "shares rally",
    "market rally", "market drop", "wall street", "ftse",
    // REMOVED: standalone "shares" (false positive — "Prince William shares a post" classified as financial)
    "nasdaq", "s&p 500", "dow jones", "fed rate", "interest rate", "inflation",
    "gdp", "recession", "ipo", "earnings", "revenue", "profit", "dividend",
    "bond", "yield", "forex", "cryptocurrency", "bitcoin", "bank of england",
    "federal reserve", "ecb", "imf", "world bank", "trade deficit",
    "quarterly results", "fiscal", "monetary policy", "hedge fund",
    "private equity", "venture capital", "fintech", "mortgage rate",
    "oil price", "crude oil", "gas price", "barrel", "opec",
    "tariff", "trade war", "economy", "economic", "unemployment",
    "jobs report", "payroll", "consumer spending", "retail sales",
    "housing market", "real estate", "bankruptcy", "debt ceiling",
    "treasury", "central bank", "rate hike", "rate cut",
    "market cap", "investor", "investment", "portfolio", "record high", "all-time high",
    "factory output", "industrial output", "manufacturing", "bank of japan", "inflationary", "yen",
    "commodity", "gold price", "silver price", "copper",
    "crypto", "crypto exchange",
    // Major companies in financial context
    "exxon", "chevron", "bp ", "shell ", "vitol", "glencore",
    "supply chain", "cpi ", "ppi ", "economic growth",
    "bull market", "bear market", "selloff", "sell-off",
    "dow ", "index fund", "etf ", "mutual fund",
    "stock market", "stock price",
    "price target", "analyst", "downgrade", "upgrade",
    "tax ", "taxes", "tax advice", "tax return", "irs ", "income tax",
    "capital gains", "deduction", "write off", "write-off",
    "nifty", "sensex", "hang seng", "nikkei", "dax ", "cac ",
    "market volatility", "volatility", "equity", "equities",
    // REMOVED: standalone "rally" (matches "political rally")
  ],
  tech: [
    " ai ", " ai,", " ai.", "artificial intelligence", "openai", "google", "apple",
    "microsoft", "amazon prime", "amazon web", "amazon.com", "aws ", "meta", "nvidia", "semiconductor",
    "software", "startup", "cyber", "cybersecurity", "cyberattack", "hack", "hacker", "hacked", "data breach", "app ",
    "smartphone", "robot", "autonomous", "blockchain",
    "cloud computing", "cloud service", "machine learning", "silicon valley",
    "spacex", "tesla",
    "chatbot", "deepfake", "algorithm", "encryption", "5g ", "6g ",
    "self-driving", "chatgpt", "gemini", "copilot", "anthropic",
    "open source", "saas", "streaming", "tiktok",
    "instagram", "social media", "tech giant", "silicon ",
    "microchip", "processor", "gpu ", "data center",
    "quantum computing", "quantum computer",
    "chip maker", "chip shortage", "chipmaker",
    // REMOVED: "chip" standalone (golf "chip shot"), "cloud " standalone (weather),
    // "quantum" standalone (physics — stays in science)
  ],
  health: [
    "cancer", "disease", "hospital", "vaccine", "virus", "pandemic",
    "nhs", "drug trial", "clinical trial", "mental health", "obesity",
    "diabetes", "surgery", "doctor", "patient", "diagnosis", "treatment",
    "outbreak", "public health", "life expectancy", "dementia", "alzheimer",
    "fda ", "cdc ", "drug approval", "pharmaceutical",
    "therapy", "prescription", "opioid", "fentanyl", "overdose",
    "medicare", "medicaid", "health care", "healthcare", "insurer",
    "biotech", "gene therapy", "stem cell", "organ transplant",
    "flu ", "infection", "antibiotic", "fertility", "maternal",
    "nutrition", "sleep ", "wellness", "epidemic", "mortality",
    "world health organization",
    // REMOVED: "who " (the pronoun "who" matches in virtually every article,
    // inflating health score across all categories)
  ],
  entertainment: [
    // Movies & TV
    "movie", "movies", "film ", "films ", "box office", "blockbuster",
    "sequel", "prequel", "remake", "reboot", "franchise",
    "oscar", "oscars", "academy award", "golden globe", "emmy", "emmys",
    "grammy", "grammys", "bafta", "cannes", "sundance", "venice film",
    "netflix", "disney+", "hbo", "hulu", "amazon prime video",
    "streaming", "premiere", "trailer", "season finale", "series finale",
    "showrunner", "screenwriter", "film director", "actress", "actor",
    "box office", "opening weekend", "film studio", "warner bros", "universal pictures",
    "paramount", "sony pictures", "lionsgate", "a24",
    "tv show", "tv series", "television",
    // Music
    "album", "concert", "tour ", "festival",
    "billboard", "charts", "grammy",
    "songwriter", "rapper", "singer", "band ",
    "coachella", "glastonbury", "lollapalooza",
    "record label", "music video", "ep ",
    // Culture & Arts
    "broadway", "theater", "theatre", "musical",
    "exhibition", "museum", "gallery", "art exhibit",
    "best-seller", "bestseller", "book review", "author",
    "novel", "memoir", "pulitzer", "book", "fiction", "thriller", "horror", "poetry",
    "fashion week", "met gala", "red carpet",
    "comedian", "stand-up", "comedy special",
    // Celebrity news (factual only — the classifier + opinion filter handle gossip)
    "celebrity", "star ", "stars ",
    // Gaming (news, not reviews)
    "video game", "playstation", "xbox", "nintendo",
    "esports", "e-sports",
  ],
  science: [
    "nasa", "outer space", "planet", "asteroid", "climate", "fossil", "embryo", "embryonic",
    "species", "evolution", "genome", "dna", "physics", "ocean",
    "earthquake", "volcano", "research finds", "study finds",
    "scientists", "researchers", "experiment", "telescope", "mars",
    "satellite launch", "rover", "comet", "solar system", "galaxy",
    "black hole", "supernova", "exoplanet", "habitat", "coral reef",
    "glacier", "carbon", "emissions", "renewable", "biodiversity",
    "extinction", "paleontology", "archaeology", "neuroscience",
    "particle", "fusion", "quantum ", "laboratory", "peer-reviewed",
    "geologic", "seismic", "atmospheric", "ecosystem", "wildlife",
  ],
  world: [
    "war ", "military", "troops", "missile", "bomb", "airstrike",
    "invasion", "sanctions", "nato", "united nations", "diplomat",
    "embassy", "refugee", "cease-fire", "ceasefire", "conflict",
    "president", "prime minister", "election", "parliament", "protest",
    "coup", "regime", "navy", "army",
    "pentagon", "minister", "government",
    // Catch general hard-news events that aren't sports/tech/etc
    "crash", "fire ", "fires ", "shooting", "attack", "killed",
    "dead ", "death ", "deaths", "arrest", "police", "court",
    "judge", "trial", "prison", "sentence", "murder", "victim",
    "synagogue", "mosque", "church", "temple",
    "evacuate", "explosion", "hostage", "kidnap", "terror",
    "suspect", "investigation", "lawsuit", "indict",
    "satellite images", "satellite imagery", "air strike", "airspace",
    "oil port", "strikes", "struck", "iran ", "iraq ", "ukraine ", "gaza",
    "ceasefire", "bombing", "shelling", "retaliation",
    "influencer", "celebrity", "dinner", "lgbtq", "muslim",
    // REMOVED: "tariff" and "trade war" (kept in financial only — they're economic concepts;
    // world articles about tariffs still match via "president", "government", etc.)
  ],
};

const OPINION_FILTERS = [
  "opinion", "editorial", "commentary", "column", "op-ed", "oped",
  "analysis:", "perspective", "letters to", "review:", "podcast",
  "newsletter", "quiz", "crossword", "horoscope", "cartoon", "satire",
  // Journal/academic content (Nature, etc.) — not news articles
  "author correction:", "publisher correction:", "correction:",
  "erratum:", "corrigendum:", "retraction:",
  "supplementary information", "supplementary data",
  // Paywall indicators
  "stat+:", "subscriber only", "members only", "premium:",
];

// Filter Nature journal papers — keep news (d41586-*), skip research papers (s41586-*)
function isJournalPaper(title = "", description = "", source = "", link = "") {
  if (source !== "Nature") return false;
  // Nature URLs: d41586 = news/editorial, s41586 = research papers
  if (link && link.includes("/articles/s41586")) return true;
  if (link && link.includes("/articles/s4158")) return true;
  const t = title.toLowerCase();
  if (t.startsWith("author correction") || t.startsWith("publisher correction") ||
      t.startsWith("correction:") || t.startsWith("erratum") ||
      t.startsWith("corrigendum") || t.startsWith("retraction")) return true;
  if (title.includes("<sub>") || title.includes("<sup>")) return true;
  return false;
}

// Keywords match whole words only ("racing" no longer matches "embracing", "cycling" no longer
// matches "recycling"), with an optional plural. A keyword listed in both singular and plural
// counts once.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KEYWORD_MATCHERS = Object.fromEntries(Object.entries(CATEGORY_KEYWORDS).map(([cat, list]) => {
  const words = [...new Set(list.map((k) => k.trim().toLowerCase()).filter(Boolean))];
  const kept = words.filter((k) => !(k.endsWith("s") && words.includes(k.slice(0, -1))));
  return [cat, kept.map((k) => new RegExp(`(^|[^a-z0-9])${escapeRe(k)}(s|es)?(?![a-z0-9])`))];
}));

// Keyword scores per topic for a headline and recap (used by the weekly check).
export function topicScores(title = "", description = "") {
  const text = `${title} ${description}`.toLowerCase();
  const scores = {};
  for (const [cat, matchers] of Object.entries(KEYWORD_MATCHERS)) scores[cat] = matchers.filter((re) => re.test(text)).length;
  return scores;
}

// Outlets that only cover one subject. Their stories keep that subject unless another
// subject clearly wins.
const SPECIALIST_SOURCES = new Set(["Phys.org", "Nature", "STAT News", "KFF Health", "Ars Technica", "MIT Tech Review", "Smithsonian", "Atlas Obscura"]);

function classifyArticle(title = "", description = "", feedCategory = "world", trustFeed = true, source = "") {
  const text = `${title} ${description}`.toLowerCase();
  const scores = {};
  for (const [cat, matchers] of Object.entries(KEYWORD_MATCHERS)) {
    scores[cat] = 0;
    for (const re of matchers) if (re.test(text)) scores[cat]++;
  }
  let bestCat = feedCategory;
  let bestScore = 0;
  for (const [cat, score] of Object.entries(scores)) {
    if (score > bestScore) { bestScore = score; bestCat = cat; }
  }

  // No keywords matched at all: "world", except for a specialist outlet, which keeps its subject.
  // (Some "section" feeds are really keyword searches that return everything, so a feed tag
  // alone isn't trusted.)
  if (bestScore === 0) return SPECIALIST_SOURCES.has(source) ? feedCategory : "world";

  // If caller says don't trust the feed tag (e.g. supplemental sources with fixed categories),
  // let keyword scoring decide with a lower bar
  if (!trustFeed) {
    // A general outlet's feed: the keywords decide.
    if (feedCategory === "world" || !SPECIALIST_SOURCES.has(source)) return bestCat;
    // A specialist feed (tech, science, health, money...): keep its topic unless another
    // specialist topic wins by two or more. General "world" words in a tech story
    // ("government", "attack") don't move it.
    const own = scores[feedCategory] || 0;
    if (bestCat !== feedCategory && bestCat !== "world" && bestScore - own >= 2) return bestCat;
    return feedCategory;
  }

  // Specialized feed category must score at least 1 on its own keywords
  // to keep its feed tag — otherwise the best keyword match wins.
  // This prevents "plane crash in Iraq" from staying as "sports"
  // just because it came from a sports RSS feed.
  if (feedCategory !== "world" && (scores[feedCategory] || 0) === 0) {
    return bestCat;
  }

  // Feed category wins if it ties or beats the best keyword score
  if ((scores[feedCategory] || 0) >= bestScore) return feedCategory;

  // If another category beats the feed category by 2+, reclassify.
  // This catches e.g. an FDA health article on a tech source.
  if (bestScore - (scores[feedCategory] || 0) >= 2) {
    return bestCat;
  }

  // For "world" feed articles, require a clear margin (2+) to reclassify.
  // A single keyword match is too weak — "space" alone shouldn't pull
  // a peace talks article into science.
  if (feedCategory === "world" && bestScore - (scores.world || 0) < 2) {
    return "world";
  }

  return bestCat;
}

// Common Spanish words that don't appear in English news headlines
const SPANISH_INDICATORS = ["recortes", "clínicas", "impuesto", "alertan", "sobre una", "asociada", "mortal", "según", "también", "después", "complicación", "gobierno", "salud", "médicos", "hospitales"];

// Google News landing pages / index pages that aren't actual articles
const LANDING_PAGE_PATTERNS = [
  /\| today's latest stories$/i,
  /\| latest news & updates$/i,
  /\| top stories$/i,
  /^latest .+ news$/i,
  /\| stock price/i,
  /\| share price/i,
];

function isOpinion(title = "", description = "", link = "") {
  const text = `${title} ${description}`.toLowerCase();
  if (OPINION_FILTERS.some((f) => text.includes(f))) return true;
  // URL-based opinion detection (The Hill /opinion/, etc.)
  if (link) {
    const url = link.toLowerCase();
    if (url.includes("/opinion/") || url.includes("/op-ed/") || url.includes("/columns/")) return true;
  }
  // Filter Google News landing/index pages
  if (LANDING_PAGE_PATTERNS.some((p) => p.test(title.trim()))) return true;
  // Filter non-English articles (Spanish from KFF, etc.)
  const spanishHits = SPANISH_INDICATORS.filter((w) => text.includes(w)).length;
  if (spanishHits >= 2) return true;
  return false;
}

// Aggressive title normalization for dedup — handles invisible char differences,
// source suffix variations (hyphen vs en-dash vs em-dash), and Google News quirks
export function normalizeForDedup(title = "") {
  return title
    .replace(/\s*[-\u2010-\u2015\u2212|]\s*(Reuters|AP News|Associated Press|BBC|BBC News|NPR)\s*$/i, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .slice(0, 50);
}

// Check if description adds real content beyond the title.
// Google News snippets are often the full headline + source name — keep those
// that extend meaningfully, strip only exact duplicates.
function cleanDescription(title = "", desc = "") {
  if (!desc) return "";
  // Strip if they're character-for-character identical
  if (desc.trim() === title.trim()) return "";
  // Strip known source suffixes that don't add content
  const stripped = desc.replace(/\s+(Reuters|AP News|BBC|NPR|Bloomberg)\s*$/, "").trim();
  if (stripped === title.trim()) return "";
  return desc;
}

// Google's site: searches also return the wires' section and topic pages
// ("Sports", "Oregon", "NBA Scores & Daily News | NBA Stats..."). Real headlines
// are sentences: more than three words and no "Site | Tagline" pattern.
// Only applied to Google-sourced items, so short direct-feed headlines survive.
function isSectionPage(title = "") {
  if (/\s\|\s/.test(title)) return true;
  return title.trim().split(/\s+/).length <= 3;
}

// Strip source attribution suffix from display title
function stripSourceSuffix(title = "") {
  return decodeEntities(title).replace(/\s*[-\u2010-\u2015\u2212|]\s*(Reuters|AP News|Associated Press|BBC|BBC News|NPR)\s*$/, "").trim();
}

function getCached(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) { cache.delete(key); return null; }
  return entry.data;
}

function setCache(key, data) {
  cache.set(key, { data, timestamp: Date.now() });
}

// Scrape og:description for articles missing descriptions.
// Fetches just enough HTML to find meta tags, caches results for 2 hours.
const descCache = new Map();
const DESC_CACHE_TTL = 2 * 60 * 60 * 1000;

async function scrapeDescription(url) {
  if (!url) return "";
  const cached = descCache.get(url);
  if (cached && Date.now() - cached.ts < DESC_CACHE_TTL) return cached.desc;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "CleanFeed/1.0 (RSS Reader)" },
    });
    clearTimeout(timeout);
    // Read just the first 15KB — meta tags are always in <head>
    const reader = res.body.getReader();
    let html = "";
    while (html.length < 15000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += new TextDecoder().decode(value);
    }
    reader.cancel();

    // Extract og:description or meta description
    const ogMatch = html.match(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:description["']/i);
    const metaMatch = html.match(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["']/i)
      || html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*name=["']description["']/i);

    const desc = (ogMatch?.[1] || metaMatch?.[1] || "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .slice(0, 300).trim();

    descCache.set(url, { desc, ts: Date.now() });
    return desc;
  } catch {
    descCache.set(url, { desc: "", ts: Date.now() });
    return "";
  }
}

// Reuters and AP publish no public RSS, so they arrive through Google News search
// feeds: headline only, and a news.google.com redirect for a link. Scraping that
// link returns Google's page, and both wires refuse automated requests to their own
// sites (401/403). Bing's news feed carries each story's opening sentence, written
// by the wire, and the publisher's real URL, so we look the headline up there.
const WIRE_DOMAINS = { "Reuters": "reuters.com", "AP News": "apnews.com" };
const WIRE_CACHE_TTL = 6 * 60 * 60 * 1000;
const wireCache = new Map();

const isGoogleNewsLink = (u = "") => /^https?:\/\/news\.google\.com\//.test(u);

// Named entities that show up in headlines (some feeds double-encode, e.g. "El Ni&ntilde;o").
const NAMED_ENTITIES = {
  ntilde: 241, Ntilde: 209, aacute: 225, eacute: 233, iacute: 237, oacute: 243, uacute: 250,
  Aacute: 193, Eacute: 201, Iacute: 205, Oacute: 211, Uacute: 218, agrave: 224, egrave: 232, ograve: 242,
  auml: 228, euml: 235, iuml: 239, ouml: 246, uuml: 252, Auml: 196, Ouml: 214, Uuml: 220,
  ccedil: 231, Ccedil: 199, acirc: 226, ecirc: 234, ocirc: 244, atilde: 227, otilde: 245, szlig: 223,
  rsquo: 8217, lsquo: 8216, ldquo: 8220, rdquo: 8221, mdash: 8212, ndash: 8211, hellip: 8230, nbsp: 160,
};
const decodeNamed = (s) => s.replace(/&([A-Za-z]+);/g, (m, n) => (NAMED_ENTITIES[n] ? String.fromCharCode(NAMED_ENTITIES[n]) : m));

function decodeEntities(s = "") {
  return decodeNamed(s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
}

const ZERO_WIDTH = new RegExp(`[${String.fromCharCode(0x200b)}-${String.fromCharCode(0x200d)}${String.fromCharCode(0xfeff)}]`, "g");

function cleanSnippet(s = "") {
  return decodeEntities(decodeEntities(s))
    .replace(/<[^>]+>/g, " ")
    .replace(ZERO_WIDTH, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

function headlineWords(t = "") {
  return new Set(decodeEntities(t).toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 3));
}

function headlineSimilarity(a, b) {
  const A = headlineWords(a), B = headlineWords(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

async function lookupWireSnippet(article) {
  const key = article.link;
  const hit = wireCache.get(key);
  if (hit && Date.now() - hit.ts < WIRE_CACHE_TTL) return hit.value;

  const domain = WIRE_DOMAINS[article.source];
  const title = stripSourceSuffix(article.title || "");
  let value = null;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const q = encodeURIComponent(`${title} site:${domain}`);
    const res = await fetch(`https://www.bing.com/news/search?format=rss&cc=us&setlang=en-us&q=${q}`, {
      signal: controller.signal,
      headers: { "User-Agent": "CleanFeed/1.0 (RSS Reader)" },
    });
    const xml = await res.text();
    clearTimeout(timeout);

    let best = null;
    for (const item of xml.match(/<item>[\s\S]*?<\/item>/g) || []) {
      const t = cleanSnippet(item.match(/<title>([\s\S]*?)<\/title>/)?.[1] || "");
      const score = headlineSimilarity(title, t);
      if (score >= 0.6 && (!best || score > best.score)) {
        const desc = cleanSnippet(item.match(/<description>([\s\S]*?)<\/description>/)?.[1] || "");
        const rawLink = decodeEntities(item.match(/<link>([\s\S]*?)<\/link>/)?.[1] || "");
        let url = "";
        try { url = new URL(rawLink).searchParams.get("url") || ""; } catch {}
        // Only trust a link that really points at the wire's own site.
        try { if (!new URL(url).hostname.endsWith(domain)) url = ""; } catch { url = ""; }
        best = { score, desc, url };
      }
    }
    if (best) value = { desc: cleanDescription(title, best.desc), url: best.url };
    wireCache.set(key, { value, ts: Date.now() });
  } catch {
    // Timeouts are not cached, so the next request tries again.
  }
  return value;
}

// Run tasks with a concurrency cap and stop starting new ones after `budgetMs`,
// so a cold cache never holds the response up. Later requests fill the rest.
async function runPool(items, worker, { concurrency = 10, budgetMs = 5000 } = {}) {
  const deadline = Date.now() + budgetMs;
  let next = 0;
  async function lane() {
    while (next < items.length && Date.now() < deadline) {
      const i = next++;
      try { await worker(items[i]); } catch {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
}

// Enrich articles that are missing descriptions.
export async function enrichDescriptions(articles, limit = 30) {
  const wire = articles.filter((a) => WIRE_DOMAINS[a.source] && isGoogleNewsLink(a.link) && (!a.description || a.description.length < 40));
  const other = articles.filter((a) => !a.description && a.link && !isGoogleNewsLink(a.link)).slice(0, limit);
  // Other outlets' versions of a grouped story (for "Compare headlines") get real links too.
  const siblings = [];
  for (const a of articles) {
    for (const sl of a.sourceLinks || []) {
      if (sl.link !== a.link && WIRE_DOMAINS[sl.source] && isGoogleNewsLink(sl.link) && sl.title) siblings.push(sl);
    }
  }

  await Promise.all([
    runPool(siblings, async (sl) => {
      const found = await lookupWireSnippet(sl);
      if (found?.url) sl.link = found.url;
    }, { concurrency: 6, budgetMs: 5000 }),
    runPool(wire, async (a) => {
      const found = await lookupWireSnippet(a);
      if (!found) return;
      if (found.desc && !a.description) a.description = found.desc;
      if (found.url) {
        // Link straight to the publisher instead of through Google's redirect.
        for (const sl of a.sourceLinks || []) if (sl.link === a.link) sl.link = found.url;
        a.link = found.url;
      }
    }, { concurrency: 12, budgetMs: 5000 }),
    runPool(other, async (a) => {
      const desc = await scrapeDescription(a.link);
      if (desc) a.description = desc;
    }, { concurrency: 10, budgetMs: 5000 }),
  ]);
}

// Publishers put the section in the article URL (reuters.com/sports/..., bbc.co.uk/sport/...).
// That is a stronger signal than headline keywords, so it settles "world" stories first.
const SECTION_RULES = [
  ["reuters.com/sports/", "sports"],
  ["reuters.com/business/healthcare-pharmaceuticals/", "health"],
  // Reuters files defense and some general news under /business/: leave those as world.
  ["reuters.com/business/aerospace-defense/", "world"],
  ["reuters.com/business/media-telecom/", "world"],
  ["reuters.com/business/", "financial"],
  ["reuters.com/markets/", "financial"],
  ["reuters.com/technology/", "tech"],
  ["reuters.com/science/", "science"],
  ["bbc.co.uk/sport/", "sports"],
  ["bbc.com/sport/", "sports"],
  ["france24.com/en/sport/", "sports"],
  ["france24.com/en/culture/", "entertainment"],
  ["france24.com/en/health/", "health"],
  ["france24.com/en/environment/", "science"],
  ["thehill.com/policy/healthcare/", "health"],
  ["thehill.com/policy/technology/", "tech"],
  ["thehill.com/policy/finance/", "financial"],
  ["csmonitor.com/Business/", "financial"],
  ["csmonitor.com/Science/", "science"],
  ["csmonitor.com/Technology/", "tech"],
  ["csmonitor.com/The-Culture/", "entertainment"],
  ["arstechnica.com/science/", "science"],
  ["phys.org/", "science"],
  // News sections: the story is news, whatever a keyword feed it turned up in says.
  ["pbs.org/newshour/world/", "world"],
];

function sectionCategory(link = "") {
  try {
    const u = new URL(link);
    const key = u.hostname.replace(/^www\./, "") + u.pathname;
    for (const [prefix, cat] of SECTION_RULES) if (key.startsWith(prefix)) return cat;
  } catch {}
  return null;
}

// ---- U.S. topic: domestic news (politics, courts, states, federal agencies) ----
// The publisher's own section wins. Otherwise a story needs two U.S. signals (a signal in
// the headline counts double) and no foreign country named in its headline: "US strikes
// Cuba" stays in World, "Senate passes funding bill" goes to U.S.
const US_SECTIONS = [
  "reuters.com/world/us/", "thehill.com/homenews/", "thehill.com/policy/",
  "pbs.org/newshour/politics/", "pbs.org/newshour/nation/", "csmonitor.com/USA/", "npr.org/sections/politics/",
];
const US_TERMS = [
  "congress", "congressional", "senate", "senator", "senators", "house speaker", "house republicans", "house democrats",
  "republicans", "democrats", "gop", "supreme court", "white house", "capitol hill", "governor", "state legislature",
  "attorney general", "justice department", "fbi", "irs", "fema", "medicaid", "medicare", "social security",
  "midterm", "midterms", "electoral", "filibuster", "impeachment", "federal judge", "federal court", "national guard",
  "trump administration", "biden administration", "trump", "veterans", "high court",
  // Regions: weather and disaster stories name these instead of a state.
  "east coast", "west coast", "gulf coast", "midwest", "new england", "great lakes", "nor'easter", "northeast",
  "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida", "hawaii",
  "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland", "massachusetts",
  "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire", "new jersey",
  "new mexico", "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania",
  "rhode island", "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia",
  "west virginia", "wisconsin", "wyoming", "los angeles", "chicago", "houston", "phoenix", "philadelphia", "dallas",
  "san francisco", "seattle", "denver", "boston", "atlanta", "detroit", "minneapolis", "nashville", "new orleans", "las vegas",
];
const FOREIGN_TERMS = [
  "cuba", "cuban", "havana", "venezuela", "mexico", "mexican", "canada", "canadian", "russia", "russian", "moscow",
  "ukraine", "ukrainian", "kyiv", "china", "chinese", "beijing", "taiwan", "japan", "japanese", "korea", "korean",
  "india", "indian", "pakistan", "iran", "iranian", "tehran", "iraq", "israel", "israeli", "gaza", "lebanon", "syria",
  "yemen", "saudi", "turkey", "turkish", "egypt", "britain", "british", "uk", "england", "london", "france", "french",
  "paris", "germany", "german", "berlin", "italy", "spain", "poland", "europe", "european", "eu", "nato", "africa",
  "african", "nigeria", "sudan", "ethiopia", "kenya", "brazil", "argentina", "colombia", "haiti", "afghanistan",
  "bangladesh", "philippines", "vietnam", "indonesia", "australia", "greenland", "panama", "peru", "chile", "ecuador",
  "serbia", "hungary", "finland", "sweden", "norway", "denmark", "netherlands", "belgium", "greece", "qatar", "uae",
  "jordan", "libya", "somalia", "congo", "myanmar", "thailand", "singapore", "hong kong", "vatican", "pope",
  "thai", "filipino", "vietnamese", "indonesian", "australian", "brazilian", "argentine", "colombian", "venezuelan",
  "haitian", "afghan", "pakistani", "iraqi", "syrian", "lebanese", "yemeni", "egyptian", "emirati", "qatari",
  "libyan", "somali", "congolese", "nigerian", "kenyan", "ethiopian", "sudanese", "spanish", "italian", "polish",
  "greek", "dutch", "belgian", "swiss", "austria", "austrian", "swedish", "norwegian", "danish", "finnish",
  "hungarian", "serbian", "ireland", "irish", "scotland", "scottish", "wales", "welsh", "portugal", "portuguese",
  "romania", "bulgaria", "czech", "croatia", "bosnia", "kosovo", "armenia", "azerbaijan", "kazakhstan", "nepal",
  "sri lanka", "malaysia", "cambodia", "new zealand", "morocco", "algeria", "tunisia", "ghana", "senegal", "mali",
  "uganda", "rwanda", "tanzania", "zimbabwe", "mozambique", "bolivia", "paraguay", "uruguay", "guatemala",
  "honduras", "el salvador", "nicaragua", "costa rica", "jamaica", "dominican republic", "caribbean",
  "latin america", "middle east", "asia", "asian", "kremlin", "putin", "xi jinping", "netanyahu", "zelensky",
  "modi", "starmer", "macron", "un", "united nations", "diaz-canel", "maduro",
];
const termRegex = (terms) => new RegExp(`\\b(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "gi");
const US_RE = termRegex(US_TERMS);
const FOREIGN_RE = termRegex(FOREIGN_TERMS);

// Words that also describe other countries' institutions count for less.
const US_GENERIC = new Set(["senate", "senator", "senators", "governor", "supreme court", "attorney general",
  "federal judge", "federal court", "electoral", "impeachment", "state legislature", "national guard",
  "trump", "veterans", "high court", "northeast"]);
// Feature and travel outlets: a state name there is a place, not domestic news.
const NOT_US_NEWS = new Set(["Atlas Obscura", "Smithsonian"]);

function usSignals(text, weightStrong) {
  let score = 0;
  for (const m of new Set((text.match(US_RE) || []).map((x) => x.toLowerCase()))) score += US_GENERIC.has(m) ? 1 : weightStrong;
  return score;
}

function isUSStory(a) {
  if (NOT_US_NEWS.has(a.source)) return false;
  const title = a.title || "";
  // A foreign country or leader in the headline keeps the story in World.
  if (title.match(FOREIGN_RE)) return false;
  try {
    const u = new URL(a.link);
    const key = u.hostname.replace(/^www\./, "") + u.pathname;
    if (US_SECTIONS.some((p) => key.startsWith(p))) return true;
  } catch {}
  // "US"/"U.S." as a capitalized word in the headline (case-sensitive, so never the pronoun "us").
  const usWord = /(^|[^A-Za-z])U\.?S\.?(?![A-Za-z])/.test(title) ? 1 : 0;
  const inTitle = usWord + usSignals(title, 2);
  // A foreign place in the recap and nothing American in the headline: it's a world story
  // ("Crans-Montana fire: one year on" with "Switzerland" in the recap).
  if (!inTitle && (a.description || "").match(FOREIGN_RE)) return false;
  return inTitle + usSignals(a.description || "", 1) >= 2;
}

// Deaths and disasters are hard news even when they happen at a concert, a stadium or a
// company: "crowd crush kills 21 at rap concert" is not entertainment.
const HARD_NEWS_RE = /(^|[^a-z])(kills?|killed|death toll|crowd crush|stampede|massacre|gunmen|hostages?)(?![a-z])|(^|[^a-z0-9])\d+ (die|dead)(?![a-z])/i;
// Words that are hard news in an entertainment or business story but everyday sports talk
// ("shooting guard", "second-period explosion").
const HARD_NEWS_NOT_SPORTS_RE = /(^|[^a-z])(shooting|stabbing|wounded|explosion|crush|bomb threat|evacuat(e|ed|es|ion|ions))(?![a-z])/i;
export const isHardNews = (topic, title = "") => HARD_NEWS_RE.test(title) || (topic !== "sports" && HARD_NEWS_NOT_SPORTS_RE.test(title));
const SOFT_TOPICS = new Set(["entertainment", "sports", "financial"]);

// Second pass over every story, now that links and recaps are in hand:
// 1. The publisher's URL section (reuters.com/sports/...) beats headline keywords.
// 2. Stories still under "world" get the keyword check again with their recap text.
// 3. Deaths and disasters filed under entertainment, sports or money move to the news.
// 4. Domestic stories under "world" move to U.S.
// The first section any outlet in the group filed the story under (the lead's link first).
function groupSection(a) {
  for (const link of [a.link, ...(a.sourceLinks || []).map((sl) => sl.link)]) {
    const cat = sectionCategory(link);
    if (cat) return cat;
  }
  return null;
}

export function reclassifyWorld(articles) {
  let moved = 0;
  for (const a of articles) {
    const before = a.category;
    const section = groupSection(a);
    let next = section || a.category;
    if (!section) {
      if (next === "world" && a.description) next = classifyArticle(a.title, a.description, "world");
      // A topic that came from the feed it was found in, with keywords that point to news
      // instead ("Judge says paid access to Trump's posts unconstitutional" in Tech).
      else if (!["world", "us", "financial"].includes(next) && !SPECIALIST_SOURCES.has(a.source)) {
        const s = topicScores(a.title, a.description || "");
        if (s.world > (s[next] || 0)) next = "world";
      }
    }
    // Hard news leaves a soft topic. A sports or entertainment section is trusted (obituaries,
    // game recaps); a business section isn't (a bomb threat on a plane is filed under Business).
    if (SOFT_TOPICS.has(next) && (section !== next || next === "financial") && isHardNews(next, a.title)) next = "world";
    if (next === "world" && isUSStory(a)) next = "us";
    if (next !== before) { a.category = next; moved++; }
  }
  return moved;
}

// State-level local news config (mirrored from src/utils/stateSources.js for backend)
const US_STATES = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri",
  MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey",
  NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio",
  OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina",
  SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont",
  VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  DC: "District of Columbia",
};

const LOCAL_COLOR = "#9b59b6";

const CURATED_LOCAL = {
  CA: [{ name: "CalMatters", rss: "https://calmatters.org/feed/" }],
  TX: [{ name: "Texas Tribune", rss: "https://www.texastribune.org/feeds/articles.rss" }, { name: "Houston Public Media", rss: "https://www.houstonpublicmedia.org/feed/" }],
  FL: [{ name: "WUSF", rss: "https://www.wusf.usf.edu/rss.xml" }],
  NY: [{ name: "City & State NY", rss: "https://www.cityandstateny.com/rss.xml" }],
  PA: [{ name: "WHYY", rss: "https://whyy.org/feed/" }, { name: "Spotlight PA", rss: "https://www.spotlightpa.org/feeds/full.xml" }],
  IL: [{ name: "Capitol News Illinois", rss: "https://capitolnewsillinois.com/feed" }],
  OH: [{ name: "WOSU", rss: "https://news.wosu.org/rss.xml" }],
  GA: [{ name: "GPB News", rss: "https://www.gpb.org/news/feed" }],
  NC: [{ name: "WUNC", rss: "https://www.wunc.org/rss.xml" }, { name: "Carolina Public Press", rss: "https://carolinapublicpress.org/feed/" }],
  MI: [{ name: "Bridge Michigan", rss: "https://bridgemi.com/feed/rss/" }],
  VA: [{ name: "WVTF", rss: "https://www.wvtf.org/rss.xml" }],
  WA: [{ name: "KUOW", rss: "https://www.kuow.org/rss.xml" }],
  CO: [{ name: "Colorado Sun", rss: "https://coloradosun.com/feed/" }, { name: "CPR News", rss: "https://www.cpr.org/feed/" }],
  MN: [{ name: "MPR News", rss: "https://www.mprnews.org/rss/index" }],
  MA: [{ name: "GBH News", rss: "https://www.wgbh.org/news/feed" }],
  OR: [{ name: "OPB", rss: "https://www.opb.org/rss/" }],
  NJ: [{ name: "NJ Spotlight News", rss: "https://www.njspotlightnews.org/feed/" }],
  AZ: [{ name: "KJZZ", rss: "https://kjzz.org/rss.xml" }],
  WI: [{ name: "Wisconsin Watch", rss: "https://wisconsinwatch.org/feed/" }, { name: "WPR", rss: "https://www.wpr.org/rss.xml" }],
  TN: [{ name: "WPLN Nashville", rss: "https://wpln.org/feed/" }],
};

export async function fetchLocalFeed(stateCode) {
  const stateName = US_STATES[stateCode];
  if (!stateName) return [];

  const cacheKey = `local-${stateCode}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const articles = [];

  // AP state proxy
  const apUrl = `https://news.google.com/rss/search?q=when:2d+"${encodeURIComponent(stateName)}"+site:apnews.com&ceid=US:en&hl=en-US&gl=US`;
  try {
    const feed = await parser.parseURL(apUrl);
    for (const item of (feed.items || []).slice(0, 20)) {
      if (isOpinion(item.title, item.contentSnippet || item.content, item.link)) continue;
      if (isTooOld(item.isoDate || item.pubDate)) continue;
      const rawDesc = (item.contentSnippet || item.content || "").slice(0, 250);
      const desc = cleanDescription(item.title, rawDesc);
      articles.push({
        id: item.guid || item.link,
        title: item.title,
        description: desc,
        link: item.link,
        pubDate: item.isoDate || item.pubDate,
        source: `Local ${stateCode}`,
        color: LOCAL_COLOR,
        category: classifyArticle(item.title, rawDesc, "world"),
        scope: "local",
      });
    }
  } catch (err) {
    console.warn(`[CleanFeed] AP state proxy failed for ${stateCode}:`, err.message);
  }

  // Curated local sources
  const curated = CURATED_LOCAL[stateCode] || [];
  for (const src of curated) {
    try {
      const feed = await parser.parseURL(src.rss);
      for (const item of (feed.items || []).slice(0, 15)) {
        if (isOpinion(item.title, item.contentSnippet || item.content, item.link)) continue;
        if (isTooOld(item.isoDate || item.pubDate)) continue;
        const rawDesc = (item.contentSnippet || item.content || "").slice(0, 250);
        const desc = cleanDescription(item.title, rawDesc);
        articles.push({
          id: item.guid || item.link,
          title: item.title,
          description: desc,
          link: item.link,
          pubDate: item.isoDate || item.pubDate,
          source: `Local ${stateCode}`,
          color: LOCAL_COLOR,
          category: classifyArticle(item.title, desc, "world"),
          scope: "local",
        });
      }
    } catch (err) {
      console.warn(`[CleanFeed] Local source ${src.name} failed:`, err.message);
    }
  }

  // Dedupe
  const seenLinks = new Set();
  const seenTitles = new Set();
  const deduped = articles.filter((a) => {
    if (seenLinks.has(a.link)) return false;
    const titleKey = normalizeForDedup(a.title);
    if (seenTitles.has(titleKey)) return false;
    seenLinks.add(a.link);
    seenTitles.add(titleKey);
    return true;
  });

  const sorted = deduped.sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate)).slice(0, 50);
  setCache(cacheKey, sorted);
  return sorted;
}

// Max article age — anything older than this is stale and excluded
const MAX_ARTICLE_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours

function isTooOld(pubDate) {
  if (!pubDate) return false;
  return Date.now() - new Date(pubDate).getTime() > MAX_ARTICLE_AGE_MS;
}

export async function fetchSource(sourceKey) {
  const cached = getCached(sourceKey);
  if (cached) return cached;

  const source = SOURCES[sourceKey];
  if (!source) return [];

  // Fetch all feeds in parallel for speed
  const feedResults = await Promise.allSettled(
    source.feeds.map(({ url, category }) =>
      parser.parseURL(url).then((feed) => ({ feed, category, url }))
    )
  );

  const articles = [];
  for (const result of feedResults) {
    if (result.status !== "fulfilled") {
      console.warn(`[CleanFeed] Failed to fetch feed:`, result.reason?.message);
      continue;
    }
    const { feed, category } = result.value;
    for (const item of feed.items || []) {
      if (isOpinion(item.title, item.contentSnippet || item.content, item.link)) continue;
      if (isTooOld(item.isoDate || item.pubDate)) continue;
      const title = stripSourceSuffix(item.title);
      if (isGoogleNewsLink(item.link) && isSectionPage(title)) continue;
      const rawDesc = (item.contentSnippet || item.content || "").slice(0, 250);
      const desc = cleanDescription(title, rawDesc);
      articles.push({
        id: item.guid || item.link,
        title,
        description: desc,
        link: item.link,
        pubDate: item.isoDate || item.pubDate,
        source: source.name,
        color: source.color,
        category: classifyArticle(title, rawDesc, category),
      });
    }
  }

  // Dedupe by link AND normalized title (same article from multiple Google News searches)
  const seenLinks = new Set();
  const seenTitles = new Set();
  const deduped = articles.filter((a) => {
    if (seenLinks.has(a.link)) return false;
    const titleKey = normalizeForDedup(a.title);
    if (seenTitles.has(titleKey)) return false;
    seenLinks.add(a.link);
    seenTitles.add(titleKey);
    return true;
  });

  // Google News RSS provides no real descriptions for AP/Reuters — only the
  // headline repeated. Server-side resolution of Google News redirect URLs
  // is not possible (protobuf-encoded, requires JS execution).
  // Client-side ArticleCard handles this by suppressing duplicate descriptions
  // and rendering headline-only articles cleanly.

  setCache(sourceKey, deduped);
  return deduped;
}

// Google News topic feeds — curated by Google, filtered to our approved sources
const TOPIC_FEEDS = [
  { url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGRqTVhZU0FtVnVHZ0pWVXlnQVAB?ceid=US:en&hl=en-US&gl=US", category: "tech" },
  { url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRFp0Y1RjU0FtVnVHZ0pWVXlnQVAB?ceid=US:en&hl=en-US&gl=US", category: "science" },
  { url: "https://news.google.com/rss/topics/CAAqIQgKIhtDQkFTRGdvSUwyMHZNR3QwTlRFU0FtVnVLQUFQAQ?ceid=US:en&hl=en-US&gl=US", category: "health" },
  { url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx6TVdZU0FtVnVHZ0pWVXlnQVAB?ceid=US:en&hl=en-US&gl=US", category: "financial" },
  { url: "https://news.google.com/rss/topics/CAAqJggKIiBDQkFTRWdvSUwyMHZNRGx1ZEdvU0FtVnVHZ0pWVXlnQVAB?ceid=US:en&hl=en-US&gl=US", category: "entertainment" },
];

const APPROVED_SOURCES = {
  "apnews.com": { name: "AP News", color: "#4A90D9" },
  "reuters.com": { name: "Reuters", color: "#FF8C00" },
  "bbc.com": { name: "BBC", color: "#C1272D" },
  "bbc.co.uk": { name: "BBC", color: "#C1272D" },
  "npr.org": { name: "NPR", color: "#5BBD72" },
};

function matchApprovedSource(item) {
  // Check <source url="..."> tag first
  if (item.source && typeof item.source === "object" && item.source.url) {
    for (const [domain, info] of Object.entries(APPROVED_SOURCES)) {
      if (item.source.url.includes(domain)) return info;
    }
  }
  if (item.source && typeof item.source === "string") {
    const lower = item.source.toLowerCase();
    if (lower.includes("ap news") || lower.includes("associated press")) return APPROVED_SOURCES["apnews.com"];
    if (lower.includes("reuters")) return APPROVED_SOURCES["reuters.com"];
    if (lower.includes("bbc")) return APPROVED_SOURCES["bbc.com"];
    if (lower.includes("npr")) return APPROVED_SOURCES["npr.org"];
  }
  // Fallback: check title suffix (Google News format: "Title - Source Name")
  const title = item.title || "";
  if (title.endsWith("- AP News")) return APPROVED_SOURCES["apnews.com"];
  if (title.endsWith("- Reuters")) return APPROVED_SOURCES["reuters.com"];
  if (title.endsWith("- BBC")) return APPROVED_SOURCES["bbc.com"];
  if (title.endsWith("- BBC News")) return APPROVED_SOURCES["bbc.com"];
  if (title.endsWith("- NPR")) return APPROVED_SOURCES["npr.org"];
  return null;
}

// Direct RSS from curated specialist outlets (supplemental to main sources)
const SUPPLEMENTAL_FEEDS = [
  { url: "https://phys.org/rss-feed/", name: "Phys.org", color: "#4FC3F7", category: "science" },
  { url: "https://www.nature.com/nature.rss", name: "Nature", color: "#E53935", category: "science" },
  { url: "https://kffhealthnews.org/feed/", name: "KFF Health", color: "#AB47BC", category: "health" },
  { url: "https://www.statnews.com/feed/", name: "STAT News", color: "#00ACC1", category: "health" },
  { url: "https://feeds.arstechnica.com/arstechnica/index", name: "Ars Technica", color: "#FF7043", category: "tech" },
  { url: "https://www.technologyreview.com/feed/", name: "MIT Tech Review", color: "#EC407A", category: "tech" },
  { url: "https://www.smithsonianmag.com/rss/latest_articles/", name: "Smithsonian", color: "#B8860B", category: "science", serendipity: true },
  { url: "https://www.atlasobscura.com/feeds/latest", name: "Atlas Obscura", color: "#C97E4A", category: "science", serendipity: true },
  // CSM — nonprofit, center of every bias chart, dry context-heavy reporting
  { url: "https://rss.csmonitor.com/feeds/world", name: "CSM", color: "#1565C0", category: "world" },
  { url: "https://rss.csmonitor.com/feeds/usa", name: "CSM", color: "#1565C0", category: "world" },
  { url: "https://rss.csmonitor.com/feeds/wam", name: "CSM", color: "#1565C0", category: "financial" },
  { url: "https://rss.csmonitor.com/feeds/science", name: "CSM", color: "#1565C0", category: "science" },
  { url: "https://rss.csmonitor.com/feeds/scitech", name: "CSM", color: "#1565C0", category: "tech" },
  // Bloomberg — data-driven financial/political wire. Free tier: headlines + summaries
  { url: "https://feeds.bloomberg.com/markets/news.rss", name: "Bloomberg", color: "#7B1FA2", category: "financial" },
  { url: "https://feeds.bloomberg.com/technology/news.rss", name: "Bloomberg", color: "#7B1FA2", category: "tech" },
  { url: "https://feeds.bloomberg.com/economics/news.rss", name: "Bloomberg", color: "#7B1FA2", category: "financial" },
  // The Hill — premier US politics/policy. Center across all 3 bias raters. Fills biggest gap.
  { url: "https://thehill.com/homenews/feed/", name: "The Hill", color: "#1E88E5", category: "world" },
  { url: "https://thehill.com/policy/feed/", name: "The Hill", color: "#1E88E5", category: "world" },
  { url: "https://thehill.com/policy/healthcare/feed/", name: "The Hill", color: "#1E88E5", category: "health" },
  { url: "https://thehill.com/policy/technology/feed/", name: "The Hill", color: "#1E88E5", category: "tech" },
  { url: "https://thehill.com/policy/energy-environment/feed/", name: "The Hill", color: "#1E88E5", category: "science" },
  { url: "https://thehill.com/business/feed/", name: "The Hill", color: "#1E88E5", category: "financial" },
  // PBS NewsHour — highest-reliability US public broadcaster. Free, no paywall.
  { url: "https://www.pbs.org/newshour/feeds/rss/headlines", name: "PBS", color: "#1976D2", category: "world" },
  { url: "https://www.pbs.org/newshour/feeds/rss/politics", name: "PBS", color: "#1976D2", category: "world" },
  { url: "https://www.pbs.org/newshour/feeds/rss/economy", name: "PBS", color: "#1976D2", category: "financial" },
  { url: "https://www.pbs.org/newshour/feeds/rss/health", name: "PBS", color: "#1976D2", category: "health" },
  { url: "https://www.pbs.org/newshour/feeds/rss/science", name: "PBS", color: "#1976D2", category: "science" },
  // Deutsche Welle — German public broadcaster, editorially independent by law. Non-Anglosphere lens.
  { url: "https://rss.dw.com/xml/rss-en-world", name: "DW", color: "#0097A7", category: "world" },
  { url: "https://rss.dw.com/xml/rss-en-bus", name: "DW", color: "#0097A7", category: "financial" },
  { url: "https://rss.dw.com/xml/rss-en-science", name: "DW", color: "#0097A7", category: "science" },
  // France 24 — French public broadcaster. Strongest on Middle East, Africa, Americas.
  { url: "https://www.france24.com/en/rss", name: "France 24", color: "#2E7D32", category: "world" },
  { url: "https://www.france24.com/en/americas/rss", name: "France 24", color: "#2E7D32", category: "world" },
  { url: "https://www.france24.com/en/middle-east/rss", name: "France 24", color: "#2E7D32", category: "world" },
  { url: "https://www.france24.com/en/health/rss", name: "France 24", color: "#2E7D32", category: "health" },
];

export async function fetchSupplementalFeeds() {
  const cached = getCached("supplemental-feeds");
  if (cached) return cached;

  const results = await Promise.allSettled(
    SUPPLEMENTAL_FEEDS.map(async ({ url, name, color, category, serendipity }) => {
      const feed = await parser.parseURL(url);
      return (feed.items || []).slice(0, 30).map((item) => ({
        item, name, color, category, serendipity: !!serendipity,
      }));
    })
  );

  const articles = [];
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    for (const { item, name, color, category, serendipity } of result.value) {
      if (isOpinion(item.title, item.contentSnippet || item.content, item.link)) continue;
      if (isTooOld(item.isoDate || item.pubDate)) continue;
      const rawDesc = (item.contentSnippet || item.content || "").slice(0, 250);
      if (isJournalPaper(item.title, rawDesc, name, item.link || item.guid)) continue;
      const desc = cleanDescription(item.title, rawDesc);
      articles.push({
        id: item.guid || item.link,
        title: item.title,
        description: desc,
        link: item.link,
        pubDate: item.isoDate || item.pubDate,
        source: name,
        color,
        category: classifyArticle(item.title, rawDesc, category, false, name),
        ...(serendipity ? { serendipity: true } : {}),
      });
    }
  }

  // Fetch meta descriptions for articles missing them (Nature)
  const needDesc = articles.filter((a) => !a.description && a.link);
  if (needDesc.length > 0) {
    await Promise.allSettled(
      needDesc.map(async (a) => {
        try {
          const res = await fetch(a.link, {
            headers: { "User-Agent": "CleanFeed/1.0 (RSS Reader)" },
            redirect: "follow",
          });
          if (!res.ok) return;
          const html = await res.text();
          const match = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)
            || html.match(/<meta\s+content=["']([^"']+)["']\s+name=["']description["']/i);
          if (match?.[1]) {
            a.description = match[1].slice(0, 250);
          }
        } catch {}
      })
    );
  }

  const seenLinks = new Set();
  const seenTitles = new Set();
  const deduped = articles.filter((a) => {
    if (seenLinks.has(a.link)) return false;
    const titleKey = normalizeForDedup(a.title);
    if (seenTitles.has(titleKey)) return false;
    seenLinks.add(a.link);
    seenTitles.add(titleKey);
    return true;
  });

  setCache("supplemental-feeds", deduped);
  return deduped;
}

export async function fetchTopicFeeds() {
  const cached = getCached("topic-feeds");
  if (cached) return cached;

  const articles = [];
  for (const { url, category } of TOPIC_FEEDS) {
    try {
      const feed = await parser.parseURL(url);
      for (const item of feed.items || []) {
        const sourceInfo = matchApprovedSource(item);
        if (!sourceInfo) continue;
        if (isOpinion(item.title, item.contentSnippet || item.content, item.link)) continue;
        if (isTooOld(item.isoDate || item.pubDate)) continue;
        const title = stripSourceSuffix(item.title);
        if (isGoogleNewsLink(item.link) && isSectionPage(title)) continue;
        const rawDesc = (item.contentSnippet || item.content || "").slice(0, 250);
        const desc = cleanDescription(title, rawDesc);
        articles.push({
          id: item.guid || item.link,
          title,
          description: desc,
          link: item.link,
          pubDate: item.isoDate || item.pubDate,
          source: sourceInfo.name,
          color: sourceInfo.color,
          category: classifyArticle(title, rawDesc, category, false, sourceInfo.name),
        });
      }
    } catch (err) {
      console.warn(`[CleanFeed] Topic feed failed:`, err.message);
    }
  }

  const seenLinks = new Set();
  const seenTitles = new Set();
  const deduped = articles.filter((a) => {
    if (seenLinks.has(a.link)) return false;
    const titleKey = normalizeForDedup(a.title);
    if (seenTitles.has(titleKey)) return false;
    seenLinks.add(a.link);
    seenTitles.add(titleKey);
    return true;
  });

  setCache("topic-feeds", deduped);
  return deduped;
}
