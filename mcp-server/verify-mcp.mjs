// End-to-end stdio JSON-RPC test for eastasia-pulse-mcp against LIVE production Worker
import { spawn } from "node:child_process";
import readline from "node:readline";

const child = spawn(process.execPath, ["index.mjs"], {
  cwd: new URL(".", import.meta.url),
  stdio: ["pipe", "pipe", "inherit"],
});

const rl = readline.createInterface({ input: child.stdout });
const pending = new Map();
let seq = 1;

rl.on("line", (line) => {
  const msg = JSON.parse(line);
  const resolve = pending.get(msg.id);
  if (resolve) {
    pending.delete(msg.id);
    resolve(msg);
  }
});

function rpc(method, params = {}) {
  const id = seq++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

const init = await rpc("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "verify-mcp", version: "1.0.0" },
});
console.log("PASS initialize:", init.result.serverInfo);

const list = await rpc("tools/list");
console.log("PASS tools/list:", list.result.tools.length, "tools registered");
if (list.result.tools.length !== 11) {
  throw new Error(`Expected 11 tools, got ${list.result.tools.length}`);
}

const info = await rpc("tools/call", { name: "eastasia_service_info", arguments: {} });
const parsedInfo = JSON.parse(info.result.content[0].text);
console.log("PASS eastasia_service_info (live 200):", parsedInfo.service, "| version:", parsedInfo.version, "| endpoints:", parsedInfo.endpoints.length);

const quote = await rpc("tools/call", {
  name: "cn_stocks_quote",
  arguments: { symbols: "600519.SH,00700.HK,BABA" },
});
const parsedQuote = JSON.parse(quote.result.content[0].text);
console.log(
  "PASS cn_stocks_quote (live 402 quote):",
  "status=", parsedQuote.status,
  "| chains=", parsedQuote.paymentTerms?.accepts?.length,
  "| bazaar=", Boolean(parsedQuote.paymentTerms?.extensions?.bazaar)
);
if (parsedQuote.status !== 402 || parsedQuote.paymentTerms?.accepts?.length !== 6) {
  throw new Error("Unexpected 402 quote payload");
}

child.kill();
console.log("ALL MCP VERIFICATION CHECKS PASSED!");
