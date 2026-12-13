/**
 * Lightweight edge cache wrapper using Cloudflare Workers Cache API (`caches.default`).
 * Gracefully bypasses caching when running in local Node.js test environments.
 */
export async function withEdgeCache<T>(
  cacheKeyUrl: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<{ data: T; cache: "HIT" | "MISS" | "BYPASS" }> {
  const cfCaches = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
  const cache = cfCaches?.default;

  if (!cache || ttlSeconds <= 0) {
    return { data: await loader(), cache: "BYPASS" };
  }

  const key = new Request(cacheKeyUrl, { method: "GET" });
  try {
    const cached = await cache.match(key);
    if (cached) {
      const data = (await cached.json()) as T;
      return { data, cache: "HIT" };
    }
  } catch {
    // Ignore cache read failures and fall back to live upstream
  }

  const data = await loader();
  try {
    const response = new Response(JSON.stringify(data), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": `public, max-age=${ttlSeconds}`,
      },
    });
    await cache.put(key, response);
  } catch {
    // Ignore cache write failures
  }
  return { data, cache: "MISS" };
}
