import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient, type FacilitatorClient } from "@x402/core/server";
import { bazaarResourceServerExtension } from "@x402/extensions/bazaar";
import { BatchFacilitatorClient, GatewayEvmScheme } from "@circle-fin/x402-batching/server";
import { withEdgeCache } from "./cache.ts";
import { createMcpHandlers } from "./mcp.ts";
import {
  PAID_ENDPOINT_CATALOG,
  buildAgentCard,
  buildDocsHtml,
  buildLlmsTxt,
  buildOpenApiSpec,
  buildX402DiscoveryManifest,
} from "./openapi.ts";
import {
  extractWebPage,
  extractWebPagesBatch,
  fetchAsiaFxRates,
  fetchChinaSocialPulse,
  fetchChinaTechNews,
  fetchCnStockQuotes,
  fetchCryptoCnySnapshot,
  fetchFinanceFlash,
  fetchSteamGameIntel,
  fetchTapTapChinaRankings,
} from "./providers.ts";

type Bindings = {
  X402_GATEWAY_NETWORKS?: string;
  X402_ONCHAIN_NETWORKS?: string;
  X402_FACILITATOR_URL?: string;
  CIRCLE_GATEWAY_URL?: string;
  PAY_TO_ADDRESS?: string;
  SERVICE_PUBLIC_URL?: string;
  SELF_TEST_KEY?: string;
};

const DEFAULT_GATEWAY_NETWORKS: `${string}:${string}`[] = [
  "eip155:5042",  // Arc Mainnet (Circle Gateway Nanopayments)
  "eip155:137",   // Polygon Mainnet (Circle Gateway Nanopayments)
  "eip155:10",    // Optimism Mainnet (Circle Gateway Nanopayments)
  "eip155:43114", // Avalanche C-Chain (Circle Gateway Nanopayments)
];

const DEFAULT_ONCHAIN_NETWORKS: `${string}:${string}`[] = [
  "eip155:8453",  // Base Mainnet (Standard on-chain x402 USDC)
  "eip155:42161", // Arbitrum One (Standard on-chain x402 USDC)
];

function parseNetworks(raw: string | undefined, fallback: `${string}:${string}`[]): `${string}:${string}`[] {
  if (!raw) return fallback;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is `${string}:${string}` => s.includes(":"));
  return list.length > 0 ? list : fallback;
}

/**
 * Scope a FacilitatorClient's advertised kinds to an explicit network allowlist
 * so Circle Gateway Nanopayments and standard on-chain x402 coexist without overlap.
 */
function scopeFacilitator(inner: FacilitatorClient, allowed: Set<string>): FacilitatorClient {
  return {
    verify: (payload, reqs) => inner.verify(payload, reqs),
    settle: (payload, reqs) => inner.settle(payload, reqs),
    getSupported: async () => {
      const sup = await inner.getSupported();
      return {
        ...sup,
        kinds: (sup.kinds ?? []).filter((k) => allowed.has(k.network)),
      };
    },
  };
}

const app = new Hono<{ Bindings: Bindings }>();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "PAYMENT-SIGNATURE", "X-PAYMENT", "Mcp-Session-Id", "MCP-Protocol-Version"],
    exposeHeaders: ["PAYMENT-REQUIRED", "PAYMENT-RESPONSE", "X-PAYMENT-RESPONSE", "X-Cache", "Mcp-Session-Id"],
  })
);

let cachedKey = "";
let cachedMiddleware: MiddlewareHandler | null = null;

