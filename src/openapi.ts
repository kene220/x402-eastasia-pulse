import { declareDiscoveryExtension } from "@x402/extensions/bazaar";

export interface PaidEndpointDef {
  method: "GET" | "POST";
  path: string;
  price: string;
  cacheTtlSec: number;
  description: string;
  bazaarExtensions: Record<string, unknown>;
}

export const PAID_ENDPOINT_CATALOG: PaidEndpointDef[] = [
  {
    method: "GET",
    path: "/v1/cn/finance-flash",
    price: "$0.003",
    cacheTtlSec: 30,
    description: "Real-time China & global finance, A-share, and tech market flashes",
    bazaarExtensions: declareDiscoveryExtension({
      input: { channel: "global-channel", limit: 10 },
      inputSchema: {
        type: "object",
        properties: {
          channel: {
            type: "string",
            enum: [
              "global-channel",
              "a-stock-channel",
              "us-stock-channel",
              "tech-channel",
              "forex-channel",
              "commodity-channel",
            ],
            description: "Market flash channel",
          },
          limit: { type: "integer", minimum: 1, maximum: 50, description: "Max flash items (1-50)" },
        },
      },
      output: {
        example: {
          source: "wallstreetcn-live",
          channel: "global-channel",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          items: [
            {
              id: 1001,
              publishedAt: "2026-12-13T00:59:00.000Z",
              title: "Headline summary",
              content: "Full flash text",
              importance: 2,
              channels: ["global-channel"],
              sourceUrl: "https://wallstreetcn.com/live/global",
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "channel", "count", "fetchedAt", "items"],
          properties: {
            source: { type: "string" },
            channel: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            items: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/cn/tech-news",
    price: "$0.003",
    cacheTtlSec: 120,
    description: "China real-time tech & AI headlines (ITHome) and developer hot topics (V2EX)",
    bazaarExtensions: declareDiscoveryExtension({
      input: { source: "all", limit: 15 },
      inputSchema: {
        type: "object",
        properties: {
          source: { type: "string", enum: ["all", "ithome", "v2ex"], description: "News source filter" },
          limit: { type: "integer", minimum: 1, maximum: 40, description: "Max items (1-40)" },
        },
      },
      output: {
        example: {
          source: "all",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          items: [
            {
              source: "ithome",
              title: "China AI headline",
              summary: "Short summary",
              url: "https://www.ithome.com/0/800/000.htm",
              publishedAt: "2026-12-13T00:50:00.000Z",
              category: "tech-news",
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "count", "fetchedAt", "items"],
          properties: {
            source: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            items: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/cn/social-pulse",
    price: "$0.005",
    cacheTtlSec: 90,
    description: "Real-time China social & breaking trend rankings aggregated from Baidu & Toutiao",
    bazaarExtensions: declareDiscoveryExtension({
      input: { source: "all", limit: 20 },
      inputSchema: {
        type: "object",
        properties: {
          source: { type: "string", enum: ["all", "baidu", "toutiao"], description: "Trend board source" },
          limit: { type: "integer", minimum: 1, maximum: 50, description: "Max trending topics (1-50)" },
        },
      },
      output: {
        example: {
          source: "all",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          items: [
            {
              rank: 1,
              source: "baidu",
              title: "Trending topic",
              summary: "Topic summary",
              hotScore: 4920000,
              label: "hot",
              url: "https://m.baidu.com/s?word=...",
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "count", "fetchedAt", "items"],
          properties: {
            source: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            items: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/games/taptap-cn",
    price: "$0.005",
    cacheTtlSec: 120,
    description: "TapTap China mobile game rankings (hot, reserve, new, played, paid) with scores, reservations & fans",
    bazaarExtensions: declareDiscoveryExtension({
      input: { chart: "hot", limit: 15 },
      inputSchema: {
        type: "object",
        properties: {
          chart: {
            type: "string",
            enum: ["hot", "reserve", "new", "played", "sell"],
            description: "TapTap China chart type (hot, reserve, new, played, sell)",
          },
          limit: { type: "integer", minimum: 1, maximum: 30, description: "Max games (1-30)" },
        },
      },
      output: {
        example: {
          source: "taptap-cn-rankings",
          chart: "hot",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          items: [
            {
              rank: 1,
              id: 754910,
              title: "白银之城",
              packageId: "com.happyelements.silverpalace",
              score: 8.2,
              reservations: 2877008,
              fans: 2992236,
              tags: ["二次元", "ARPG"],
              url: "https://www.taptap.cn/app/754910",
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "chart", "count", "fetchedAt", "items"],
          properties: {
            source: { type: "string" },
            chart: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            items: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/cn/stocks/quote",
    price: "$0.008",
    cacheTtlSec: 20,
    description: "Real-time batch stock quotes for China A-shares (SH/SZ), Hong Kong (HK), and US ADRs (up to 10 symbols)",
    bazaarExtensions: declareDiscoveryExtension({
      input: { symbols: "600519.SH,00700.HK,BABA" },
      inputSchema: {
        type: "object",
        required: ["symbols"],
        properties: {
          symbols: {
            type: "string",
            description:
              "Comma-separated 1-10 symbols across SH/SZ/HK/US (e.g. 600519.SH,300750.SZ,00700.HK,BABA,NVDA)",
          },
        },
      },
      output: {
        example: {
          source: "tencent-finance-realtime",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          quotes: [
            {
              input: "600519.SH",
              market: "SH",
              currency: "CNY",
              symbol: "600519",
              name: "贵州茅台",
              price: 1542.0,
              prevClose: 1525.52,
              change: 16.48,
              changePercent: 1.08,
              marketCapBillions: 1927.63,
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "count", "fetchedAt", "quotes"],
          properties: {
            source: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            quotes: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/games/steam-intel",
    price: "$0.005",
    cacheTtlSec: 180,
    description: "Steam live concurrent players, pricing/discount, and localized player reviews",
    bazaarExtensions: declareDiscoveryExtension({
      input: { appid: 2358720, language: "schinese", limit: 10 },
      inputSchema: {
        type: "object",
        required: ["appid"],
        properties: {
          appid: { type: "integer", minimum: 1, description: "Steam App ID (e.g. 2358720)" },
          language: { type: "string", description: "Review language (e.g. schinese, english)" },
          limit: { type: "integer", minimum: 1, maximum: 25, description: "Max reviews (1-25)" },
        },
      },
      output: {
        example: {
          source: "steam-public-api",
          appid: 2358720,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          currentPlayers: 8809,
          metadata: { name: "Black Myth: Wukong", priceFormatted: "$59.99", discountPercent: 0 },
          recentReviews: [],
        },
        schema: {
          type: "object",
          required: ["source", "appid", "fetchedAt", "currentPlayers", "metadata", "recentReviews"],
          properties: {
            source: { type: "string" },
            appid: { type: "integer" },
            fetchedAt: { type: "string" },
            currentPlayers: { type: ["integer", "null"] },
            metadata: { type: ["object", "null"] },
            recentReviews: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/markets/fx-asia",
    price: "$0.002",
    cacheTtlSec: 300,
    description: "Real-time East Asia & global FX rates snapshot (CNY/HKD/JPY/KRW/TWD/SGD/USD/EUR) with converter",
    bazaarExtensions: declareDiscoveryExtension({
      input: { base: "USD", to: "CNY", amount: 100 },
      inputSchema: {
        type: "object",
        properties: {
          base: { type: "string", description: "3-letter base ISO currency code (default USD)" },
          to: { type: "string", description: "Optional 3-letter target currency code" },
          amount: { type: "number", minimum: 0.0001, description: "Optional conversion amount" },
        },
      },
      output: {
        example: {
          source: "open-er-api",
          base: "USD",
          fetchedAt: "2026-12-13T01:00:00.000Z",
          focusRates: { USD: 1, CNY: 6.692, HKD: 7.78, JPY: 151.2 },
          conversion: { from: "USD", to: "CNY", amount: 100, rate: 6.692, converted: 669.2 },
          totalSupportedCurrencies: 166,
        },
        schema: {
          type: "object",
          required: ["source", "base", "focusRates", "fetchedAt"],
          properties: {
            source: { type: "string" },
            base: { type: "string" },
            focusRates: { type: "object" },
            conversion: { type: ["object", "null"] },
            fetchedAt: { type: "string" },
          },
        },
      },
    }),
  },
  {
    method: "GET",
    path: "/v1/markets/crypto-cny",
    price: "$0.003",
    cacheTtlSec: 60,
    description: "Real-time crypto prices in USD, CNY, HKD, and JPY with 24h change and implied CNY/USD ratio",
    bazaarExtensions: declareDiscoveryExtension({
      input: { ids: "bitcoin,ethereum,solana" },
      inputSchema: {
        type: "object",
        properties: {
          ids: {
            type: "string",
            description: "Comma-separated CoinGecko IDs (e.g. bitcoin,ethereum,solana,usd-coin)",
          },
        },
      },
      output: {
        example: {
          source: "coingecko-simple",
          count: 1,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          assets: [
            {
              id: "bitcoin",
              usd: 47739,
              cny: 318842,
              change24hPct: 1.12,
              impliedCnyPerUsd: 6.6789,
            },
          ],
        },
        schema: {
          type: "object",
          required: ["source", "count", "fetchedAt", "assets"],
          properties: {
            source: { type: "string" },
            count: { type: "integer" },
            fetchedAt: { type: "string" },
            assets: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
  {
    method: "POST",
    path: "/v1/web/extract",
    price: "$0.003",
    cacheTtlSec: 0,
    description: "Clean webpage to LLM-ready Markdown with CJK (UTF-8/GBK) encoding support",
    bazaarExtensions: declareDiscoveryExtension({
      bodyType: "json",
      input: { url: "https://example.com", maxChars: 12000 },
      inputSchema: {
        type: "object",
        required: ["url"],
        properties: {
          url: { type: "string", description: "HTTP/HTTPS URL to extract" },
          maxChars: { type: "integer", minimum: 500, maximum: 40000, description: "Output length cap" },
        },
      },
      output: {
        example: {
          url: "https://example.com/",
          title: "Example Domain",
          headings: ["Example Domain"],
          charCount: 174,
          truncated: false,
          markdown: "# Example Domain\n...",
          fetchedAt: "2026-12-13T01:00:00.000Z",
        },
        schema: {
          type: "object",
          required: ["url", "title", "headings", "charCount", "truncated", "markdown", "fetchedAt"],
          properties: {
            url: { type: "string" },
            title: { type: "string" },
            headings: { type: "array", items: { type: "string" } },
            charCount: { type: "integer" },
            truncated: { type: "boolean" },
            markdown: { type: "string" },
            fetchedAt: { type: "string" },
          },
        },
      },
    }),
  },
  {
    method: "POST",
    path: "/v1/web/batch-extract",
    price: "$0.012",
    cacheTtlSec: 0,
    description: "Concurrent multi-URL webpage-to-Markdown batch extractor (up to 5 URLs per call, CJK-safe)",
    bazaarExtensions: declareDiscoveryExtension({
      bodyType: "json",
      input: { urls: ["https://example.com"], maxCharsPerPage: 6000 },
      inputSchema: {
        type: "object",
        required: ["urls"],
        properties: {
          urls: {
            type: "array",
            minItems: 1,
            maxItems: 5,
            items: { type: "string" },
            description: "1 to 5 HTTP/HTTPS URLs to extract concurrently",
          },
          maxCharsPerPage: {
            type: "integer",
            minimum: 500,
            maximum: 15000,
            description: "Per-page Markdown length cap",
          },
        },
      },
      output: {
        example: {
          count: 1,
          succeeded: 1,
          failed: 0,
          fetchedAt: "2026-12-13T01:00:00.000Z",
          results: [{ ok: true, url: "https://example.com/", title: "Example Domain", markdown: "..." }],
        },
        schema: {
          type: "object",
          required: ["count", "succeeded", "failed", "fetchedAt", "results"],
          properties: {
            count: { type: "integer" },
            succeeded: { type: "integer" },
            failed: { type: "integer" },
            fetchedAt: { type: "string" },
            results: { type: "array", items: { type: "object" } },
          },
        },
      },
    }),
  },
];

const PAYMENT_REQUIRED_RESPONSE = {
  description:
    "x402 v2 Payment Required — Base64 PAYMENT-REQUIRED header supporting gasless Circle Gateway Nanopayments (Arc, Polygon, Optimism, Avalanche) and standard on-chain USDC (Base, Arbitrum), with embedded Bazaar input/output JSON schemas",
  headers: {
    "PAYMENT-REQUIRED": {
      description: "Base64-encoded x402 v2 payment challenge payload with embedded discovery schema",
      schema: { type: "string" },
    },
  },
};

export function buildOpenApiSpec(
  baseUrl: string,
  allNetworks: string[],
  gatewayNetworks: string[]
) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    openapi: "3.1.0",
    info: {
      title: "EastAsia Pulse & Web Intelligence x402 API",
      version: "1.0.0",
      description:
        "Pay-per-call x402 v2 multi-chain USDC & Circle Gateway Gasless Nanopayments API for autonomous AI agents. Delivers real-time China A-share/HK/ADR stock quotes, Chinese finance & tech flashes, Baidu/Toutiao social trends, TapTap China mobile game rankings, Steam game intelligence, East Asia FX & USD/CNY crypto rates, and single/batch CJK-safe webpage-to-Markdown extraction.",
      "x-guidance":
        "Returns live East Asian equities (SH/SZ/HK/US), Chinese finance/tech/social feeds, TapTap China mobile game charts, Steam player/review intel, Asia FX & crypto-CNY rates, and single or 5-URL batch webpage-to-Markdown extraction. Inputs: query params (symbols, channel, source, chart, appid, base/to, ids) or JSON body {url} / {urls}. Outputs: timestamped structured JSON or clean Markdown. Call when an agent needs verified China/Asia real-time market, gaming, media, or CJK web intelligence. Priced $0.002-$0.012 USDC via gasless Circle Gateway Nanopayments (Arc, Polygon, Optimism, Avalanche) or standard x402 on-chain USDC (Base, Arbitrum).",
      contact: {
        email: "xtladf8@gmail.com",
      },
    },
    externalDocs: {
      description: "API Documentation, Multi-Chain x402 & Circle Nanopayments Usage Guide",
      url: `${cleanBase}/docs`,
    },
    servers: [{ url: cleanBase }],
    "x-x402": {
      protocol: "x402",
      version: 2,
      asset: "USDC",
      networks: allNetworks,
      nanopayments: {
        provider: "Circle Gateway",
        gasless: true,
        networks: gatewayNetworks,
      },
    },
    paths: {
      "/health": {
        get: {
          operationId: "healthCheck",
          summary: "Free health and readiness probe",
          security: [],
          responses: {
            "200": {
              description: "Service healthy",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["status", "protocol", "version", "networks", "nanopayments", "timestamp"],
                    properties: {
                      status: { type: "string", example: "ok" },
                      protocol: { type: "string", example: "x402" },
                      version: { type: "string", example: "1.0.0" },
                      networks: { type: "array", items: { type: "string" } },
                      nanopayments: { type: "boolean", example: true },
                      timestamp: { type: "string", format: "date-time" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/v1/cn/finance-flash": {
        get: {
          operationId: "getChinaFinanceFlash",
          summary: "Real-time China & global finance/A-share/tech flash feed ($0.003 USDC)",
          "x-x402-price": "$0.003",
          parameters: [
            {
              name: "channel",
              in: "query",
              required: false,
              description: "Flash channel (global-channel, a-stock-channel, us-stock-channel, tech-channel, forex-channel, commodity-channel)",
              schema: {
                type: "string",
                enum: [
                  "global-channel",
                  "a-stock-channel",
                  "us-stock-channel",
                  "tech-channel",
                  "forex-channel",
                  "commodity-channel",
                ],
                default: "global-channel",
              },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              description: "Maximum number of flash items to return (1-50)",
              schema: { type: "integer", minimum: 1, maximum: 50, default: 15 },
            },
          ],
          responses: {
            "200": {
              description: "Structured real-time finance flash items",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/cn/tech-news": {
        get: {
          operationId: "getChinaTechNews",
          summary: "China real-time tech/AI headlines (ITHome) & developer hot topics (V2EX) ($0.003 USDC)",
          "x-x402-price": "$0.003",
          parameters: [
            {
              name: "source",
              in: "query",
              required: false,
              description: "Source filter: all, ithome, or v2ex",
              schema: { type: "string", enum: ["all", "ithome", "v2ex"], default: "all" },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              description: "Maximum items to return (1-40)",
              schema: { type: "integer", minimum: 1, maximum: 40, default: 15 },
            },
          ],
          responses: {
            "200": {
              description: "Structured Chinese tech & developer news items",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/cn/social-pulse": {
        get: {
          operationId: "getChinaSocialPulse",
          summary: "Real-time China social & breaking trend rankings from Baidu & Toutiao ($0.005 USDC)",
          "x-x402-price": "$0.005",
          parameters: [
            {
              name: "source",
              in: "query",
              required: false,
              description: "Platform filter: all, baidu, or toutiao",
              schema: { type: "string", enum: ["all", "baidu", "toutiao"], default: "all" },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              description: "Maximum trending items (1-50)",
              schema: { type: "integer", minimum: 1, maximum: 50, default: 20 },
            },
          ],
          responses: {
            "200": {
              description: "Aggregated China hot search topics with hot scores",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/games/taptap-cn": {
        get: {
          operationId: "getTapTapChinaRankings",
          summary: "TapTap China mobile game rankings (hot, reserve, new, played, paid) ($0.005 USDC)",
          "x-x402-price": "$0.005",
          parameters: [
            {
              name: "chart",
              in: "query",
              required: false,
              description: "TapTap China chart type: hot, reserve, new, played, or sell",
              schema: { type: "string", enum: ["hot", "reserve", "new", "played", "sell"], default: "hot" },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              description: "Maximum games to return (1-30)",
              schema: { type: "integer", minimum: 1, maximum: 30, default: 15 },
            },
          ],
          responses: {
            "200": {
              description: "Structured TapTap China mobile game rankings with ratings, reservations, and fans",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/cn/stocks/quote": {
        get: {
          operationId: "getChinaStockQuotes",
          summary: "Real-time batch quotes for China A-shares (SH/SZ), Hong Kong (HK), and US ADRs ($0.008 USDC)",
          "x-x402-price": "$0.008",
          parameters: [
            {
              name: "symbols",
              in: "query",
              required: true,
              description: "1 to 10 comma-separated symbols (e.g. 600519.SH,300750.SZ,00700.HK,BABA,NVDA)",
              schema: { type: "string", example: "600519.SH,00700.HK,BABA" },
            },
          ],
          responses: {
            "200": {
              description: "Batch real-time stock quotes with prices, changes, volume, and market cap",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/games/steam-intel": {
        get: {
          operationId: "getSteamGameIntel",
          summary: "Steam live player count, store pricing/discount, and localized player reviews ($0.005 USDC)",
          "x-x402-price": "$0.005",
          parameters: [
            {
              name: "appid",
              in: "query",
              required: true,
              description: "Steam App ID (e.g. 2358720 for Black Myth: Wukong, 1091500 for Cyberpunk 2077)",
              schema: { type: "integer", minimum: 1 },
            },
            {
              name: "language",
              in: "query",
              required: false,
              description: "Steam review language code (e.g. schinese, english)",
              schema: { type: "string", default: "schinese" },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              description: "Maximum recent reviews (1-25)",
              schema: { type: "integer", minimum: 1, maximum: 25, default: 10 },
            },
          ],
          responses: {
            "200": {
              description: "Structured Steam intelligence report",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/markets/fx-asia": {
        get: {
          operationId: "getAsiaFxRates",
          summary: "Real-time East Asia & 166 global FX rates snapshot with currency converter ($0.002 USDC)",
          "x-x402-price": "$0.002",
          parameters: [
            {
              name: "base",
              in: "query",
              required: false,
              description: "3-letter ISO base currency (USD, CNY, HKD, JPY, EUR)",
              schema: { type: "string", default: "USD" },
            },
            {
              name: "to",
              in: "query",
              required: false,
              description: "Optional target 3-letter ISO currency code",
              schema: { type: "string" },
            },
            {
              name: "amount",
              in: "query",
              required: false,
              description: "Optional amount to convert",
              schema: { type: "number", minimum: 0.0001, default: 1 },
            },
          ],
          responses: {
            "200": {
              description: "Real-time FX rates snapshot",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/markets/crypto-cny": {
        get: {
          operationId: "getCryptoCnySnapshot",
          summary: "Real-time crypto prices in USD, CNY, HKD, JPY with 24h change ($0.003 USDC)",
          "x-x402-price": "$0.003",
          parameters: [
            {
              name: "ids",
              in: "query",
              required: false,
              description: "Comma-separated CoinGecko asset IDs (up to 15)",
              schema: { type: "string", default: "bitcoin,ethereum,solana,usd-coin" },
            },
          ],
          responses: {
            "200": {
              description: "Multi-currency crypto price snapshot",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/web/extract": {
        post: {
          operationId: "extractWebMarkdown",
          summary: "Clean webpage to LLM-ready Markdown with CJK encoding support ($0.003 USDC)",
          "x-x402-price": "$0.003",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["url"],
                  properties: {
                    url: { type: "string", format: "uri", description: "Target HTTP/HTTPS URL" },
                    maxChars: {
                      type: "integer",
                      minimum: 500,
                      maximum: 40000,
                      default: 12000,
                      description: "Max Markdown characters returned",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Clean extracted Markdown and metadata",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
      "/v1/web/batch-extract": {
        post: {
          operationId: "batchExtractWebMarkdown",
          summary: "Concurrent 1-5 URL webpage-to-Markdown batch extractor ($0.012 USDC)",
          "x-x402-price": "$0.012",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["urls"],
                  properties: {
                    urls: {
                      type: "array",
                      minItems: 1,
                      maxItems: 5,
                      items: { type: "string", format: "uri" },
                      description: "Array of 1-5 HTTP/HTTPS URLs to extract concurrently",
                    },
                    maxCharsPerPage: {
                      type: "integer",
                      minimum: 500,
                      maximum: 15000,
                      default: 6000,
                      description: "Per-page Markdown character cap",
                    },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Batch extraction results with per-URL status and Markdown",
              content: { "application/json": { schema: { type: "object" } } },
            },
            "402": PAYMENT_REQUIRED_RESPONSE,
          },
        },
      },
    },
  };
}

export function buildX402DiscoveryManifest(
  baseUrl: string,
  allNetworks: string[],
  gatewayNetworks: string[],
  payTo: string
) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    version: 2,
    payTo,
    name: "EastAsia Pulse & Web Intelligence x402 API",
    description:
      "Multi-chain USDC & Circle Gateway Gasless Nanopayments intelligence API covering China A-share/HK/ADR quotes, Chinese finance/tech/social feeds, TapTap China mobile game rankings, Steam analytics, Asia FX/crypto, and single/batch CJK webpage extraction.",
    docsUrl: `${cleanBase}/docs`,
    openapi: `${cleanBase}/openapi.json`,
    agentCard: `${cleanBase}/.well-known/agent-card.json`,
    llms: `${cleanBase}/llms.txt`,
    health: `${cleanBase}/health`,
    payment: {
      protocol: "x402",
      asset: "USDC",
      networks: allNetworks,
      circleGatewayNanopayments: gatewayNetworks,
      payTo,
    },
    endpoints: PAID_ENDPOINT_CATALOG.map((ep) => ({
      method: ep.method,
      url: `${cleanBase}${ep.path}`,
      price: ep.price,
      description: ep.description,
    })),
  };
}

export function buildAgentCard(baseUrl: string, allNetworks: string[]) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    name: "EastAsia Pulse & Web Intelligence",
    description:
      "Real-time East Asian market, equities (SH/SZ/HK/US), Chinese tech/social news, TapTap China/Steam gaming analytics, FX/crypto-CNY, and CJK web extraction paid per call via x402 v2 & Circle Gateway Nanopayments.",
    url: cleanBase,
    version: "1.0.0",
    documentationUrl: `${cleanBase}/docs`,
    provider: {
      organization: "EastAsia Pulse",
      url: cleanBase,
    },
    capabilities: {
      streaming: false,
      pushNotifications: false,
      x402Payments: true,
      circleGatewayNanopayments: true,
      networks: allNetworks,
    },
    skills: PAID_ENDPOINT_CATALOG.map((ep) => ({
      id: ep.path.replace(/^\/v1\//, "").replace(/\//g, "-"),
      name: `${ep.method} ${ep.path} (${ep.price} USDC)`,
      description: ep.description,
    })),
  };
}

export function buildLlmsTxt(baseUrl: string, allNetworks: string[], gatewayNetworks: string[]): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const lines = PAID_ENDPOINT_CATALOG.map(
    (ep) => `- ${ep.method} ${cleanBase}${ep.path} — ${ep.price} USDC — ${ep.description}`
  ).join("\n");
  return `# EastAsia Pulse & Web Intelligence x402 API (v1.0.0)

> Pay-per-call USDC API for autonomous AI agents via HTTP 402 (x402 v2) with Circle Gateway Gasless Nanopayments (${gatewayNetworks.join(", ")}) and standard on-chain USDC (${allNetworks.join(", ")}).

## Discovery
- Docs: ${cleanBase}/docs
- OpenAPI 3.1: ${cleanBase}/openapi.json
- x402 Manifest: ${cleanBase}/.well-known/x402.json
- A2A Agent Card: ${cleanBase}/.well-known/agent-card.json
- Health Check (Free): ${cleanBase}/health

## Paid Endpoints (10 Endpoints, $0.002-$0.012 USDC)
${lines}
`;
}

export function buildDocsHtml(
  baseUrl: string,
  allNetworks: string[],
  gatewayNetworks: string[]
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const rows = PAID_ENDPOINT_CATALOG.map(
    (ep) =>
      `<tr><td><code>${ep.method}</code></td><td><code>${ep.path}</code></td><td><strong>${ep.price} USDC</strong></td><td>${ep.cacheTtlSec > 0 ? `${ep.cacheTtlSec}s` : "Live"}</td><td>${ep.description}</td></tr>`
  ).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>EastAsia Pulse & Web Intelligence x402 API — Docs</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;max-width:980px;margin:40px auto;padding:0 20px;line-height:1.6;color:#111;background:#fafafa}
  .badges{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 22px}
  .badge{background:#0f172a;color:#fff;padding:4px 10px;border-radius:999px;font-size:12px;font-weight:600}
  .badge.green{background:#047857}
  code,pre{background:#eef1f6;border-radius:6px;padding:2px 6px;font-size:13px}
  pre{padding:14px;overflow:auto;border:1px solid #dde3ec}
  table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #ddd;border-radius:8px;overflow:hidden}
  th,td{padding:10px 12px;border-bottom:1px solid #eee;text-align:left;font-size:14px}
  th{background:#f4f6f9}
</style>
</head>
<body>
  <h1>EastAsia Pulse &amp; Web Intelligence x402 API <small>v1.0.0</small></h1>
  <div class="badges">
    <span class="badge green">x402 v2 Verified</span>
    <span class="badge green">Circle Gateway Nanopayments (Gasless)</span>
    <span class="badge">Multi-chain: 6 Mainnets</span>
    <span class="badge">Schema-in-402 (Bazaar)</span>
    <span class="badge">Zero API Keys</span>
  </div>
  <p>Pay-per-call structured East Asia &amp; global intelligence API built for autonomous AI agents. Supports <strong>gasless Circle Gateway Nanopayments</strong> on <code>${gatewayNetworks.join("</code>, <code>")}</code> plus standard on-chain USDC on <code>${allNetworks.filter((n) => !gatewayNetworks.includes(n)).join("</code>, <code>")}</code>.</p>
  <h2>Machine Discovery</h2>
  <ul>
    <li>OpenAPI 3.1 Spec: <a href="${cleanBase}/openapi.json">${cleanBase}/openapi.json</a></li>
    <li>x402 Manifest: <a href="${cleanBase}/.well-known/x402.json">${cleanBase}/.well-known/x402.json</a></li>
    <li>A2A Agent Card: <a href="${cleanBase}/.well-known/agent-card.json">${cleanBase}/.well-known/agent-card.json</a></li>
    <li>llms.txt: <a href="${cleanBase}/llms.txt">${cleanBase}/llms.txt</a></li>
    <li>Health Check: <a href="${cleanBase}/health">${cleanBase}/health</a></li>
  </ul>
  <h2>Paid Endpoints (10)</h2>
  <table>
    <thead><tr><th>Method</th><th>Path</th><th>Price</th><th>Edge Cache</th><th>Description</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <h2>Quickstart (Circle Gateway Gasless Nanopayments)</h2>
  <pre>import { GatewayClient } from '@circle-fin/x402-batching/client';

const client = new GatewayClient({ chain: 'polygon', privateKey: process.env.AGENT_KEY });
const res = await client.pay('${cleanBase}/v1/cn/stocks/quote?symbols=600519.SH,00700.HK,BABA');
console.log(res.data);</pre>
  <h2>Quickstart (Standard x402 Inspection)</h2>
  <pre>curl -i "${cleanBase}/v1/cn/finance-flash?channel=a-stock-channel&amp;limit=5"
# Returns HTTP 402 with Base64 PAYMENT-REQUIRED header (6 chains + embedded Bazaar input/output JSON schema).</pre>
  <p>Support &amp; Feedback: <a href="mailto:xtladf8@gmail.com">xtladf8@gmail.com</a></p>
</body>
</html>`;
}
