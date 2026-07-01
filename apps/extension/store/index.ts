import { create } from "zustand";
import { ethers } from "ethers";
import {
    generateMnemonic as _gen,
    validateMnemonic as _validate,
    deriveWallet,
    encryptMnemonic,
    decryptMnemonic,
} from "../lib/crypto";
import { storage } from "../lib/storage";
import { eth, setRpcTimeout as _setRpcTimeout, setDebugLogs as _setDebugLogs, debugLog } from "../lib/rpc";
import {
    DEFAULT_NETWORKS, TOKEN_COLORS, NETWORK_COLORS,
    AUTO_LOCK_MS, BALANCE_CACHE_TTL_MS,
    RECEIPT_POLL_INTERVAL, RECEIPT_POLL_MAX,
    GAS_BUFFER_NUM, GAS_BUFFER_DEN, DEFAULT_RPC_TIMEOUT,
} from "../lib/config";
import type { Network, AccountMeta, Token, TokenWithBalance, TxRecord, DAppRequest, VaultData, WalletGroup } from "../types";
import browser from "webextension-polyfill";

// ── In-memory secrets (cleared on lock) ──────────────────────────────────────
let _wallets   = new Map<string, ethers.HDNodeWallet | ethers.Wallet>();
let _mnemonics = new Map<string, string>();   // walletGroupId → mnemonic
let _password: string | null = null;
let _bgPort:   browser.Runtime.Port | null = null;
let _lockTimer: ReturnType<typeof setTimeout> | null = null;

const _balanceCache = new Map<string, { bal: string; at: number }>();
let _balanceFetching = false;

const ERC20 = new ethers.Interface([
    "function balanceOf(address) view returns (uint256)",
    "function name() view returns (string)",
    "function symbol() view returns (string)",
    "function decimals() view returns (uint8)",
]);

function connectBgPort(onRequest: (req: DAppRequest) => void) {
    try {
        _bgPort = browser.runtime.connect({ name: "popup" });
        _bgPort.onMessage.addListener((raw: unknown) => {
            const msg = raw as { type: string; payload: DAppRequest };
            if (msg.type === "DAPP_REQUEST") onRequest(msg.payload);
        });
        _bgPort.onDisconnect.addListener(() => { _bgPort = null; });
    } catch { /* dev — no extension context */ }
}

function resetLockTimer(lockFn: () => void, ms: number) {
    if (_lockTimer) clearTimeout(_lockTimer);
    if (ms <= 0) return;
    _lockTimer = setTimeout(lockFn, ms);
}

// ── Store type ────────────────────────────────────────────────────────────────
export type WalletStore = {
    status:          "loading" | "uninitialized" | "locked" | "unlocked";
    wallets:         WalletGroup[];
    activeWalletId:  string;
    accounts:        AccountMeta[];
    selectedAccount: string;
    networks:        Network[];
    selectedNetwork: Network;
    balance:         string;
    balanceLoading:  boolean;
    tokens:          TokenWithBalance[];
    history:         TxRecord[];
    pendingRequests: DAppRequest[];
    error:           string | null;
    activeTabOrigin: string | null;
    isTabConnected:  boolean;
    autoLockMs:      number;
    rpcTimeout:      number;
    debugLogs:       boolean;
    hideAmounts:     boolean;
    mnemonicBackedUp: boolean;
    // TODO: error logs and analytics need to be implemented in future
    // analytics:       boolean;

    init:               () => Promise<void>;
    checkTabConnection: () => Promise<void>;
    genMnemonic:     () => string;
    checkMnemonic:   (p: string) => boolean;
    createWallet:    (mnemonic: string, password: string, backedUp?: boolean) => Promise<void>;
    confirmMnemonicBackup: () => Promise<void>;
    unlockWallet:    (password: string) => Promise<boolean>;
    lockWallet:      () => void;
    updateActivity:  () => void;

    // Multi-wallet management
    addWallet:       (name: string, mnemonic: string) => Promise<void>;
    removeWallet:    (id: string) => Promise<void>;
    renameWallet:    (id: string, name: string) => Promise<void>;

    // Account management
    addAccount:      (walletId?: string, name?: string) => Promise<void>;
    importAccount:   (privateKey: string, walletId?: string) => Promise<void>;
    removeAccount:   (address: string) => Promise<void>;
    renameAccount:   (address: string, name: string) => Promise<void>;
    selectAccount:   (address: string) => Promise<void>;

    // Network management
    addNetwork:      (n: Network) => Promise<void>;
    updateNetwork:   (n: Network) => Promise<void>;
    removeNetwork:   (id: string) => Promise<void>;
    selectNetwork:   (id: string) => Promise<void>;

    fetchBalance:       () => Promise<void>;
    refreshBalance:     () => Promise<void>;
    fetchTokenBalances: () => Promise<void>;
    addToken:           (contractAddress: string) => Promise<void>;
    removeToken:        (contractAddress: string) => Promise<void>;

    sendTx:  (to: string, valueEth: string, data?: string, opts?: { gasLimit?: bigint; gasPrice?: bigint }, tokenTransfer?: { recipient: string; amount: string; tokenSymbol: string; contractAddress: string }) => Promise<string>;
    signTx:  (to: string, valueEth: string, data?: string) => Promise<string>;
    signMsg: (message: string) => Promise<string>;

    approveDApp:             (id: string, gasOpts?: { limit?: bigint; price?: bigint }) => Promise<{ hash?: string; result?: unknown }>;
    rejectDApp:              (id: string, reason?: string) => void;
    closeNotificationPopup:  () => void;
    disconnectSite:          (origin: string) => Promise<void>;
    changePassword:          (current: string, newPw: string) => Promise<boolean>;
    setAutoLock:             (ms: number) => Promise<void>;
    setRpcTimeout:           (ms: number) => Promise<void>;
    setDebugLogs:            (on: boolean) => Promise<void>;
    setHideAmounts:          (on: boolean) => Promise<void>;
    // TODO: error logs and analytics need to be implemented in future
    // setAnalytics:            (on: boolean) => Promise<void>;
    exportMnemonic:          (walletId: string, password: string) => Promise<string>;
    exportPrivateKey:        (address: string, password: string) => Promise<string>;
    setError:                (e: string | null) => void;
    patchTxFee:              (hash: string, networkId: string, fee: string) => Promise<void>;
    reset:                   () => Promise<void>;
};

