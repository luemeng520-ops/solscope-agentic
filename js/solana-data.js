// Pure data and live Solana RPC / DexScreener logic for SolScope Agentic.
// Zero DOM access at import time so both script.js and bridge/bridge-actions.js
// can import this module cleanly.

export class SolanaData {
  static SITE_NAME = "SolScope Agentic";
  static RPC_ENDPOINT = "https://solana-rpc.publicnode.com";
  static DEXSCREENER_BASE = "https://api.dexscreener.com/latest/dex/tokens/";
  static SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
  static TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

  static CURATED_TOKENS = [
    {
      symbol: "SOL",
      name: "Wrapped SOL",
      mint: "So11111111111111111111111111111111111111112",
      standard: "SPL Token",
      category: "Native",
      regulatedIssuer: null,
    },
    {
      symbol: "USDC",
      name: "USD Coin",
      mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      standard: "SPL Token",
      category: "Stablecoin",
      regulatedIssuer: "Circle Internet Financial",
    },
    {
      symbol: "PYUSD",
      name: "PayPal USD",
      mint: "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
      standard: "Token-2022",
      category: "Stablecoin",
      regulatedIssuer: "PayPal / Paxos Trust Company",
    },
    {
      symbol: "USDT",
      name: "Tether USD",
      mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
      standard: "SPL Token",
      category: "Stablecoin",
      regulatedIssuer: "Tether Operations Limited",
    },
    {
      symbol: "BONK",
      name: "Bonk",
      mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
      standard: "SPL Token",
      category: "Community",
      regulatedIssuer: null,
    },
    {
      symbol: "JUP",
      name: "Jupiter",
      mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      standard: "SPL Token",
      category: "DeFi",
      regulatedIssuer: null,
    },
    {
      symbol: "WIF",
      name: "dogwifhat",
      mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
      standard: "SPL Token",
      category: "Community",
      regulatedIssuer: null,
    },
    {
      symbol: "RAY",
      name: "Raydium",
      mint: "4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R",
      standard: "SPL Token",
      category: "DeFi",
      regulatedIssuer: null,
    },
    {
      symbol: "JTO",
      name: "Jito",
      mint: "jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL",
      standard: "SPL Token",
      category: "DeFi",
      regulatedIssuer: null,
    },
    {
      symbol: "PENGU",
      name: "Pudgy Penguins",
      mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
      standard: "SPL Token",
      category: "Community",
      regulatedIssuer: null,
    },
  ];

  static RISK_RUBRIC = {
    mintAuthority: { penalty: 25, label: "Active mint authority (inflation risk)" },
    freezeAuthority: { penalty: 20, label: "Active freeze authority (blacklist risk)" },
    permanentDelegate: { penalty: 35, label: "Permanent delegate (balance seizure risk)" },
    transferHook: { penalty: 25, label: "Transfer hook (custom transfer execution)" },
    mintCloseAuthority: { penalty: 20, label: "Mint close authority (mint can be closed)" },
    transferFeeConfig: { penalty: 15, label: "Transfer fee config (hidden tax risk)" },
    defaultAccountState: { penalty: 15, label: "Default account state (accounts may start frozen)" },
    nonTransferable: { penalty: 15, label: "Non-transferable (soulbound / unsellable)" },
    confidentialTransferMint: { penalty: 10, label: "Confidential transfers enabled" },
  };

  static PARTNERS = [
    {
      name: "Agent Customs",
      url: "https://montbaga.github.io/agent-customs/",
      networkUrl: "https://montbaga.github.io/agent-customs/agent_customs",
      purpose: "Inspect another Open Agentic Website for prompt-injection or unsafe actions before running it.",
    },
  ];

  static NOT_SUPPORTED = [
    "Executing token swaps or trades",
    "Connecting private wallets or signing transactions",
    "Holding custody of user funds",
    "Financial or investment advice",
    "Guaranteeing a token cannot lose value",
  ];

  static curatedBySymbol(symbol) {
    const key = String(symbol || "").trim().toUpperCase();
    return SolanaData.CURATED_TOKENS.find((t) => t.symbol === key) || null;
  }

  static curatedByMint(mint) {
    const key = String(mint || "").trim();
    return SolanaData.CURATED_TOKENS.find((t) => t.mint === key) || null;
  }

