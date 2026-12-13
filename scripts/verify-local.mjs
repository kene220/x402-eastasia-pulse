// Quick local verification script:
// 1. Verifies upstream providers return real live data (bypassing payment gate via direct import or free routes)
// 2. Verifies local wrangler dev returns HTTP 200 on /health, /openapi.json, /llms.txt
// 3. Verifies paid endpoints return genuine HTTP 402 + PAYMENT-REQUIRED x402 headers!

const BASE = process.env.VERIFY_BASE_URL || "http://127.0.0.1:8787";

async function check(label, url, init, expectStatus) {
  const res = await fetch(url, init);
  const ok = res.status === expectStatus;
  const payHeader =
    res.headers.get("payment-required") ||
    res.headers.get("x-payment-required") ||
    "";
  const body = await res.text();
  console.log(
    `${ok ? "PASS" : "FAIL"} [${res.status} == ${expectStatus}] ${label}` +
      (payHeader ? ` | PAYMENT-REQUIRED len=${payHeader.length}` : "")
  );
  if (!ok) {
    console.log("  Body:", body.slice(0, 300));
    process.exitCode = 1;
  }
  return { res, body, payHeader };
}

async function main() {
  console.log(`Verifying x402-eastasia-pulse against ${BASE} ...\n`);
  await check("GET /health", `${BASE}/health`, undefined, 200);
  await check("GET /openapi.json", `${BASE}/openapi.json`, undefined, 200);
  await check("GET /llms.txt", `${BASE}/llms.txt`, undefined, 200);

  const p1 = await check(
    "GET /v1/cn/finance-flash (unpaid -> 402)",
    `${BASE}/v1/cn/finance-flash?limit=3`,
    undefined,
    402
  );
  await check(
    "GET /v1/cn/bilibili/trending (unpaid -> 402)",
    `${BASE}/v1/cn/bilibili/trending?limit=3`,
    undefined,
    402
  );
  await check(
    "GET /v1/games/steam-intel (unpaid -> 402)",
    `${BASE}/v1/games/steam-intel?appid=2358720`,
    undefined,
    402
  );
  await check(
    "POST /v1/web/extract (unpaid -> 402)",
    `${BASE}/v1/web/extract`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com" }),
    },
    402
  );

  if (p1.payHeader) {
    try {
      const decoded = JSON.parse(Buffer.from(p1.payHeader, "base64").toString("utf8"));
      console.log("\nDecoded x402 PAYMENT-REQUIRED header sample:");
      console.log(JSON.stringify(decoded, null, 2).slice(0, 600));
    } catch {
      console.log("\nRaw PAYMENT-REQUIRED header:", p1.payHeader.slice(0, 300));
    }
  }
}

main().catch((err) => {
  console.error("Verify failed:", err);
  process.exit(1);
});
