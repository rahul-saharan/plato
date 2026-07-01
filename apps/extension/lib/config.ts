import type { Network } from "../types";

export function fmt2(value: string): string {
    const n = parseFloat(value);
    if (isNaN(n)) return value;
    return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ── Timing ────────────────────────────────────────────────────────────────────
export const AUTO_LOCK_MS          = 20 * 60 * 1000;
export const BALANCE_CACHE_TTL_MS  = 30_000;
export const RECEIPT_POLL_INTERVAL = 3_000;
export const RECEIPT_POLL_MAX      = 40;
export const DEFAULT_RPC_TIMEOUT   = 15_000;

// ── Gas ───────────────────────────────────────────────────────────────────────
export const GAS_BUFFER_NUM = 12n;
export const GAS_BUFFER_DEN = 10n;

// ── Backup confirmation ─────────────────────────────────────────────────────────
export const BACKUP_CONFIRM_PHRASE = "I have saved my mnemonic phrase to a secure place";
export const BACKUP_CONFIRM_WORD = "SAVED";

// ── UI colors ─────────────────────────────────────────────────────────────────
export const TOKEN_COLORS: string[] = [
    "#2775CA", "#5470C6", "#7B3FE4", "#2A5ADA",
    "#E8831A", "#2DAA57", "#C93B3B", "#E8A020",
];

export const NETWORK_COLORS: string[] = [
    "#00B4D8", "#7B3FE4", "#E8831A", "#2DAA57",
    "#E91E8C", "#F3BA2F", "#28A0F0", "#C93B3B",
    "#8247E5", "#5470C6",
];

// ── Default networks ──────────────────────────────────────────────────────────
export const DEFAULT_NETWORKS: Network[] = [
    {
        id: "ethereum", name: "Ethereum Mainnet", shortName: "Ethereum",
        color: "#627EEA", chainId: "1",
        rpcUrl: "https://ethereum.publicnode.com",
        symbol: "ETH", explorerUrl: "https://etherscan.io", builtIn: true,
    },
    {
        id: "polygon", name: "Polygon", shortName: "Polygon",
        color: "#8247E5", chainId: "137",
        rpcUrl: "https://polygon-bor-rpc.publicnode.com",
        symbol: "POL", explorerUrl: "https://polygonscan.com", builtIn: true,
    },
    {
        id: "bnb", name: "BNB Chain", shortName: "BNB",
        color: "#F3BA2F", chainId: "56",
        rpcUrl: "https://bsc-dataseed.binance.org",
        symbol: "BNB", explorerUrl: "https://bscscan.com", builtIn: true,
    },
    {
        id: "arbitrum", name: "Arbitrum One", shortName: "Arbitrum",
        color: "#28A0F0", chainId: "42161",
        rpcUrl: "https://arb1.arbitrum.io/rpc",
        symbol: "ETH", explorerUrl: "https://arbiscan.io", builtIn: true,
    },
    {
        id: "base", name: "Base", shortName: "Base",
        color: "#0052FF", chainId: "8453",
        rpcUrl: "https://mainnet.base.org",
        symbol: "ETH", explorerUrl: "https://basescan.org", builtIn: true,
    },
];
