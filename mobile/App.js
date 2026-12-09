import React, { useEffect, useState, useCallback } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  MD3DarkTheme,
  PaperProvider,
  SegmentedButtons,
  Text,
} from "react-native-paper";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { Connection, PublicKey, Transaction, TransactionInstruction, clusterApiUrl } from "@solana/web3.js";
import { transact } from "@solana-mobile/mobile-wallet-adapter-protocol-web3js";
import { Buffer } from "buffer";
import { fetchRadarFeed, DEFAULT_PROXY_URL } from "./src/radarLogic";

const APP_IDENTITY = {
  name: "SeekerRadar",
  uri: "https://github.com/briantrivo/seekerradar-solana-mobile",
  icon: "favicon.ico",
};

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

const theme = {
  ...MD3DarkTheme,
  colors: {
    ...MD3DarkTheme.colors,
    primary: "#14F195",
    secondary: "#9945FF",
    background: "#0B1120",
    surface: "#111827",
  },
};

export default function App() {
  const [tab, setTab] = useState("radar");
  const [minRank, setMinRank] = useState(100);
  const [tokens, setTokens] = useState([]);
  const [source, setSource] = useState("loading");
  const [loading, setLoading] = useState(true);
  const [selectedToken, setSelectedToken] = useState(null);

  // Solana Mobile Wallet Adapter state
  const [walletAddress, setWalletAddress] = useState(null);
  const [authToken, setAuthToken] = useState(null);
  const [solBalance, setSolBalance] = useState(null);
  const [receiptLog, setReceiptLog] = useState([]);
  const [mwaBusy, setMwaBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Ready to connect Seeker / Fake Wallet on Solana Devnet");

  const loadFeed = useCallback(async () => {
    setLoading(true);
    const data = await fetchRadarFeed({ minRank, limit: 15 });
    setTokens(data.tokens || []);
    setSource(data.source || "coingecko");
    if (!selectedToken && data.tokens && data.tokens.length > 0) {
      setSelectedToken(data.tokens[0]);
    }
    setLoading(false);
  }, [minRank, selectedToken]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const refreshBalance = async (pubkeyStr) => {
    try {
      const conn = new Connection(clusterApiUrl("devnet"), "confirmed");
      const lamports = await conn.getBalance(new PublicKey(pubkeyStr));
      setSolBalance((lamports / 1e9).toFixed(4));
    } catch {
      setSolBalance("devnet-offline");
    }
  };

  const handleConnectMWA = async () => {
    setMwaBusy(true);
    setStatusMsg("Launching Mobile Wallet Adapter...");
    try {
      const result = await transact(async (wallet) => {
        const auth = await wallet.authorize({
          cluster: "solana:devnet",
          identity: APP_IDENTITY,
          auth_token: authToken || undefined,
        });
        const first = auth.accounts[0];
        const pubkey = new PublicKey(Buffer.from(first.address, "base64"));
        return { pubkey: pubkey.toBase58(), token: auth.auth_token };
      });
      setWalletAddress(result.pubkey);
      setAuthToken(result.token);
      setStatusMsg(`Connected Seeker MWA: ${result.pubkey.slice(0, 6)}...${result.pubkey.slice(-4)}`);
      await refreshBalance(result.pubkey);
    } catch (err) {
      setStatusMsg(`MWA connect error: ${err?.message || "Install Fake Wallet / Seeker MWA"}`);
    } finally {
      setMwaBusy(false);
    }
  };

  const handleSignSignalReceipt = async (tok) => {
    if (!tok) return;
    setMwaBusy(true);
    setStatusMsg(`Signing CoinGecko signal receipt for ${tok.symbol}...`);
    try {
      const msgText = `SeekerRadar Signal Receipt | ${tok.symbol} ($${tok.priceUsd}) | Score=${tok.breakoutScore} | ts=${Date.now()}`;
      const signed = await transact(async (wallet) => {
        const auth = await wallet.authorize({
          cluster: "solana:devnet",
          identity: APP_IDENTITY,
          auth_token: authToken || undefined,
        });
        const first = auth.accounts[0];
        const pubkey = new PublicKey(Buffer.from(first.address, "base64")).toBase58();
        const sigs = await wallet.signMessages({
          addresses: [first.address],
          payloads: [Buffer.from(msgText, "utf8")],
        });
        return { pubkey, token: auth.auth_token, sig: Buffer.from(sigs[0]).toString("base64") };
      });
      setWalletAddress(signed.pubkey);
      setAuthToken(signed.token);

      const proxyUrl = (process.env.EXPO_PUBLIC_PROXY_URL || DEFAULT_PROXY_URL) + "/api/receipt";
      fetch(proxyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pubkey: signed.pubkey,
          signalId: tok.id,
          signatureBase64: signed.sig,
          cluster: "devnet",
        }),
      }).catch(() => {});

      setReceiptLog((prev) => [{ symbol: tok.symbol, score: tok.breakoutScore, sig: signed.sig.slice(0, 18) + "..." }, ...prev]);
      setStatusMsg(`Signed MWA Proof-of-Signal for ${tok.symbol}!`);
    } catch (err) {
      setStatusMsg(`Sign error: ${err?.message || "MWA session cancelled"}`);
    } finally {
      setMwaBusy(false);
    }
  };

  const handleAnchorMemoTx = async () => {
    if (!selectedToken) return;
    setMwaBusy(true);
    setStatusMsg(`Sending Devnet SPL Memo for ${selectedToken.symbol}...`);
    try {
      const conn = new Connection(clusterApiUrl("devnet"), "confirmed");
      const { blockhash } = await conn.getLatestBlockhash();
      const txSig = await transact(async (wallet) => {
        const auth = await wallet.authorize({
          cluster: "solana:devnet",
          identity: APP_IDENTITY,
          auth_token: authToken || undefined,
        });
        const payer = new PublicKey(Buffer.from(auth.accounts[0].address, "base64"));
        const ix = new TransactionInstruction({
          keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
          programId: MEMO_PROGRAM_ID,
          data: Buffer.from(`SeekerRadar:${selectedToken.symbol}:${selectedToken.breakoutScore}`, "utf8"),
        });
        const tx = new Transaction({ recentBlockhash: blockhash, feePayer: payer }).add(ix);
        const res = await wallet.signAndSendTransactions({ transactions: [tx] });
        return res[0];
      });
      setStatusMsg(`Devnet Memo Sent: ${String(txSig).slice(0, 16)}...`);
    } catch (err) {
      setStatusMsg(`Tx error: ${err?.message || "Need devnet SOL or Fake Wallet"}`);
    } finally {
      setMwaBusy(false);
    }
  };

  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <SafeAreaView style={styles.container}>
          <StatusBar style="light" />
          <View style={styles.header}>
            <Text variant="headlineSmall" style={styles.title}>
              SeekerRadar
            </Text>
            <Chip compact icon="radar" style={styles.badge}>
              {source}
            </Chip>
          </View>

          <SegmentedButtons
            value={tab}
            onValueChange={setTab}
            style={styles.tabs}
            buttons={[
              { value: "radar", label: "Radar" },
              { value: "detail", label: "Signal Check" },
              { value: "wallet", label: "Seeker MWA" },
            ]}
          />

          <ScrollView contentContainerStyle={styles.scroll}>
            {tab === "radar" && (
              <View>
                <View style={styles.filterRow}>
                  <Button
                    mode={minRank === 100 ? "contained" : "outlined"}
                    compact
                    onPress={() => setMinRank(100)}
                  >
                    Long-Tail #100+
                  </Button>
                  <Button
                    mode={minRank === 1 ? "contained" : "outlined"}
                    compact
                    onPress={() => setMinRank(1)}
                  >
                    All Solana
                  </Button>
                  <Button mode="text" compact onPress={loadFeed}>
                    Refresh
                  </Button>
                </View>

                {loading ? (
                  <ActivityIndicator animating size="large" style={{ marginTop: 32 }} />
                ) : (
                  tokens.map((tok) => (
                    <Card
                      key={tok.id}
                      style={styles.card}
                      onPress={() => {
                        setSelectedToken(tok);
                        setTab("detail");
                      }}
                    >
                      <Card.Content style={styles.rowBetween}>
                        <View>
                          <Text variant="titleMedium" style={styles.boldWhite}>
                            {tok.symbol} · #{tok.marketCapRank}
                          </Text>
                          <Text variant="bodySmall" style={styles.muted}>
                            {tok.name} · Vol ${(tok.volume24hUsd / 1e6).toFixed(1)}M
                          </Text>
                        </View>
                        <View style={styles.alignRight}>
                          <Text variant="titleMedium" style={styles.green}>
                            Score {tok.breakoutScore}/100
                          </Text>
                          <Text variant="bodySmall" style={styles.muted}>
                            ${tok.priceUsd} ({tok.change24hPct >= 0 ? "+" : ""}
                            {tok.change24hPct.toFixed(2)}%)
                          </Text>
                        </View>
                      </Card.Content>
                    </Card>
                  ))
                )}
              </View>
            )}

            {tab === "detail" && selectedToken && (
              <Card style={styles.card}>
                <Card.Title
                  title={`${selectedToken.name} (${selectedToken.symbol})`}
                  subtitle={`Rank #${selectedToken.marketCapRank} · Risk: ${selectedToken.riskLevel}`}
                />
                <Card.Content>
                  <Text variant="headlineMedium" style={styles.green}>
                    Breakout Score: {selectedToken.breakoutScore}/100
                  </Text>
                  <Text variant="bodyMedium" style={styles.spacer}>
                    Price: ${selectedToken.priceUsd} | MCap: ${(selectedToken.marketCapUsd / 1e6).toFixed(1)}M | 24h Turnover:{" "}
                    {(selectedToken.turnoverRatio * 100).toFixed(1)}%
                  </Text>
                  {selectedToken.checklist.map((item) => (
                    <Chip
                      key={item.label}
                      icon={item.passed ? "check-circle" : "alert-circle"}
                      style={styles.checkChip}
                    >
                      {item.label}: {item.value}
                    </Chip>
                  ))}
                  <Button
                    mode="contained"
                    loading={mwaBusy}
                    onPress={() => handleSignSignalReceipt(selectedToken)}
                    style={styles.actionBtn}
                  >
                    Sign MWA Signal Receipt
                  </Button>
                </Card.Content>
              </Card>
            )}

            {tab === "wallet" && (
              <Card style={styles.card}>
                <Card.Title title="Solana Mobile Wallet Adapter" subtitle="Devnet · Fake Wallet & Seeker Compatible" />
                <Card.Content>
                  <Text variant="bodyMedium" style={styles.boldWhite}>
                    {walletAddress ? `Connected: ${walletAddress}` : "Not Connected"}
                  </Text>
                  {solBalance !== null && (
                    <Text variant="bodySmall" style={styles.green}>
                      Devnet Balance: {solBalance} SOL
                    </Text>
                  )}
                  <Text variant="bodySmall" style={styles.spacer}>
                    {statusMsg}
                  </Text>
                  <Button mode="contained" loading={mwaBusy} onPress={handleConnectMWA} style={styles.actionBtn}>
                    Authorize MWA Wallet
                  </Button>
                  <Button
                    mode="outlined"
                    loading={mwaBusy}
                    disabled={!selectedToken}
                    onPress={handleAnchorMemoTx}
                    style={styles.actionBtn}
                  >
                    Anchor Selected Signal On-Chain (Devnet Memo)
                  </Button>
                  {receiptLog.map((r, i) => (
                    <Text key={i} variant="bodySmall" style={styles.muted}>
                      Signed {r.symbol} ({r.score}/100) · {r.sig}
                    </Text>
                  ))}
                </Card.Content>
              </Card>
            )}

            <Text variant="labelSmall" style={styles.footer}>
              Powered by CoinGecko · Solana Mobile Stack (Devnet) · No keys bundled in APK
            </Text>
          </ScrollView>
        </SafeAreaView>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0B1120" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingTop: 8 },
  title: { color: "#14F195", fontWeight: "700" },
  badge: { backgroundColor: "#1E293B" },
  tabs: { marginHorizontal: 16, marginVertical: 10 },
  scroll: { paddingHorizontal: 16, paddingBottom: 32 },
  filterRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  card: { marginBottom: 10, backgroundColor: "#111827", borderColor: "#1F2937", borderWidth: 1 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  alignRight: { alignItems: "flex-end" },
  boldWhite: { color: "#F8FAFC", fontWeight: "700" },
  green: { color: "#14F195", fontWeight: "700" },
  muted: { color: "#94A3B8" },
  spacer: { marginVertical: 10, color: "#CBD5E1" },
  checkChip: { marginTop: 6, backgroundColor: "#1E293B" },
  actionBtn: { marginTop: 12 },
  footer: { textAlign: "center", color: "#64748B", marginTop: 20 },
});