// ── Helper: load wallets + network state from storage ─────────────────────────
async function loadBaseState() {
    let wallets = await storage.getWallets();

    if (!wallets) {
        const oldVault    = await storage.getVault();
        const oldAccounts = (await storage.getAccounts()) ?? [];
        if (!oldVault) return null;
        const group: WalletGroup = {
            id: "wallet_1", name: "Wallet 1",
            vault: oldVault as VaultData,
            accounts: oldAccounts,
            importedVaults: {},
        };
        wallets = [group];
        await storage.setWallets(wallets);
        await storage.setSelectedWalletId("wallet_1");
    }

    const [selectedWalletId, netId, accAddr, storedNetworks, tokens] = await Promise.all([
        storage.getSelectedWalletId(),
        storage.getSelectedNetwork(),
        storage.getSelectedAccount(),
        storage.getNetworks(),
        storage.getTokens(),
    ]);

    const walletId    = selectedWalletId ?? wallets[0]?.id ?? "";
    const activeGroup = wallets.find(w => w.id === walletId) ?? wallets[0];
    const networks    = storedNetworks ?? DEFAULT_NETWORKS;
    const selectedNet = networks.find(n => n.id === (netId ?? "ethereum")) ?? networks[0];
    const finalAddr   = accAddr ?? activeGroup?.accounts[0]?.address ?? "";
    const history     = (await storage.getHistory(finalAddr, selectedNet.id)) ?? [];

    return {
        wallets, walletId, activeGroup, networks, selectedNet,
        accAddr: finalAddr,
        tokens:  (tokens ?? []).map(t => ({ ...t, balance: "0" })),
        history,
    };
}

