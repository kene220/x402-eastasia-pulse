// End-to-end verification (v1.0.0):
// Part A: All 6 free discovery/docs routes + all 10 paid x402 v2 routes
//         verifying 6-chain accepts (Circle Gateway Nanopayments + On-Chain) + Bazaar Schema-in-402
// Part B: All 10 live upstream data providers
import app from "../src/index.ts";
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
} from "../src/providers.ts";

const env = {
  X402_GATEWAY_NETWORKS: "eip155:5042,eip155:137,eip155:10,eip155:43114",
  CIRCLE_GATEWAY_URL: "https://gateway-api.circle.com",
  X402_ONCHAIN_NETWORKS: "eip155:8453,eip155:42161",
  X402_FACILITATOR_URL: "https://facilitator.payai.network",
  PAY_TO_ADDRESS: "0xEb3fd321635A09e9e86269598edffA4e66997bEc",
  SERVICE_PUBLIC_URL: "https://x402-eastasia-pulse.xtladf8.workers.dev",
};

async function runCase(label, path, init, expectStatus) {
  const req = new Request(`https://x402-eastasia-pulse.xtladf8.workers.dev${path}`, init);
  const res = await app.fetch(req, env);
  const ok = res.status === expectStatus;
  const payHeader =
    res.headers.get("payment-required") || res.headers.get("x-payment-required") || "";
  const text = await res.text();
  console.log(
    `${ok ? "PASS" : "FAIL"} [${res.status} == ${expectStatus}] ${label}` +
      (payHeader ? ` | PAYMENT-REQUIRED (${payHeader.length}b)` : "")
  );
  if (!ok) {
    console.log("  Body:", text.slice(0, 300));
    process.exitCode = 1;
  }
  return { res, text, payHeader };
}

console.log("=== PART A: Discovery (6) & x402 v2 6-Chain + Nanopayments + Bazaar Schema-in-402 (10) ===");
await runCase("GET /", "/", undefined, 200);
await runCase("GET /docs", "/docs", undefined, 200);
await runCase("GET /health", "/health", undefined, 200);
const oa = await runCase("GET /openapi.json", "/openapi.json", undefined, 200);
const spec = JSON.parse(oa.text);
console.log(`  OpenAPI ${spec.openapi} | paths: ${Object.keys(spec.paths).length}`);
await runCase("GET /.well-known/x402", "/.well-known/x402", undefined, 200);
await runCase("GET /.well-known/x402.json", "/.well-known/x402.json", undefined, 200);
await runCase("GET /.well-known/agent-card.json", "/.well-known/agent-card.json", undefined, 200);
await runCase("GET /llms.txt", "/llms.txt", undefined, 200);

const paid1 = await runCase("GET /v1/cn/finance-flash -> 402", "/v1/cn/finance-flash?limit=3", undefined, 402);
await runCase("GET /v1/cn/tech-news -> 402", "/v1/cn/tech-news?source=all&limit=4", undefined, 402);
await runCase("GET /v1/cn/social-pulse -> 402", "/v1/cn/social-pulse?source=all&limit=4", undefined, 402);
await runCase("GET /v1/games/taptap-cn -> 402", "/v1/games/taptap-cn?chart=hot&limit=3", undefined, 402);
await runCase("GET /v1/cn/stocks/quote -> 402", "/v1/cn/stocks/quote?symbols=600519.SH,00700.HK,BABA", undefined, 402);
await runCase("GET /v1/games/steam-intel -> 402", "/v1/games/steam-intel?appid=2358720", undefined, 402);
await runCase("GET /v1/markets/fx-asia -> 402", "/v1/markets/fx-asia?base=USD&to=CNY&amount=100", undefined, 402);
await runCase("GET /v1/markets/crypto-cny -> 402", "/v1/markets/crypto-cny?ids=bitcoin,ethereum", undefined, 402);
await runCase(
  "POST /v1/web/extract -> 402",
  "/v1/web/extract",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: "https://example.com" }),
  },
  402
);
await runCase(
  "POST /v1/web/batch-extract -> 402",
  "/v1/web/batch-extract",
  {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ urls: ["https://example.com"] }),
  },
  402
);

