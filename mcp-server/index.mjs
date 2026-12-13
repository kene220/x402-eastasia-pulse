#!/usr/bin/env node
/**
 * EastAsia Pulse & Web Intelligence — Zero-Dependency Stdio MCP Server
 *
 * Exposes all 10 paid x402 endpoints + 1 free health/discovery tool to Claude Desktop,
 * Cursor, Windsurf, OpenClaw, and any MCP-compatible AI agent.
 *
 * Payment mode:
 * - Set `CIRCLE_GATEWAY_PRIVATE_KEY` (0x... funded on Circle Gateway via Arc/Polygon/Optimism/Avalanche)
 *   for instant GAS-FREE Nanopayments settlement.
 * - Without a private key, calling a paid tool gracefully returns the live HTTP 402 payment quote & schema
 *   so agents can inspect pricing before funding.
 */
import readline from "node:readline";

const BASE_URL = (process.env.EASTASIA_PULSE_URL || "https://x402-eastasia-pulse.xtladf8.workers.dev").replace(/\/+$/, "");
const GATEWAY_CHAIN = process.env.CIRCLE_GATEWAY_CHAIN || "polygon";
const PRIVATE_KEY = process.env.CIRCLE_GATEWAY_PRIVATE_KEY || "";

let gatewayClientPromise = null;
async function getGatewayClient() {
  if (!PRIVATE_KEY) return null;
  if (!gatewayClientPromise) {
    gatewayClientPromise = (async () => {
      const { GatewayClient } = await import("@circle-fin/x402-batching/client");
      return new GatewayClient({
        chain: GATEWAY_CHAIN,
        privateKey: PRIVATE_KEY,
      });
    })();
  }
  return gatewayClientPromise;
}

const TOOLS = [
  {
    name: "eastasia_service_info",
    description: "Free health check and pricing catalog for EastAsia Pulse x402 API (10 endpoints, 6 chains, Circle Nanopayments).",
    inputSchema: { type: "object", properties: {} },
    method: "GET",
    path: "/",
    free: true,
  },
  {
    name: "cn_stocks_quote",
    description: "Real-time batch quotes ($0.008 USDC) for 1-10 China A-shares (SH/SZ), Hong Kong (HK), and US ADRs (e.g. 600519.SH,00700.HK,BABA).",
    inputSchema: {
      type: "object",
      required: ["symbols"],
      properties: {
        symbols: { type: "string", description: "Comma-separated 1-10 symbols (e.g. 600519.SH,300750.SZ,00700.HK,BABA,NVDA)" },
      },
    },
    method: "GET",
    path: "/v1/cn/stocks/quote",
  },
  {
    name: "cn_finance_flash",
    description: "Real-time China & global finance, A-share, and tech market flashes ($0.003 USDC).",
    inputSchema: {
      type: "object",
      properties: {
        channel: {
          type: "string",
          enum: ["global-channel", "a-stock-channel", "us-stock-channel", "tech-channel", "forex-channel", "commodity-channel"],
          description: "Market flash channel",
        },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Max items (1-50)" },
      },
    },
    method: "GET",
    path: "/v1/cn/finance-flash",
  },
  {
    name: "cn_tech_news",
    description: "Real-time China tech & AI headlines (ITHome) and developer hot topics (V2EX) ($0.003 USDC).",
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["all", "ithome", "v2ex"], description: "Source filter" },
        limit: { type: "integer", minimum: 1, maximum: 40, description: "Max items (1-40)" },
      },
    },
    method: "GET",
    path: "/v1/cn/tech-news",
  },
  {
    name: "cn_social_pulse",
    description: "Real-time China social & breaking trend rankings aggregated from Baidu Hot & Toutiao ($0.005 USDC).",
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", enum: ["all", "baidu", "toutiao"], description: "Platform filter" },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "Max items (1-50)" },
      },
    },
    method: "GET",
    path: "/v1/cn/social-pulse",
  },
  {
    name: "taptap_cn_games",
    description: "TapTap China mobile game rankings ($0.005 USDC) with ratings, reservations, downloads, fans, and tags.",
    inputSchema: {
      type: "object",
      properties: {
        chart: { type: "string", enum: ["hot", "reserve", "new", "played", "sell"], description: "Chart type" },
        limit: { type: "integer", minimum: 1, maximum: 30, description: "Max games (1-30)" },
      },
    },
    method: "GET",
    path: "/v1/games/taptap-cn",
  },
  {
    name: "steam_game_intel",
    description: "Steam live concurrent players, store price/discount, and localized reviews ($0.005 USDC).",
    inputSchema: {
      type: "object",
      required: ["appid"],
      properties: {
        appid: { type: "integer", minimum: 1, description: "Steam App ID (e.g. 2358720 for Black Myth: Wukong)" },
        language: { type: "string", description: "Review language (schinese, english, etc.)" },
        limit: { type: "integer", minimum: 1, maximum: 25, description: "Max reviews (1-25)" },
      },
    },
    method: "GET",
    path: "/v1/games/steam-intel",
  },
  {
    name: "asia_fx_rates",
    description: "Real-time East Asia & 166 global FX rates snapshot with optional currency conversion ($0.002 USDC).",
    inputSchema: {
      type: "object",
      properties: {
        base: { type: "string", description: "3-letter base ISO currency (default USD)" },
        to: { type: "string", description: "Optional target 3-letter currency code" },
        amount: { type: "number", minimum: 0.0001, description: "Optional amount to convert" },
      },
    },
    method: "GET",
    path: "/v1/markets/fx-asia",
  },
  {
    name: "crypto_cny_snapshot",
    description: "Real-time crypto prices in USD, CNY, HKD, and JPY with 24h change & volume ($0.003 USDC).",
    inputSchema: {
      type: "object",
      properties: {
        ids: { type: "string", description: "Comma-separated symbols/IDs (e.g. bitcoin,ethereum,solana,usdc)" },
      },
    },
    method: "GET",
    path: "/v1/markets/crypto-cny",
  },
  {
    name: "web_extract_markdown",
    description: "Clean single webpage to LLM-ready Markdown with UTF-8/GBK CJK support ($0.003 USDC).",
    inputSchema: {
      type: "object",
      required: ["url"],
      properties: {
        url: { type: "string", description: "HTTP/HTTPS URL to extract" },
        maxChars: { type: "integer", minimum: 500, maximum: 40000, description: "Output length cap" },
      },
    },
    method: "POST",
    path: "/v1/web/extract",
  },
  {
    name: "web_batch_extract",
    description: "Concurrent multi-URL webpage-to-Markdown batch extractor for 1-5 URLs ($0.012 USDC).",
    inputSchema: {
      type: "object",
      required: ["urls"],
      properties: {
        urls: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 5, description: "1-5 HTTP/HTTPS URLs" },
        maxCharsPerPage: { type: "integer", minimum: 500, maximum: 15000, description: "Per-page length cap" },
      },
    },
    method: "POST",
    path: "/v1/web/batch-extract",
  },
];

