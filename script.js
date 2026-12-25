// SolScope Agentic page controller.
// Exports App with static App.page so site-actions.js, site.js, and the manual UI
// share one state store and validation layer.
import { SolanaData } from "./js/solana-data.js";

const STORAGE_KEY = "solscope_agentic_watchlist_v1";

class SolScopePage {
  constructor() {
    this.watchlist = this.loadWatchlist();
    this.watchlistVersion = 0;
    this.lastAudit = null;
    this.lastComparison = null;
  }

  loadWatchlist() {
    try {
      if (typeof localStorage === "undefined") return [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveWatchlist() {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.watchlist));
      }
    } catch {
      // Ignore storage quota or sandbox restrictions.
    }
  }

  getState() {
    return {
      siteName: SolanaData.SITE_NAME,
      rpcEndpoint: SolanaData.RPC_ENDPOINT,
      curatedTokens: SolanaData.CURATED_TOKENS.map((t) => ({
        symbol: t.symbol,
        name: t.name,
        mint: t.mint,
        standard: t.standard,
        category: t.category,
        regulatedIssuer: t.regulatedIssuer,
      })),
      riskRubric: SolanaData.RISK_RUBRIC,
      partners: SolanaData.PARTNERS,
      notSupported: SolanaData.NOT_SUPPORTED,
      watchlist: this.watchlist.map((item) => ({ ...item })),
      watchlistVersion: this.watchlistVersion,
      lastAudit: this.lastAudit ? { ...this.lastAudit } : null,
    };
  }

  async auditToken(query) {
    const res = await SolanaData.auditToken(query);
    if (res.ok) {
      this.lastAudit = res;
      this.renderAuditResult(res);
    } else {
      this.renderAuditError(res.reason);
    }
    return res;
  }

  async compareTokens(queries) {
    const res = await SolanaData.compareTokens(queries);
    if (res.ok) {
      this.lastComparison = res;
      this.renderComparison(res);
    }
    return res;
  }

  addToWatchlist({ query, minScoreAlert = 70, note = "" } = {}) {
    const resolved = SolanaData.resolveMint(query);
    if (!resolved.ok) {
      return { ok: false, reason: resolved.reason, field: "query" };
    }
    const threshold = Number(minScoreAlert);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      return { ok: false, reason: "minScoreAlert must be an integer between 0 and 100.", field: "minScoreAlert" };
    }
    const { mint, curated } = resolved;
    if (this.watchlist.some((w) => w.mint === mint)) {
      return {
        ok: false,
        reason: `${curated?.symbol || mint.slice(0, 8)} is already in your watchlist.`,
        field: "query",
      };
    }
    const cleanNote = String(note || "").trim().slice(0, 120);
    const item = {
      symbol: curated?.symbol || mint.slice(0, 6),
      name: curated?.name || "Custom Token",
      mint,
      minScoreAlert: Math.round(threshold),
      note: cleanNote,
      addedAt: new Date().toISOString(),
    };
    this.watchlist.push(item);
    this.watchlistVersion += 1;
    this.saveWatchlist();
    this.renderWatchlist();
    return {
      ok: true,
      watchlistVersion: this.watchlistVersion,
      item: { ...item },
      count: this.watchlist.length,
    };
  }

  removeFromWatchlist({ query } = {}) {
    const raw = String(query || "").trim();
    if (!raw) {
      return { ok: false, reason: "Provide a token symbol or mint address to remove.", field: "query" };
    }
    const upper = raw.toUpperCase();
    const idx = this.watchlist.findIndex((w) => w.mint === raw || String(w.symbol).toUpperCase() === upper);
    if (idx === -1) {
      return { ok: false, reason: `Token "${raw}" is not in your watchlist.`, field: "query" };
    }
    const [removed] = this.watchlist.splice(idx, 1);
    this.watchlistVersion += 1;
    this.saveWatchlist();
    this.renderWatchlist();
    return {
      ok: true,
      watchlistVersion: this.watchlistVersion,
      removed: { ...removed },
      count: this.watchlist.length,
    };
  }

  checkClearWatchlist({ expectedVersion } = {}) {
    if (this.watchlist.length === 0) {
      return { ok: false, reason: "Your watchlist is already empty." };
    }
    if (typeof expectedVersion !== "number" || expectedVersion !== this.watchlistVersion) {
      return {
        ok: false,
        reason: `Watchlist changed since last read (expected version ${expectedVersion}, current version ${this.watchlistVersion}). Read the latest state and try again.`,
      };
    }
    return {
      ok: true,
      count: this.watchlist.length,
      symbols: this.watchlist.map((w) => w.symbol).join(", "),
      expectedVersion: this.watchlistVersion,
    };
  }

  clearWatchlist({ expectedVersion } = {}) {
    const check = this.checkClearWatchlist({ expectedVersion });
    if (!check.ok) {
      return check;
    }
    const clearedCount = this.watchlist.length;
    this.watchlist = [];
    this.watchlistVersion += 1;
    this.saveWatchlist();
    this.renderWatchlist();
    return {
      ok: true,
      clearedCount,
      watchlistVersion: this.watchlistVersion,
    };
  }

  fmtUsd(value) {
    if (value == null || !Number.isFinite(value)) return "N/A";
    if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
    if (value >= 1e6) return `$${(value / 1e6).toFixed(2)}M`;
    if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
    if (value >= 1) return `$${value.toFixed(4)}`;
    return `$${value.toFixed(6)}`;
  }

  tierClass(tier) {
    const map = { LOW: "tier-low", MODERATE: "tier-mod", HIGH: "tier-high", CRITICAL: "tier-crit" };
    return map[tier] || "tier-unk";
  }

  renderAuditError(message) {
    if (typeof document === "undefined") return;
    const panel = document.getElementById("audit-result");
    if (!panel) return;
    panel.innerHTML = "";
    const p = document.createElement("p");
    p.className = "error-banner";
    p.textContent = message;
    panel.append(p);
  }

  renderAuditResult(r) {
    if (typeof document === "undefined") return;
    const panel = document.getElementById("audit-result");
    if (!panel) return;
    panel.innerHTML = "";

    const header = document.createElement("div");
    header.className = "result-header";

    const titleWrap = document.createElement("div");
    const h3 = document.createElement("h3");
    h3.textContent = `${r.name} (${r.symbol})`;
    const mintEl = document.createElement("code");
    mintEl.className = "mint-code";
    mintEl.textContent = r.mint;
    titleWrap.append(h3, mintEl);

    const scoreBadge = document.createElement("div");
    scoreBadge.className = `score-badge ${this.tierClass(r.riskTier)}`;
    const scoreNum = document.createElement("span");
    scoreNum.className = "score-num";
    scoreNum.textContent = r.securityScore == null ? "N/A" : `${r.securityScore}`;
    const scoreLbl = document.createElement("span");
    scoreLbl.className = "score-lbl";
    scoreLbl.textContent = `/100 · ${r.riskTier}`;
    scoreBadge.append(scoreNum, scoreLbl);
    header.append(titleWrap, scoreBadge);

    const meta = document.createElement("div");
    meta.className = "metrics-grid";
    const cards = [
      ["Token Standard", r.standard],
      ["Mint Authority", r.mintAuthority ? "ACTIVE" : "Revoked"],
      ["Freeze Authority", r.freezeAuthority ? "ACTIVE" : "Revoked"],
      ["Price (USD)", r.market?.priceUsd != null ? this.fmtUsd(r.market.priceUsd) : "N/A"],
      ["Liquidity (USD)", r.market?.liquidityUsd != null ? this.fmtUsd(r.market.liquidityUsd) : "N/A"],
      ["24h Volume", r.market?.volume24hUsd != null ? this.fmtUsd(r.market.volume24hUsd) : "N/A"],
    ];
    for (const [k, v] of cards) {
      const card = document.createElement("div");
      card.className = "metric-card";
      const label = document.createElement("span");
      label.className = "metric-label";
      label.textContent = k;
      const val = document.createElement("strong");
      val.className = "metric-val";
      val.textContent = v;
      card.append(label, val);
      meta.append(card);
    }

    panel.append(header, meta);

    if (r.complianceNote) {
      const note = document.createElement("p");
      note.className = "compliance-note";
      note.textContent = `Regulated Issuer Note: ${r.complianceNote}`;
      panel.append(note);
    }

    const extWrap = document.createElement("div");
    extWrap.className = "ext-wrap";
    const extTitle = document.createElement("strong");
    extTitle.textContent = r.extensions?.length
      ? `Token-2022 Extensions (${r.extensions.length}): `
      : "Token-2022 Extensions: None";
    extWrap.append(extTitle);
    for (const ext of r.extensions || []) {
      const chip = document.createElement("span");
      chip.className = "ext-chip";
      chip.textContent = ext;
      extWrap.append(chip);
    }
    panel.append(extWrap);

    if (r.findings?.length) {
      const ul = document.createElement("ul");
      ul.className = "findings-list";
      for (const f of r.findings) {
        const li = document.createElement("li");
        li.textContent = `[${f.severity} -${f.penalty}] ${f.detail}`;
        ul.append(li);
      }
      panel.append(ul);
    } else if (r.securityScore === 100) {
      const okMsg = document.createElement("p");
      okMsg.className = "ok-banner";
      okMsg.textContent = "Clean: mint and freeze authorities revoked, zero risky Token-2022 extensions detected.";
      panel.append(okMsg);
    }
  }

  renderComparison(comp) {
    if (typeof document === "undefined") return;
    const panel = document.getElementById("compare-result");
    if (!panel) return;
    panel.innerHTML = "";
    const table = document.createElement("table");
    table.className = "compare-table";
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    for (const col of ["Token", "Standard", "Score", "Tier", "Liquidity", "24h Vol"]) {
      const th = document.createElement("th");
      th.textContent = col;
      hr.append(th);
    }
    thead.append(hr);
    const tbody = document.createElement("tbody");
    for (const r of comp.results) {
      const tr = document.createElement("tr");
      const vals = r.ok
        ? [
            r.symbol,
            r.standard,
            r.securityScore == null ? "N/A" : `${r.securityScore}/100`,
            r.riskTier,
            this.fmtUsd(r.market?.liquidityUsd),
            this.fmtUsd(r.market?.volume24hUsd),
          ]
        : [r.reason, "-", "-", "ERROR", "-", "-"];
      for (const v of vals) {
        const td = document.createElement("td");
        td.textContent = v;
        tr.append(td);
      }
      tbody.append(tr);
    }
    table.append(thead, tbody);
    panel.append(table);
  }

  renderWatchlist() {
    if (typeof document === "undefined") return;
    const list = document.getElementById("watchlist-items");
    const verEl = document.getElementById("watchlist-version");
    const clearBtn = document.getElementById("clear-watchlist-btn");
    if (verEl) verEl.textContent = `v${this.watchlistVersion} · ${this.watchlist.length} token(s)`;
    if (clearBtn) clearBtn.disabled = this.watchlist.length === 0;
    if (!list) return;
    list.innerHTML = "";
    if (!this.watchlist.length) {
      const li = document.createElement("li");
      li.className = "empty-state";
      li.textContent = "No tokens watched yet. Add one manually or ask the SolScope assistant.";
      list.append(li);
      return;
    }
    for (const item of this.watchlist) {
      const li = document.createElement("li");
      li.className = "watch-row";
      const info = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = `${item.symbol}`;
      const detail = document.createElement("span");
      detail.className = "watch-meta";
      detail.textContent = ` · alert < ${item.minScoreAlert}/100${item.note ? ` · ${item.note}` : ""}`;
      info.append(strong, detail);
      const rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "btn-secondary btn-sm";
      rmBtn.textContent = "Remove";
      rmBtn.addEventListener("click", () => this.removeFromWatchlist({ query: item.mint }));
      li.append(info, rmBtn);
      list.append(li);
    }
  }

  bindDom() {
    if (typeof document === "undefined") return;
    const form = document.getElementById("audit-form");
    const input = document.getElementById("token-input");
    const status = document.getElementById("audit-status");
    if (form && input) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (status) status.textContent = "Auditing on Solana mainnet…";
        const res = await this.auditToken(input.value);
        if (status) status.textContent = res.ok ? `Audited ${res.symbol} live.` : res.reason;
      });
    }

    const pills = document.getElementById("quick-pills");
    if (pills) {
      for (const t of SolanaData.CURATED_TOKENS.slice(0, 6)) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pill-btn";
        b.textContent = t.symbol;
        b.addEventListener("click", async () => {
          if (input) input.value = t.symbol;
          if (status) status.textContent = `Auditing ${t.symbol} live…`;
          const res = await this.auditToken(t.symbol);
          if (status) status.textContent = res.ok ? `Audited ${res.symbol} live.` : res.reason;
        });
        pills.append(b);
      }
    }

    const addForm = document.getElementById("watch-form");
    const watchInput = document.getElementById("watch-input");
    const watchScore = document.getElementById("watch-score");
    const watchNote = document.getElementById("watch-note");
    const watchStatus = document.getElementById("watch-status");
    if (addForm && watchInput) {
      addForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const res = this.addToWatchlist({
          query: watchInput.value,
          minScoreAlert: watchScore ? Number(watchScore.value || 70) : 70,
          note: watchNote ? watchNote.value : "",
        });
        if (watchStatus) {
          watchStatus.textContent = res.ok ? `Added ${res.item.symbol} to watchlist.` : res.reason;
        }
        if (res.ok) {
          watchInput.value = "";
          if (watchNote) watchNote.value = "";
        }
      });
    }

    const clearBtn = document.getElementById("clear-watchlist-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        const res = this.clearWatchlist({ expectedVersion: this.watchlistVersion });
        if (watchStatus) {
          watchStatus.textContent = res.ok ? `Cleared ${res.clearedCount} token(s).` : res.reason;
        }
      });
    }

    this.renderWatchlist();
  }
}

export class App {
  static page = new SolScopePage();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.page.bindDom());
  } else {
    App.page.bindDom();
  }
}
