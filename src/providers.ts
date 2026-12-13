const DEFAULT_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

// ============================================================================
// 1. China & Global Finance Flash (WallstreetCN)
// ============================================================================

export interface FinanceFlashItem {
  id: number;
  publishedAt: string;
  title: string;
  content: string;
  importance: number;
  channels: string[];
  sourceUrl: string;
}

const VALID_CHANNELS = new Set([
  "global-channel",
  "a-stock-channel",
  "us-stock-channel",
  "tech-channel",
  "forex-channel",
  "commodity-channel",
]);

export async function fetchFinanceFlash(channel = "global-channel", limit = 15) {
  const safeChannel = VALID_CHANNELS.has(channel) ? channel : "global-channel";
  const safeLimit = Math.min(Math.max(Math.floor(limit) || 15, 1), 50);
  const url = `https://api-one-wscn.awtmt.com/apiv1/content/lives?channel=${encodeURIComponent(
    safeChannel
  )}&limit=${safeLimit}`;

  const res = await fetchWithTimeout(url, { headers: DEFAULT_HEADERS });
  if (!res.ok) {
    throw new Error(`Upstream finance feed returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    code?: number;
    data?: { items?: Array<Record<string, unknown>> };
  };
  const rawItems = json.data?.items ?? [];

  const items: FinanceFlashItem[] = rawItems.map((it) => {
    const ts = typeof it.display_time === "number" ? it.display_time * 1000 : Date.now();
    const text = stripHtml(String(it.content_text ?? it.content ?? "")).trim();
    const title = String(it.title ?? "").trim() || text.slice(0, 80);
    const channels = Array.isArray(it.channels)
      ? it.channels.map((c) => String(c))
      : [safeChannel];
    return {
      id: Number(it.id ?? 0),
      publishedAt: new Date(ts).toISOString(),
      title,
      content: text,
      importance: Number(it.score ?? 1),
      channels,
      sourceUrl: String(it.uri ?? "https://wallstreetcn.com/live/global"),
    };
  });

  return {
    source: "wallstreetcn-live",
    channel: safeChannel,
    count: items.length,
    fetchedAt: new Date().toISOString(),
    items,
  };
}

// ============================================================================
// 2. China Real-Time Tech/AI Headlines & Developer Discussions (ITHome + V2EX)
// ============================================================================

export interface TechNewsItem {
  source: "ithome" | "v2ex";
  title: string;
  summary: string;
  url: string;
  publishedAt: string;
  category: string;
  replies?: number;
}

export async function fetchChinaTechNews(source = "all", limit = 15) {
  const safeSource = source === "ithome" || source === "v2ex" ? source : "all";
  const safeLimit = Math.min(Math.max(Math.floor(limit) || 15, 1), 40);

  const tasks: Array<Promise<TechNewsItem[]>> = [];

  if (safeSource === "all" || safeSource === "ithome") {
    tasks.push(
      fetchWithTimeout("https://www.ithome.com/rss/", {
        headers: { ...DEFAULT_HEADERS, Accept: "application/rss+xml, application/xml, text/xml" },
      })
        .then(async (res) => {
          if (!res.ok) return [];
          const xml = await res.text();
          return parseRssItems(xml, safeLimit);
        })
        .catch(() => [])
    );
  }

  if (safeSource === "all" || safeSource === "v2ex") {
    tasks.push(
      fetchWithTimeout("https://www.v2ex.com/api/topics/hot.json", { headers: DEFAULT_HEADERS })
        .then(async (res) => {
          if (!res.ok) return [];
          const arr = (await safeJson(res)) as Array<Record<string, unknown>> | null;
          if (!Array.isArray(arr)) return [];
          return arr.slice(0, safeLimit).map((t) => {
            const node = (t.node as Record<string, unknown>) ?? {};
            const ts = typeof t.created === "number" ? t.created * 1000 : Date.now();
            return {
              source: "v2ex" as const,
              title: String(t.title ?? "").trim(),
              summary: stripHtml(String(t.content ?? "")).trim().slice(0, 260),
              url: String(t.url ?? ""),
              publishedAt: new Date(ts).toISOString(),
              category: String(node.title ?? node.name ?? "dev"),
              replies: Number(t.replies ?? 0),
            };
          });
        })
        .catch(() => [])
    );
  }

  const results = (await Promise.all(tasks)).flat();
  const items =
    safeSource === "all"
      ? interleave(
          results.filter((x) => x.source === "ithome"),
          results.filter((x) => x.source === "v2ex")
        ).slice(0, safeLimit)
      : results.slice(0, safeLimit);

  return {
    source: safeSource,
    count: items.length,
    fetchedAt: new Date().toISOString(),
    items,
  };
}

// ============================================================================
// 3. China Social & Breaking Trends Aggregator (Baidu Hot + Toutiao Hot)
// ============================================================================

export interface SocialTrendItem {
  rank: number;
  source: "baidu" | "toutiao";
  title: string;
  summary: string;
  hotScore: number | null;
  label: string;
  url: string;
}

export async function fetchChinaSocialPulse(source = "all", limit = 20) {
  const safeSource = source === "baidu" || source === "toutiao" ? source : "all";
  const safeLimit = Math.min(Math.max(Math.floor(limit) || 20, 1), 50);

  const tasks: Array<Promise<SocialTrendItem[]>> = [];

  if (safeSource === "all" || safeSource === "baidu") {
    tasks.push(
      fetchWithTimeout("https://top.baidu.com/api/board?platform=wise&tab=realtime", {
        headers: DEFAULT_HEADERS,
      })
        .then(async (res) => {
          if (!res.ok) return [];
          const json = (await safeJson(res)) as {
            data?: {
              cards?: Array<{
                content?: Array<{ content?: Array<Record<string, unknown>> }>;
              }>;
            };
          } | null;
          const list = json?.data?.cards?.[0]?.content?.[0]?.content ?? [];
          return list.slice(0, safeLimit).map((it, idx) => ({
            rank: idx + 1,
            source: "baidu" as const,
            title: String(it.word ?? "").trim(),
            summary: String(it.desc ?? "").trim().slice(0, 220),
            hotScore: it.hotScore ? Number(it.hotScore) : null,
            label: it.isTop ? "top" : String(it.hotTag ?? ""),
            url: String(it.url ?? it.rawUrl ?? ""),
          }));
        })
        .catch(() => [])
    );
  }

  if (safeSource === "all" || safeSource === "toutiao") {
    tasks.push(
      fetchWithTimeout("https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc", {
        headers: DEFAULT_HEADERS,
      })
        .then(async (res) => {
          if (!res.ok) return [];
          const json = (await safeJson(res)) as {
            data?: Array<Record<string, unknown>>;
          } | null;
          const list = json?.data ?? [];
          return list.slice(0, safeLimit).map((it, idx) => ({
            rank: idx + 1,
            source: "toutiao" as const,
            title: String(it.Title ?? "").trim(),
            summary: "",
            hotScore: it.HotValue ? Number(it.HotValue) : null,
            label: String(it.Label ?? ""),
            url: String(it.Url ?? ""),
          }));
        })
        .catch(() => [])
    );
  }

  const results = (await Promise.all(tasks)).flat();
  const items =
    safeSource === "all"
      ? interleave(
          results.filter((x) => x.source === "baidu"),
          results.filter((x) => x.source === "toutiao")
        )
          .slice(0, safeLimit)
          .map((it, i) => ({ ...it, rank: i + 1 }))
      : results.slice(0, safeLimit);

  return {
    source: safeSource,
    count: items.length,
    fetchedAt: new Date().toISOString(),
    items,
  };
}

// ============================================================================
// 4. TapTap China Mobile Game Rankings (Hot / Reserve / New / Played / Paid)
// ============================================================================

export interface TapTapGameItem {
  rank: number;
  id: number;
  title: string;
  packageId: string;
  score: number | null;
  latestVersionScore: number | null;
  downloads: number;
  reservations: number;
  fans: number;
  reviewCount: number;
  tags: string[];
  description: string;
  url: string;
  icon: string;
}

const VALID_TAPTAP_CHARTS = new Set(["hot", "reserve", "new", "played", "sell"]);

export async function fetchTapTapChinaRankings(chart = "hot", limit = 15) {
  const safeChart = VALID_TAPTAP_CHARTS.has(chart) ? chart : "hot";
  const safeLimit = Math.min(Math.max(Math.floor(limit) || 15, 1), 30);
  const fetchLimit = Math.min(safeLimit + 6, 40);
  const url =
    `https://www.taptap.cn/webapiv2/app-top/v2/hits?type_name=${encodeURIComponent(safeChart)}` +
    `&from=0&limit=${fetchLimit}&X-UA=V%3D1%26PN%3DWebApp%26LANG%3Dzh_CN%26VN_CODE%3D102%26LOC%3DCN%26PLT%3DPC`;

  const res = await fetchWithTimeout(url, {
    headers: {
      "User-Agent": "EastAsiaPulse/1.0 (https://x402-eastasia-pulse.xtladf8.workers.dev)",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    throw new Error(`Upstream TapTap China ranking returned HTTP ${res.status}`);
  }
  const json = (await safeJson(res)) as {
    data?: { list?: Array<{ app?: Record<string, unknown> }> };
  } | null;
  const rawList = json?.data?.list ?? [];
  if (!rawList.length) {
    throw new Error("Upstream TapTap China returned empty ranking list");
  }

  const items: TapTapGameItem[] = rawList
    .filter((entry) => entry && entry.app)
    .slice(0, safeLimit)
    .map((entry, idx) => {
      const a = entry.app as Record<string, unknown>;
      const stat = (a.stat as Record<string, unknown>) ?? {};
      const rating = (stat.rating as Record<string, unknown>) ?? {};
      const iconObj = (a.icon as Record<string, unknown>) ?? {};
      const descObj = (a.description as Record<string, unknown>) ?? {};
      const rawTags = Array.isArray(a.tags) ? (a.tags as Array<{ value?: string }>) : [];
      const id = Number(a.id ?? 0);
      const scoreNum = Number(rating.score);
      const latestScoreNum = Number(rating.latest_version_score);
      return {
        rank: idx + 1,
        id,
        title: String(a.title ?? ""),
        packageId: String(a.identifier ?? ""),
        score: Number.isFinite(scoreNum) && scoreNum > 0 ? scoreNum : null,
        latestVersionScore:
          Number.isFinite(latestScoreNum) && latestScoreNum > 0 ? latestScoreNum : null,
        downloads: Number(stat.hits_total ?? 0),
        reservations: Number(stat.reserve_count ?? 0),
        fans: Number(stat.fans_count ?? 0),
        reviewCount: Number(stat.review_count ?? 0),
        tags: rawTags.map((t) => String(t.value ?? "")).filter(Boolean).slice(0, 6),
        description: decodeEntities(stripHtml(String(descObj.text ?? ""))).replace(/\s+/g, " ").trim().slice(0, 220),
        url: `https://www.taptap.cn/app/${id}`,
        icon: String(iconObj.url ?? ""),
      };
    });

  return {
    source: "taptap-cn-rankings",
    chart: safeChart,
    count: items.length,
    fetchedAt: new Date().toISOString(),
    items,
  };
}

// ============================================================================
// 5. China A-Share / HK / US ADR Real-Time Batch Stock Quotes (Tencent Finance)
// ============================================================================

export interface StockQuoteItem {
  input: string;
  queryCode: string;
  market: "SH" | "SZ" | "HK" | "US";
  currency: "CNY" | "HKD" | "USD";
  symbol: string;
  name: string;
  price: number;
  prevClose: number;
  open: number;
  high: number;
  low: number;
  change: number;
  changePercent: number;
  volume: number;
  marketCapBillions: number | null;
  quoteTime: string;
}

function normalizeStockSymbol(raw: string): {
  queryCode: string;
  market: "SH" | "SZ" | "HK" | "US";
  currency: "CNY" | "HKD" | "USD";
} | null {
  const s = raw.trim().toUpperCase();
  if (!s) return null;

  if (/^(SH|SZ)\d{6}$/.test(s)) {
    const mkt = s.startsWith("SH") ? "SH" : "SZ";
    return { queryCode: s.toLowerCase(), market: mkt, currency: "CNY" };
  }
  if (/^\d{6}\.(SH|SS)$/.test(s)) {
    return { queryCode: `sh${s.slice(0, 6)}`, market: "SH", currency: "CNY" };
  }
  if (/^\d{6}\.SZ$/.test(s)) {
    return { queryCode: `sz${s.slice(0, 6)}`, market: "SZ", currency: "CNY" };
  }
  if (/^\d{6}$/.test(s)) {
    const mkt = s.startsWith("6") || s.startsWith("9") ? "SH" : "SZ";
    return { queryCode: `${mkt.toLowerCase()}${s}`, market: mkt, currency: "CNY" };
  }
  if (/^HK\d{1,5}$/.test(s)) {
    return { queryCode: `hk${s.slice(2).padStart(5, "0")}`, market: "HK", currency: "HKD" };
  }
  if (/^\d{1,5}\.HK$/.test(s)) {
    const digits = s.replace(".HK", "").padStart(5, "0");
    return { queryCode: `hk${digits}`, market: "HK", currency: "HKD" };
  }
  if (/^US[A-Z]{1,6}$/.test(s)) {
    return { queryCode: `us${s.slice(2)}`, market: "US", currency: "USD" };
  }
  if (/^[A-Z]{1,6}(\.US)?$/.test(s)) {
    const ticker = s.replace(".US", "");
    return { queryCode: `us${ticker}`, market: "US", currency: "USD" };
  }
  return null;
}

export async function fetchCnStockQuotes(symbolsParam = "600519.SH,00700.HK,BABA") {
  const rawSymbols = symbolsParam
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  if (rawSymbols.length === 0) {
    throw new Error("Provide 1-10 comma-separated symbols (e.g. 600519.SH,00700.HK,BABA)");
  }

  const normalized = rawSymbols
    .map((input) => ({ input, norm: normalizeStockSymbol(input) }))
    .filter(
      (
        x
      ): x is {
        input: string;
        norm: { queryCode: string; market: "SH" | "SZ" | "HK" | "US"; currency: "CNY" | "HKD" | "USD" };
      } => x.norm !== null
    );

  if (normalized.length === 0) {
    throw new Error("No valid SH/SZ/HK/US stock symbols recognized");
  }

  const query = normalized.map((x) => x.norm.queryCode).join(",");
  const res = await fetchWithTimeout(`https://qt.gtimg.cn/q=${encodeURIComponent(query)}`, {
    headers: DEFAULT_HEADERS,
  });
  if (!res.ok) {
    throw new Error(`Upstream stock quote API returned HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const text = new TextDecoder("gb18030", { fatal: false, ignoreBOM: false }).decode(buf);

  const byCode = new Map<string, string[]>();
  for (const line of text.split("\n")) {
    const m = line.match(/^v_([^=]+)="([^"]*)"/);
    if (m && m[2]) {
      byCode.set(m[1], m[2].split("~"));
    }
  }

  const quotes: StockQuoteItem[] = [];
  for (const { input, norm } of normalized) {
    const p = byCode.get(norm.queryCode);
    if (!p || p.length < 37) continue;
    const mcap100m = Number(p[45]);
    quotes.push({
      input,
      queryCode: norm.queryCode,
      market: norm.market,
      currency: norm.currency,
      symbol: p[2] || input,
      name: p[1] || input,
      price: Number(p[3] || 0),
      prevClose: Number(p[4] || 0),
      open: Number(p[5] || 0),
      high: Number(p[33] || 0),
      low: Number(p[34] || 0),
      change: Number(p[31] || 0),
      changePercent: Number(p[32] || 0),
      volume: Number(p[36] || 0),
      marketCapBillions:
        Number.isFinite(mcap100m) && mcap100m > 0 ? Number((mcap100m / 10).toFixed(2)) : null,
      quoteTime: p[30] || "",
    });
  }

  return {
    source: "tencent-finance-realtime",
    count: quotes.length,
    fetchedAt: new Date().toISOString(),
    quotes,
  };
}

// ============================================================================
// 6. Steam Game Intelligence
// ============================================================================

export async function fetchSteamGameIntel(appid: number, language = "schinese", reviewLimit = 10) {
  const safeAppId = Math.floor(appid);
  if (!Number.isFinite(safeAppId) || safeAppId <= 0) {
    throw new Error("Invalid Steam appid");
  }
  const safeLimit = Math.min(Math.max(Math.floor(reviewLimit) || 10, 1), 25);
  const safeLang = /^[a-z]+$/.test(language) ? language : "schinese";

  const playersUrl = `https://api.steampowered.com/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=${safeAppId}`;
  const detailsUrl = `https://store.steampowered.com/api/appdetails?appids=${safeAppId}&l=english`;
  const reviewsUrl = `https://store.steampowered.com/appreviews/${safeAppId}?json=1&filter=recent&language=${encodeURIComponent(
    safeLang
  )}&purchase_type=all&num_per_page=${safeLimit}`;

  const [playersRes, detailsRes, reviewsRes] = await Promise.all([
    fetchWithTimeout(playersUrl, { headers: DEFAULT_HEADERS }).catch(() => null),
    fetchWithTimeout(detailsUrl, { headers: DEFAULT_HEADERS }).catch(() => null),
    fetchWithTimeout(reviewsUrl, {
      headers: {
        ...DEFAULT_HEADERS,
        Cookie: "birthtime=568022401; lastagecheckage=1-0-1988; wants_mature_content=1",
      },
    }).catch(() => null),
  ]);

  let currentPlayers: number | null = null;
  if (playersRes?.ok) {
    const pj = (await safeJson(playersRes)) as { response?: { player_count?: number } } | null;
    if (typeof pj?.response?.player_count === "number") {
      currentPlayers = pj.response.player_count;
    }
  }

  let metadata: Record<string, unknown> | null = null;
  if (detailsRes?.ok) {
    const dj = (await safeJson(detailsRes)) as Record<
      string,
      { success?: boolean; data?: Record<string, unknown> }
    > | null;
    const entry = dj?.[String(safeAppId)];
    if (entry?.success && entry.data) {
      const d = entry.data;
      const price = (d.price_overview as Record<string, unknown>) ?? null;
      metadata = {
        name: d.name ?? null,
        type: d.type ?? null,
        isFree: Boolean(d.is_free),
        shortDescription: d.short_description ?? null,
        developers: d.developers ?? [],
        publishers: d.publishers ?? [],
        releaseDate: (d.release_date as Record<string, unknown>)?.date ?? null,
        priceFormatted: price?.final_formatted ?? (d.is_free ? "Free" : null),
        discountPercent: price?.discount_percent ?? 0,
        genres: Array.isArray(d.genres)
          ? (d.genres as Array<{ description?: string }>).map((g) => g.description).filter(Boolean)
          : [],
      };
    }
  }

  let reviewSummary: Record<string, unknown> | null = null;
  let recentReviews: Array<Record<string, unknown>> = [];
  if (reviewsRes?.ok) {
    const rj = (await safeJson(reviewsRes)) as {
      query_summary?: Record<string, unknown>;
      reviews?: Array<Record<string, unknown>>;
    } | null;
    if (rj?.query_summary) {
      const qs = rj.query_summary;
      const pos = Number(qs.total_positive ?? 0);
      const tot = Number(qs.total_reviews ?? 0);
      reviewSummary = {
        language: safeLang,
        reviewScoreDesc: qs.review_score_desc ?? null,
        totalReviews: tot,
        totalPositive: pos,
        totalNegative: Number(qs.total_negative ?? 0),
        positiveRatio: tot > 0 ? Number(((pos / tot) * 100).toFixed(2)) : null,
      };
    }
    if (Array.isArray(rj?.reviews)) {
      recentReviews = rj.reviews.slice(0, safeLimit).map((rv) => {
        const author = (rv.author as Record<string, unknown>) ?? {};
        return {
          recommendationId: String(rv.recommendationid ?? ""),
          votedUp: Boolean(rv.voted_up),
          playtimeHours: Number((Number(author.playtime_forever ?? 0) / 60).toFixed(1)),
          votesUp: Number(rv.votes_up ?? 0),
          createdAt:
            typeof rv.timestamp_created === "number"
              ? new Date(rv.timestamp_created * 1000).toISOString()
              : null,
          text: String(rv.review ?? "").slice(0, 600),
        };
      });
    }
  }

  return {
    source: "steam-public-api",
    appid: safeAppId,
    fetchedAt: new Date().toISOString(),
    currentPlayers,
    metadata,
    reviewSummary,
    recentReviews,
  };
}

// ============================================================================
// 7. East Asia & Global FX Rates
// ============================================================================

const FOCUS_CURRENCIES = ["USD", "CNY", "HKD", "JPY", "KRW", "TWD", "SGD", "EUR", "GBP", "AUD"];

export async function fetchAsiaFxRates(base = "USD", to?: string, amount = 1) {
  const safeBase = /^[A-Za-z]{3}$/.test(base) ? base.toUpperCase() : "USD";
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 1;

  const res = await fetchWithTimeout(`https://open.er-api.com/v6/latest/${safeBase}`, {
    headers: DEFAULT_HEADERS,
  });
  if (!res.ok) {
    throw new Error(`Upstream FX API returned HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    result?: string;
    time_last_update_utc?: string;
    rates?: Record<string, number>;
  };
  if (json.result !== "success" || !json.rates) {
    throw new Error(`Invalid base currency or FX provider error for ${safeBase}`);
  }

  const focusRates: Record<string, number> = {};
  for (const code of FOCUS_CURRENCIES) {
    if (typeof json.rates[code] === "number") {
      focusRates[code] = json.rates[code];
    }
  }

  let conversion: { from: string; to: string; amount: number; rate: number; converted: number } | null =
    null;
  if (to && /^[A-Za-z]{3}$/.test(to)) {
    const target = to.toUpperCase();
    const rate = json.rates[target];
    if (typeof rate === "number") {
      conversion = {
        from: safeBase,
        to: target,
        amount: safeAmount,
        rate,
        converted: Number((safeAmount * rate).toFixed(6)),
      };
    }
  }

  return {
    source: "open-er-api",
    base: safeBase,
    updatedAtUtc: json.time_last_update_utc ?? new Date().toISOString(),
    fetchedAt: new Date().toISOString(),
    focusRates,
    conversion,
    totalSupportedCurrencies: Object.keys(json.rates).length,
  };
}

// ============================================================================
// 8. Crypto USD & CNY Dual-Currency Market Snapshot (Kraken + Coinbase + FX)
// ============================================================================

const CRYPTO_SYMBOL_MAP: Record<string, { id: string; ticker: string; krakenPair?: string }> = {
  bitcoin: { id: "bitcoin", ticker: "BTC", krakenPair: "XBTUSD" },
  btc: { id: "bitcoin", ticker: "BTC", krakenPair: "XBTUSD" },
  ethereum: { id: "ethereum", ticker: "ETH", krakenPair: "ETHUSD" },
  eth: { id: "ethereum", ticker: "ETH", krakenPair: "ETHUSD" },
  solana: { id: "solana", ticker: "SOL", krakenPair: "SOLUSD" },
  sol: { id: "solana", ticker: "SOL", krakenPair: "SOLUSD" },
  "usd-coin": { id: "usd-coin", ticker: "USDC" },
  usdc: { id: "usd-coin", ticker: "USDC" },
  bnb: { id: "binancecoin", ticker: "BNB" },
  binancecoin: { id: "binancecoin", ticker: "BNB" },
  xrp: { id: "ripple", ticker: "XRP", krakenPair: "XRPUSD" },
  ripple: { id: "ripple", ticker: "XRP", krakenPair: "XRPUSD" },
  dogecoin: { id: "dogecoin", ticker: "DOGE", krakenPair: "XDGUSD" },
  doge: { id: "dogecoin", ticker: "DOGE", krakenPair: "XDGUSD" },
  sui: { id: "sui", ticker: "SUI", krakenPair: "SUIUSD" },
  avalanche: { id: "avalanche-2", ticker: "AVAX", krakenPair: "AVAXUSD" },
  avax: { id: "avalanche-2", ticker: "AVAX", krakenPair: "AVAXUSD" },
  polygon: { id: "matic-network", ticker: "POL", krakenPair: "POLUSD" },
  pol: { id: "matic-network", ticker: "POL", krakenPair: "POLUSD" },
  arbitrum: { id: "arbitrum", ticker: "ARB", krakenPair: "ARBUSD" },
  arb: { id: "arbitrum", ticker: "ARB", krakenPair: "ARBUSD" },
  optimism: { id: "optimism", ticker: "OP", krakenPair: "OPUSD" },
  op: { id: "optimism", ticker: "OP", krakenPair: "OPUSD" },
  ton: { id: "the-open-network", ticker: "TON", krakenPair: "TONUSD" },
  link: { id: "chainlink", ticker: "LINK", krakenPair: "LINKUSD" },
  chainlink: { id: "chainlink", ticker: "LINK", krakenPair: "LINKUSD" },
  ada: { id: "cardano", ticker: "ADA", krakenPair: "ADAUSD" },
  cardano: { id: "cardano", ticker: "ADA", krakenPair: "ADAUSD" },
  ltc: { id: "litecoin", ticker: "LTC", krakenPair: "LTCUSD" },
  litecoin: { id: "litecoin", ticker: "LTC", krakenPair: "LTCUSD" },
};

export async function fetchCryptoCnySnapshot(idsParam = "bitcoin,ethereum,solana,usd-coin") {
  const rawTokens = idsParam
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((s) => /^[a-z0-9-]+$/.test(s))
    .slice(0, 12);

  const resolved: Array<{ id: string; ticker: string; krakenPair?: string }> = [];
  const seen = new Set<string>();
  for (const tok of rawTokens.length ? rawTokens : ["bitcoin", "ethereum", "solana", "usd-coin"]) {
    const mapped = CRYPTO_SYMBOL_MAP[tok] ?? { id: tok, ticker: tok.toUpperCase() };
    if (!seen.has(mapped.ticker)) {
      seen.add(mapped.ticker);
      resolved.push(mapped);
    }
  }

  const tickerMap = new Map<
    string,
    { usd: number; change24hPct: number | null; volumeUsd24h: number | null }
  >();
  let source = "kraken-coinbase-spot";

  // Run Kraken Ticker + Coinbase USD Exchange Rates + Open ER FX concurrently
  const krakenPairs = resolved.map((r) => r.krakenPair).filter((p): p is string => Boolean(p));

  const [krakenResult, coinbaseRates, erFx] = await Promise.all([
    krakenPairs.length > 0
      ? fetchWithTimeout(
          `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(krakenPairs.join(","))}`,
          { headers: { "User-Agent": "EastAsiaPulse/1.0" } }
        )
          .then((r) => (r.ok ? safeJson(r) : null))
          .catch(() => null)
      : Promise.resolve(null),
    fetchWithTimeout("https://api.coinbase.com/v2/exchange-rates?currency=USD", {
      headers: { "User-Agent": "EastAsiaPulse/1.0" },
    })
      .then((r) => (r.ok ? safeJson(r) : null))
      .catch(() => null),
    fetchAsiaFxRates("USD")
      .then((f) => f.focusRates)
      .catch(() => null),
  ]);

  // Parse Kraken spot prices + 24h change + 24h USD volume
  const kObj = (krakenResult as { result?: Record<string, Record<string, unknown>> } | null)?.result;
  if (kObj) {
    for (const [kKey, row] of Object.entries(kObj)) {
      const upper = kKey.toUpperCase();
      const matched = resolved.find(
        (r) =>
          r.krakenPair &&
          (upper === r.krakenPair ||
            upper === `X${r.krakenPair.replace("USD", "ZUSD")}` ||
            upper.startsWith(r.ticker) ||
            (r.ticker === "BTC" && upper.includes("XBT")) ||
            (r.ticker === "DOGE" && upper.includes("XDG")))
      );
      if (!matched) continue;
      const last = Number((row.c as string[] | undefined)?.[0]);
      const open = Number(row.o);
      const vol24 = Number((row.v as string[] | undefined)?.[1]);
      if (Number.isFinite(last) && last > 0) {
        const pct = Number.isFinite(open) && open > 0 ? Number((((last - open) / open) * 100).toFixed(2)) : null;
        tickerMap.set(matched.ticker, {
          usd: last,
          change24hPct: pct,
          volumeUsd24h: Number.isFinite(vol24) ? Number((vol24 * last).toFixed(0)) : null,
        });
      }
    }
  }

  // Parse Coinbase USD exchange rates for any remaining tickers (covers BNB, etc. + fallback)
  const cbRates = (coinbaseRates as { data?: { rates?: Record<string, string> } } | null)?.data?.rates;
  if (cbRates) {
    for (const item of resolved) {
      if (item.ticker === "USDC" || tickerMap.has(item.ticker)) continue;
      const inv = Number(cbRates[item.ticker]);
      if (Number.isFinite(inv) && inv > 0) {
        tickerMap.set(item.ticker, {
          usd: Number((1 / inv).toFixed(6)),
          change24hPct: null,
          volumeUsd24h: null,
        });
      }
    }
  }

  // Fallback to Binance Vision only if both Kraken & Coinbase failed (e.g. local CN testing)
  const stillMissing = resolved.filter((r) => r.ticker !== "USDC" && !tickerMap.has(r.ticker));
  if (stillMissing.length > 0) {
    try {
      const pairList = stillMissing.map((r) => `${r.ticker}USDT`);
      const res = await fetchWithTimeout(
        `https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(
          JSON.stringify(pairList)
        )}`,
        { headers: DEFAULT_HEADERS }
      );
      if (res.ok) {
        const arr = (await safeJson(res)) as Array<Record<string, string>> | null;
        if (Array.isArray(arr)) {
          if (tickerMap.size === 0) source = "binance-data-vision";
          for (const row of arr) {
            const sym = String(row.symbol || "").replace(/USDT$/, "");
            const usd = Number(row.lastPrice);
            if (sym && Number.isFinite(usd) && usd > 0) {
              tickerMap.set(sym, {
                usd,
                change24hPct: Number(Number(row.priceChangePercent || 0).toFixed(2)),
                volumeUsd24h: Number.isFinite(Number(row.quoteVolume))
                  ? Number(Number(row.quoteVolume).toFixed(0))
                  : null,
              });
            }
          }
        }
      }
    } catch {
      // Ignore fallback error
    }
  }

  const cnyRate = Number(cbRates?.CNY) || erFx?.CNY || 7.0;
  const hkdRate = Number(cbRates?.HKD) || erFx?.HKD || 7.78;
  const jpyRate = Number(cbRates?.JPY) || erFx?.JPY || 150.0;

  const assets = resolved
    .map((item) => {
      if (item.ticker === "USDC") {
        return {
          id: item.id,
          symbol: "USDC",
          usd: 1.0,
          cny: Number(cnyRate.toFixed(4)),
          hkd: Number(hkdRate.toFixed(4)),
          jpy: Number(jpyRate.toFixed(2)),
          change24hPct: 0,
          volumeUsd24h: null,
          impliedCnyPerUsd: Number(cnyRate.toFixed(4)),
        };
      }
      const q = tickerMap.get(item.ticker);
      if (!q) return null;
      return {
        id: item.id,
        symbol: item.ticker,
        usd: q.usd,
        cny: Number((q.usd * cnyRate).toFixed(2)),
        hkd: Number((q.usd * hkdRate).toFixed(2)),
        jpy: Number((q.usd * jpyRate).toFixed(2)),
        change24hPct: q.change24hPct,
        volumeUsd24h: q.volumeUsd24h,
        impliedCnyPerUsd: Number(cnyRate.toFixed(4)),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (assets.length === 0) {
    throw new Error("No valid crypto tickers found on Kraken/Coinbase/Binance spot markets");
  }

  return {
    source,
    count: assets.length,
    fxUsdCny: Number(cnyRate.toFixed(4)),
    fetchedAt: new Date().toISOString(),
    assets,
  };
}

// ============================================================================
// 9 & 10. Clean Webpage-to-Markdown Extractor (Single & Batch Concurrent)
// ============================================================================

function isBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === "localhost" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.startsWith("127.") ||
    h.startsWith("10.") ||
    h.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(h) ||
    h.startsWith("169.254.")
  ) {
    return true;
  }
  return false;
}

export async function extractWebPage(targetUrl: string, maxChars = 12000) {
  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    throw new Error("Invalid URL");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http and https URLs are supported");
  }
  if (isBlockedHost(parsed.hostname)) {
    throw new Error("Private or loopback hosts are not permitted");
  }

  const res = await fetchWithTimeout(parsed.toString(), {
    redirect: "follow",
    headers: {
      ...DEFAULT_HEADERS,
      Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`Target URL returned HTTP ${res.status}`);
  }

  const contentType = res.headers.get("content-type") ?? "";
  const buf = await res.arrayBuffer();
  const charsetMatch = contentType.match(/charset=([^\s;]+)/i);
  let charset = (charsetMatch?.[1] ?? "utf-8").toLowerCase();
  if (charset === "gb2312" || charset === "gbk") charset = "gb18030";

  let html: string;
  try {
    html = new TextDecoder(charset, { fatal: false, ignoreBOM: false }).decode(buf);
  } catch {
    html = new TextDecoder("utf-8", { fatal: false, ignoreBOM: false }).decode(buf);
  }

  const title = decodeEntities(
    (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/\s+/g, " ").trim()
  );
  const description = decodeEntities(
    (
      html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([\s\S]*?)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([\s\S]*?)["'][^>]+name=["']description["']/i)?.[1] ??
      ""
    ).trim()
  );

  const cleaned = html
    .replace(/<(script|style|noscript|svg|iframe|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, "\n")
    .replace(
      /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi,
      (_, lvl, txt) => `\n${"#".repeat(Number(lvl))} ${stripHtml(txt).trim()}\n`
    )
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, txt) => `\n- ${stripHtml(txt).trim()}`)
    .replace(/<(p|div|section|article|br|tr)[^>]*>/gi, "\n")
    .replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, (_, txt) => ` | ${stripHtml(txt).trim()}`);

  const markdown = decodeEntities(stripHtml(cleaned))
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const safeMax = Math.min(Math.max(Math.floor(maxChars) || 12000, 500), 40000);
  const truncated = markdown.length > safeMax;
  const content = truncated ? markdown.slice(0, safeMax) : markdown;

  const headings = Array.from(markdown.matchAll(/^#{1,4}\s+(.+)$/gm))
    .slice(0, 30)
    .map((m) => m[1].trim());

  return {
    url: res.url || parsed.toString(),
    contentType,
    title,
    description,
    headings,
    charCount: markdown.length,
    truncated,
    markdown: content,
    fetchedAt: new Date().toISOString(),
  };
}

export async function extractWebPagesBatch(urls: string[], maxCharsPerPage = 6000) {
  const safeUrls = urls
    .filter((u): u is string => typeof u === "string" && u.trim().length > 0)
    .slice(0, 5);
  if (safeUrls.length === 0) {
    throw new Error("Field 'urls' must be a non-empty array of 1-5 HTTP/HTTPS URLs");
  }
  const perPageCap = Math.min(Math.max(Math.floor(maxCharsPerPage) || 6000, 500), 15000);

  const settled = await Promise.all(
    safeUrls.map(async (url) => {
      try {
        const result = await extractWebPage(url, perPageCap);
        return { ok: true as const, ...result };
      } catch (err) {
        return {
          ok: false as const,
          url,
          error: (err as Error).message,
        };
      }
    })
  );

  return {
    count: settled.length,
    succeeded: settled.filter((r) => r.ok).length,
    failed: settled.filter((r) => !r.ok).length,
    fetchedAt: new Date().toISOString(),
    results: settled,
  };
}

// ============================================================================
// Internal Helpers
// ============================================================================

function parseRssItems(xml: string, limit: number): TechNewsItem[] {
  const blocks = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return blocks.slice(0, limit).map((blk) => {
    const title = extractXmlTag(blk, "title");
    const link = extractXmlTag(blk, "link");
    const desc = stripHtml(extractXmlTag(blk, "description"))
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 260);
    const pubRaw = extractXmlTag(blk, "pubDate");
    const parsedDate = pubRaw ? new Date(pubRaw) : new Date();
    const publishedAt = Number.isNaN(parsedDate.getTime())
      ? new Date().toISOString()
      : parsedDate.toISOString();
    return {
      source: "ithome" as const,
      title,
      summary: desc,
      url: link,
      publishedAt,
      category: "tech-news",
    };
  });
}

function extractXmlTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  if (!m) return "";
  const raw = m[1].replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, "$1").trim();
  return decodeEntities(raw);
}

function interleave<T>(a: T[], b: T[]): T[] {
  const out: T[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

async function safeJson(res: Response): Promise<unknown | null> {
  const txt = await res.text();
  if (!txt.trim().startsWith("{") && !txt.trim().startsWith("[")) return null;
  try {
    return JSON.parse(txt);
  } catch {
    return null;
  }
}

function stripHtml(input: string): string {
  return input.replace(/<[^>]+>/g, " ");
}

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}
