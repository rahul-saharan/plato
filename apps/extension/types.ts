export type Network = {
    id: string;
    name: string;
    shortName: string;
    color: string;
    chainId: string;
    rpcUrl: string;
    symbol: string;
    explorerUrl: string;
    builtIn?: boolean;
};

export type AccountMeta = {
    name: string;
    address: string;
    index: number;
    imported?: boolean;
};

export type WalletGroup = {
    id: string;
    name: string;
    vault: VaultData;
    accounts: AccountMeta[];
    importedVaults: Record<string, VaultData>;
};

export type Token = {
    id: string;
    symbol: string;
    name: string;
    contractAddress: string;
    decimals: number;
    color: string;
};

export type TokenWithBalance = Token & { balance: string };

export type TxRecord = {
    hash: string;
    from: string;
    to: string;
    value: string;
    symbol: string;
    networkId: string;
    status: "pending" | "confirmed" | "failed";
    timestamp: number;
    type: "send" | "receive" | "contract";
    data?: string;
    gasEstimate?: string;
    gasUsed?: string;
    tokenTransfer?: { recipient: string; amount: string; tokenSymbol: string; contractAddress: string };
};

export type DAppRequest = {
    id: string;
    origin: string;
    method: string;
    params: unknown[];
    tabId?: number;
};

export type VaultData = {
    salt: number[];
    iv: number[];
    data: number[];
};
