# SolScope Agentic

A browser-native **Open Agentic Website** (MVP Profile 0.3) that audits Solana SPL and Token-2022 tokens live directly inside the visitor's browser—with zero backend, zero wallet custody, pluggable BYOK inference, a cross-origin read action bridge, and peer linking to [Agent Customs](https://montbaga.github.io/agent-customs/).

Built for the **Open Agentic Web Challenge** on Devpost.

## Capabilities

- **Live On-Chain Security Audits** (`audit_solana_token`): Queries CORS-open Solana mainnet RPC (`https://solana-rpc.publicnode.com`) and DexScreener (`https://api.dexscreener.com`) directly from the browser. Scores mint/freeze authorities and Token-2022 extensions (`permanentDelegate`, `transferHook`, `mintCloseAuthority`, `transferFeeConfig`, etc.) while noting regulated stablecoin issuers (`USDC`, `PYUSD`, `USDT`).
- **Side-by-Side Comparison** (`compare_tokens`): Compares 2 to 4 tokens on standard, security score, risk tier, and liquidity.
- **Local Watchlist** (`add_to_watchlist`, `remove_from_watchlist`, `clear_watchlist`): Stored locally in browser `localStorage` with optimistic concurrency (`watchlistVersion`) and explicit browser confirmation before clearing via the specialist `watchlist_steward` agent.
- **Peer Interoperability**: Shares the three public read actions (`get_site_state`, `audit_solana_token`, `compare_tokens`) with any caller origin via `./bridge/action-bridge.html` and links to **Agent Customs** (`https://montbaga.github.io/agent-customs/agent_customs`) for inspecting other agentic websites before running them.

## Agent Network

- **`solscope_analyst`** (front agent): Lists `website_get_site_state`, `website_audit_solana_token`, `website_compare_tokens`, `website_add_to_watchlist`, `website_remove_from_watchlist`, `watchlist_steward`, and `https://montbaga.github.io/agent-customs/agent_customs`.
- **`watchlist_steward`** (specialist): Owns the irreversible `website_clear_watchlist` action plus `website_get_site_state`.

## Local Run & Verification

Requires **Node.js 22+**.

```shell
# Build and validate the agent network + discovery/bridge artifacts
node ../reference/skills/agentify-website/scripts/build_network.mjs ./solscope_agentic.hocon --manifest ./agent-manifest.json
node ../reference/skills/agentify-website/scripts/build_network.mjs ./solscope_agentic.hocon --manifest ./agent-manifest.json --check

# Run unit & runtime integration tests
node --test "./tests/*.test.mjs"

# Serve locally with CORS headers
node ../reference/skills/agentify-website/scripts/serve_site.mjs . --port 8088
```

Then run the official Stage-1 conformance check:

```shell
node ../reference/conformance/check_site.mjs http://127.0.0.1:8088/ --local-site --scripted-only
```

## Static Hosting

Deploy this folder as-is over HTTPS (for example GitHub Pages). Ensure `agent-manifest.json`, `solscope_agentic.network.json`, `links.json`, `agent-mcp.json`, and `./bridge/*` are served publicly with `Access-Control-Allow-Origin: *`.
