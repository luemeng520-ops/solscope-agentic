// Registers SolScope Agentic's local website actions with the browser runtime.
import { App } from "./script.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.auditTokenAction());
    actions.register(SiteActions.compareTokensAction());
    actions.register(SiteActions.addToWatchlistAction());
    actions.register(SiteActions.removeFromWatchlistAction());
    actions.register(SiteActions.clearWatchlistAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read curated Solana tokens, risk rubric, partner links, unsupported capabilities, current watchlist with watchlistVersion, and the latest audit result.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static auditTokenAction() {
    return {
      name: "audit_solana_token",
      description: "Audit a Solana token symbol (e.g. PYUSD, USDC, BONK, JUP, SOL) or mint address live via Solana mainnet RPC and DexScreener. Returns security score, Token-2022 extensions, and liquidity.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 64,
            description: "Token symbol or Solana base58 mint address.",
          },
        },
      },
      execute: (args) => App.page.auditToken(args.query),
    };
  }

  static compareTokensAction() {
    return {
      name: "compare_tokens",
      description: "Compare 2 to 4 Solana tokens side by side on token standard, security score, risk tier, Token-2022 extensions, liquidity, and 24h volume.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["queries"],
        properties: {
          queries: {
            type: "array",
            minItems: 2,
            maxItems: 4,
            items: { type: "string", minLength: 1, maxLength: 64 },
            description: "List of 2 to 4 token symbols or mint addresses.",
          },
        },
      },
      execute: (args) => App.page.compareTokens(args.queries),
    };
  }

  static addToWatchlistAction() {
    return {
      name: "add_to_watchlist",
      description: "Add a Solana token to the visitor's local watchlist when they ask. Returns updated watchlistVersion and item, or ok false with a reason.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 64,
            description: "Token symbol or Solana base58 mint address.",
          },
          minScoreAlert: {
            type: "integer",
            minimum: 0,
            maximum: 100,
            description: "Score alert threshold from 0 to 100 (default 70).",
          },
          note: {
            type: "string",
            maxLength: 120,
            description: "Optional short note.",
          },
        },
      },
      execute: (args) => App.page.addToWatchlist(args),
    };
  }

  static removeFromWatchlistAction() {
    return {
      name: "remove_from_watchlist",
      description: "Remove a token from the visitor's local watchlist by symbol or mint address. Returns updated watchlistVersion.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["query"],
        properties: {
          query: {
            type: "string",
            minLength: 1,
            maxLength: 64,
            description: "Token symbol or mint address currently in the watchlist.",
          },
        },
      },
      execute: (args) => App.page.removeFromWatchlist(args),
    };
  }

  static clearWatchlistAction() {
    return {
      name: "clear_watchlist",
      description: "Clear every token from the visitor's watchlist. In this turn, call website_get_site_state first and pass its current watchlistVersion as expectedVersion. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Latest watchlistVersion read in this turn.",
          },
        },
      },
      execute: (args) => App.page.clearWatchlist(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
