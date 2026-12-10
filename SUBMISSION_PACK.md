# Superteam Earn Submission Pack — SeekerRadar (Long Tail CoinGecko: Seeker Mobile Apps)

- **Listing URL:** `https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data` (`submissionId: 7289febd-d47e-4edd-b5a2-29e2fb9957b4`, SUBMITTED `10/12/2026`)
- **Track:** **Long Tail: Seeker Mobile Apps** (`$6,250 USDC` + `8` Solana Seeker Devices · Deadline `16/12/2026 06:59 VN`)
- **Project Name:** `SeekerRadar — Native Solana Seeker Long-Tail Alpha Radar`
- **GitHub Repository:** `https://github.com/briantrivo/seekerradar-solana-mobile`
- **Android APK Download (GitHub Release v1.0.0):** `https://github.com/briantrivo/seekerradar-solana-mobile/releases/tag/v1.0.0` (`SeekerRadar-v1.0.0.apk`, `42,742,846` bytes)
- **Wallet / Profile:** Solana `yLaWYxjZyDs5NFjzKzcZJ7ktg9Pm1vCtGQtouX12PnL` | X `@BrianAstronixa`
- **Screenshots (`1280x720`):**
  - `screenshots/seekerradar_hero_1280x720.png`
  - `screenshots/seekerradar_mwa_1280x720.png`
- **Demo Video (`<= 3m`, `1920x1080`):**
  - `https://youtu.be/SLskuDIZXa0` (Public — `AstronixA Global`, uploaded from `demo/seekerradar_demo_1080p.mp4`)

## Short Description / Summary
Native **Expo (`~52`) + React Native (`0.76`)** Android application built specifically for the **Solana Seeker** under **Long Tail: A CoinGecko API Hackathon on Solana**. Combines real-time CoinGecko Solana ecosystem liquidity/breakout analytics through a server-side Node.js proxy (zero bundled API secrets) with **Solana Mobile Wallet Adapter (`@solana-mobile/mobile-wallet-adapter-protocol-web3js`)** cryptographic Proof-of-Signal receipts and on-chain Devnet SPL Memo anchoring.

## How CoinGecko API Is Used
1. Companion Node.js backend proxy (`proxy/server.mjs`) fetches `/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem...`, keeping `COINGECKO_API_KEY` (`x-cg-demo-api-key` / `x-cg-pro-api-key`) strictly server-side with `30s` caching, with direct CoinGecko public endpoint fallback and mandatory **"Powered by CoinGecko"** attribution.
2. `proxy/scorer.mjs` computes a deterministic `0–100` **Breakout Score** using 24h turnover ratio (`total_volume / market_cap`), long-tail rank bonus (`rank > 100`), and 24h momentum, plus a 3-point risk checklist (`LOW` / `MODERATE` / `HIGH`).

## Verification
- Backend tests (`node --test proxy/test.mjs`): `3/3 PASS`
- Mobile check (`npm run lint`): `Syntax & logic check OK`
- Automated Android Gradle CI build (`.github/workflows/build-apk.yml`): `SeekerRadar-v1.0.0.apk` built & released cleanly at GitHub Release `v1.0.0`.
