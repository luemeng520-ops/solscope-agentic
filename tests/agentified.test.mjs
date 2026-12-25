// Unit and runtime integration tests for SolScope Agentic.
// Run: node --test "e:\aaa赚钱\agentic-web-challenge\solscope-agentic\tests\*.test.mjs"
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ActionRegistry } from "../runtime/actions.js";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";
import { buildToolTable, runAgent } from "../runtime/runner.js";
import { TraceBus } from "../runtime/trace.js";
import { SolanaData } from "../js/solana-data.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { StubDocument } from "./stub_document.mjs";
import { StubOption } from "./stub_option.mjs";
import { ScriptedModel } from "./scripted_model.mjs";

const NETWORK_NAME = "solscope_agentic";
const BASE = "http://localhost:8088";
const CALL_BUDGET = 16000;

globalThis.document = StubDocument.fromHtml(
  await readFile(new URL("../index.html", import.meta.url), "utf8"),
  `${BASE}/`
);
globalThis.Option = StubOption;

const { App } = await import("../script.js");
const { registerActions } = await import("../site-actions.js");
const { AssistantMount } = await import("../site.js");

async function loadBundle() {
  const config = JSON.parse(await readFile(new URL(`../${NETWORK_NAME}.network.json`, import.meta.url), "utf8"));
  const manifest = JSON.parse(await readFile(new URL("../agent-manifest.json", import.meta.url), "utf8"));
  return { config, manifest, network: new AgentNetwork(config, NETWORK_NAME) };
}

async function makeRegistry() {
  const registry = new ActionRegistry();
  await registerActions({
    register: registry.register.bind(registry, { base: BASE, network: NETWORK_NAME }),
  });
  return registry;
}

function makeContext(loaded, registry, model, confirm) {
  return {
    network: loaded.network,
    manifest: loaded.manifest,
    actions: registry,
    baseOrigin: BASE,
    displayOrigin: new URL(BASE).host,
    trace: new TraceBus(),
    isTop: true,
    frontMan: loaded.network.findFrontMan(),
    history: [],
    llm: model,
    confirmWebsiteActions: confirm,
  };
}

test("SolanaData.resolveMint handles curated symbols, valid mints, and invalid input", () => {
  const pyusd = SolanaData.resolveMint("pyusd");
  assert.equal(pyusd.ok, true);
  assert.equal(pyusd.mint, "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo");
  assert.equal(pyusd.curated.regulatedIssuer, "PayPal / Paxos Trust Company");

  const custom = SolanaData.resolveMint("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
  assert.equal(custom.ok, true);
  assert.equal(custom.curated.symbol, "BONK");

  const bad = SolanaData.resolveMint("not-a-mint!@#");
  assert.equal(bad.ok, false);
  assert.match(bad.reason, /invalid/i);

  const empty = SolanaData.resolveMint("");
  assert.equal(empty.ok, false);
});

test("SolanaData.scoreAccountData scores BONK 100/100 LOW and PYUSD Token-2022 extensions accurately", () => {
  const bonkAccount = {
    owner: SolanaData.SPL_TOKEN_PROGRAM,
    data: { parsed: { info: { mintAuthority: null, freezeAuthority: null, decimals: 5, supply: "1000" } } },
  };
  const bonkScore = SolanaData.scoreAccountData(
    "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
    bonkAccount,
    SolanaData.curatedBySymbol("BONK")
  );
  assert.equal(bonkScore.ok, true);
  assert.equal(bonkScore.standard, "SPL Token");
  assert.equal(bonkScore.securityScore, 100);
  assert.equal(bonkScore.riskTier, "LOW");
  assert.equal(bonkScore.findings.length, 0);

  const pyusdAccount = {
    owner: SolanaData.TOKEN_2022_PROGRAM,
    data: {
      parsed: {
        info: {
          mintAuthority: "Auth111111111111111111111111111111111111111",
          freezeAuthority: "Frz1111111111111111111111111111111111111111",
          decimals: 6,
          supply: "999999",
          extensions: [
            { extension: "mintCloseAuthority" },
            { extension: "permanentDelegate" },
            { extension: "transferFeeConfig" },
            { extension: "confidentialTransferMint" },
            { extension: "confidentialTransferFeeConfig" },
            { extension: "transferHook" },
            { extension: "metadataPointer" },
            { extension: "tokenMetadata" },
          ],
        },
      },
    },
  };
  const pyusdScore = SolanaData.scoreAccountData(
    "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
    pyusdAccount,
    SolanaData.curatedBySymbol("PYUSD")
  );
  assert.equal(pyusdScore.ok, true);
  assert.equal(pyusdScore.standard, "Token-2022");
  assert.equal(pyusdScore.securityScore, 0);
  assert.equal(pyusdScore.riskTier, "CRITICAL");
  assert.equal(pyusdScore.extensions.length, 8);
  assert.match(pyusdScore.complianceNote, /PayPal/);
});

test("Network validates cleanly and system prompt + tool definitions stay within CALL_BUDGET", async () => {
  const loaded = await loadBundle();
  const validation = validateNetwork(loaded.network);
  assert.deepEqual(validation.errors, [], `Validation errors: ${JSON.stringify(validation.errors)}`);

  const registry = await makeRegistry();
  const model = new ScriptedModel([]);
  const ctx = makeContext(loaded, registry, model, async () => true);

  for (const spec of loaded.config.tools || []) {
    if (spec.toolbox) continue;
    const table = await buildToolTable(ctx, spec, [], null);
    const instLen = (spec.instructions || "").length;
    const toolsJsonLen = JSON.stringify(table.schemas || []).length;
    const total = instLen + toolsJsonLen;
    console.log(`  budget ${spec.name}: inst=${instLen} + tools=${toolsJsonLen} = ${total} / ${CALL_BUDGET}`);
    assert.ok(total <= CALL_BUDGET, `${spec.name} exceeds CALL_BUDGET: ${total} > ${CALL_BUDGET}`);
  }
});

test("All 6 site actions enforce validation, version check, and irreversible confirmation dialog", async () => {
  const emptyCheck = App.page.checkClearWatchlist({ expectedVersion: 0 });
  assert.equal(emptyCheck.ok, false);
  assert.match(emptyCheck.reason, /empty/i);

  const badAdd = App.page.addToWatchlist({ query: "INVALID!!!", minScoreAlert: 50 });
  assert.equal(badAdd.ok, false);

  const badScore = App.page.addToWatchlist({ query: "BONK", minScoreAlert: 150 });
  assert.equal(badScore.ok, false);

  const added = App.page.addToWatchlist({ query: "JUP", minScoreAlert: 80, note: "DEX leader" });
  assert.equal(added.ok, true);
  assert.equal(added.watchlistVersion, 1);

  const dup = App.page.addToWatchlist({ query: "JUP", minScoreAlert: 80 });
  assert.equal(dup.ok, false);

  const stale = App.page.checkClearWatchlist({ expectedVersion: 0 });
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /version/i);

  const dialog = AssistantMount.dialogContent({
    action: "clear_watchlist",
    origin: BASE,
    effect: "irreversible",
    arguments: { expectedVersion: 1 },
  });
  assert.equal(dialog.refusal, undefined);
  assert.equal(dialog.confirm, "Clear watchlist");
  assert.equal(dialog.decline, "Keep watchlist");
  assert.match(dialog.details["Tokens to remove"], /JUP/);

  const refusalDialog = AssistantMount.dialogContent({
    action: "clear_watchlist",
    origin: BASE,
    effect: "irreversible",
    arguments: { expectedVersion: 0 },
  });
  assert.match(refusalDialog.refusal, /version/i);

  const cleared = App.page.clearWatchlist({ expectedVersion: 1 });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.clearedCount, 1);
  assert.equal(App.page.getState().watchlist.length, 0);

  // Add then remove path
  const added2 = App.page.addToWatchlist({ query: "USDC", minScoreAlert: 50 });
  assert.equal(added2.ok, true);
  const removed = App.page.removeFromWatchlist({ query: "USDC" });
  assert.equal(removed.ok, true);
  assert.equal(removed.count, 0);
  const rmMiss = App.page.removeFromWatchlist({ query: "USDC" });
  assert.equal(rmMiss.ok, false);
});