// ── Store ─────────────────────────────────────────────────────────────────────
export const useWallet = create<WalletStore>((set, get) => ({
    status:          "loading",
    wallets:         [],
    activeWalletId:  "",
    accounts:        [],
    selectedAccount: "",
    networks:        DEFAULT_NETWORKS,
    selectedNetwork: DEFAULT_NETWORKS[0],
    balance:         "0",
    balanceLoading:  false,
    tokens:          [],
    history:         [],
    pendingRequests: [],
    error:           null,
    activeTabOrigin: null,
    isTabConnected:  false,
    autoLockMs:      AUTO_LOCK_MS,
    rpcTimeout:      DEFAULT_RPC_TIMEOUT,
    debugLogs:       false,
    hideAmounts:     false,
    mnemonicBackedUp: true,
    // TODO: error logs and analytics need to be implemented in future
    // analytics:       true,

    async checkTabConnection() {
        try {
            // Query active tab in the current window first (works for the action popup).
            // If nothing is found (notification popup window has no tabs), fall back to
            // all active tabs and pick the first real web page.
            let tabs = await browser.tabs.query({ active: true, currentWindow: true });
            if (!tabs.length || !tabs[0]?.url) {
                const all = await browser.tabs.query({ active: true });
                tabs = all.filter(t =>
                    t.url &&
                    !t.url.startsWith("chrome://") &&
                    !t.url.startsWith("chrome-extension://") &&
                    !t.url.startsWith("moz-extension://")
                );
            }

            const url = tabs[0]?.url;
            if (!url || url.startsWith("chrome://") || url.startsWith("moz-extension://")) {
                set({ activeTabOrigin: null, isTabConnected: false }); return;
            }
            const origin = new URL(url).origin;
            const sites  = (await storage.getConnectedSites()) ?? {};
            const { selectedAccount } = get();
            set({
                activeTabOrigin: origin,
                isTabConnected:  (sites[origin] ?? []).includes(selectedAccount),
            });
        } catch {
            set({ activeTabOrigin: null, isTabConnected: false });
        }
    },

    async init() {
        connectBgPort(req => set(s => ({ pendingRequests: [...s.pendingRequests, req] })));

        const base = await loadBaseState();
        if (!base) { set({ status: "uninitialized" }); return; }

        const { wallets, walletId, activeGroup, networks, selectedNet, accAddr, tokens, history } = base;

        // Load all data but stay on "loading" until session check completes —
        // this prevents a flash of the lock screen when auto-restoring a session.
        set({
            status:          "loading",
            wallets,
            activeWalletId:  walletId,
            accounts:        activeGroup?.accounts ?? [],
            selectedAccount: accAddr,
            networks,
            selectedNetwork: selectedNet,
            tokens,
            history,
        });

        const [savedAutoLock, savedRpcTimeout, savedDebugLogs, savedHideAmounts] = await Promise.all([
            storage.getAutoLockMs(),
            storage.getRpcTimeout(),
            storage.getDebugLogs(),
            storage.getHideAmounts(),
            // TODO: error logs and analytics need to be implemented in future
            // storage.getAnalytics(),
        ]);
        if (savedAutoLock    !== undefined) set({ autoLockMs:   savedAutoLock });
        if (savedRpcTimeout  !== undefined) { set({ rpcTimeout:  savedRpcTimeout }); _setRpcTimeout(savedRpcTimeout); }
        if (savedDebugLogs   !== undefined) { set({ debugLogs:   savedDebugLogs });  _setDebugLogs(savedDebugLogs); }
        if (savedHideAmounts !== undefined) set({ hideAmounts:  savedHideAmounts });
        const savedBackedUp = await storage.getMnemonicBackedUp();
        set({ mnemonicBackedUp: savedBackedUp ?? true });
        // if (savedAnalytics   !== undefined) set({ analytics:    savedAnalytics });

        const effectiveAutoLock = savedAutoLock ?? AUTO_LOCK_MS;

        // Try to restore session (password cached in browser.storage.session)
        try {
            const [sessionPw, sessionActivity] = await Promise.all([
                storage.getSessionPw(),
                storage.getSessionActivity(),
            ]);
           
            if(effectiveAutoLock === 0 && sessionPw) {
                 await get().unlockWallet(sessionPw);
                return;
            } else if (sessionPw && sessionActivity && Date.now() - sessionActivity < effectiveAutoLock) {
                await get().unlockWallet(sessionPw);
                return;
            }
        } catch { /* session not available */ }

        // Session couldn't restore — show the lock screen now
        set({ status: "locked" });

        // Pick up any queued DApp request that the background couldn't deliver via port
        // (e.g. SW restarted before popup connected). Background clears storage on delivery,
        // so this only fires as a fallback; dedup prevents double-adds.
        try {
            browser.storage.local.get("pendingDApp").then(r => {
                if (!r.pendingDApp) return;
                const req = r.pendingDApp as DAppRequest;
                void browser.storage.local.remove("pendingDApp");
                set(s => {
                    if (s.pendingRequests.some(p => p.id === req.id)) return s;
                    return { pendingRequests: [...s.pendingRequests, req] };
                });
            }).catch(() => {});
        } catch { /* ignore */ }
    },

    genMnemonic:   () => _gen(),
    checkMnemonic: p  => _validate(p),

    async confirmMnemonicBackup() {
        await storage.setMnemonicBackedUp(true);
        set({ mnemonicBackedUp: true });
    },

    async createWallet(mnemonic, password, backedUp = true) {
        const w0    = deriveWallet(mnemonic, 0);
        const vault = await encryptMnemonic(mnemonic, password);
        const id    = "wallet_1";
        const accounts: AccountMeta[] = [{ name: "Account 1", address: w0.address, index: 0 }];
        const group: WalletGroup      = { id, name: "Wallet 1", vault, accounts, importedVaults: {} };

        await Promise.all([
            storage.setWallets([group]),
            storage.setSelectedWalletId(id),
            storage.setSelectedAccount(w0.address),
            storage.setNetworks(DEFAULT_NETWORKS),
            storage.setSelectedNetwork("ethereum"),
            storage.setTokens([]),
            storage.setHistory(w0.address, "ethereum", []),
            storage.setMnemonicBackedUp(backedUp),
        ]);

        _password = password;
        _mnemonics.set(id, mnemonic);
        _wallets.clear();
        _wallets.set(w0.address, w0);

        await storage.setSession(password);

        set({
            status: "unlocked", wallets: [group], activeWalletId: id,
            accounts, selectedAccount: w0.address,
            networks: DEFAULT_NETWORKS, selectedNetwork: DEFAULT_NETWORKS[0],
            balance: "0", tokens: [], history: [],
            mnemonicBackedUp: backedUp,
        });
        get().updateActivity();
        get().fetchBalance();
    },

    async unlockWallet(password) {
        try {
            const wallets = get().wallets;
            if (!wallets.length) throw new Error("No wallets");

            _wallets.clear();
            _mnemonics.clear();
            _password = password;

            for (const group of wallets) {
                const mnemonic = await decryptMnemonic(group.vault, password);
                _mnemonics.set(group.id, mnemonic);
                for (const acc of group.accounts) {
                    if (acc.imported) {
                        const pkVault = group.importedVaults?.[acc.address];
                        if (pkVault) {
                            const pk = await decryptMnemonic(pkVault, password);
                            _wallets.set(acc.address, new ethers.Wallet(pk));
                        }
                    } else {
                        _wallets.set(acc.address, deriveWallet(mnemonic, acc.index));
                    }
                }
            }

            await storage.setSession(password);
            set({ status: "unlocked", error: null });
            get().updateActivity();
            get().fetchBalance();
            get().fetchTokenBalances();
            void get().checkTabConnection();
            return true;
        } catch {
            set({ error: "Incorrect password" });
            return false;
        }
    },

    lockWallet() {
        _wallets.clear();
        _mnemonics.clear();
        _password = null;
        if (_lockTimer) { clearTimeout(_lockTimer); _lockTimer = null; }
        void storage.clearSession();
        set({ status: "locked", balance: "0" });
    },

    updateActivity() {
        void storage.touchSession();
        resetLockTimer(() => get().lockWallet(), get().autoLockMs);
    },

    // ── Multi-wallet management ───────────────────────────────────────────────
    async addWallet(name, mnemonic) {
        if (!_password) throw new Error("Wallet locked");
        const w0      = deriveWallet(mnemonic, 0);
        const vault   = await encryptMnemonic(mnemonic, _password);
        const id      = `wallet_${Date.now()}`;
        const accounts: AccountMeta[] = [{ name: "Account 1", address: w0.address, index: 0 }];
        const group: WalletGroup      = { id, name, vault, accounts, importedVaults: {} };
        const wallets = [...get().wallets, group];

        await storage.setWallets(wallets);
        _mnemonics.set(id, mnemonic);
        _wallets.set(w0.address, w0);

        await Promise.all([
            storage.setSelectedWalletId(id),
            storage.setSelectedAccount(w0.address),
        ]);

        set({ wallets, activeWalletId: id, accounts, selectedAccount: w0.address, balance: "0" });
        get().fetchBalance();
    },

    async removeWallet(id) {
        const { wallets, activeWalletId } = get();
        if (wallets.length <= 1) { set({ error: "Cannot remove the last wallet" }); return; }

        const next       = wallets.filter(w => w.id !== id);
        const nextActive = activeWalletId === id ? next[0] : wallets.find(w => w.id === activeWalletId) ?? next[0];

        _mnemonics.delete(id);
        const removedGroup = wallets.find(w => w.id === id);
        removedGroup?.accounts.forEach(a => _wallets.delete(a.address));

        await storage.setWallets(next);
        await storage.setSelectedWalletId(nextActive.id);
        await storage.setSelectedAccount(nextActive.accounts[0]?.address ?? "");

        set({
            wallets: next,
            activeWalletId:  nextActive.id,
            accounts:        nextActive.accounts,
            selectedAccount: nextActive.accounts[0]?.address ?? "",
        });
        get().fetchBalance();
    },

    async renameWallet(id, name) {
        const wallets = get().wallets.map(w => w.id === id ? { ...w, name } : w);
        await storage.setWallets(wallets);
        set({ wallets });
    },

    // ── Account management ────────────────────────────────────────────────────
    async addAccount(walletId, name) {
        const targetId = walletId ?? get().activeWalletId;
        const mnemonic = _mnemonics.get(targetId);
        if (!mnemonic) { set({ error: "Wallet locked" }); return; }

        const { wallets } = get();
        const group = wallets.find(w => w.id === targetId);
        if (!group) return;

        const hdAccounts = group.accounts.filter(a => !a.imported);
        const idx        = hdAccounts.length;
        const wallet     = deriveWallet(mnemonic, idx);
        const newAcc: AccountMeta = {
            name:    (name?.trim()) || `Account ${group.accounts.length + 1}`,
            address: wallet.address,
            index:   idx,
        };
        const updatedAccounts = [...group.accounts, newAcc];
        const updatedWallets  = wallets.map(w => w.id === targetId ? { ...w, accounts: updatedAccounts } : w);

        await storage.setWallets(updatedWallets);
        _wallets.set(wallet.address, wallet);

        if (targetId === get().activeWalletId) {
            await storage.setSelectedAccount(wallet.address);
            set({ wallets: updatedWallets, accounts: updatedAccounts, selectedAccount: wallet.address });
            get().fetchBalance();
        } else {
            set({ wallets: updatedWallets });
        }
    },

    async importAccount(privateKey, walletId) {
        if (!_password) throw new Error("Wallet locked");
        const targetId = walletId ?? get().activeWalletId;
        const { wallets } = get();
        const group = wallets.find(w => w.id === targetId);
        if (!group) return;

        let wallet: ethers.Wallet;
        try { wallet = new ethers.Wallet(privateKey); }
        catch { set({ error: "Invalid private key" }); return; }

        const address = wallet.address;
        const allAccounts = wallets.flatMap(w => w.accounts);
        if (allAccounts.some(a => a.address.toLowerCase() === address.toLowerCase())) {
            set({ error: "Account already exists" }); return;
        }

        const pkVault  = await encryptMnemonic(privateKey, _password);
        const newAcc: AccountMeta = {
            name:     `Imported ${group.accounts.filter(a => a.imported).length + 1}`,
            address,
            index:    -1,
            imported: true,
        };
        const updatedAccounts = [...group.accounts, newAcc];
        const updatedWallets  = wallets.map(w =>
            w.id === targetId
                ? { ...w, accounts: updatedAccounts, importedVaults: { ...w.importedVaults, [address]: pkVault } }
                : w
        );

        await storage.setWallets(updatedWallets);
        _wallets.set(address, wallet);

        if (targetId === get().activeWalletId) {
            await storage.setSelectedAccount(address);
            set({ wallets: updatedWallets, accounts: updatedAccounts, selectedAccount: address });
            get().fetchBalance();
        } else {
            set({ wallets: updatedWallets });
        }
    },

    async removeAccount(address) {
        const { wallets, activeWalletId, selectedAccount, accounts } = get();
        const group = wallets.find(w => w.accounts.some(a => a.address === address));
        if (!group) return;
        if (group.accounts.length <= 1) { set({ error: "Cannot remove the only account" }); return; }

        const removedAcc = group.accounts.find(a => a.address === address);
        const updatedAccounts = group.accounts.filter(a => a.address !== address);
        const importedVaults  = { ...group.importedVaults };
        if (removedAcc?.imported) delete importedVaults[address];

        const updatedWallets = wallets.map(w =>
            w.id === group.id ? { ...w, accounts: updatedAccounts, importedVaults } : w
        );

        await storage.setWallets(updatedWallets);
        _wallets.delete(address);

        if (group.id === activeWalletId) {
            const newSelected = selectedAccount === address
                ? (updatedAccounts.find(a => a.address !== address)?.address ?? "")
                : selectedAccount;
            const finalAccounts = updatedAccounts;
            await storage.setSelectedAccount(newSelected);
            set({ wallets: updatedWallets, accounts: finalAccounts, selectedAccount: newSelected });
            if (newSelected !== selectedAccount) get().fetchBalance();
        } else {
            set({ wallets: updatedWallets });
        }
    },

    async renameAccount(address, name) {
        const { wallets, activeWalletId, accounts } = get();
        const group = wallets.find(w => w.accounts.some(a => a.address === address));
        if (!group) return;

        const updatedAccounts = group.accounts.map(a => a.address === address ? { ...a, name } : a);
        const updatedWallets  = wallets.map(w => w.id === group.id ? { ...w, accounts: updatedAccounts } : w);
        await storage.setWallets(updatedWallets);

        if (group.id === activeWalletId) {
            const newAccounts = accounts.map(a => a.address === address ? { ...a, name } : a);
            set({ wallets: updatedWallets, accounts: newAccounts });
        } else {
            set({ wallets: updatedWallets });
        }
    },

    async selectAccount(address) {
        const { selectedAccount: current, activeWalletId } = get();
        if (address === current) return;

        const group = get().wallets.find(w => w.accounts.some(a => a.address === address));
        if (!group) return;

        await storage.setSelectedAccount(address);
        const updates: Partial<WalletStore> = { selectedAccount: address };
        if (group.id !== activeWalletId) {
            await storage.setSelectedWalletId(group.id);
            updates.activeWalletId  = group.id;
            updates.accounts        = group.accounts;
        }
        const history = (await storage.getHistory(address, get().selectedNetwork.id)) ?? [];
        updates.history = history;
        set(updates as Parameters<typeof set>[0]);
        get().fetchBalance();
        get().fetchTokenBalances();
    },

    // ── Network management ────────────────────────────────────────────────────
    async addNetwork(n) {
        const next = [...get().networks, n];
        await storage.setNetworks(next);
        set({ networks: next });
    },

    async updateNetwork(u) {
        const { networks, selectedNetwork } = get();
        const next = networks.map(n => n.id === u.id ? u : n);
        await storage.setNetworks(next);
        set({ networks: next, selectedNetwork: selectedNetwork.id === u.id ? u : selectedNetwork });
    },

    async removeNetwork(id) {
        const { networks, selectedNetwork } = get();
        const next   = networks.filter(n => n.id !== id);
        const newSel = selectedNetwork.id === id ? (next[0] ?? selectedNetwork) : selectedNetwork;
        await storage.setNetworks(next);
        await storage.setSelectedNetwork(newSel.id);
        set({ networks: next, selectedNetwork: newSel });
    },

    async selectNetwork(id) {
        if (id === get().selectedNetwork.id) return;
        const network = get().networks.find(n => n.id === id);
        if (!network) return;
        await storage.setSelectedNetwork(id);
        const history = (await storage.getHistory(get().selectedAccount, id)) ?? [];
        set({ selectedNetwork: network, history });
        get().fetchBalance();
        get().fetchTokenBalances();
    },

    // ── Balance & tokens ──────────────────────────────────────────────────────
    async fetchBalance() {
        if (_balanceFetching) return;
        const { selectedAccount, selectedNetwork } = get();
        if (!selectedAccount || !selectedNetwork.rpcUrl) return;
        const cacheKey = `${selectedAccount}:${selectedNetwork.id}`;
        const cached = _balanceCache.get(cacheKey);

        if (cached) {
            set({ balance: cached.bal, balanceLoading: false });
            if (Date.now() - cached.at < BALANCE_CACHE_TTL_MS) return;
        } else {
            const stored = sessionStorage.getItem(`pb_${cacheKey}`);
            if (stored) {
                set({ balance: stored, balanceLoading: false });
                _balanceCache.set(cacheKey, { bal: stored, at: 0 });
            } else {
                set({ balanceLoading: true });
            }
        }

        _balanceFetching = true;
        try {
            const hex = await eth.getBalance(selectedNetwork.rpcUrl, selectedAccount);
            const bal = parseFloat(ethers.formatEther(BigInt(hex))).toFixed(6);
            _balanceCache.set(cacheKey, { bal, at: Date.now() });
            sessionStorage.setItem(`pb_${cacheKey}`, bal);
            if (get().selectedAccount === selectedAccount && get().selectedNetwork.id === selectedNetwork.id) {
                set({ balance: bal, balanceLoading: false });
            }
        } catch {
            if (get().selectedAccount === selectedAccount) set({ balanceLoading: false });
        } finally {
            _balanceFetching = false;
        }
    },

    async refreshBalance() {
        const { selectedAccount, selectedNetwork } = get();
        const cacheKey = `${selectedAccount}:${selectedNetwork.id}`;
        _balanceCache.delete(cacheKey);
        sessionStorage.removeItem(`pb_${cacheKey}`);
        return get().fetchBalance();
    },

    async fetchTokenBalances() {
        const { tokens, selectedAccount, selectedNetwork } = get();
        if (!selectedAccount || tokens.length === 0) return;
        const updated = await Promise.all(tokens.map(async t => {
            try {
                const data  = ERC20.encodeFunctionData("balanceOf", [selectedAccount]);
                const res   = await eth.call(selectedNetwork.rpcUrl, { to: t.contractAddress, data });
                const [bal] = ERC20.decodeFunctionResult("balanceOf", res);
                return { ...t, balance: parseFloat(ethers.formatUnits(bal as bigint, t.decimals)).toFixed(4) };
            } catch { return { ...t, balance: "0" }; }
        }));
        set({ tokens: updated });
    },

    async addToken(contractAddress) {
        const { selectedNetwork, tokens } = get();
        if (tokens.some(t => t.contractAddress.toLowerCase() === contractAddress.toLowerCase())) {
            set({ error: "Token already added" }); return;
        }
        try {
            const rpc = selectedNetwork.rpcUrl;
            const c   = (fn: string) =>
                eth.call(rpc, { to: contractAddress, data: ERC20.encodeFunctionData(fn, []) })
                   .then(r => ERC20.decodeFunctionResult(fn, r)[0]);
            const [name, symbol, decimals] = await Promise.all([c("name"), c("symbol"), c("decimals")]);
            const token: Token = {
                id: contractAddress.toLowerCase(), name: name as string,
                symbol: symbol as string, contractAddress,
                decimals: Number(decimals), color: TOKEN_COLORS[tokens.length % TOKEN_COLORS.length],
            };
            const stored = (await storage.getTokens()) ?? [];
            await storage.setTokens([...stored, token]);

            let balance = "0";
            try {
                const { selectedAccount } = get();
                const data  = ERC20.encodeFunctionData("balanceOf", [selectedAccount]);
                const res   = await eth.call(rpc, { to: contractAddress, data });
                const [bal] = ERC20.decodeFunctionResult("balanceOf", res);
                balance = parseFloat(ethers.formatUnits(bal as bigint, Number(decimals))).toFixed(4);
            } catch { /* ignore */ }

            set(s => ({ tokens: [...s.tokens, { ...token, balance }] }));
        } catch {
            set({ error: "Invalid token contract or wrong network" });
        }
    },

    async removeToken(contractAddress) {
        const next = get().tokens.filter(
            t => t.contractAddress.toLowerCase() !== contractAddress.toLowerCase()
        );
        await storage.setTokens(next.map(({ balance: _b, ...t }) => t));
        set({ tokens: next });
    },

    // ── Transaction / signing ─────────────────────────────────────────────────
    async sendTx(to, valueEth, data = "0x", opts, tokenTransfer?) {
        const { selectedAccount, selectedNetwork } = get();
        debugLog("sendTx", { to, valueEth, network: selectedNetwork.id });
        const wallet = _wallets.get(selectedAccount);
        if (!wallet) throw new Error("Wallet locked");

        const rpc     = selectedNetwork.rpcUrl;
        const chainId = BigInt(selectedNetwork.chainId);

        const [nonce, gasPriceHex, gasLimitHex] = await Promise.all([
            eth.getNonce(rpc, selectedAccount).then(h => parseInt(h, 16)),
            eth.getGasPrice(rpc),
            opts?.gasLimit
                ? Promise.resolve(null)
                : eth.estimateGas(rpc, {
                    from: selectedAccount, to,
                    value: "0x" + ethers.parseEther(valueEth).toString(16),
                    data,
                  }).catch(() => "0x5208"),
        ]);

        const gasPrice = opts?.gasPrice ?? BigInt(gasPriceHex);
        const gasLimit = opts?.gasLimit ?? (BigInt(gasLimitHex as string) * GAS_BUFFER_NUM / GAS_BUFFER_DEN);
        const feeEstimate = parseFloat(ethers.formatEther(gasLimit * gasPrice)).toFixed(8);

        const txReq: ethers.TransactionRequest = {
            value: ethers.parseEther(valueEth),
            nonce, gasPrice, gasLimit, chainId, data,
        };
        if (to) txReq.to = to;
        const signed = await wallet.signTransaction(txReq);
        const hash = await eth.sendRaw(rpc, signed);

        const record: TxRecord = {
            hash, from: selectedAccount, to: to ?? "", value: valueEth,
            symbol: selectedNetwork.symbol, networkId: selectedNetwork.id,
            status: "pending", timestamp: Date.now(),
            type: data && data !== "0x" ? "contract" : "send",
            gasEstimate: feeEstimate,
            ...(tokenTransfer ? { tokenTransfer } : {}),
        };
        const account   = selectedAccount;
        const networkId = selectedNetwork.id;
        const history = [record, ...((await storage.getHistory(account, networkId)) ?? [])].slice(0, 100);
        await storage.setHistory(account, networkId, history);
        set({ history });

        // If recipient is an internal account, record it in their history too
        const allAddresses = get().wallets.flatMap(w => w.accounts.map(a => a.address));
        const recipientAddr = to ? (allAddresses.find(a => a.toLowerCase() === to.toLowerCase()) ?? null) : null;
        if (recipientAddr) {
            const receiveRecord: TxRecord = {
                hash, from: selectedAccount, to, value: valueEth,
                symbol: selectedNetwork.symbol, networkId: selectedNetwork.id,
                status: "pending", timestamp: Date.now(), type: "receive",
                gasEstimate: feeEstimate,
            };
            const recvHistory = [receiveRecord, ...((await storage.getHistory(recipientAddr, networkId)) ?? [])].slice(0, 100);
            await storage.setHistory(recipientAddr, networkId, recvHistory);
            if (get().selectedAccount === recipientAddr) set({ history: recvHistory });
        }

        void (async function pollReceipt() {
            debugLog("pollReceipt start", hash);
            for (let i = 0; i < RECEIPT_POLL_MAX; i++) {
                await new Promise<void>(r => setTimeout(r, RECEIPT_POLL_INTERVAL));
                try {
                    const receipt = await eth.getReceipt(rpc, hash);
                    if (!receipt) { debugLog("pollReceipt pending", i); continue; }
                    const txStatus: TxRecord["status"] = receipt.status === "0x1" ? "confirmed" : "failed";
                    debugLog("pollReceipt", txStatus, hash);
                    const receiptPrice = receipt.effectiveGasPrice ?? receipt.gasPrice;
                    const gasUsed = receiptPrice
                        ? parseFloat(ethers.formatEther(BigInt(receipt.gasUsed) * BigInt(receiptPrice))).toFixed(8)
                        : undefined;

                    // Update sender history
                    const stored = (await storage.getHistory(account, networkId)) ?? [];
                    const next = stored.map(tx =>
                        tx.hash === hash ? { ...tx, status: txStatus, ...(gasUsed !== undefined ? { gasUsed } : {}) } : tx
                    );
                    await storage.setHistory(account, networkId, next);
                    if (get().selectedAccount === account && get().selectedNetwork.id === networkId) {
                        set(s => ({ history: s.history.map(tx =>
                            tx.hash === hash ? { ...tx, status: txStatus, ...(gasUsed !== undefined ? { gasUsed } : {}) } : tx
                        ) }));
                    }

                    // Update recipient history (no gasUsed — they don't pay gas)
                    if (recipientAddr) {
                        const recvStored = (await storage.getHistory(recipientAddr, networkId)) ?? [];
                        const recvNext = recvStored.map(tx =>
                            tx.hash === hash ? { ...tx, status: txStatus } : tx
                        );
                        await storage.setHistory(recipientAddr, networkId, recvNext);
                        if (get().selectedAccount === recipientAddr && get().selectedNetwork.id === networkId) {
                            set(s => ({ history: s.history.map(tx =>
                                tx.hash === hash ? { ...tx, status: txStatus } : tx
                            ) }));
                        }
                    }

                    get().fetchBalance();
                    get().fetchTokenBalances();
                    return;
                } catch { /* retry */ }
            }
        })();

        setTimeout(() => { get().fetchBalance(); get().fetchTokenBalances(); }, 3000);
        return hash;
    },

    async signTx(to, valueEth, data = "0x") {
        const { selectedAccount, selectedNetwork } = get();
        const wallet = _wallets.get(selectedAccount);
        if (!wallet) throw new Error("Wallet locked");

        const rpc     = selectedNetwork.rpcUrl;
        const chainId = BigInt(selectedNetwork.chainId);
        const [nonce, gasPriceHex] = await Promise.all([
            eth.getNonce(rpc, selectedAccount).then(h => parseInt(h, 16)),
            eth.getGasPrice(rpc),
        ]);
        return wallet.signTransaction({
            to, value: ethers.parseEther(valueEth),
            nonce, gasPrice: BigInt(gasPriceHex),
            gasLimit: 21000n, chainId, data,
        });
    },

    async signMsg(message) {
        const { selectedAccount } = get();
        const wallet = _wallets.get(selectedAccount);
        if (!wallet) throw new Error("Wallet locked");
        return wallet.signMessage(message);
    },

    // ── DApp approval ─────────────────────────────────────────────────────────
    async approveDApp(id, gasOpts) {
        const req = get().pendingRequests.find(r => r.id === id);
        if (!req) return {};
        set(s => ({ pendingRequests: s.pendingRequests.filter(r => r.id !== id) }));

        try {
            let result: unknown;
            let hash: string | undefined;

            switch (req.method) {
                case "eth_requestAccounts":
                case "eth_accounts": {
                    const { selectedAccount, selectedNetwork } = get();
                    const sites = (await storage.getConnectedSites()) ?? {};
                    sites[req.origin] = [...new Set([...(sites[req.origin] ?? []), selectedAccount])];
                    await storage.setConnectedSites(sites);
                    result = [selectedAccount];

                    if (req.tabId) {
                        const chainHex = "0x" + parseInt(selectedNetwork.chainId).toString(16);
                        browser.tabs.sendMessage(req.tabId, {
                            source: "PLATO_EVENT",
                            payload: { event: "accountsChanged", data: [selectedAccount] },
                        }).catch(() => {});
                        browser.tabs.sendMessage(req.tabId, {
                            source: "PLATO_EVENT",
                            payload: { event: "connect", data: { chainId: chainHex } },
                        }).catch(() => {});
                    }
                    void get().checkTabConnection();
                    break;
                }
                case "eth_sendTransaction": {
                    const tx     = (req.params as Record<string, string>[])[0];
                    const value  = ethers.formatEther(BigInt(tx.value ?? "0x0"));
                    const gasLim = gasOpts?.limit ?? (tx.gas      ? BigInt(tx.gas) * 12n / 10n : undefined);
                    const gasP   = gasOpts?.price ?? (tx.gasPrice ? BigInt(tx.gasPrice)         : undefined);
                    hash   = await get().sendTx(tx.to, value, tx.data ?? "0x", { gasLimit: gasLim, gasPrice: gasP });
                    result = hash;
                    break;
                }
                case "eth_signTransaction": {
                    const tx = (req.params as Record<string, string>[])[0];
                    result   = await get().signTx(tx.to, ethers.formatEther(BigInt(tx.value ?? "0x0")), tx.data ?? "0x");
                    break;
                }
                case "personal_sign": {
                    const [msgParam] = req.params as string[];
                    let msg: string;
                    try { msg = ethers.toUtf8String(msgParam); } catch { msg = msgParam; }
                    result = await get().signMsg(msg);
                    break;
                }
                case "eth_sign": {
                    const [, msgHash] = req.params as string[];
                    const wallet      = _wallets.get(get().selectedAccount);
                    if (!wallet) throw new Error("Wallet locked");
                    result = wallet.signingKey.sign(msgHash).serialized;
                    break;
                }
                case "eth_signTypedData_v4": {
                    const [, raw] = req.params as [string, string];
                    const td      = typeof raw === "string" ? JSON.parse(raw) : raw;
                    const wallet  = _wallets.get(get().selectedAccount);
                    if (!wallet) throw new Error("Wallet locked");
                    const { EIP712Domain: _d, ...types } = td.types ?? {};
                    result = await wallet.signTypedData(td.domain ?? {}, types, td.message ?? {});
                    break;
                }
                case "wallet_switchEthereumChain": {
                    const [{ chainId: hexId }] = req.params as [{ chainId: string }];
                    const cid = parseInt(hexId, 16).toString();
                    const net = get().networks.find(n => n.chainId === cid);
                    if (!net) throw new Error(`Chain ${hexId} not configured`);
                    await get().selectNetwork(net.id);
                    if (req.tabId) {
                        browser.tabs.sendMessage(req.tabId, {
                            source: "PLATO_EVENT",
                            payload: { event: "chainChanged", data: hexId },
                        }).catch(() => {});
                    }
                    result = null;
                    break;
                }
                case "wallet_watchAsset": {
                    const raw     = Array.isArray(req.params) ? req.params[0] : req.params;
                    const address = (raw as { options: { address: string } }).options.address;
                    await get().addToken(address);
                    result = true;
                    break;
                }
                case "wallet_addEthereumChain": {
                    const [chain] = req.params as [Record<string, unknown>];
                    const autoColor = NETWORK_COLORS[get().networks.length % NETWORK_COLORS.length];
                    const newNet: Network = {
                        id:          `chain_${parseInt(chain.chainId as string, 16)}`,
                        name:        (chain.chainName as string) ?? "Custom",
                        shortName:   ((chain.chainName as string) ?? "Custom").split(" ")[0],
                        color:       autoColor,
                        chainId:     parseInt(chain.chainId as string, 16).toString(),
                        rpcUrl:      (chain.rpcUrls as string[])?.[0] ?? "",
                        symbol:      (chain.nativeCurrency as Record<string, string>)?.symbol ?? "ETH",
                        explorerUrl: (chain.blockExplorerUrls as string[])?.[0] ?? "",
                    };
                    await get().addNetwork(newNet);
                    await get().selectNetwork(newNet.id);
                    if (req.tabId) {
                        const chainHex = "0x" + parseInt(newNet.chainId).toString(16);
                        browser.tabs.sendMessage(req.tabId, {
                            source: "PLATO_EVENT",
                            payload: { event: "chainChanged", data: chainHex },
                        }).catch(() => {});
                    }
                    result = null;
                    break;
                }
                default:
                    throw new Error(`Unsupported method: ${req.method}`);
            }

            _bgPort?.postMessage({ type: "DAPP_RESOLVE", payload: { id, result } });
            return { hash, result };
        } catch (e) {
            get().rejectDApp(id, String(e));
            return {};
        }
    },

    rejectDApp(id, reason = "User rejected the request.") {
        set(s => ({ pendingRequests: s.pendingRequests.filter(r => r.id !== id) }));
        _bgPort?.postMessage({ type: "DAPP_RESOLVE", payload: { id, error: reason } });
    },

    closeNotificationPopup() {
        _bgPort?.postMessage({ type: "POPUP_CLOSE" });
    },

    async disconnectSite(origin) {
        const sites = (await storage.getConnectedSites()) ?? {};
        delete sites[origin];
        await storage.setConnectedSites(sites);
        const { activeTabOrigin } = get();
        if (activeTabOrigin === origin) set({ isTabConnected: false });
    },

    async changePassword(current, newPw) {
        if (!_password || _password !== current) return false;
        const wallets = get().wallets;
        try {
            const updated = await Promise.all(wallets.map(async group => {
                const mnemonic = _mnemonics.get(group.id);
                if (!mnemonic) throw new Error("Mnemonic not loaded");
                const vault = await encryptMnemonic(mnemonic, newPw);
                const importedVaults: Record<string, typeof vault> = {};
                if (group.importedVaults) {
                    for (const [addr, pkVault] of Object.entries(group.importedVaults)) {
                        const pk = await decryptMnemonic(pkVault, current);
                        importedVaults[addr] = await encryptMnemonic(pk, newPw);
                    }
                }
                return { ...group, vault, ...(Object.keys(importedVaults).length ? { importedVaults } : {}) };
            }));
            await storage.setWallets(updated);
            set({ wallets: updated });
            _password = newPw;
            await storage.setSession(newPw);
            return true;
        } catch { return false; }
    },

    async setAutoLock(ms) {
        await storage.setAutoLockMs(ms);
        set({ autoLockMs: ms });
        if (get().status === "unlocked") get().updateActivity();
    },

    async setRpcTimeout(ms) {
        await storage.setRpcTimeout(ms);
        _setRpcTimeout(ms);
        set({ rpcTimeout: ms });
        debugLog("RPC timeout set to", ms, "ms");
    },

    async setDebugLogs(on) {
        await storage.setDebugLogs(on);
        _setDebugLogs(on);
        set({ debugLogs: on });
        if (on) console.log("[Plato] Debug logging enabled");
    },

    async setHideAmounts(on) {
        await storage.setHideAmounts(on);
        set({ hideAmounts: on });
    },

    // TODO: error logs and analytics need to be implemented in future
    // async setAnalytics(on) {
    //     await storage.setAnalytics(on);
    //     set({ analytics: on });
    // },

    async exportMnemonic(walletId, password) {
        if (!_password || _password !== password) throw new Error("Incorrect password");
        const mnemonic = _mnemonics.get(walletId);
        if (!mnemonic) throw new Error("Wallet not found");
        return mnemonic;
    },

    async exportPrivateKey(address, password) {
        if (!_password || _password !== password) throw new Error("Incorrect password");
        const wallet = _wallets.get(address);
        if (!wallet) throw new Error("Account not found");
        return wallet.privateKey;
    },

    setError: e => set({ error: e }),

    async patchTxFee(hash, networkId, fee) {
        const { selectedAccount, selectedNetwork } = get();
        const stored = (await storage.getHistory(selectedAccount, networkId)) ?? [];
        const next = stored.map(tx => tx.hash === hash ? { ...tx, gasUsed: fee } : tx);
        await storage.setHistory(selectedAccount, networkId, next);
        if (selectedNetwork.id === networkId) {
            set(s => ({ history: s.history.map(tx => tx.hash === hash ? { ...tx, gasUsed: fee } : tx) }));
        }
    },

    async reset() {
        _wallets.clear();
        _mnemonics.clear();
        _password = null;
        if (_lockTimer) { clearTimeout(_lockTimer); _lockTimer = null; }
        void storage.clearSession();
        await storage.clearAll();
        set({
            status: "uninitialized", wallets: [], activeWalletId: "", accounts: [], selectedAccount: "",
            networks: DEFAULT_NETWORKS, selectedNetwork: DEFAULT_NETWORKS[0],
            balance: "0", tokens: [], history: [], pendingRequests: [], error: null,
        });
    },
}));
