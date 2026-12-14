# EastAsia Pulse & Web Intelligence x402 API (`v1.0.0`)

An **x402 v2** pay-per-request intelligence API for autonomous AI agents — combining real-time China / East Asia financial, gaming, tech, and social signals with CJK-aware web extraction, deployed globally on Cloudflare Workers.

- **Live Endpoint**: https://x402-eastasia-pulse.xtladf8.workers.dev
- **Interactive Docs**: https://x402-eastasia-pulse.xtladf8.workers.dev/docs
- **OpenAPI 3.1 Spec**: https://x402-eastasia-pulse.xtladf8.workers.dev/openapi.json
- **Circle Agent Readiness Score**: **`100 / 100` (Grade A · 12/12 checks passed)**
- **Verified Capabilities**: ✅ **Nanopayments** (Circle Gateway Gasless) · ✅ **Multi-chain** (6 Mainnets) · ✅ **Schema in 402** (Bazaar Extension)
- **Payout Address (all 6 EVM mainnets)**: `0xEb3fd321635A09e9e86269598edffA4e66997bEc`

---

## Supported Payment Networks (6 Mainnets · Zero API Key Required)

| Mode | Facilitator | Networks (CAIP-2) |
|---|---|---|
| **Circle Gateway Nanopayments** (`GatewayWalletBatched`, $0 Gas) | `https://gateway-api.circle.com` | Arc (`eip155:5042`), Polygon (`eip155:137`), Optimism (`eip155:10`), Avalanche (`eip155:43114`) |
| **Standard x402 On-Chain** (`exact` USDC) | `https://facilitator.payai.network` | Base (`eip155:8453`), Arbitrum One (`eip155:42161`) |

---

## Paid Endpoints (10 · `$0.002` – `$0.012` USDC / call)

| # | Endpoint | Price | Cache | Description |
|---:|---|---:|---:|---|
| 1 | `GET /v1/cn/finance-flash` | `$0.003` | 30s | Real-time China & global finance flashes (WallstreetCN: global, A-share, US, tech, FX, commodities) |
| 2 | `GET /v1/cn/tech-news` | `$0.003` | 120s | China tech/AI headlines (ITHome) + developer community hot topics (V2EX) |
| 3 | `GET /v1/cn/social-pulse` | `$0.005` | 90s | Real-time China social trends aggregated from Baidu Hot & Toutiao with heat scores |
| 4 | `GET /v1/games/taptap-cn` | `$0.005` | 120s | TapTap China mobile game charts (`hot`, `reserve`, `new`, `played`, `sell`) with ratings, reservations & tags |
| 5 | `GET /v1/cn/stocks/quote` | `$0.008` | 20s | Real-time batch quotes (1–10 symbols) for China A-shares (`SH`/`SZ`), Hong Kong (`HK`), and US ADRs |
| 6 | `GET /v1/games/steam-intel` | `$0.005` | 180s | Steam live concurrent players, store pricing/discounts, and localized review summaries |
| 7 | `GET /v1/markets/fx-asia` | `$0.002` | 300s | Real-time FX rates across 166 global & East Asian currencies + instant amount converter |
| 8 | `GET /v1/markets/crypto-cny` | `$0.003` | 60s | Major cryptocurrency spot prices in USD, CNY, HKD, and JPY with 24h change |
| 9 | `POST /v1/web/extract` | `$0.003` | Live | Single webpage HTML-to-Markdown extraction (UTF-8 & GB18030/GBK decoding + SSRF protection) |
| 10 | `POST /v1/web/batch-extract` | `$0.012` | Live | Concurrent 1–5 URL HTML-to-Markdown extraction for deep-research agents |

---

## Free Agent Discovery Endpoints

- `GET /` — Service overview, capabilities, and machine-readable pricing catalog
- `GET /docs` — Human- and agent-readable HTML documentation
- `GET /openapi.json` — OpenAPI 3.1 specification (with `x-guidance`, `contact`, `externalDocs`)
- `GET /.well-known/x402` — x402scan fan-out discovery manifest (`version: 1`)
- `GET /.well-known/x402.json` — Extended x402 v2 payment & facilitator manifest
- `GET /.well-known/agent-card.json` — A2A v1.0 Agent Card
- `GET /llms.txt` — Plain-text LLM index
- `GET /health` — Health probe

---

## MCP Server (Remote Streamable HTTP + Local Stdio)

Connect directly with **zero local install** via the hosted remote MCP endpoint:

```json
{
  "mcpServers": {
    "eastasia-pulse": {
      "url": "https://x402-eastasia-pulse.xtladf8.workers.dev/mcp"
    }
  }
}
```

Or run the local stdio MCP wrapper in [`mcp-server/`](./mcp-server/README.md) with automatic Circle Gateway Gasless Nanopayments settlement:

```bash
cd mcp-server
npm install
npm run verify
```

---

## Local Verification & Deployment

```bash
npm install
npm run typecheck
npm run verify
npm run deploy
```

## License

MIT
