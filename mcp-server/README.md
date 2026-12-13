# EastAsia Pulse MCP Server (`eastasia-pulse-mcp`)

Zero-dependency stdio **Model Context Protocol (MCP)** server that gives Claude Desktop, Cursor, Windsurf, OpenClaw, and any MCP-compatible AI agent direct access to the **EastAsia Pulse & Web Intelligence x402 API** with **Circle Gateway Gasless Nanopayments**.

## Available Tools (11)

| Tool | Cost (USDC) | Description |
|---|---:|---|
| `eastasia_service_info` | Free | Live service health, 6-chain payment config, and pricing catalog |
| `cn_stocks_quote` | `$0.008` | Real-time batch quotes (1–10 symbols) for China A-shares (SH/SZ), HK stocks, and US ADRs |
| `cn_finance_flash` | `$0.003` | WallstreetCN live global / A-share / US / tech / FX finance flashes |
| `cn_tech_news` | `$0.003` | ITHome China tech/AI headlines + V2EX developer hot topics |
| `cn_social_pulse` | `$0.005` | Baidu Hot + Toutiao trending topics with heat scores |
| `taptap_cn_games` | `$0.005` | TapTap China mobile game charts (`hot`/`reserve`/`new`/`played`/`sell`) |
| `steam_game_intel` | `$0.005` | Steam live concurrent players, store price/discount, and reviews |
| `fx_asia_rates` | `$0.002` | Real-time FX rates across 166 currencies + converter |
| `crypto_cny_prices` | `$0.003` | Live crypto prices in USD, CNY, HKD, and JPY with 24h change |
| `web_extract_markdown` | `$0.003` | Single webpage HTML-to-Markdown extraction (UTF-8 / GBK + SSRF-safe) |
| `web_batch_extract_markdown` | `$0.012` | Concurrent 1–5 URL HTML-to-Markdown extraction |

## Quick Setup (Claude Desktop / Cursor)

```bash
cd mcp-server
npm install
npm run verify
```

Add to your `claude_desktop_config.json` or `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "eastasia-pulse": {
      "command": "node",
      "args": ["/absolute/path/to/x402-eastasia-pulse/mcp-server/index.mjs"],
      "env": {
        "EASTASIA_PULSE_URL": "https://x402-eastasia-pulse.xtladf8.workers.dev",
        "CIRCLE_GATEWAY_CHAIN": "polygon",
        "CIRCLE_GATEWAY_PRIVATE_KEY": "0xYOUR_AGENT_WALLET_PRIVATE_KEY"
      }
    }
  }
}
```

- **Without `CIRCLE_GATEWAY_PRIVATE_KEY`**: Free discovery works immediately, and calling any paid tool safely returns the live HTTP `402` quote, supported chains, and Bazaar schema without failing.
- **With `CIRCLE_GATEWAY_PRIVATE_KEY`** (funded on Circle Gateway via `arc`, `polygon`, `optimism`, or `avalanche`): Paid tool calls settle **instantly with $0 gas** via Circle Gateway Nanopayments.
