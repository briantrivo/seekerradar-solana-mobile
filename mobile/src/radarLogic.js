const DEFAULT_PROXY_URL = "http://10.0.2.2:8787";
const COINGECKO_PUBLIC_URL =
  "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=volume_desc&per_page=30&page=1&sparkline=false&price_change_percentage=24h";

const OFFLINE_DEMO_TOKENS = [
  {
    id: "kamino",
    symbol: "KMNO",
    name: "Kamino",
    priceUsd: 0.145,
    marketCapUsd: 198000000,
    marketCapRank: 298,
    volume24hUsd: 42500000,
    change24hPct: 14.6,
    turnoverRatio: 0.2146,
    breakoutScore: 87,
    riskLevel: "MODERATE",
    checklist: [
      { label: "24h Turnover >= 5%", passed: true, value: "21.5%" },
      { label: "Long-Tail Rank (> 100)", passed: true, value: "#298" },
      { label: "Positive 24h Momentum", passed: true, value: "+14.60%" },
    ],
  },
  {
    id: "tensor",
    symbol: "TNSR",
    name: "Tensor",
    priceUsd: 0.64,
    marketCapUsd: 80000000,
    marketCapRank: 488,
    volume24hUsd: 23400000,
    change24hPct: 16.8,
    turnoverRatio: 0.2925,
    breakoutScore: 96,
    riskLevel: "MODERATE",
    checklist: [
      { label: "24h Turnover >= 5%", passed: true, value: "29.3%" },
      { label: "Long-Tail Rank (> 100)", passed: true, value: "#488" },
      { label: "Positive 24h Momentum", passed: true, value: "+16.80%" },
    ],
  },
  {
    id: "drift-protocol",
    symbol: "DRIFT",
    name: "Drift Protocol",
    priceUsd: 1.42,
    marketCapUsd: 365000000,
    marketCapRank: 204,
    volume24hUsd: 74000000,
    change24hPct: 12.1,
    turnoverRatio: 0.2027,
    breakoutScore: 81,
    riskLevel: "MODERATE",
    checklist: [
      { label: "24h Turnover >= 5%", passed: true, value: "20.3%" },
      { label: "Long-Tail Rank (> 100)", passed: true, value: "#204" },
      { label: "Positive 24h Momentum", passed: true, value: "+12.10%" },
    ],
  },
];

function scoreRawCoin(t) {
  const mcap = Math.max(1, Number(t.market_cap) || 1);
  const vol = Math.max(0, Number(t.total_volume) || 0);
  const pct24 = Number(t.price_change_percentage_24h) || 0;
  const rank = Number(t.market_cap_rank) || 999;
  const turnover = vol / mcap;
  const momentumTerm = Math.max(0, Math.min(35, (pct24 + 5) * 1.4));
  const turnoverTerm = Math.max(0, Math.min(40, turnover * 160));
  const longTailBonus = rank >= 200 ? 25 : rank >= 100 ? 18 : 10;
  const breakoutScore = Math.round(Math.min(100, momentumTerm + turnoverTerm + longTailBonus));
  let riskLevel = "MODERATE";
  if (turnover > 0.35 || Math.abs(pct24) > 20) riskLevel = "HIGH";
  else if (mcap >= 500_000_000 && turnover >= 0.05) riskLevel = "LOW";

  return {
    id: String(t.id || ""),
    symbol: String(t.symbol || "").toUpperCase(),
    name: String(t.name || t.symbol || ""),
    priceUsd: Number(t.current_price) || 0,
    marketCapUsd: mcap,
    marketCapRank: rank,
    volume24hUsd: vol,
    change24hPct: pct24,
    turnoverRatio: Number(turnover.toFixed(4)),
    breakoutScore,
    riskLevel,
    checklist: [
      { label: "24h Turnover >= 5%", passed: turnover >= 0.05, value: `${(turnover * 100).toFixed(1)}%` },
      { label: "Long-Tail Rank (> 100)", passed: rank > 100, value: `#${rank}` },
      { label: "Positive 24h Momentum", passed: pct24 > 0, value: `${pct24 >= 0 ? "+" : ""}${pct24.toFixed(2)}%` },
    ],
  };
}

function getProxyBaseUrl() {
  return (typeof process !== "undefined" && process.env && process.env.EXPO_PUBLIC_PROXY_URL) || DEFAULT_PROXY_URL;
}

async function fetchRadarFeed({ minRank = 100, limit = 15 } = {}) {
  const proxyBase = getProxyBaseUrl();
  try {
    const res = await fetch(`${proxyBase}/api/radar?minRank=${minRank}&limit=${limit}`);
    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.tokens) && json.tokens.length > 0) {
        return json;
      }
    }
  } catch {
    // Fallback to direct public CoinGecko endpoint (zero API key bundled!)
  }

  try {
    const cg = await fetch(COINGECKO_PUBLIC_URL);
    if (cg.ok) {
      const raw = await cg.json();
      const tokens = raw
        .map(scoreRawCoin)
        .filter((t) => t.marketCapRank >= minRank)
        .sort((a, b) => b.breakoutScore - a.breakoutScore)
        .slice(0, limit);
      return {
        source: "coingecko-public",
        attribution: "Powered by CoinGecko",
        tokens,
      };
    }
  } catch {
    // Fallback deterministic cache when device is offline
  }

  return {
    source: "offline-cache",
    attribution: "Powered by CoinGecko",
    tokens: OFFLINE_DEMO_TOKENS.filter((t) => t.marketCapRank >= minRank),
  };
}

module.exports = {
  DEFAULT_PROXY_URL,
  scoreRawCoin,
  fetchRadarFeed,
};
