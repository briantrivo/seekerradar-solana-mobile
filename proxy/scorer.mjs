/**
 * Deterministic long-tail Solana token breakout & risk scorer using CoinGecko metrics.
 */

export const COINGECKO_ATTRIBUTION = "Powered by CoinGecko";

export const CURATED_FALLBACK_TOKENS = [
  {
    id: "jupiter-exchange-solana",
    symbol: "jup",
    name: "Jupiter",
    current_price: 1.08,
    market_cap: 1458000000,
    market_cap_rank: 78,
    total_volume: 265000000,
    price_change_percentage_24h: 8.4,
    ath_change_percentage: -46.1,
  },
  {
    id: "raydium",
    symbol: "ray",
    name: "Raydium",
    current_price: 4.92,
    market_cap: 1310000000,
    market_cap_rank: 86,
    total_volume: 194000000,
    price_change_percentage_24h: 11.2,
    ath_change_percentage: -70.8,
  },
  {
    id: "jito-governance-token",
    symbol: "jto",
    name: "Jito",
    current_price: 3.45,
    market_cap: 960000000,
    market_cap_rank: 109,
    total_volume: 148000000,
    price_change_percentage_24h: 9.7,
    ath_change_percentage: -42.5,
  },
  {
    id: "kamino",
    symbol: "kmno",
    name: "Kamino",
    current_price: 0.145,
    market_cap: 198000000,
    market_cap_rank: 298,
    total_volume: 42500000,
    price_change_percentage_24h: 14.6,
    ath_change_percentage: -38.0,
  },
  {
    id: "drift-protocol",
    symbol: "drift",
    name: "Drift Protocol",
    current_price: 1.42,
    market_cap: 365000000,
    market_cap_rank: 204,
    total_volume: 74000000,
    price_change_percentage_24h: 12.1,
    ath_change_percentage: -44.9,
  },
  {
    id: "orca",
    symbol: "orca",
    name: "Orca",
    current_price: 4.18,
    market_cap: 223000000,
    market_cap_rank: 274,
    total_volume: 51200000,
    price_change_percentage_24h: 7.3,
    ath_change_percentage: -79.2,
  },
  {
    id: "tensor",
    symbol: "tnsr",
    name: "Tensor",
    current_price: 0.64,
    market_cap: 80000000,
    market_cap_rank: 488,
    total_volume: 23400000,
    price_change_percentage_24h: 16.8,
    ath_change_percentage: -71.5,
  },
  {
    id: "pyth-network",
    symbol: "pyth",
    name: "Pyth Network",
    current_price: 0.43,
    market_cap: 1550000000,
    market_cap_rank: 74,
    total_volume: 118000000,
    price_change_percentage_24h: 4.8,
    ath_change_percentage: -63.1,
  },
];

export function scoreLongTailToken(token) {
  const mcap = Math.max(1, Number(token.market_cap) || 1);
  const vol = Math.max(0, Number(token.total_volume) || 0);
  const pct24 = Number(token.price_change_percentage_24h) || 0;
  const rank = Number(token.market_cap_rank) || 999;

  const turnover = vol / mcap;
  const momentumTerm = Math.max(0, Math.min(35, (pct24 + 5) * 1.4));
  const turnoverTerm = Math.max(0, Math.min(40, turnover * 160));
  const longTailBonus = rank >= 200 ? 25 : rank >= 100 ? 18 : 10;
  const breakoutScore = Math.round(Math.min(100, momentumTerm + turnoverTerm + longTailBonus));

  let riskLevel = "MODERATE";
  if (turnover > 0.35 || Math.abs(pct24) > 20) {
    riskLevel = "HIGH";
  } else if (mcap >= 500_000_000 && turnover >= 0.05) {
    riskLevel = "LOW";
  }

  const checklist = [
    {
      label: "24h Turnover >= 5%",
      passed: turnover >= 0.05,
      value: `${(turnover * 100).toFixed(1)}%`,
    },
    {
      label: "Long-Tail Rank (> 100)",
      passed: rank > 100,
      value: `#${rank}`,
    },
    {
      label: "Positive 24h Momentum",
      passed: pct24 > 0,
      value: `${pct24 >= 0 ? "+" : ""}${pct24.toFixed(2)}%`,
    },
  ];

  return {
    id: String(token.id || ""),
    symbol: String(token.symbol || "").toUpperCase(),
    name: String(token.name || token.symbol || "Unknown"),
    priceUsd: Number(token.current_price) || 0,
    marketCapUsd: mcap,
    marketCapRank: rank,
    volume24hUsd: vol,
    change24hPct: pct24,
    turnoverRatio: Number(turnover.toFixed(4)),
    breakoutScore,
    riskLevel,
    checklist,
    image: token.image || null,
  };
}

export function normalizeMarkets(rawTokens, { minRank = 1, limit = 15, source = "coingecko-live" } = {}) {
  const safeList = Array.isArray(rawTokens) ? rawTokens : [];
  const scored = safeList
    .map(scoreLongTailToken)
    .filter((t) => t.marketCapRank >= minRank)
    .sort((a, b) => b.breakoutScore - a.breakoutScore || b.turnoverRatio - a.turnoverRatio)
    .slice(0, Math.max(1, Math.min(50, limit)));

  return {
    source,
    attribution: COINGECKO_ATTRIBUTION,
    generatedAt: new Date().toISOString(),
    count: scored.length,
    tokens: scored,
  };
}
