import assert from "node:assert/strict";
import test from "node:test";
import { COINGECKO_ATTRIBUTION, CURATED_FALLBACK_TOKENS, normalizeMarkets, scoreLongTailToken } from "./scorer.mjs";
import { createProxyServer } from "./server.mjs";

test("scoreLongTailToken computes bounded breakoutScore and riskLevel", () => {
  const scored = scoreLongTailToken({
    id: "tensor",
    symbol: "tnsr",
    name: "Tensor",
    current_price: 0.64,
    market_cap: 80_000_000,
    market_cap_rank: 488,
    total_volume: 23_400_000,
    price_change_percentage_24h: 16.8,
  });
  assert.equal(scored.symbol, "TNSR");
  assert.ok(scored.breakoutScore >= 70 && scored.breakoutScore <= 100);
  assert.equal(scored.riskLevel, "MODERATE");
  assert.equal(scored.checklist.length, 3);
});

test("normalizeMarkets filters by minRank and includes mandatory CoinGecko attribution", () => {
  const out = normalizeMarkets(CURATED_FALLBACK_TOKENS, { minRank: 100, limit: 4 });
  assert.equal(out.attribution, COINGECKO_ATTRIBUTION);
  assert.equal(out.count, 4);
  assert.ok(out.tokens.every((t) => t.marketCapRank >= 100));
});

test("proxy server keeps API key server-side, serves radar, token detail, and records MWA receipts", async () => {
  const secretKey = "DEMO-SECRET-KEY-NEVER-EXPOSED";
  let seenHeader = "";
  const mockFetch = async (_url, opts) => {
    seenHeader = opts.headers["x-cg-demo-api-key"] || "";
    return {
      ok: true,
      status: 200,
      json: async () => CURATED_FALLBACK_TOKENS,
    };
  };

  const server = createProxyServer({ apiKey: secretKey, fetchImpl: mockFetch, cacheTtlMs: 60_000 });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const h = await fetch(`${base}/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.hasApiKeyConfigured, true);
    assert.ok(!JSON.stringify(h).includes(secretKey));

    const radar = await fetch(`${base}/api/radar?minRank=100&limit=3`).then((r) => r.json());
    assert.equal(seenHeader, secretKey);
    assert.equal(radar.source, "coingecko-live");
    assert.equal(radar.attribution, "Powered by CoinGecko");
    assert.equal(radar.count, 3);
    assert.ok(!JSON.stringify(radar).includes(secretKey));

    const tok = await fetch(`${base}/api/token/tensor`).then((r) => r.json());
    assert.equal(tok.token.symbol, "TNSR");

    const rcpt = await fetch(`${base}/api/receipt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pubkey: "7xKXy9FakeSeekerPubkey11111111111111111111111",
        signalId: "tensor",
        signatureBase64: "c2lnbmF0dXJlLW1vY2s=",
      }),
    }).then((r) => r.json());
    assert.equal(rcpt.ok, true);
    assert.equal(rcpt.receipt.signalId, "tensor");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