function getPaymentGate(env: Bindings): MiddlewareHandler {
  const gatewayNetworks = parseNetworks(env.X402_GATEWAY_NETWORKS, DEFAULT_GATEWAY_NETWORKS);
  const onchainNetworks = parseNetworks(env.X402_ONCHAIN_NETWORKS, DEFAULT_ONCHAIN_NETWORKS).filter(
    (n) => !gatewayNetworks.includes(n)
  );
  const facilitatorUrl = env.X402_FACILITATOR_URL || "https://facilitator.payai.network";
  const circleGatewayUrl = env.CIRCLE_GATEWAY_URL || "https://gateway-api.circle.com";
  const payTo = env.PAY_TO_ADDRESS || "0x000000000000000000000000000000000000dEaD";

  const key = `${gatewayNetworks.join(",")}|${onchainNetworks.join(",")}|${facilitatorUrl}|${circleGatewayUrl}|${payTo}`;
  if (cachedMiddleware && cachedKey === key) {
    return cachedMiddleware;
  }

  const facilitators: FacilitatorClient[] = [];
  if (gatewayNetworks.length > 0) {
    const gwRaw = new BatchFacilitatorClient({ url: circleGatewayUrl }) as unknown as FacilitatorClient;
    facilitators.push(scopeFacilitator(gwRaw, new Set(gatewayNetworks)));
  }
  if (onchainNetworks.length > 0) {
    const ocRaw = new HTTPFacilitatorClient({ url: facilitatorUrl });
    facilitators.push(scopeFacilitator(ocRaw, new Set(onchainNetworks)));
  }

  const resourceServer = new x402ResourceServer(facilitators);
  const gatewayScheme = new GatewayEvmScheme();
  const exactScheme = new ExactEvmScheme();

  for (const net of gatewayNetworks) {
    resourceServer.register(net, gatewayScheme);
  }
  for (const net of onchainNetworks) {
    resourceServer.register(net, exactScheme);
  }

  // Register Bazaar extension so every 402 response embeds full input/output JSON schemas
  resourceServer.registerExtension(bazaarResourceServerExtension);

  const allNetworks = [...gatewayNetworks, ...onchainNetworks];
  const routes: Record<
    string,
    {
      accepts: Array<{
        scheme: "exact";
        price: string;
        network: `${string}:${string}`;
        payTo: string;
      }>;
      description: string;
      mimeType: string;
      extensions: Record<string, unknown>;
    }
  > = {};

  for (const ep of PAID_ENDPOINT_CATALOG) {
    routes[`${ep.method} ${ep.path}`] = {
      accepts: allNetworks.map((network) => ({
        scheme: "exact",
        price: ep.price,
        network,
        payTo,
      })),
      description: ep.description,
      mimeType: "application/json",
      extensions: ep.bazaarExtensions,
    };
  }

  cachedMiddleware = paymentMiddleware(routes, resourceServer);
  cachedKey = key;
  return cachedMiddleware;
}

function resolveBaseUrl(c: { req: { url: string }; env: Bindings }): string {
  if (c.env.SERVICE_PUBLIC_URL && !c.env.SERVICE_PUBLIC_URL.includes("YOUR_SUBDOMAIN")) {
    return c.env.SERVICE_PUBLIC_URL;
  }
  const u = new URL(c.req.url);
  return `${u.protocol}//${u.host}`;
}

function getNetworkSummary(env: Bindings) {
  const gatewayNetworks = parseNetworks(env.X402_GATEWAY_NETWORKS, DEFAULT_GATEWAY_NETWORKS);
  const onchainNetworks = parseNetworks(env.X402_ONCHAIN_NETWORKS, DEFAULT_ONCHAIN_NETWORKS).filter(
    (n) => !gatewayNetworks.includes(n)
  );
  return {
    gatewayNetworks,
    onchainNetworks,
    allNetworks: [...gatewayNetworks, ...onchainNetworks],
  };
}

// ============================================================================
// Free Discovery, Docs & Health Endpoints
// ============================================================================

app.get("/", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  return c.json({
    service: "EastAsia Pulse & Web Intelligence x402 API",
    version: "1.0.0",
    protocol: "x402",
    nanopayments: true,
    schemaIn402: true,
    networks: allNetworks,
    circleGatewayNanopaymentsNetworks: gatewayNetworks,
    docs: {
      html: `${baseUrl}/docs`,
      mcp: `${baseUrl}/mcp`,
      openapi: `${baseUrl}/openapi.json`,
      manifest: `${baseUrl}/.well-known/x402.json`,
      agentCard: `${baseUrl}/.well-known/agent-card.json`,
      llms: `${baseUrl}/llms.txt`,
      health: `${baseUrl}/health`,
    },
    endpoints: PAID_ENDPOINT_CATALOG.map((ep) => ({
      method: ep.method,
      path: ep.path,
      price: `${ep.price} USDC`,
      description: ep.description,
    })),
  });
});

app.get("/docs", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  return c.html(buildDocsHtml(baseUrl, allNetworks, gatewayNetworks));
});

const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0ea5e9"/><stop offset="100%" stop-color="#6366f1"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="url(#g)"/><path d="M12 36h10l6-16 8 24 6-12h10" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

app.get("/favicon.ico", (c) => {
  return c.body(FAVICON_SVG, 200, {
    "Content-Type": "image/svg+xml",
    "Cache-Control": "public, max-age=86400",
  });
});

