import browser from "webextension-polyfill";
import type { Network, AccountMeta, Token, TxRecord, VaultData, WalletGroup } from "../types";

async function get<T>(key: string): Promise<T | undefined> {
    const result = await browser.storage.local.get(key);
    return result[key] as T | undefined;
}

function set(items: Record<string, unknown>): Promise<void> {
    return browser.storage.local.set(items);
}

async function getSession<T>(key: string): Promise<T | undefined> {
    try {
        const result = await browser.storage.session.get(key);
        return result[key] as T | undefined;
    } catch { return undefined; }
}

function setSession(items: Record<string, unknown>): Promise<void> {
    try { return browser.storage.session.set(items); } catch { return Promise.resolve(); }
}

function removeSession(keys: string[]): Promise<void> {
    try { return browser.storage.session.remove(keys); } catch { return Promise.resolve(); }
}

export const storage = {
    // Legacy single-vault (kept for migration)
    getVault:            () => get<VaultData>("vault"),
    setVault:            (v: VaultData) => set({ vault: v }),
    getAccounts:         () => get<AccountMeta[]>("accounts"),
    setAccounts:         (a: AccountMeta[]) => set({ accounts: a }),

    // Multi-wallet
    getWallets:          () => get<WalletGroup[]>("wallets"),
    setWallets:          (w: WalletGroup[]) => set({ wallets: w }),
    getSelectedWalletId: () => get<string>("selectedWalletId"),
    setSelectedWalletId: (id: string) => set({ selectedWalletId: id }),

    getNetworks:         () => get<Network[]>("networks"),
    setNetworks:         (n: Network[]) => set({ networks: n }),
    getSelectedNetwork:  () => get<string>("selectedNetwork"),
    setSelectedNetwork:  (id: string) => set({ selectedNetwork: id }),
    getSelectedAccount:  () => get<string>("selectedAccount"),
    setSelectedAccount:  (addr: string) => set({ selectedAccount: addr }),
    getTokens:           () => get<Token[]>("tokens"),
    setTokens:           (t: Token[]) => set({ tokens: t }),
    getHistory:          (addr: string, networkId: string) => get<TxRecord[]>(`history_${addr}_${networkId}`),
    setHistory:          (addr: string, networkId: string, h: TxRecord[]) => set({ [`history_${addr}_${networkId}`]: h }),
    getConnectedSites:   () => get<Record<string, string[]>>("connectedSites"),
    setConnectedSites:   (s: Record<string, string[]>) => set({ connectedSites: s }),
    getAutoLockMs:       () => get<number>("autoLockMs"),
    setAutoLockMs:       (ms: number) => set({ autoLockMs: ms }),
    getRpcTimeout:       () => get<number>("rpcTimeout"),
    setRpcTimeout:       (ms: number) => set({ rpcTimeout: ms }),
    getDebugLogs:        () => get<boolean>("debugLogs"),
    setDebugLogs:        (on: boolean) => set({ debugLogs: on }),
    getHideAmounts:      () => get<boolean>("hideAmounts"),
    setHideAmounts:      (on: boolean) => set({ hideAmounts: on }),
    getMnemonicBackedUp: () => get<boolean>("mnemonicBackedUp"),
    setMnemonicBackedUp: (on: boolean) => set({ mnemonicBackedUp: on }),
    // TODO: error logs and analytics need to be implemented in future
    // getAnalytics:        () => get<boolean>("analytics"),
    // setAnalytics:        (on: boolean) => set({ analytics: on }),
    clearAll:            () => browser.storage.local.clear(),

    // Session (cleared when browser closes)
    getSessionPw:        () => getSession<string>("sessionPw"),
    getSessionActivity:  () => getSession<number>("sessionActivity"),
    setSession:          (pw: string) => setSession({ sessionPw: pw, sessionActivity: Date.now() }),
    touchSession:        () => setSession({ sessionActivity: Date.now() }),
    clearSession:        () => removeSession(["sessionPw", "sessionActivity"]),
};