if (paid1.payHeader) {
  const dec = JSON.parse(Buffer.from(paid1.payHeader, "base64").toString("utf8"));
  const nets = (dec.accepts || []).map((a) => `${a.network}(${a.extra?.name})`);
  const hasBazaar = Boolean(dec.extensions?.bazaar);
  const hasNano = (dec.accepts || []).some((a) => a.extra?.name === "GatewayWalletBatched");
  console.log(`\n  Decoded x402 v${dec.x402Version} | accepts (${nets.length}): ${nets.join(", ")}`);
  console.log(`  Nanopayments (GatewayWalletBatched): ${hasNano} | Schema-in-402 (extensions.bazaar): ${hasBazaar}`);
  if (!hasNano || !hasBazaar || nets.length < 6) {
    console.error("FAIL: Missing Nanopayments, Schema-in-402, or 6-chain accepts!");
    process.exitCode = 1;
  }
}

console.log("\n=== PART B: Live Upstream Data Providers (10/10) ===");
const [fin, tech, social, taptap, stocks, steam, fx, crypto, web, batch] = await Promise.all([
  fetchFinanceFlash("global-channel", 2),
  fetchChinaTechNews("all", 4),
  fetchChinaSocialPulse("all", 4),
  fetchTapTapChinaRankings("hot", 2),
  fetchCnStockQuotes("600519.SH,00700.HK,BABA"),
  fetchSteamGameIntel(2358720, "schinese", 2),
  fetchAsiaFxRates("USD", "CNY", 100),
  fetchCryptoCnySnapshot("bitcoin,ethereum"),
  extractWebPage("https://example.com", 500),
  extractWebPagesBatch(["https://example.com"], 500),
]);

console.log(`1.  finance-flash:  ${fin.count} items | "${fin.items[0]?.title?.slice(0, 38)}"`);
console.log(`2.  tech-news:      ${tech.count} items | [${tech.items.map((x) => x.source).join(",")}]`);
console.log(`3.  social-pulse:   ${social.count} items | [${social.items.map((x) => x.source).join(",")}] | "${social.items[0]?.title?.slice(0, 30)}"`);
console.log(`4.  taptap-cn:      ${taptap.count} games | "${taptap.items[0]?.title}" score=${taptap.items[0]?.score} fans=${taptap.items[0]?.fans}`);
console.log(`5.  stocks/quote:   ${stocks.count} quotes | ${stocks.quotes.map((q) => `${q.name}:${q.price}${q.currency}`).join(" | ")}`);
console.log(`6.  steam-intel:    ${steam.metadata?.name} | players=${steam.currentPlayers}`);
console.log(`7.  fx-asia:        100 USD -> ${fx.conversion?.converted} CNY`);
console.log(`8.  crypto-cny:     ${crypto.assets.map((a) => `${a.id}=$${a.usd}/¥${a.cny}`).join(" | ")}`);
console.log(`9.  web-extract:    "${web.title}" | chars=${web.charCount}`);
console.log(`10. batch-extract:  succeeded=${batch.succeeded}/${batch.count}`);

if (!fin.count || !tech.count || !social.count || !taptap.count || stocks.count < 3 || !steam.currentPlayers || !fx.conversion?.converted || !crypto.count || !web.charCount || !batch.succeeded) {
  console.error("FAIL: One or more live providers returned incomplete data!");
  process.exitCode = 1;
}

console.log("\n=== PART C: Edge-Case & SSRF Security Guards ===");
async function expectReject(label, fn) {
  try {
    await fn();
    console.error(`FAIL [should reject] ${label}`);
    process.exitCode = 1;
  } catch (err) {
    console.log(`PASS [rejected cleanly] ${label} -> ${(err).message}`);
  }
}
await expectReject("SSRF localhost", () => extractWebPage("http://127.0.0.1:8787/health"));
await expectReject("SSRF metadata 169.254", () => extractWebPage("http://169.254.169.254/latest/meta-data"));
await expectReject("SSRF file:// scheme", () => extractWebPage("file:///etc/passwd"));
await expectReject("Invalid Steam appid", () => fetchSteamGameIntel(-5));
await expectReject("Empty stock symbols", () => fetchCnStockQuotes("   "));
await expectReject("Empty batch URLs", () => extractWebPagesBatch([]));