app.get("/favicon.svg", (c) => {
  return c.body(FAVICON_SVG, 200, {
    "Content-Type": "image/svg+xml",
    "Cache-Control": "public, max-age=86400",
  });
});

app.get("/health", (c) => {
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  return c.json({
    status: "ok",
    protocol: "x402",
    version: "1.0.0",
    nanopayments: gatewayNetworks.length > 0,
    networks: allNetworks,
    endpoints: PAID_ENDPOINT_CATALOG.length,
    timestamp: new Date().toISOString(),
  });
});

app.get("/openapi.json", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  return c.json(buildOpenApiSpec(baseUrl, allNetworks, gatewayNetworks));
});

app.get("/.well-known/x402.json", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  const payTo = c.env.PAY_TO_ADDRESS || "0x000000000000000000000000000000000000dEaD";
  return c.json(buildX402DiscoveryManifest(baseUrl, allNetworks, gatewayNetworks, payTo));
});

// x402scan (Merit Systems) standard fan-out discovery manifest
app.get("/.well-known/x402", (c) => {
  const baseUrl = resolveBaseUrl(c).replace(/\/+$/, "");
  return c.json({
    version: 1,
    resources: PAID_ENDPOINT_CATALOG.map((ep) => `${baseUrl}${ep.path}`),
  });
});

app.get("/.well-known/402index-verify.txt", (c) =>
  c.text("367f36f49dfe3c7ec5346a3696fe973f156022a43d77973119f8106745c63220", 200, { "Content-Type": "text/plain; charset=utf-8" })
);

app.get("/.well-known/agent-card.json", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks } = getNetworkSummary(c.env);
  return c.json(buildAgentCard(baseUrl, allNetworks));
});

app.get("/llms.txt", (c) => {
  const baseUrl = resolveBaseUrl(c);
  const { allNetworks, gatewayNetworks } = getNetworkSummary(c.env);
  return c.text(buildLlmsTxt(baseUrl, allNetworks, gatewayNetworks));
});

const mcpHandlers = createMcpHandlers({
  serverName: "eastasia-pulse-mcp",
  serverVersion: "1.0.0",
  serviceTitle: "EastAsia Pulse & Web Intelligence x402 API",
  infoToolName: "eastasia_service_info",
  catalog: PAID_ENDPOINT_CATALOG,
  resolveBaseUrl,
  appFetch: (req, env) => app.fetch(req, env),
});

app.get("/mcp", mcpHandlers.handleGetInfo);
app.post("/mcp", mcpHandlers.handlePostRpc);

// Secret-gated internal self-test to verify all 10 upstreams from real Cloudflare Edge IPs
app.get("/_internal/self-test", async (c) => {
  const expected = c.env.SELF_TEST_KEY;
  const provided = c.req.header("x-self-test-key");
  if (!expected || !provided || provided !== expected) {
    return c.json({ error: "Not Found" }, 404);
  }
  const run = async (name: string, fn: () => Promise<unknown>) => {
    const t0 = Date.now();
    try {
      const data = await fn();
      return { name, ok: true, ms: Date.now() - t0, sample: JSON.stringify(data).slice(0, 180) };
    } catch (err) {
      return { name, ok: false, ms: Date.now() - t0, error: (err as Error).message };
    }
  };
  const results = await Promise.all([
    run("1_finance_flash", () => fetchFinanceFlash("global-channel", 2)),
    run("2_tech_news_ithome", () => fetchChinaTechNews("ithome", 2)),
    run("2b_tech_news_v2ex", () => fetchChinaTechNews("v2ex", 2)),
    run("3_social_baidu", () => fetchChinaSocialPulse("baidu", 2)),
    run("3b_social_toutiao", () => fetchChinaSocialPulse("toutiao", 2)),
    run("4_taptap_cn", () => fetchTapTapChinaRankings("hot", 2)),
    run("5_stocks_quote", () => fetchCnStockQuotes("600519.SH,00700.HK,BABA")),
    run("6_steam_intel", () => fetchSteamGameIntel(2358720, "schinese", 2)),
    run("7_fx_asia", () => fetchAsiaFxRates("USD", "CNY", 100)),
    run("8_crypto_cny", () => fetchCryptoCnySnapshot("bitcoin,ethereum,solana")),
    run("9_web_extract", () => extractWebPage("https://example.com", 500)),
    run("10_batch_extract", () => extractWebPagesBatch(["https://example.com"], 500)),
  ]);
  const passed = results.filter((r) => r.ok).length;
  return c.json({
    colo: (c.req.raw as unknown as { cf?: { colo?: string; country?: string } }).cf?.colo ?? "unknown",
    passed,
    total: results.length,
    results,
  });
});

