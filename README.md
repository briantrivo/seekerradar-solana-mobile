# SeekerRadar — Native Solana Seeker Long-Tail Alpha Radar

> Native **Expo / React Native Android** app built for **Long Tail: A CoinGecko API Hackathon on Solana (Seeker Mobile Track)**. Combines real-time CoinGecko Solana ecosystem liquidity/breakout analytics with **Solana Mobile Wallet Adapter (MWA)** cryptographic signal receipts and on-chain Devnet Memo anchoring — with **zero API keys bundled in the APK**.

## Installable Android APK (GitHub Release)
- **Download Latest APK:** `https://github.com/briantrivo/seekerradar-solana-mobile/releases/latest` (`SeekerRadar-v1.0.0.apk`, built reproducibly on GitHub Actions from native Android Gradle project `npx expo prebuild --platform android`).
- Compatible with **Solana Seeker**, any Android device, or **Android Emulator + Solana Mobile Fake Wallet** (`cluster: solana:devnet`).

---

## How CoinGecko API Is Used
1. All CoinGecko requests (`/api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem...`) run through the companion **Node.js backend proxy (`proxy/server.mjs`)**, keeping `COINGECKO_API_KEY` (`x-cg-demo-api-key` / `x-cg-pro-api-key`) strictly server-side with `30s` in-memory caching.
2. `proxy/scorer.mjs` computes a deterministic `0–100` **Breakout Score**, 24h turnover ratio (`total_volume / market_cap`), long-tail rank bonus (`rank > 100`), and 3-point risk checklist (`LOW` / `MODERATE` / `HIGH`).
3. Every screen displaying market data renders mandatory **"Powered by CoinGecko"** attribution.

## How Solana Mobile Is Used
1. Built cleanly on **Expo (`expo ~52`) + React Native (`0.76`)** using **`@solana-mobile/mobile-wallet-adapter-protocol-web3js`** (`transact`) — **not** a wrapped PWA/WebView.
2. **MWA `authorize` (`solana:devnet`):** Connects directly to Seeker Seed Vault / Phantom / Solflare / Solana Mobile Fake Wallet and retrieves Devnet SOL balance.
3. **MWA `signMessages`:** Generates a signed Proof-of-Signal receipt (`SeekerRadar Signal Receipt | <SYMBOL> | Score=<N>`) verified and logged by `POST /api/receipt`.
4. **MWA `signAndSendTransactions`:** Anchors selected token breakout signals to Solana Devnet via the SPL Memo program (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`).

---

## Local Setup & Verification

### 1. Run Backend CoinGecko Proxy & Tests
```bash
cp .env.example .env
# Optional: set COINGECKO_API_KEY in .env
cd proxy
npm test
npm start
```

### 2. Run Native Android Mobile Client
```bash
cd mobile
npm install --legacy-peer-deps
npm run lint
npx expo run:android
```

## Project Structure
- `proxy/server.mjs` — Server-side CoinGecko proxy + `/api/radar`, `/api/token/:id`, `/api/receipt`
- `proxy/scorer.mjs` — Deterministic long-tail liquidity/breakout scoring engine
- `proxy/test.mjs` — Unit & HTTP integration tests (`node --test`)
- `mobile/App.js` — Native React Native Paper + Solana Mobile Wallet Adapter UI
- `mobile/src/radarLogic.js` — Client feed adapter (proxy-first, zero bundled secrets)
- `.github/workflows/build-apk.yml` — Automated Android Gradle `.apk` build & GitHub Release publisher