test("Bridge exposes only public read actions with wildcard callerOrigins", async () => {
  const bridgeRegistry = new ActionRegistry();
  await registerBridgeActions({
    register: bridgeRegistry.register.bind(bridgeRegistry, { base: BASE, network: NETWORK_NAME }),
  });
  const catalog = bridgeRegistry.catalog({ base: BASE, network: NETWORK_NAME });
  const names = catalog.map((a) => a.name).sort();
  assert.deepEqual(names, ["audit_solana_token", "compare_tokens", "get_site_state"]);

  for (const item of catalog) {
    const entry = bridgeRegistry.entries.get(item.ref);
    assert.equal(entry.effect, "read");
    assert.equal(entry.availability, "bridge");
    assert.deepEqual(entry.callerOrigins, ["*"]);
  }

  const stateRef = catalog.find((a) => a.name === "get_site_state").ref;
  const state = await bridgeRegistry.entries.get(stateRef).execute({});
  assert.equal(state.siteName, "SolScope Agentic");
  assert.equal(state.curatedTokens.length, 10);
  assert.equal("watchlist" in state, false);
});

test("Front agent runs website_get_site_state via ScriptedModel and stays inside CALL_BUDGET", async () => {
  const loaded = await loadBundle();
  const registry = await makeRegistry();
  const model = new ScriptedModel([
    { tool: "website_get_site_state", arguments: {} },
    { text: "SolScope Agentic tracks 10 curated Solana tokens and cannot execute swaps." },
  ]);
  const ctx = makeContext(loaded, registry, model, async () => false);
  const res = await runAgent(ctx, loaded.network.findFrontMan(), "What tokens are curated?", null, []);
  const text = typeof res === "string" ? res : JSON.stringify(res);
  assert.match(text, /SolScope Agentic/);

  const firstCall = model.calls[0];
  const sysLen = firstCall.messages.find((m) => m.role === "system")?.content?.length || 0;
  const toolsLen = JSON.stringify(firstCall.tools || []).length;
  console.log(`  LIVE CALL BUDGET solscope_analyst: system=${sysLen} + tools=${toolsLen} = ${sysLen + toolsLen} / ${CALL_BUDGET}`);
  assert.ok(sysLen + toolsLen <= CALL_BUDGET, `Call budget exceeded: ${sysLen + toolsLen} > ${CALL_BUDGET}`);

  const toolNames = model.toolNames(0);
  assert.ok(toolNames.includes("website_get_site_state"));
  assert.ok(toolNames.includes("website_audit_solana_token"));
  assert.ok(toolNames.includes("website_compare_tokens"));
  assert.ok(toolNames.includes("watchlist_steward"));
  assert.equal(toolNames.includes("website_clear_watchlist"), false, "Irreversible action must stay isolated on watchlist_steward");

  const toolResult = model.toolResults(1)[0];
  assert.equal(toolResult.result.curatedTokens.length, 10);
});