// ============================================================================
// x402 Payment Gate for all /v1/* routes
// ============================================================================

app.use("/v1/*", async (c, next) => {
  const gate = getPaymentGate(c.env);
  return gate(c, next);
});

// ============================================================================
// 10 Paid Intelligence Endpoints (with Edge Caching)
// ============================================================================

app.get("/v1/cn/finance-flash", async (c) => {
  const channel = c.req.query("channel") || "global-channel";
  const limit = Number(c.req.query("limit") || "15");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/cn/finance-flash?channel=${encodeURIComponent(channel)}&limit=${limit}`,
      30,
      () => fetchFinanceFlash(channel, limit)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/cn/tech-news", async (c) => {
  const source = c.req.query("source") || "all";
  const limit = Number(c.req.query("limit") || "15");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/cn/tech-news?source=${encodeURIComponent(source)}&limit=${limit}`,
      120,
      () => fetchChinaTechNews(source, limit)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/cn/social-pulse", async (c) => {
  const source = c.req.query("source") || "all";
  const limit = Number(c.req.query("limit") || "20");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/cn/social-pulse?source=${encodeURIComponent(source)}&limit=${limit}`,
      90,
      () => fetchChinaSocialPulse(source, limit)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/games/taptap-cn", async (c) => {
  const chart = c.req.query("chart") || "hot";
  const limit = Number(c.req.query("limit") || "15");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/games/taptap-cn?chart=${encodeURIComponent(chart)}&limit=${limit}`,
      120,
      () => fetchTapTapChinaRankings(chart, limit)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/cn/stocks/quote", async (c) => {
  const symbols = c.req.query("symbols") || "";
  if (!symbols.trim()) {
    return c.json(
      { error: "Query parameter 'symbols' is required (e.g. 600519.SH,00700.HK,BABA)" },
      400
    );
  }
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/cn/stocks/quote?symbols=${encodeURIComponent(symbols.toUpperCase())}`,
      20,
      () => fetchCnStockQuotes(symbols)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/games/steam-intel", async (c) => {
  const appid = Number(c.req.query("appid"));
  if (!Number.isFinite(appid) || appid <= 0) {
    return c.json({ error: "Query parameter 'appid' (positive integer) is required" }, 400);
  }
  const language = c.req.query("language") || "schinese";
  const limit = Number(c.req.query("limit") || "10");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/games/steam-intel?appid=${appid}&language=${encodeURIComponent(language)}&limit=${limit}`,
      180,
      () => fetchSteamGameIntel(appid, language, limit)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/markets/fx-asia", async (c) => {
  const base = c.req.query("base") || "USD";
  const to = c.req.query("to");
  const amount = Number(c.req.query("amount") || "1");
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/markets/fx-asia?base=${encodeURIComponent(base)}&to=${encodeURIComponent(to || "")}&amount=${amount}`,
      300,
      () => fetchAsiaFxRates(base, to, amount)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.get("/v1/markets/crypto-cny", async (c) => {
  const ids = c.req.query("ids") || "bitcoin,ethereum,solana,usd-coin";
  try {
    const { data, cache } = await withEdgeCache(
      `https://cache.internal/v1/markets/crypto-cny?ids=${encodeURIComponent(ids.toLowerCase())}`,
      60,
      () => fetchCryptoCnySnapshot(ids)
    );
    c.header("X-Cache", cache);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 502);
  }
});

app.post("/v1/web/extract", async (c) => {
  let body: { url?: string; maxChars?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body" }, 400);
  }
  if (!body.url || typeof body.url !== "string") {
    return c.json({ error: "Field 'url' (string) is required" }, 400);
  }
  try {
    const data = await extractWebPage(body.url, body.maxChars);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

app.post("/v1/web/batch-extract", async (c) => {
  let body: { urls?: string[]; maxCharsPerPage?: number };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON request body" }, 400);
  }
  if (!Array.isArray(body.urls) || body.urls.length === 0) {
    return c.json({ error: "Field 'urls' (non-empty array of 1-5 URLs) is required" }, 400);
  }
  try {
    const data = await extractWebPagesBatch(body.urls, body.maxCharsPerPage);
    return c.json(data);
  } catch (err) {
    return c.json({ error: (err as Error).message }, 400);
  }
});

export default app;
