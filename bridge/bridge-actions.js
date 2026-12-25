// Public read-only actions shared with peer agent sites via the action bridge.
// Imports only pure SolanaData (zero DOM dependency).
import { SolanaData } from "../js/solana-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.readStateAction());
    actions.register(BridgeActions.auditTokenAction());
    actions.register(BridgeActions.compareTokensAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read SolScope Agentic's curated Solana tokens, risk rubric, partner links, and unsupported capabilities. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readState,
    };
  }

  static readState() {
    return {
      siteName: SolanaData.SITE_NAME,
      rpcEndpoint: SolanaData.RPC_ENDPOINT,
      curatedTokens: SolanaData.CURATED_TOKENS,
      riskRubric: SolanaData.RISK_RUBRIC,
      partners: SolanaData.PARTNERS,
      notSupported: SolanaData.NOT_SUPPORTED,
    };
  }

  static auditTokenAction() {
    return {
      name: "audit_solana_token",
      description: "Audit a public Solana token symbol or mint live via Solana mainnet RPC and DexScreener. Returns security score, Token-2022 extensions, and liquidity.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
      execute: (args) => SolanaData.auditToken(args.query),
    };
  }

  static compareTokensAction() {
    return {
      name: "compare_tokens",
      description: "Compare 2 to 4 public Solana tokens side by side on standard, security score, risk tier, extensions, and liquidity.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
      execute: (args) => SolanaData.compareTokens(args.queries),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
