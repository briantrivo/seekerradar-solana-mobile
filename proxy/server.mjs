import http from "node:http";
import { CURATED_FALLBACK_TOKENS, COINGECKO_ATTRIBUTION, normalizeMarkets } from "./scorer.mjs";

const DEFAULT_CACHE_TTL_MS = 30_000;

export function createProxyServer({
  apiKey = process.env.COINGECKO_API_KEY || "",
  fetchImpl = globalThis.fetch,
  cacheTtlMs = DEFAULT_CACHE_TTL_MS,
} = {}) {
  let cachedMarkets = null;
  let cachedAt = 0;
  const receipts = [];

  async function loadSolanaMarkets() {
    const now = Date.now();
    if (cachedMarkets && now - cachedAt < cacheTtlMs) {
      return { raw: cachedMarkets, source: "coingecko-cache" };
    }

    const base = apiKey && apiKey.startsWith("CG-")
      ? "https://pro-api.coingecko.com/api/v3"
      : "https://api.coingecko.com/api/v3";
    const url =
      `${base}/coins/markets?vs_currency=usd&category=solana-ecosystem` +
      `&order=volume_desc&per_page=50&page=1&sparkline=false&price_change_percentage=24h`;

    const headers = { Accept: "application/json", "User-Agent": "SeekerRadar-Proxy/1.0" };
    if (apiKey) {
      headers[apiKey.startsWith("CG-") ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = apiKey;
    }

    try {
      const resp = await fetchImpl(url, { headers });
      if (!resp.ok) {
        throw new Error(`CoinGecko HTTP ${resp.status}`);
      }
      const data = await resp.json();
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error("Empty CoinGecko response");
      }
      cachedMarkets = data;
      cachedAt = now;
      return { raw: data, source: "coingecko-live" };
    } catch {
      return { raw: CURATED_FALLBACK_TOKENS, source: "fallback-cache" };
    }
  }

  function sendJson(res, statusCode, payload) {
    res.writeHead(statusCode, {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end(JSON.stringify(payload));
  }

  return http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      });
      res.end();
      return;
    }

    const urlObj = new URL(req.url || "/", "http://localhost");
    const pathname = urlObj.pathname;

    if (req.method === "GET" && pathname === "/health") {
      sendJson(res, 200, {
        ok: true,
        service: "seekerradar-proxy",
        attribution: COINGECKO_ATTRIBUTION,
        hasApiKeyConfigured: Boolean(apiKey),
        receiptsCount: receipts.length,
      });
      return;
    }

    if (req.method === "GET" && pathname === "/api/radar") {
      const limit = Number(urlObj.searchParams.get("limit") || "15");
      const minRank = Number(urlObj.searchParams.get("minRank") || "1");
      const { raw, source } = await loadSolanaMarkets();
      sendJson(res, 200, normalizeMarkets(raw, { minRank, limit, source }));
      return;
    }

    if (req.method === "GET" && pathname.startsWith("/api/token/")) {
      const tokenId = decodeURIComponent(pathname.slice("/api/token/".length));
      const { raw, source } = await loadSolanaMarkets();
      const full = normalizeMarkets(raw, { minRank: 1, limit: 50, source });
      const found = full.tokens.find((t) => t.id === tokenId || t.symbol.toLowerCase() === tokenId.toLowerCase());
      if (!found) {
        sendJson(res, 404, { error: "token_not_found", tokenId });
        return;
      }
      sendJson(res, 200, { source, attribution: COINGECKO_ATTRIBUTION, token: found });
      return;
    }

    if (req.method === "POST" && pathname === "/api/receipt") {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 32_768) {
          sendJson(res, 413, { error: "payload_too_large" });
          return;
        }
      }
      try {
        const parsed = JSON.parse(body || "{}");
        if (!parsed.pubkey || !parsed.signalId || !parsed.signatureBase64) {
          sendJson(res, 400, { error: "missing_required_fields" });
          return;
        }
        const entry = {
          id: `rcpt_${receipts.length + 1}`,
          pubkey: String(parsed.pubkey),
          signalId: String(parsed.signalId),
          signatureBase64: String(parsed.signatureBase64),
          cluster: String(parsed.cluster || "devnet"),
          recordedAt: new Date().toISOString(),
        };
        receipts.push(entry);
        sendJson(res, 201, { ok: true, receipt: entry });
      } catch {
        sendJson(res, 400, { error: "invalid_json" });
      }
      return;
    }

    sendJson(res, 404, { error: "not_found" });
  });
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("server.mjs")) {
  const port = Number(process.env.PORT || 8787);
  const server = createProxyServer();
  server.listen(port, "0.0.0.0", () => {
    console.log(`SeekerRadar CoinGecko Proxy listening on http://0.0.0.0:${port}`);
  });
}