async function invokeTool(tool, args = {}) {
  let url = `${BASE_URL}${tool.path}`;
  let init = { method: tool.method, headers: { Accept: "application/json" } };

  if (tool.method === "GET") {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(args)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
    const qstr = qs.toString();
    if (qstr) url += `?${qstr}`;
  } else {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(args);
  }

  if (!tool.free) {
    const client = await getGatewayClient();
    if (client) {
      const paid = await client.pay(url, init);
      return {
        content: [{ type: "text", text: JSON.stringify(paid.data ?? paid, null, 2) }],
      };
    }
  }

  const res = await fetch(url, init);
  if (res.status === 402) {
    const hdr = res.headers.get("payment-required") || "";
    let decoded = null;
    try {
      decoded = JSON.parse(Buffer.from(hdr, "base64").toString("utf8"));
    } catch {
      decoded = { rawHeader: hdr };
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              status: 402,
              message:
                "Payment required via x402 v2. Set CIRCLE_GATEWAY_PRIVATE_KEY env var for automatic gasless Circle Gateway Nanopayments.",
              endpoint: url,
              paymentTerms: decoded,
            },
            null,
            2
          ),
        },
      ],
    };
  }

  const text = await res.text();
  return {
    isError: !res.ok,
    content: [{ type: "text", text }],
  };
}

function send(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = req;
  if (method === "notifications/initialized") return;

  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "eastasia-pulse-mcp", version: "1.0.0" },
        },
      });
      return;
    }

    if (method === "tools/list") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          tools: TOOLS.map(({ name, description, inputSchema }) => ({
            name,
            description,
            inputSchema,
          })),
        },
      });
      return;
    }

    if (method === "tools/call") {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) {
        send({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown tool: ${params?.name}` },
        });
        return;
      }
      const result = await invokeTool(tool, params?.arguments || {});
      send({ jsonrpc: "2.0", id, result });
      return;
    }

    if (id !== undefined) {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      });
    }
  } catch (err) {
    if (id !== undefined) {
      send({
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: (err && err.message) || String(err) },
      });
    }
  }
});