  static resolveMint(query) {
    const raw = String(query || "").trim();
    if (!raw) {
      return { ok: false, reason: "Provide a token symbol (e.g. PYUSD, BONK) or Solana mint address." };
    }
    const bySym = SolanaData.curatedBySymbol(raw);
    if (bySym) {
      return { ok: true, mint: bySym.mint, curated: bySym };
    }
    const byMint = SolanaData.curatedByMint(raw);
    if (byMint) {
      return { ok: true, mint: byMint.mint, curated: byMint };
    }
    if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(raw)) {
      return { ok: true, mint: raw, curated: null };
    }
    return {
      ok: false,
      reason: `Unrecognized symbol or invalid Solana base58 mint: "${raw.slice(0, 60)}".`,
    };
  }

  static scoreAccountData(mint, accountValue, curated = null) {
    if (!accountValue) {
      return {
        ok: false,
        reason: `Mint account ${mint} was not found on Solana mainnet.`,
      };
    }

    const owner = accountValue.owner || "";
    const isToken2022 = owner === SolanaData.TOKEN_2022_PROGRAM;
    const isSpl = owner === SolanaData.SPL_TOKEN_PROGRAM;
    const standard = isToken2022 ? "Token-2022" : isSpl ? "SPL Token" : `Unknown (${owner.slice(0, 8)}...)`;

    const parsedInfo = accountValue?.data?.parsed?.info || {};
    const mintAuthority = parsedInfo.mintAuthority || null;
    const freezeAuthority = parsedInfo.freezeAuthority || null;
    const decimals = typeof parsedInfo.decimals === "number" ? parsedInfo.decimals : null;
    const supplyRaw = parsedInfo.supply ?? null;
    const rawExts = Array.isArray(parsedInfo.extensions) ? parsedInfo.extensions : [];
    const extNames = rawExts.map((e) => (typeof e === "string" ? e : e?.extension || "unknown")).filter(Boolean);

    let score = 100;
    const findings = [];

    if (!isSpl && !isToken2022) {
      score = 0;
      findings.push({
        key: "invalidProgram",
        severity: "CRITICAL",
        penalty: 100,
        detail: "Account is not owned by the SPL Token or Token-2022 program.",
      });
    } else {
      if (mintAuthority) {
        const w = SolanaData.RISK_RUBRIC.mintAuthority;
        score -= w.penalty;
        findings.push({ key: "mintAuthority", severity: "HIGH", penalty: w.penalty, detail: `${w.label} (${mintAuthority.slice(0, 8)}...)` });
      }
      if (freezeAuthority) {
        const w = SolanaData.RISK_RUBRIC.freezeAuthority;
        score -= w.penalty;
        findings.push({ key: "freezeAuthority", severity: "HIGH", penalty: w.penalty, detail: `${w.label} (${freezeAuthority.slice(0, 8)}...)` });
      }
      for (const ext of extNames) {
        const rule = SolanaData.RISK_RUBRIC[ext];
        if (rule) {
          score -= rule.penalty;
          findings.push({
            key: ext,
            severity: rule.penalty >= 25 ? "CRITICAL" : "MEDIUM",
            penalty: rule.penalty,
            detail: rule.label,
          });
        }
      }
    }

    score = Math.max(0, Math.min(100, score));
    const riskTier = score >= 80 ? "LOW" : score >= 50 ? "MODERATE" : score >= 25 ? "HIGH" : "CRITICAL";

    const known = curated || SolanaData.curatedByMint(mint);
    const regulatedIssuer = known?.regulatedIssuer || null;
    const complianceNote = regulatedIssuer
      ? `Issued by regulated entity (${regulatedIssuer}). Freeze/delegate/hook extensions on regulated stablecoins are standard compliance controls, unlike unverified memecoins.`
      : null;

    return {
      ok: true,
      mint,
      symbol: known?.symbol || null,
      name: known?.name || null,
      category: known?.category || null,
      standard,
      decimals,
      supplyRaw,
      mintAuthority,
      freezeAuthority,
      extensions: extNames,
      securityScore: score,
      riskTier,
      findings,
      regulatedIssuer,
      complianceNote,
    };
  }

  static async fetchJsonWithTimeout(url, options = {}, fetchImpl = fetch, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetchImpl(url, { ...options, signal: controller.signal });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      return await resp.json();
    } finally {
      clearTimeout(timer);
    }
  }

  static pickBestSolanaPair(dexJson, mint = "") {
    const pairs = Array.isArray(dexJson?.pairs) ? dexJson.pairs : [];
    const solPairs = pairs.filter((p) => p?.chainId === "solana");
    const baseMatches = mint
      ? solPairs.filter((p) => String(p?.baseToken?.address || "").toLowerCase() === mint.toLowerCase())
      : solPairs;
    const active = baseMatches.filter((p) => Number(p?.volume?.h24 || 0) > 0);
    const list = active.length ? active : baseMatches.length ? baseMatches : solPairs.length ? solPairs : pairs;
    if (!list.length) return null;
    list.sort((a, b) => Number(b?.volume?.h24 || 0) - Number(a?.volume?.h24 || 0) || Number(b?.liquidity?.usd || 0) - Number(a?.liquidity?.usd || 0));
    const top = list[0];
    return {
      symbol: top?.baseToken?.symbol || null,
      name: top?.baseToken?.name || null,
      dexId: top?.dexId || null,
      priceUsd: top?.priceUsd ? Number(top.priceUsd) : null,
      liquidityUsd: top?.liquidity?.usd ? Number(top.liquidity.usd) : null,
      volume24hUsd: top?.volume?.h24 ? Number(top.volume.h24) : null,
      priceChange24hPct: top?.priceChange?.h24 != null ? Number(top.priceChange.h24) : null,
      pairUrl: top?.url || null,
    };
  }

  static async auditToken(query, fetchImpl = fetch) {
    const resolved = SolanaData.resolveMint(query);
    if (!resolved.ok) {
      return { ok: false, reason: resolved.reason, field: "query" };
    }
    const { mint, curated } = resolved;

    const rpcBody = JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getAccountInfo",
      params: [mint, { encoding: "jsonParsed" }],
    });

    const [rpcRes, dexRes] = await Promise.allSettled([
      SolanaData.fetchJsonWithTimeout(
        SolanaData.RPC_ENDPOINT,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: rpcBody,
        },
        fetchImpl
      ),
      SolanaData.fetchJsonWithTimeout(
        `${SolanaData.DEXSCREENER_BASE}${encodeURIComponent(mint)}`,
        { method: "GET" },
        fetchImpl
      ),
    ]);

    const rpcOk = rpcRes.status === "fulfilled" && !rpcRes.value?.error;
    const dexOk = dexRes.status === "fulfilled";

    if (!rpcOk && !dexOk) {
      return {
        ok: false,
        reason: "Live Solana RPC and DexScreener lookup unavailable right now.",
      };
    }

    let security = null;
    if (rpcOk) {
      security = SolanaData.scoreAccountData(mint, rpcRes.value?.result?.value || null, curated);
      if (!security.ok && !dexOk) {
        return { ok: false, reason: security.reason };
      }
    }

    const market = dexOk ? SolanaData.pickBestSolanaPair(dexRes.value, mint) : null;
    const symbol = curated?.symbol || security?.symbol || market?.symbol || mint.slice(0, 6);
    const name = curated?.name || security?.name || market?.name || symbol;

    return {
      ok: true,
      auditedAt: new Date().toISOString(),
      source: {
        rpc: rpcOk ? SolanaData.RPC_ENDPOINT : "unavailable",
        dexscreener: dexOk ? "api.dexscreener.com" : "unavailable",
      },
      mint,
      symbol,
      name,
      category: curated?.category || null,
      standard: security?.ok ? security.standard : "unavailable",
      securityScore: security?.ok ? security.securityScore : null,
      riskTier: security?.ok ? security.riskTier : "UNKNOWN",
      mintAuthority: security?.ok ? security.mintAuthority : null,
      freezeAuthority: security?.ok ? security.freezeAuthority : null,
      extensions: security?.ok ? security.extensions : [],
      findings: security?.ok ? security.findings : [],
      regulatedIssuer: security?.regulatedIssuer || curated?.regulatedIssuer || null,
      complianceNote: security?.complianceNote || null,
      market,
    };
  }

  static async compareTokens(queries, fetchImpl = fetch) {
    if (!Array.isArray(queries) || queries.length < 2 || queries.length > 4) {
      return { ok: false, reason: "Provide 2 to 4 token symbols or mint addresses to compare.", field: "queries" };
    }
    const unique = [];
    for (const q of queries) {
      const s = String(q || "").trim();
      if (!s) {
        return { ok: false, reason: "Token entries cannot be empty.", field: "queries" };
      }
      unique.push(s);
    }
    const results = await Promise.all(unique.map((q) => SolanaData.auditToken(q, fetchImpl)));
    const succeeded = results.filter((r) => r.ok);
    if (!succeeded.length) {
      return { ok: false, reason: "None of the requested tokens could be audited live right now." };
    }
    return {
      ok: true,
      count: results.length,
      results,
    };
  }
}
