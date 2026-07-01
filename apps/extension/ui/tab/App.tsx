import { useEffect, useRef, useState } from "react";
import browser from "webextension-polyfill";
import { ethers } from "ethers";
import { useWallet } from "../../store";
import LockScreen     from "../components/stateful/LockScreen";
import Onboarding     from "../components/stateful/Onboarding";
import TxConfirm,     { type TxRequest }     from "../components/stateful/MainUI/TxConfirm";
import TxSign,        { type TxSignRequest } from "../components/stateful/MainUI/TxSign";
import TxBroadcast,   { type BroadcastData } from "../components/stateful/MainUI/TxBroadcast";
import ConnectRequest from "../components/stateful/MainUI/ConnectRequest";
import ChainRequest   from "../components/stateful/MainUI/ChainRequest";
import WatchAsset     from "../components/stateful/MainUI/WatchAsset";
import TokenDetail    from "../components/stateful/MainUI/TokenDetail";
import MsgSign,       { type MsgRequest }    from "../components/stateful/MainUI/MsgSign";
import BackupBanner   from "../components/stateful/BackupBanner";
import { PlatoLoader } from "../components/PlatoIcon";
import "./tab.css";
import type { DAppRequest, TokenWithBalance } from "../../types";
import {
    LayoutDashboard, Activity, Settings, LogOut,
    Copy, Check, ChevronDown, ExternalLink, ArrowUpRight,
    ArrowDownLeft, Plus, Trash2, Globe, RefreshCw, X,
    Coins, Shield, Network, SlidersHorizontal, ChevronRight,
    AlertTriangle, Lock, Clock, Unplug, Info, Users,
    Eye, EyeOff, Pencil, MoreVertical, Download, KeyRound,
} from "lucide-react";
import type { Network as NetworkType, TxRecord, WalletGroup } from "../../types";
import { fmt2 } from "../../lib/config";
import { eth } from "../../lib/rpc";
import ConfirmModal from "../components/stateless/ConfirmModal";
import QRCodeLib from "qrcode";

/* ── helpers ─────────────────────────────────────────────────────────────── */
const AVATAR_COLORS = ["#5470C6", "#E8831A", "#2DAA57", "#C93B3B", "#7B3FE4", "#0EA5E9"];
function avatarColor(s: string) { return AVATAR_COLORS[s.charCodeAt(s.length - 1) % AVATAR_COLORS.length]; }
function shortAddr(a: string)   { return a.slice(0, 6) + "…" + a.slice(-4); }
function timeAgo(ts: number) {
    const m = Math.floor((Date.now() - ts) / 60_000);
    if (m < 1) return "just now";
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    return h < 24 ? `${h}h ago` : `${Math.floor(h / 24)}d ago`;
}
const STATUS_COLOR: Record<string, string> = {
    confirmed: "var(--green)", pending: "var(--yellow)", failed: "var(--red)",
};

function useCopy(resetMs = 1500) {
    const [copied, setCopied] = useState(false);
    function copy(text: string) {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), resetMs);
    }
    return { copied, copy };
}

function useOutsideClick(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
    useEffect(() => {
        function h(e: MouseEvent) { if (ref.current && !ref.current.contains(e.target as Node)) cb(); }
        document.addEventListener("mousedown", h);
        return () => document.removeEventListener("mousedown", h);
    }, [ref, cb]);
}

/* Floating menu — position: fixed, escapes every scroll/overflow container */
type FloatingPos = { top?: number; bottom?: number; right: number };
function useFloatingMenu() {
    const [pos, setPos] = useState<FloatingPos | null>(null);
    function open(btn: HTMLElement) {
        const r = btn.getBoundingClientRect();
        const spaceBelow = window.innerHeight - r.bottom;
        if (spaceBelow < 120) {
            setPos({ bottom: window.innerHeight - r.top + 4, right: window.innerWidth - r.right });
        } else {
            setPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
        }
    }
    function close() { setPos(null); }
    return { pos, open, close };
}

/* ══════════════════════════════════════════════════════════════════════════
   SEND MODAL — collects recipient + amount, hands off to TxConfirm
══════════════════════════════════════════════════════════════════════════ */
function SendModal({ onClose, onSent, initialTokenId }: { onClose: () => void; onSent: (tx: TxRequest) => void; initialTokenId?: string }) {
    const { selectedNetwork, selectedAccount, balance, wallets, tokens, history } = useWallet();
    const allAccounts = wallets.flatMap(w => w.accounts.map(a => ({ ...a, walletName: w.name })));
    const account = allAccounts.find(a => a.address === selectedAccount);

    const [to,              setTo]              = useState("");
    const [amount,          setAmount]          = useState("");
    const [selectedTokenId, setSelectedTokenId] = useState<string | null>(initialTokenId ?? null);
    const [recipFocused,    setRecipFocused]    = useState(false);

    const selectedToken = selectedTokenId ? (tokens.find(t => t.id === selectedTokenId) ?? null) : null;
    const activeBalance = selectedToken ? selectedToken.balance : balance;
    const activeSymbol  = selectedToken ? selectedToken.symbol  : selectedNetwork.symbol;

    const toErr  = to.trim() && !/^0x[0-9a-fA-F]{40}$/.test(to.trim()) ? "Invalid address" : "";
    const amtErr = amount.trim()
        ? (isNaN(+amount) || +amount <= 0
            ? "Invalid amount"
            : parseFloat(amount) > parseFloat(activeBalance)
                ? "Insufficient balance"
                : "")
        : "";

    const ownAccounts = allAccounts.filter(a => a.address !== selectedAccount);

    const recentRecipients = (() => {
        const seen = new Set<string>(allAccounts.map(a => a.address));
        const result: { address: string }[] = [];
        for (const tx of history) {
            if ((tx.type === "send" || tx.type === "contract") && tx.to && !seen.has(tx.to)) {
                seen.add(tx.to);
                result.push({ address: tx.to });
                if (result.length >= 5) break;
            }
        }
        return result;
    })();

    const validAddr = /^0x[0-9a-fA-F]{40}$/.test(to.trim());
    const showPicks = recipFocused && !validAddr && (ownAccounts.length > 0 || recentRecipients.length > 0);

    function pick(addr: string) { setTo(addr); setRecipFocused(false); }

    function handleNext() {
        if (toErr || amtErr || !to.trim() || !amount.trim()) return;
        if (selectedToken) {
            let hexData: string;
            try {
                hexData = ERC20_ABI.encodeFunctionData("transfer", [
                    to.trim(), ethers.parseUnits(amount.trim(), selectedToken.decimals),
                ]);
            } catch { return; }
            onSent({
                origin: "Plato Wallet", from: selectedAccount, fromName: account?.name ?? "Account",
                to: selectedToken.contractAddress, value: "0", symbol: selectedNetwork.symbol,
                gasEstimate: "~", hexData, rpcUrl: selectedNetwork.rpcUrl,
                tokenTransfer: { recipient: to.trim(), amount: amount.trim(), tokenSymbol: selectedToken.symbol },
            });
        } else {
            onSent({
                origin: "Plato Wallet", from: selectedAccount, fromName: account?.name ?? "Account",
                to: to.trim(), value: amount.trim(), symbol: selectedNetwork.symbol,
                gasEstimate: "~", hexData: "0x", rpcUrl: selectedNetwork.rpcUrl,
            });
        }
    }

    return (
        <div className="wb-overlay" onClick={onClose}>
            <div className="wb-modal" style={{ overflow: "visible" }} onClick={e => e.stopPropagation()}>
                <div className="wb-modal-header">
                    <span className="wb-modal-title">Send</span>
                    <button className="wb-icon-btn" onClick={onClose}><X size={15} /></button>
                </div>
                <div className="wb-modal-body">
                    {/* ── Asset selector ── */}
                    {tokens.length > 0 && (
                        <div className="wb-field">
                            <label className="wb-field-label">Asset</label>
                            <div className="wb-token-chips">
                                <button
                                    className={`wb-token-chip ${!selectedToken ? "active" : ""}`}
                                    onClick={() => { setSelectedTokenId(null); setAmount(""); }}
                                >
                                    {selectedNetwork.symbol}
                                </button>
                                {tokens.map(t => (
                                    <button
                                        key={t.id}
                                        className={`wb-token-chip ${selectedToken?.id === t.id ? "active" : ""}`}
                                        onClick={() => { setSelectedTokenId(t.id); setAmount(""); }}
                                    >
                                        <span className="wb-token-chip-dot" style={{ background: t.color }} />
                                        {t.symbol}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="wb-field">
                        <label className="wb-field-label">Recipient</label>
                        <div className="wb-recip-wrap">
                            <input
                                className={`wb-input ${toErr ? "error" : ""}`}
                                placeholder="0x…"
                                value={to}
                                onChange={e => { setTo(e.target.value); setRecipFocused(true); }}
                                onFocus={() => setRecipFocused(true)}
                                onBlur={() => setTimeout(() => setRecipFocused(false), 150)}
                                autoComplete="off" spellCheck={false} />
                            {showPicks && (
                                <div className="wb-send-suggestions">
                                    {ownAccounts.length > 0 && (
                                        <>
                                            <div className="wb-send-sugg-group"><Users size={10} /> My Accounts</div>
                                            {ownAccounts.map(a => (
                                                <button key={a.address} className="wb-send-sugg-row" onMouseDown={() => pick(a.address)}>
                                                    <div className="wb-send-sugg-avatar" style={{ background: avatarColor(a.name) }}>
                                                        {a.name[0].toUpperCase()}
                                                    </div>
                                                    <div className="wb-send-sugg-info">
                                                        <span className="wb-send-sugg-name">{a.name}</span>
                                                        <span className="wb-send-sugg-addr">{a.walletName} · {shortAddr(a.address)}</span>
                                                    </div>
                                                </button>
                                            ))}
                                        </>
                                    )}
                                    {recentRecipients.length > 0 && (
                                        <>
                                            <div className="wb-send-sugg-group"><Clock size={10} /> Recent</div>
                                            {recentRecipients.map(r => (
                                                <button key={r.address} className="wb-send-sugg-row" onMouseDown={() => pick(r.address)}>
                                                    <div className="wb-send-sugg-avatar" style={{ background: avatarColor(r.address) }}>
                                                        {r.address[2].toUpperCase()}
                                                    </div>
                                                    <div className="wb-send-sugg-info">
                                                        <span className="wb-send-sugg-name wb-send-sugg-mono">{shortAddr(r.address)}</span>
                                                        <span className="wb-send-sugg-addr">Recent recipient</span>
                                                    </div>
                                                </button>
                                            ))}
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                        {toErr && <span className="wb-input-err">{toErr}</span>}
                    </div>

                    <div className="wb-field">
                        <div className="wb-field-label-row">
                            <label className="wb-field-label">Amount ({activeSymbol})</label>
                            <span className="wb-field-hint" title={activeBalance}>Balance: {fmt2(activeBalance)}</span>
                        </div>
                        <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                            <input className={`wb-input ${amtErr ? "error" : ""}`} placeholder="0.0"
                                type="number" min="0" step="any" style={{ paddingRight: 52 }}
                                value={amount} onChange={e => setAmount(e.target.value)} />
                            <button className="wb-max-btn" onClick={() => setAmount(activeBalance)}>MAX</button>
                        </div>
                        {amtErr && <span className="wb-input-err">{amtErr}</span>}
                    </div>

                    <div className="wb-modal-footer">
                        <button className="wb-cancel-btn" onClick={onClose}>Cancel</button>
                        <button className="wb-save-btn" onClick={handleNext}
                            disabled={!to.trim() || !amount.trim() || !!toErr || !!amtErr}>
                            <ArrowUpRight size={14} /> Next
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function ReceiveModal({ onClose }: { onClose: () => void }) {
    const { selectedAccount, selectedNetwork } = useWallet();
    const { copied, copy } = useCopy();
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        if (!canvasRef.current || !selectedAccount) return;
        QRCodeLib.toCanvas(canvasRef.current, selectedAccount, {
            width: 200,
            margin: 2,
            color: { dark: "#7c5cfc", light: "#00000000" },
            errorCorrectionLevel: "M",
        });
    }, [selectedAccount]);

    const short = selectedAccount.slice(0, 10) + "…" + selectedAccount.slice(-8);

    return (
        <div className="wb-overlay" onClick={onClose}>
            <div className="wb-modal" onClick={e => e.stopPropagation()}>
                <div className="wb-modal-header">
                    <span className="wb-modal-title">Receive {selectedNetwork?.symbol}</span>
                    <button className="wb-icon-btn" onClick={onClose}><X size={15} /></button>
                </div>
                <div className="wb-modal-body wb-modal-center">
                    <div className="wb-receive-qr-wrap">
                        <span className="wb-rqr-corner tl" />
                        <span className="wb-rqr-corner tr" />
                        <span className="wb-rqr-corner bl" />
                        <span className="wb-rqr-corner br" />
                        <canvas ref={canvasRef} />
                    </div>
                    <div className="wb-receive-addr-block">
                        <span className="wb-receive-addr-label">{selectedNetwork?.name} Address</span>
                        <span className="wb-receive-addr" title={selectedAccount}>{short}</span>
                    </div>
                    <button className="wb-copy-addr-btn" onClick={() => copy(selectedAccount)}>
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        {copied ? "Copied!" : "Copy Address"}
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════════════════
   SIDEBAR
══════════════════════════════════════════════════════════════════════════ */
type NavKey = "dashboard" | "activity" | "tokens" | "settings";

function Sidebar({ active, onChange }: { active: NavKey; onChange: (k: NavKey) => void }) {
    const {
        selectedAccount, selectedNetwork,
        wallets, networks, selectAccount, selectNetwork, lockWallet,
    } = useWallet();

    const allAccounts = wallets.flatMap(w => w.accounts.map(a => ({ ...a, walletName: w.name })));
    const account = allAccounts.find(a => a.address === selectedAccount);
    const { copied, copy } = useCopy();
    const [netOpen, setNetOpen] = useState(false);
    const [accOpen, setAccOpen] = useState(false);
    const netRef = useRef<HTMLDivElement>(null);
    const accRef = useRef<HTMLDivElement>(null);
    useOutsideClick(netRef, () => setNetOpen(false));
    useOutsideClick(accRef, () => setAccOpen(false));

    const NAV: { key: NavKey; label: string; Icon: React.FC<{ size?: number }> }[] = [
        { key: "dashboard", label: "Dashboard", Icon: LayoutDashboard },
        { key: "activity",  label: "Activity",  Icon: Activity         },
        { key: "tokens",    label: "Tokens",    Icon: Coins            },
        { key: "settings",  label: "Settings",  Icon: Settings         },
    ];

    return (
        <aside className="wb-sidebar">
            <div className="wb-logo">
                <img src={browser.runtime.getURL("apps/extension/icons/icon-48.png")} width={28} height={28} style={{ borderRadius: 8 }} />
                <span>Plato Wallet</span>
            </div>

            <div className="wb-account-block">
                <div className="wb-avatar" style={{ background: avatarColor(account?.name ?? "A") }}>
                    {(account?.name ?? "A")[0].toUpperCase()}
                </div>
                <div className="wb-account-info">
                    <div className="wb-account-name">{account?.name ?? "Account"}</div>
                    <div className="wb-account-addr">{shortAddr(selectedAccount)}</div>
                </div>
                <button className="wb-icon-btn" onClick={() => copy(selectedAccount)} title="Copy address">
                    {copied ? <Check size={12} /> : <Copy size={12} />}
                </button>
            </div>

            <nav className="wb-nav">
                {NAV.map(({ key, label, Icon }) => (
                    <button key={key} className={`wb-nav-item ${active === key ? "active" : ""}`}
                        onClick={() => onChange(key)}>
                        <Icon size={16} /><span>{label}</span>
                    </button>
                ))}
            </nav>

            <div className="wb-sidebar-divider" />

            {/* Account switcher */}
            <div className="wb-switcher" ref={accRef}>
                <button className="wb-switcher-btn"
                    onClick={() => { setAccOpen(p => !p); setNetOpen(false); }}>
                    <span className="wb-switcher-label">Account</span>
                    <span className="wb-switcher-val">{account?.name}</span>
                    <ChevronDown size={12} className={accOpen ? "open" : ""} />
                </button>
                {accOpen && (
                    <div className="wb-switcher-list">
                        {allAccounts.map(acc => (
                            <div key={acc.address}
                                className={`wb-switcher-row ${acc.address === selectedAccount ? "active" : ""}`}
                                onClick={() => { selectAccount(acc.address); setAccOpen(false); }}>
                                <div className="wb-switcher-dot" style={{ background: avatarColor(acc.name) }}>
                                    {acc.name[0].toUpperCase()}
                                </div>
                                <div className="wb-switcher-row-info">
                                    <span>{acc.name}</span>
                                    <span className="wb-switcher-addr">{acc.walletName} · {shortAddr(acc.address)}</span>
                                </div>
                                {acc.address === selectedAccount && <Check size={12} className="wb-check" />}
                            </div>
                        ))}
                        <button className="wb-switcher-action" onClick={() => { onChange("settings"); setAccOpen(false); }}>
                            <Users size={12} /> Manage accounts
                        </button>
                    </div>
                )}
            </div>

            {/* Network switcher */}
            <div className="wb-switcher" ref={netRef}>
                <button className="wb-switcher-btn"
                    onClick={() => { setNetOpen(p => !p); setAccOpen(false); }}>
                    <span className="wb-switcher-label">Network</span>
                    <div className="wb-switcher-val-net">
                        <span className="wb-net-dot" style={{ background: selectedNetwork?.color }} />
                        {selectedNetwork?.name}
                    </div>
                    <ChevronDown size={12} className={netOpen ? "open" : ""} />
                </button>
                {netOpen && (
                    <div className="wb-switcher-list">
                        {networks.map(n => (
                            <div key={n.id}
                                className={`wb-switcher-row ${n.id === selectedNetwork?.id ? "active" : ""}`}
                                onClick={() => { selectNetwork(n.id); setNetOpen(false); }}>
                                <span className="wb-net-dot lg" style={{ background: n.color }} />
                                <span className="wb-switcher-row-name">{n.name}</span>
                                {n.id === selectedNetwork?.id && <Check size={12} className="wb-check" />}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="wb-sidebar-footer">
                <button className="wb-lock-btn" onClick={lockWallet}>
                    <LogOut size={14} /><span>Lock Wallet</span>
                </button>
            </div>
        </aside>
    );
}

const AMOUNT_MASK = "••••••";
function maskAmt(val: string, hide: boolean) { return hide ? AMOUNT_MASK : val; }

/* ══════════════════════════════════════════════════════════════════════════
   DASHBOARD
══════════════════════════════════════════════════════════════════════════ */
function DashboardView({ onSend, onReceive, onTokenClick }: { onSend: () => void; onReceive: () => void; onTokenClick: (t: TokenWithBalance) => void }) {
    const { balance, balanceLoading, tokens, selectedNetwork, selectedAccount, history, networks, refreshBalance, hideAmounts, setHideAmounts } = useWallet();
    const [selectedTx, setSelectedTx] = useState<TxRecord | null>(null);

    return (
        <div className="wb-dashboard">
            <div className="wb-hero-card">
                <div className="wb-hero-top">
                    <span className="wb-hero-label">Balance</span>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <button className="wb-hero-eye" onClick={() => setHideAmounts(!hideAmounts)} title={hideAmounts ? "Show amounts" : "Hide amounts"}>
                            {hideAmounts ? <Eye size={13} /> : <EyeOff size={13} />}
                        </button>
                        <button className="wb-refresh-btn" onClick={refreshBalance} disabled={balanceLoading} title="Refresh balance">
                            <RefreshCw size={13} className={balanceLoading ? "spin" : ""} />
                        </button>
                    </div>
                </div>
                <div className="wb-hero-balance">
                    <span className="wb-hero-num" title={balance}>{balanceLoading ? <PlatoLoader size={32} /> : <span className="wb-bal-val">{maskAmt(fmt2(balance), hideAmounts)}</span>}</span>
                    <span className="wb-hero-sym">{hideAmounts ? "" : selectedNetwork?.symbol}</span>
                </div>
                <div className="wb-hero-addr">{selectedAccount}</div>
                <div className="wb-action-row">
                    <button className="wb-action-btn" onClick={onSend}><ArrowUpRight size={15} /><span>Send</span></button>
                    <button className="wb-action-btn receive" onClick={onReceive}><ArrowDownLeft size={15} /><span>Receive</span></button>
                </div>
            </div>

            <div className="wb-two-col">
                <div className="wb-panel">
                    <div className="wb-panel-header"><span className="wb-panel-title">Tokens</span></div>
                    {tokens.length === 0
                        ? <div className="wb-empty">No tokens · go to Tokens tab to add</div>
                        : (
                            <div className="wb-token-list">
                                {tokens.map(t => (
                                    <div key={t.id} className="wb-token-row" style={{ cursor: "pointer" }} onClick={() => onTokenClick(t)}>
                                        <div className="wb-token-icon" style={{ background: t.color + "22", color: t.color }}>{t.symbol[0]}</div>
                                        <div className="wb-token-info">
                                            <span className="wb-token-sym">{t.symbol}</span>
                                            <span className="wb-token-name">{t.name}</span>
                                        </div>
                                        <span className="wb-token-bal" title={t.balance}>{maskAmt(fmt2(t.balance), hideAmounts)}</span>
                                    </div>
                                ))}
                            </div>
                        )
                    }
                </div>

                <div className="wb-panel">
                    <div className="wb-panel-header"><span className="wb-panel-title">Recent Activity</span></div>
                    {history.slice(0, 5).length === 0
                        ? <div className="wb-empty">No transactions yet</div>
                        : (
                            <div className="wb-recent-list">
                                {history.slice(0, 5).map(tx => (
                                    <TxRow key={tx.hash} tx={tx} network={selectedNetwork} onClick={() => setSelectedTx(tx)} />
                                ))}
                            </div>
                        )
                    }
                </div>
            </div>

            {selectedTx && (() => {
                const net = networks.find(n => n.id === selectedTx.networkId) ?? selectedNetwork;
                return (
                    <div className="wb-overlay" onClick={() => setSelectedTx(null)}>
                        <div className="wb-modal" onClick={e => e.stopPropagation()} style={{ maxHeight: "80vh", overflowY: "auto" }}>
                            <TxDetail tx={selectedTx} explorerUrl={net.explorerUrl} rpcUrl={net.rpcUrl} onBack={() => setSelectedTx(null)} />
                        </div>
                    </div>
                );
            })()}
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════════════════
   TOKENS VIEW
══════════════════════════════════════════════════════════════════════════ */
function TokensView({ onTokenClick }: { onTokenClick: (t: TokenWithBalance) => void }) {
    const { tokens, addToken, removeToken, error, setError, hideAmounts } = useWallet();
    const [addr,       setAddr]       = useState("");
    const [adding,     setAdding]     = useState(false);
    const [showForm,   setShowForm]   = useState(false);
    const [removeAddr, setRemoveAddr] = useState<string | null>(null);

    async function handleAdd() {
        const t = addr.trim();
        if (!t) return;
        if (tokens.some(token => token.contractAddress.toLowerCase() === t.toLowerCase())) {
            return setError("Token already added");
        }
        setAdding(true); setError(null);
        await addToken(t);
        setAdding(false); setAddr(""); setShowForm(false);
    }

    return (
        <div className="wb-view">
            <div className="wb-view-bar">
                <span className="wb-section-title">Tokens</span>
                <button className="wb-add-btn" onClick={() => { setShowForm(p => !p); setError(null); }}>
                    <Plus size={13} /> Add Token
                </button>
            </div>

            {showForm && (
                <div className="wb-add-card">
                    <div className="wb-add-card-title">Import ERC-20 Token</div>
                    <div className="wb-add-card-body">
                        <div className="wb-field">
                            <label className="wb-field-label">Contract Address</label>
                            <input className="wb-input" placeholder="0x…" value={addr}
                                onChange={e => { setAddr(e.target.value); setError(null); }} />
                        </div>
                        {error && <div className="wb-error-text">{error}</div>}
                        <div className="wb-form-actions">
                            <button className="wb-cancel-btn" onClick={() => { setShowForm(false); setError(null); }}>Cancel</button>
                            <button className="wb-save-btn" onClick={handleAdd} disabled={adding || !addr.trim()}>
                                {adding ? "Fetching…" : "Import Token"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {tokens.length === 0 && !showForm ? (
                <div className="wb-empty-state">
                    <Coins size={32} className="wb-empty-icon" />
                    <span>No tokens added yet</span>
                    <span className="wb-empty-sub">Click "Add Token" to import an ERC-20 token by contract address</span>
                </div>
            ) : (
                <div className="wb-token-cards">
                    {tokens.map(t => (
                        <div key={t.id} className="wb-token-card-full" style={{ cursor: "pointer" }} onClick={() => onTokenClick(t)}>
                            <div className="wb-token-icon-lg" style={{ background: t.color + "22", color: t.color }}>{t.symbol[0]}</div>
                            <div className="wb-token-card-info">
                                <div className="wb-token-card-top">
                                    <span className="wb-token-card-sym">{t.symbol}</span>
                                    <span className="wb-token-card-bal" title={t.balance}>{maskAmt(fmt2(t.balance), hideAmounts)}</span>
                                </div>
                                <span className="wb-token-card-name">{t.name}</span>
                                <span className="wb-token-card-addr">{t.contractAddress}</span>
                            </div>
                            <button className="wb-icon-btn danger" onClick={e => { e.stopPropagation(); setRemoveAddr(t.contractAddress); }} title="Remove">
                                <Trash2 size={13} />
                            </button>
                            {removeAddr === t.contractAddress && (
                                <ConfirmModal
                                    message={`Remove ${t.name} from your wallet?`}
                                    onConfirm={() => { removeToken(t.contractAddress); setRemoveAddr(null); }}
                                    onCancel={() => setRemoveAddr(null)}
                                />
                            )}
                        </div>
                    ))}
                </div>
            )}

        </div>
    );
}

/* ══════════════════════════════════════════════════════════════════════════
   ACTIVITY VIEW
══════════════════════════════════════════════════════════════════════════ */
type TxFilter = "all" | "send" | "contract" | "receive";

function ActivityView() {
    const { history, networks, selectedNetwork, hideAmounts } = useWallet();
    const [filter, setFilter]     = useState<TxFilter>("all");
    const [selected, setSelected] = useState<TxRecord | null>(null);
    const filtered = history.filter(tx => filter === "all" || tx.type === filter);

    if (selected) {
        const net = networks.find(n => n.id === selected.networkId) ?? selectedNetwork;
        return <TxDetail tx={selected} explorerUrl={net.explorerUrl} rpcUrl={net.rpcUrl} onBack={() => setSelected(null)} />;
    }

    return (
        <div className="wb-activity">
            <div className="wb-activity-bar">
                <span className="wb-section-title">Transaction History</span>
                <div className="wb-filters">
                    {(["all", "send", "contract", "receive"] as TxFilter[]).map(f => (
                        <button key={f} className={`wb-filter-btn ${filter === f ? "active" : ""}`}
                            onClick={() => setFilter(f)}>
                            {f === "all" ? "All" : f === "send" ? "Sent" : f === "contract" ? "Contract" : "Received"}
                        </button>
                    ))}
                </div>
            </div>

            {filtered.length === 0 ? (
                <div className="wb-empty-state">
                    <Activity size={32} className="wb-empty-icon" />
                    <span>No transactions found</span>
                </div>
            ) : (
                <div className="wb-table-wrap">
                    <div className="wb-table">
                        <div className="wb-table-head">
                            <span>Type</span><span>Hash</span><span>From / To</span>
                            <span>Amount</span><span>Fee</span><span>Status</span>
                            <span>Time</span><span></span>
                        </div>
                        <div className="wb-table-body">
                            {filtered.map(tx => {
                                const net    = networks.find(n => n.id === tx.networkId) ?? selectedNetwork;
                                const isSend = tx.type === "send" || tx.type === "contract";
                                return (
                                    <div key={tx.hash} className="wb-table-row" onClick={() => setSelected(tx)}>
                                        <div className="wb-table-type">
                                            <div className={`wb-type-icon ${isSend ? "sent" : "received"}`}>
                                                {isSend ? <ArrowUpRight size={13} /> : <ArrowDownLeft size={13} />}
                                            </div>
                                            <span>{tx.type === "contract" ? "Contract" : isSend ? "Sent" : "Received"}</span>
                                        </div>
                                        <span className="wb-mono wb-hash">{tx.hash.slice(0, 10)}…{tx.hash.slice(-6)}</span>
                                        <span className="wb-mono wb-addr">{isSend ? shortAddr(tx.to) : shortAddr(tx.from)}</span>
                                        <span className={`wb-amount ${isSend ? "sent" : "received"}`}>
                                            {hideAmounts ? AMOUNT_MASK : <>{isSend ? "−" : "+"}{tx.value} {tx.symbol}</>}
                                        </span>
                                        <span className="wb-mono wb-gas">{hideAmounts ? AMOUNT_MASK : (tx.gasUsed ? `${tx.gasUsed} ${tx.symbol}` : tx.status === "pending" && tx.gasEstimate ? `~${tx.gasEstimate} ${tx.symbol}` : "—")}</span>
                                        <div className="wb-status">
                                            <span className="wb-status-dot" style={{ background: STATUS_COLOR[tx.status] }} />
                                            <span style={{ color: STATUS_COLOR[tx.status], textTransform: "capitalize" }}>{tx.status}</span>
                                        </div>
                                        <span className="wb-time">{timeAgo(tx.timestamp)}</span>
                                        <div className="wb-table-actions" onClick={e => e.stopPropagation()}>
                                            {net.explorerUrl && (
                                                <a href={`${net.explorerUrl}/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="wb-icon-btn sm">
                                                    <ExternalLink size={11} />
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function TxRow({ tx, network: _n, onClick }: { tx: TxRecord; network: NetworkType; onClick?: () => void }) {
    const isSend = tx.type === "send" || tx.type === "contract";
    const hideAmounts = useWallet(s => s.hideAmounts);
    return (
        <div className="wb-recent-row" onClick={onClick} style={onClick ? { cursor: "pointer" } : undefined}>
            <div className={`wb-type-icon sm ${isSend ? "sent" : "received"}`}>
                {isSend ? <ArrowUpRight size={12} /> : <ArrowDownLeft size={12} />}
            </div>
            <div className="wb-recent-info">
                <span className="wb-recent-type">{tx.type === "contract" ? "Contract" : isSend ? "Sent" : "Received"}</span>
                <span className="wb-recent-addr">{isSend ? shortAddr(tx.to) : shortAddr(tx.from)}</span>
            </div>
            <div className="wb-recent-right">
                <span className={`wb-amount ${isSend ? "sent" : "received"}`}>
                    {hideAmounts ? AMOUNT_MASK : <>{isSend ? "−" : "+"}{tx.value} {tx.symbol}</>}
                </span>
                <div className="wb-recent-meta">
                    <span className="wb-status-dot" style={{ background: STATUS_COLOR[tx.status] }} />
                    <span className="wb-time">{timeAgo(tx.timestamp)}</span>
                </div>
            </div>
        </div>
    );
}

function TxDetail({ tx, explorerUrl, rpcUrl, onBack }: { tx: TxRecord; explorerUrl: string; rpcUrl: string; onBack: () => void }) {
    const { copied, copy } = useCopy();
    const isSend = tx.type === "send" || tx.type === "contract";
    const [resolvedFee, setResolvedFee] = useState<string | null>(tx.gasUsed ?? null);
    const patchTxFee  = useWallet(s => s.patchTxFee);
    const hideAmounts = useWallet(s => s.hideAmounts);

    useEffect(() => {
        if (tx.gasUsed || !rpcUrl) return;
        eth.getReceipt(rpcUrl, tx.hash).then(receipt => {
            if (!receipt) return;
            const receiptPrice = receipt.effectiveGasPrice ?? receipt.gasPrice;
            if (!receiptPrice) return;
            const fee = parseFloat(ethers.formatEther(BigInt(receipt.gasUsed) * BigInt(receiptPrice))).toFixed(8);
            setResolvedFee(fee);
            patchTxFee(tx.hash, tx.networkId, fee);
        }).catch(() => {});
    }, [tx.hash, tx.gasUsed, rpcUrl]);

    const actualFee = tx.gasUsed ?? resolvedFee ?? null;
    const feeLabel  = actualFee ? "Fee" : "Est. Fee";
    const feeValue  = actualFee ?? tx.gasEstimate;
    const rows: { label: string; value: string; mono?: boolean }[] = [
        { label: "Hash",  value: tx.hash, mono: true },
        { label: "From",  value: tx.from, mono: true },
        { label: "To",    value: tx.to,   mono: true },
        { label: "Value", value: hideAmounts ? AMOUNT_MASK : `${tx.value} ${tx.symbol}` },
        ...(feeValue ? [{ label: feeLabel, value: hideAmounts ? AMOUNT_MASK : `${feeValue} ${tx.symbol}` }] : []),
        { label: "Type",  value: tx.type === "contract" ? "Contract" : isSend ? "Send" : "Receive" },
        { label: "Time",  value: new Date(tx.timestamp).toLocaleString() },
    ];
    return (
        <div className="wb-activity">
            <div className="wb-activity-bar">
                <button className="wb-back-btn" onClick={onBack}>← Back</button>
                <span className="wb-section-title">Transaction Details</span>
            </div>
            <div className="wb-detail-wrap">
                <div className="wb-detail-status-row">
                    <span className="wb-detail-status-dot" style={{ background: STATUS_COLOR[tx.status] }} />
                    <span className="wb-detail-status-text" style={{ color: STATUS_COLOR[tx.status] }}>
                        {tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
                    </span>
                    {explorerUrl && (
                        <a href={`${explorerUrl}/tx/${tx.hash}`} target="_blank" rel="noreferrer" className="wb-explorer-link">
                            <ExternalLink size={12} /> View on Explorer
                        </a>
                    )}
                </div>
                <div className="wb-detail-card">
                    {rows.map(({ label, value, mono }, i) => (
                        <div key={label} className={`wb-detail-row ${i < rows.length - 1 ? "bordered" : ""}`}>
                            <span className="wb-detail-label">{label}</span>
                            <div className="wb-detail-val-wrap">
                                <span className={`wb-detail-val ${mono ? "mono" : ""}`}>{value}</span>
                                {mono && (
                                    <button className="wb-icon-btn sm" onClick={() => copy(value)}>
                                        {copied ? <Check size={11} /> : <Copy size={11} />}
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {tx.tokenTransfer && (() => {
                    const tt = tx.tokenTransfer;
                    const tokenRows: { label: string; value: string; mono?: boolean }[] = [
                        { label: "Token",     value: tt.tokenSymbol },
                        { label: "Recipient", value: tt.recipient,        mono: true },
                        { label: "Amount",    value: `${tt.amount} ${tt.tokenSymbol}` },
                        { label: "Contract",  value: tt.contractAddress,  mono: true },
                    ];
                    return (
                        <div className="wb-detail-card">
                            <div className="wb-detail-section-title">Token Transfer</div>
                            {tokenRows.map(({ label, value, mono }, i) => (
                                <div key={label} className={`wb-detail-row ${i < tokenRows.length - 1 ? "bordered" : ""}`}>
                                    <span className="wb-detail-label">{label}</span>
                                    <div className="wb-detail-val-wrap">
                                        <span className={`wb-detail-val ${mono ? "mono" : ""}`}>{value}</span>
                                        {mono && (
                                            <button className="wb-icon-btn sm" onClick={() => copy(value)}>
                                                {copied ? <Check size={11} /> : <Copy size={11} />}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    );
                })()}
            </div>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════════════════
   SETTINGS — sub-sections
══════════════════════════════════════════════════════════════════════════ */
type SettingsKey = "accounts" | "networks" | "security" | "sites" | "advanced";

/* ── Export sub-view — module-level so React never remounts it on parent re-renders ── */
function ExportView({ title, isPhrase, onReveal, onDone }: {
    title: string;
    isPhrase: boolean;
    onReveal: (pw: string) => Promise<string>;
    onDone: () => void;
}) {
    const [exportPw,     setExportPw]     = useState("");
    const [exportPwVis,  setExportPwVis]  = useState(false);
    const [secret,       setSecret]       = useState("");
    const [secretCopied, setSecretCopied] = useState(false);
    const [err,          setErr]          = useState("");

    async function reveal() {
        if (!exportPw) return;
        try { setSecret(await onReveal(exportPw)); setExportPw(""); }
        catch (e) { setErr(String(e).replace(/^Error:\s*/, "")); }
    }

    return (
        <div className="wb-section-content">
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={onDone}>← Back</button>
                <span className="wb-sc-title">{title}</span>
            </div>
            <div className="wb-acc-subview">
                <div className="wb-export-warning">
                    <AlertTriangle size={15} />
                    <span>Never share your {isPhrase ? "recovery phrase" : "private key"} with anyone. Anyone who has it can access your funds.</span>
                </div>

                {!secret ? (
                    <>
                        <div className="wb-field">
                            <label className="wb-field-label">Enter your password to continue</label>
                            <div className="wb-pk-wrap">
                                <input className="wb-input" autoFocus
                                    type={exportPwVis ? "text" : "password"} placeholder="••••••••"
                                    value={exportPw}
                                    onChange={e => { setExportPw(e.target.value); setErr(""); }}
                                    onKeyDown={e => e.key === "Enter" && reveal()} />
                                <button className="wb-pk-eye" type="button" onClick={() => setExportPwVis(v => !v)}>
                                    {exportPwVis ? <EyeOff size={14} /> : <Eye size={14} />}
                                </button>
                            </div>
                        </div>
                        {err && <div className="wb-error-text">{err}</div>}
                        <div className="wb-form-actions">
                            <button className="wb-cancel-btn" onClick={onDone}>Cancel</button>
                            <button className="wb-save-btn" disabled={!exportPw} onClick={reveal}>Reveal</button>
                        </div>
                    </>
                ) : isPhrase ? (
                    <>
                        <div className="wb-mnemonic-grid">
                            {secret.split(" ").map((w, i) => (
                                <div key={i} className="wb-mnemonic-word">
                                    <span className="wb-mnemonic-num">{i + 1}</span>
                                    <span className="wb-mnemonic-val">{w}</span>
                                </div>
                            ))}
                        </div>
                        <button className="wb-export-copy-btn" onClick={() => {
                            navigator.clipboard.writeText(secret).catch(() => {});
                            setSecretCopied(true); setTimeout(() => setSecretCopied(false), 1500);
                        }}>
                            {secretCopied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy Phrase</>}
                        </button>
                        <button className="wb-cancel-btn" style={{ alignSelf: "flex-start" }} onClick={onDone}>Done</button>
                    </>
                ) : (
                    <>
                        <div className="wb-export-pk-box">
                            <span className="wb-export-pk-text">{secret}</span>
                        </div>
                        <button className="wb-export-copy-btn" onClick={() => {
                            navigator.clipboard.writeText(secret).catch(() => {});
                            setSecretCopied(true); setTimeout(() => setSecretCopied(false), 1500);
                        }}>
                            {secretCopied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy Key</>}
                        </button>
                        <button className="wb-cancel-btn" style={{ alignSelf: "flex-start" }} onClick={onDone}>Done</button>
                    </>
                )}
            </div>
        </div>
    );
}

/* ── Accounts section ── */
type AccView =
    | { type: "list" }
    | { type: "add-account"; walletId: string; defaultName: string }
    | { type: "import-account"; walletId: string }
    | { type: "create-wallet" }
    | { type: "import-wallet" }
    | { type: "rename-wallet"; walletId: string; current: string }
    | { type: "rename-account"; address: string; walletId: string; current: string }
    | { type: "export-phrase"; walletId: string; walletName: string }
    | { type: "export-pk"; address: string; accountName: string };

function AccountsSection() {
    const {
        wallets, activeWalletId, selectedAccount,
        selectAccount, addAccount, importAccount,
        addWallet, removeWallet, renameWallet,
        removeAccount, renameAccount,
        genMnemonic, checkMnemonic,
        exportMnemonic, exportPrivateKey,
    } = useWallet();

    const [view, setView]             = useState<AccView>({ type: "list" });
    const [expanded, setExpanded]     = useState<Set<string>>(() => new Set([activeWalletId]));
    const [openMenu, setOpenMenu]     = useState<string | null>(null);
    const [renameVal, setRenameVal]   = useState("");
    const [words, setWords]           = useState<string[]>([]);
    const [mInput, setMInput]         = useState("");
    const [walletName, setWName]      = useState("");
    const [pkInput, setPkInput]       = useState("");
    const [pkVisible, setPkVisible]   = useState(false);
    const [backedUp, setBackedUp]     = useState(false);
    const [addAccName, setAddAccName] = useState("");
    const [err, setErr]               = useState("");
    const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
    const [isRemovalPopupOpen, setRemovalPopup] = useState(false);
    const { pos: menuPos, open: openMenuAt, close: closeMenu } = useFloatingMenu();

    function closeAllMenus() { setOpenMenu(null); closeMenu(); }
    function handleOpenMenu(key: string, btn: HTMLElement) {
        if (openMenu === key) { closeAllMenus(); return; }
        setOpenMenu(key);
        openMenuAt(btn);
    }

    function copyAddr(addr: string) {
        navigator.clipboard.writeText(addr).catch(() => {});
        setCopiedAddr(addr);
        setTimeout(() => setCopiedAddr(null), 1500);
    }

    function goList()   { setView({ type: "list" }); setErr(""); }
    function toggleExp(id: string) {
        setExpanded(p => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
    }

    /* create wallet */
    function openCreate() {
        const phrase = genMnemonic();
        setWords(phrase.split(" ")); setWName(`Wallet ${wallets.length + 1}`);
        setBackedUp(false); setErr(""); setView({ type: "create-wallet" });
    }
    async function confirmCreate() {
        if (!backedUp) { setErr("Please confirm you've saved your recovery phrase."); return; }
        try { await addWallet(walletName.trim() || `Wallet ${wallets.length + 1}`, words.join(" ")); goList(); }
        catch (e) { setErr(String(e)); }
    }

    /* import wallet */
    function openImportWallet() {
        setMInput(""); setWName(`Wallet ${wallets.length + 1}`); setErr(""); setView({ type: "import-wallet" });
    }
    async function confirmImportWallet() {
        if (!checkMnemonic(mInput)) { setErr("Invalid recovery phrase."); return; }
        try { await addWallet(walletName.trim() || `Wallet ${wallets.length + 1}`, mInput.trim()); goList(); }
        catch (e) { setErr(String(e)); }
    }

    /* import account */
    function openImportAcc(walletId: string) {
        setPkInput(""); setPkVisible(false); setErr(""); setView({ type: "import-account", walletId });
    }
    async function confirmImportAcc() {
        if (view.type !== "import-account") return;
        try { await importAccount(pkInput.trim(), view.walletId); goList(); }
        catch (e) { setErr(String(e)); }
    }

    /* add account */
    function openAddAcc(group: WalletGroup) {
        const def = `Account ${group.accounts.length + 1}`;
        setAddAccName(def); setView({ type: "add-account", walletId: group.id, defaultName: def });
    }
    async function confirmAddAcc() {
        if (view.type !== "add-account") return;
        await addAccount(view.walletId, addAccName.trim() || view.defaultName); goList();
    }

    /* rename */
    function openRenameWallet(id: string, cur: string) { setRenameVal(cur); setErr(""); setView({ type: "rename-wallet", walletId: id, current: cur }); }
    async function confirmRenameWallet() { if (view.type !== "rename-wallet") return; await renameWallet(view.walletId, renameVal.trim()); goList(); }
    function openRenameAcc(address: string, walletId: string, cur: string) { setRenameVal(cur); setErr(""); setView({ type: "rename-account", address, walletId, current: cur }); }
    async function confirmRenameAcc() { if (view.type !== "rename-account") return; await renameAccount(view.address, renameVal.trim()); goList(); }

    /* ── sub-view: create wallet ── */
    if (view.type === "create-wallet") return (
        <div className="wb-section-content" onClick={() => setOpenMenu(null)}>
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={goList}>← Back</button>
                <span className="wb-sc-title">Create Wallet</span>
            </div>
            <div className="wb-acc-subview">
                <div className="wb-field">
                    <label className="wb-field-label">Wallet Name</label>
                    <input className="wb-input" value={walletName} placeholder={`Wallet ${wallets.length + 1}`}
                        onChange={e => setWName(e.target.value)} />
                </div>
                <div className="wb-field">
                    <label className="wb-field-label">Recovery Phrase — write it down and store safely</label>
                    <div className="wb-mnemonic-grid">
                        {words.map((w, i) => (
                            <div key={i} className="wb-mnemonic-word">
                                <span className="wb-mnemonic-num">{i + 1}</span>
                                <span className="wb-mnemonic-val">{w}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <label className="wb-checkbox-row">
                    <input type="checkbox" checked={backedUp} onChange={e => setBackedUp(e.target.checked)} />
                    <span>I've saved my recovery phrase</span>
                </label>
                {err && <div className="wb-error-text">{err}</div>}
                <div className="wb-form-actions">
                    <button className="wb-cancel-btn" onClick={goList}>Cancel</button>
                    <button className="wb-save-btn" onClick={confirmCreate} disabled={!backedUp}>Create Wallet</button>
                </div>
            </div>
        </div>
    );

    /* ── sub-view: import wallet ── */
    if (view.type === "import-wallet") return (
        <div className="wb-section-content" onClick={() => setOpenMenu(null)}>
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={goList}>← Back</button>
                <span className="wb-sc-title">Import Wallet</span>
            </div>
            <div className="wb-acc-subview">
                <div className="wb-field">
                    <label className="wb-field-label">Wallet Name</label>
                    <input className="wb-input" value={walletName} placeholder="Imported Wallet"
                        onChange={e => setWName(e.target.value)} />
                </div>
                <div className="wb-field">
                    <label className="wb-field-label">Recovery Phrase (12 or 24 words)</label>
                    <textarea className="wb-textarea" rows={3}
                        placeholder="Enter words separated by spaces"
                        value={mInput} onChange={e => { setMInput(e.target.value); setErr(""); }} />
                </div>
                {err && <div className="wb-error-text">{err}</div>}
                <div className="wb-form-actions">
                    <button className="wb-cancel-btn" onClick={goList}>Cancel</button>
                    <button className="wb-save-btn" onClick={confirmImportWallet} disabled={!mInput.trim()}>Import</button>
                </div>
            </div>
        </div>
    );

    /* ── sub-view: import account ── */
    if (view.type === "import-account") return (
        <div className="wb-section-content" onClick={() => setOpenMenu(null)}>
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={goList}>← Back</button>
                <span className="wb-sc-title">Import Account by Private Key</span>
            </div>
            <div className="wb-acc-subview">
                <div className="wb-acc-import-info">
                    <KeyRound size={14} />
                    Imported accounts are stored encrypted in this device only. Re-enter the private key if you reinstall.
                </div>
                <div className="wb-field">
                    <label className="wb-field-label">Private Key</label>
                    <div className="wb-pk-wrap">
                        <input className="wb-input" type={pkVisible ? "text" : "password"}
                            placeholder="0x…" spellCheck={false}
                            value={pkInput} onChange={e => { setPkInput(e.target.value); setErr(""); }} />
                        <button className="wb-pk-eye" onClick={() => setPkVisible(v => !v)} type="button">
                            {pkVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                        </button>
                    </div>
                </div>
                {err && <div className="wb-error-text">{err}</div>}
                <div className="wb-form-actions">
                    <button className="wb-cancel-btn" onClick={goList}>Cancel</button>
                    <button className="wb-save-btn" onClick={confirmImportAcc} disabled={!pkInput.trim()}>Import Account</button>
                </div>
            </div>
        </div>
    );

    /* ── sub-view: add account ── */
    if (view.type === "add-account") return (
        <div className="wb-section-content" onClick={() => setOpenMenu(null)}>
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={goList}>← Back</button>
                <span className="wb-sc-title">Add Account</span>
            </div>
            <div className="wb-acc-subview">
                <div className="wb-field">
                    <label className="wb-field-label">Account Name</label>
                    <input className="wb-input" autoFocus value={addAccName}
                        placeholder={view.defaultName}
                        onChange={e => setAddAccName(e.target.value)}
                        onKeyDown={e => e.key === "Enter" && confirmAddAcc()} />
                </div>
                <div className="wb-form-actions">
                    <button className="wb-cancel-btn" onClick={goList}>Cancel</button>
                    <button className="wb-save-btn" onClick={confirmAddAcc}>Add Account</button>
                </div>
            </div>
        </div>
    );

    /* ── sub-view: rename ── */
    if (view.type === "rename-wallet" || view.type === "rename-account") {
        const isWallet = view.type === "rename-wallet";
        const confirm  = isWallet ? confirmRenameWallet : confirmRenameAcc;
        return (
            <div className="wb-section-content" onClick={() => setOpenMenu(null)}>
                <div className="wb-sc-back-header">
                    <button className="wb-back-btn" onClick={goList}>← Back</button>
                    <span className="wb-sc-title">Rename {isWallet ? "Wallet" : "Account"}</span>
                </div>
                <div className="wb-acc-subview">
                    <div className="wb-field">
                        <label className="wb-field-label">New Name</label>
                        <input className="wb-input" autoFocus value={renameVal}
                            onChange={e => setRenameVal(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && confirm()} />
                    </div>
                    <div className="wb-form-actions">
                        <button className="wb-cancel-btn" onClick={goList}>Cancel</button>
                        <button className="wb-save-btn" onClick={confirm} disabled={!renameVal.trim()}>Save</button>
                    </div>
                </div>
            </div>
        );
    }

    if (view.type === "export-phrase") return (
        <ExportView title={`Backup — ${view.walletName}`} isPhrase={true}
            onReveal={pw => exportMnemonic(view.walletId, pw)}
            onDone={goList} />
    );

    if (view.type === "export-pk") return (
        <ExportView title={`Private Key — ${view.accountName}`} isPhrase={false}
            onReveal={pw => exportPrivateKey(view.address, pw)}
            onDone={goList} />
    );

    /* ── main list view ── */
    return (
        <div className="wb-section-content" onClick={closeAllMenus}>
            <div className="wb-sc-header">
                <div>
                    <div className="wb-sc-title">Accounts & Wallets</div>
                    <div className="wb-sc-desc">Manage wallets, add or import accounts</div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                    <button className="wb-add-btn" onClick={openCreate}><Plus size={12} /> New Wallet</button>
                    <button className="wb-add-btn" onClick={openImportWallet}><Download size={12} /> Import Wallet</button>
                </div>
            </div>

            <div className="wb-acc-wallet-list">
                {wallets.map(group => (
                    <div key={group.id} className="wb-acc-wallet-card">
                        {/* Wallet header */}
                        <div className={`wb-acc-wallet-header ${wallets.length > 1 && group.id === activeWalletId ? "active" : ""}`}
                            onClick={() => toggleExp(group.id)}>
                            <button className="wb-acc-expand-btn" onClick={e => { e.stopPropagation(); toggleExp(group.id); }}>
                                {expanded.has(group.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>
                            <span className="wb-acc-wallet-name">{group.name}</span>
                            <span className="wb-acc-wallet-count">{group.accounts.length} account{group.accounts.length !== 1 ? "s" : ""}</span>

                            {/* Wallet context menu trigger */}
                            <div onClick={e => e.stopPropagation()}>
                                <button className="wb-icon-btn sm"
                                    onClick={e => handleOpenMenu(group.id, e.currentTarget)}>
                                    <MoreVertical size={13} />
                                </button>
                            </div>
                        </div>

                        {/* Accounts */}
                        {expanded.has(group.id) && (
                            <div className="wb-acc-accounts">
                                {group.accounts.map(acc => {
                                    const isActive = acc.address === selectedAccount;
                                    const menuKey  = `${group.id}:${acc.address}`;
                                    return (
                                        <div key={acc.address}
                                            className={`wb-acc-row ${isActive ? "active" : ""}`}
                                            onClick={() => selectAccount(acc.address)}>
                                            <div className="wb-acc-avatar" style={{ background: avatarColor(acc.name) }}>
                                                {acc.name[0].toUpperCase()}
                                            </div>
                                            <div className="wb-acc-info">
                                                <div className="wb-acc-name-row">
                                                    <span className="wb-acc-name">{acc.name}</span>
                                                    {acc.imported && <span className="wb-acc-badge">Imported</span>}
                                                    {isActive   && <span className="wb-acc-badge active">Active</span>}
                                                </div>
                                                <span className="wb-acc-addr">{shortAddr(acc.address)}</span>
                                            </div>
                                            {/* Account actions */}
                                            <div className="wb-acc-row-actions" onClick={e => e.stopPropagation()}>
                                                <button className="wb-icon-btn sm" onClick={() => copyAddr(acc.address)} title="Copy address">
                                                    {copiedAddr === acc.address ? <Check size={11} /> : <Copy size={11} />}
                                                </button>
                                                <button className="wb-icon-btn sm"
                                                    onClick={e => handleOpenMenu(menuKey, e.currentTarget)}>
                                                    <MoreVertical size={13} />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}

                                {/* Per-wallet actions */}
                                <div className="wb-acc-wallet-actions">
                                    <button className="wb-acc-action-btn" onClick={() => openAddAcc(group)}>
                                        <Plus size={12} /> Add Account
                                    </button>
                                    <button className="wb-acc-action-btn" onClick={() => openImportAcc(group.id)}>
                                        <Download size={12} /> Import Account
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {/* Single fixed-position context menu — never clipped by any scroll container */}
            {menuPos && openMenu && (() => {
                const isWalletMenu = wallets.some(g => g.id === openMenu);
                if (isWalletMenu) {
                    const group = wallets.find(g => g.id === openMenu)!;
                    return (
                        <>
                        <div className="wb-acc-ctx-menu"
                            style={{ position: "fixed", top: menuPos.top, bottom: menuPos.bottom, right: menuPos.right, left: "auto", zIndex: 9999 }}
                            onClick={e => e.stopPropagation()}>
                            <button className="wb-acc-ctx-row" onClick={() => { openRenameWallet(group.id, group.name); closeAllMenus(); }}>
                                <Pencil size={12} /> Rename Wallet
                            </button>
                            <button className="wb-acc-ctx-row" onClick={() => { setView({ type: "export-phrase", walletId: group.id, walletName: group.name }); closeAllMenus(); }}>
                                <KeyRound size={12} /> Backup Phrase
                            </button>
                            {wallets.length > 1 && group.id !== activeWalletId && (
                                <button className="wb-acc-ctx-row danger" onClick={() => { setRemovalPopup(true) }}>
                                    <Trash2 size={12} /> Remove Wallet
                                </button>
                            )}
                        </div>
                              {isRemovalPopupOpen && (
                                        <ConfirmModal
                                            message={`Do you want to remove ${group.name} wallet?`}
                                            onConfirm={() => { removeWallet(group.id); closeAllMenus(); setRemovalPopup(false);}}
                                            onCancel={() => {closeAllMenus(); setRemovalPopup(false);}}
                                        />
                                    )}
                        </>
                    );
                }
                const [walletId, address] = openMenu.split(":");
                const group = wallets.find(g => g.id === walletId);
                const acc   = group?.accounts.find(a => a.address === address);
                if (!group || !acc) return null;
                return (
                   <>
                    <div className="wb-acc-ctx-menu"
                        style={{ position: "fixed", top: menuPos.top, bottom: menuPos.bottom, right: menuPos.right, left: "auto", zIndex: 9999 }}
                        onClick={e => e.stopPropagation()}>
                        <button className="wb-acc-ctx-row" onClick={() => { openRenameAcc(acc.address, group.id, acc.name); closeAllMenus(); }}>
                            <Pencil size={12} /> Rename
                        </button>
                        <button className="wb-acc-ctx-row" onClick={() => { setView({ type: "export-pk", address: acc.address, accountName: acc.name }); closeAllMenus(); }}>
                            <KeyRound size={12} /> Export Key
                        </button>
                        {group.accounts.length > 1 && acc.address !== selectedAccount && (
                            <button className="wb-acc-ctx-row danger" onClick={() => { setRemovalPopup(true); }}>
                                <Trash2 size={12} /> Remove
                            </button>
                        )}
                    </div>
                    {isRemovalPopupOpen && (
                                        <ConfirmModal
                                            message={`Remove ${acc.name} account from your wallet?`}
                                            onConfirm={() => { removeAccount(acc.address); closeAllMenus(); setRemovalPopup(false);}}
                                            onCancel={() => {closeAllMenus(); setRemovalPopup(false);}}
                                        />
                                    )}
                    </>
                );
            })()}
        </div>
    );
}

/* ── Networks section ── */
const NET_COLORS = ["#627EEA","#8247E5","#28A0F0","#7B68EE","#E8831A","#2DAA57","#C93B3B","#F3BA2F","#5470C6","#E91E8C"];

type NetFormData = { name: string; rpcUrl: string; chainId: string; symbol: string; explorerUrl: string; color: string; };
const EMPTY_NET: NetFormData = { name: "", rpcUrl: "", chainId: "", symbol: "", explorerUrl: "", color: NET_COLORS[0] };

function NetworksSection() {
    const { networks, addNetwork, updateNetwork, removeNetwork, selectedNetwork } = useWallet();
    const [netView,    setNetView]    = useState<"list" | "form">("list");
    const [editing,    setEditing]    = useState<NetworkType | null>(null);
    const [form,       setForm]       = useState<NetFormData>(EMPTY_NET);
    const [formErrs,   setFormErrs]   = useState<Partial<NetFormData>>({});
    const [confirmId,  setConfirmId]  = useState<string | null>(null);
    const [menuNetId,  setMenuNetId]  = useState<string | null>(null);
    const { pos: menuPos, open: openMenuAt, close: closeMenu } = useFloatingMenu();

    function openAdd() {
        setEditing(null); setForm(EMPTY_NET); setFormErrs({}); setNetView("form");
    }
    function openEdit(n: NetworkType) {
        setEditing(n);
        setForm({ name: n.name, rpcUrl: n.rpcUrl, chainId: n.chainId, symbol: n.symbol, explorerUrl: n.explorerUrl, color: n.color });
        setFormErrs({}); setNetView("form");
    }
    function setF(key: keyof NetFormData, val: string) { setForm(f => ({ ...f, [key]: val })); }

    function validate() {
        const e: Partial<NetFormData> = {};
        if (!form.name.trim())    e.name    = "Required";
        if (!form.rpcUrl.trim())  e.rpcUrl  = "Required";
        if (!form.chainId.trim()) e.chainId = "Required";
        if (!form.symbol.trim())  e.symbol  = "Required";
        setFormErrs(e);
        return Object.keys(e).length === 0;
    }

    async function save() {
        if (!validate()) return;
        const net: NetworkType = {
            id:          editing?.id ?? `custom-${Date.now()}`,
            name:        form.name.trim(),
            shortName:   form.name.trim().split(" ")[0].slice(0, 10),
            color:       form.color,
            chainId:     form.chainId.trim(),
            rpcUrl:      form.rpcUrl.trim(),
            symbol:      form.symbol.trim().toUpperCase(),
            explorerUrl: form.explorerUrl.trim(),
            builtIn:     editing?.builtIn ?? false,
        };
        editing ? await updateNetwork(net) : await addNetwork(net);
        setNetView("list");
    }

    /* ── form sub-view ── */
    if (netView === "form") return (
        <div className="wb-section-content" onClick={closeMenu}>
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={() => setNetView("list")}>← Back</button>
                <span className="wb-sc-title">{editing ? "Edit Network" : "Add Network"}</span>
            </div>
            <div className="wb-acc-subview">
                {(["name","rpcUrl","chainId","symbol","explorerUrl"] as (keyof NetFormData)[]).map(key => (
                    <div key={key} className="wb-field">
                        <label className="wb-field-label">
                            {key === "name" ? "Network Name" : key === "rpcUrl" ? "RPC URL" : key === "chainId" ? "Chain ID" : key === "symbol" ? "Symbol" : "Explorer URL"}
                            {key === "explorerUrl" && <span style={{ color: "var(--text-muted)", marginLeft: 4, fontSize: 10 }}>(optional)</span>}
                        </label>
                        <input className={`wb-input ${formErrs[key] ? "error" : ""}`}
                            placeholder={key === "name" ? "e.g. My Chain" : key === "rpcUrl" ? "https://rpc.example.com" : key === "chainId" ? "e.g. 1" : key === "symbol" ? "e.g. ETH" : "https://explorer.example.com"}
                            value={form[key]} onChange={e => setF(key, e.target.value)} />
                        {formErrs[key] && <span className="wb-input-err">{formErrs[key]}</span>}
                    </div>
                ))}
                <div className="wb-field">
                    <label className="wb-field-label">Color</label>
                    <div className="wb-net-color-grid">
                        {NET_COLORS.map(c => (
                            <button key={c} className={`wb-net-swatch ${form.color === c ? "selected" : ""}`}
                                style={{ background: c }} onClick={() => setF("color", c)}>
                                {form.color === c && <Check size={10} color="#fff" strokeWidth={3} />}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="wb-form-actions">
                    <button className="wb-cancel-btn" onClick={() => setNetView("list")}>Cancel</button>
                    <button className="wb-save-btn" onClick={save}>{editing ? "Save Changes" : "Add Network"}</button>
                </div>
            </div>
        </div>
    );

    const activeNet = menuNetId ? networks.find(n => n.id === menuNetId) : null;

    /* ── list view ── */
    return (
        <div className="wb-section-content" onClick={closeMenu}>
            <div className="wb-sc-header">
                <div><div className="wb-sc-title">Networks</div><div className="wb-sc-desc">Add and manage RPC networks</div></div>
                <button className="wb-add-btn" onClick={openAdd}><Plus size={12} /> Add Network</button>
            </div>
            <div className="wb-setting-group">
                {networks.map(n => {
                    const isActive = n.id === selectedNetwork.id;
                    return (
                        <div key={n.id} className={`wb-setting-item ${isActive ? "wb-net-row-active" : ""}`}>
                            <div className="wb-setting-item-left">
                                <span className="wb-net-dot lg" style={{ background: n.color }} />
                                <div>
                                    <div className="wb-setting-label">{n.name}</div>
                                    <div className="wb-setting-sub">Chain {n.chainId} · {n.symbol} · <span style={{ fontFamily: "monospace", fontSize: 10 }}>{n.rpcUrl.replace(/^https?:\/\//, "").slice(0, 32)}{n.rpcUrl.length > 40 ? "…" : ""}</span></div>
                                </div>
                            </div>
                            <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={e => e.stopPropagation()}>
                                {isActive && <span className="wb-acc-badge active">Active</span>}
                                <button className="wb-icon-btn sm" onClick={e => {
                                    if (menuNetId === n.id) { closeMenu(); setMenuNetId(null); return; }
                                    setMenuNetId(n.id);
                                    openMenuAt(e.currentTarget);
                                }}>
                                    <MoreVertical size={13} />
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Floating context menu — position: fixed, never clipped */}
            {menuPos && activeNet && (
                <div className="wb-acc-ctx-menu"
                    style={{ position: "fixed", top: menuPos.top, bottom: menuPos.bottom, right: menuPos.right, left: "auto", zIndex: 9999 }}
                    onClick={e => e.stopPropagation()}>
                    <button className="wb-acc-ctx-row" onClick={() => { openEdit(activeNet); closeMenu(); setMenuNetId(null); }}>
                        <Pencil size={12} /> Edit
                    </button>
                    {activeNet.id !== selectedNetwork.id && (
                        <button className="wb-acc-ctx-row danger" onClick={() => { setConfirmId(activeNet.id); closeMenu(); setMenuNetId(null); }}>
                            <Trash2 size={12} /> Remove
                        </button>
                    )}
                </div>
            )}

            {/* Remove confirmation */}
            {confirmId && (
                <div className="wb-overlay" onClick={() => setConfirmId(null)}>
                    <div className="wb-modal" style={{ maxWidth: 340 }} onClick={e => e.stopPropagation()}>
                        <div className="wb-modal-header">
                            <span className="wb-modal-title">Remove Network</span>
                            <button className="wb-icon-btn" onClick={() => setConfirmId(null)}><X size={15} /></button>
                        </div>
                        <div className="wb-modal-body">
                            <span className="wb-modal-hint">
                                Remove <strong>{networks.find(n => n.id === confirmId)?.name}</strong>? This cannot be undone.
                            </span>
                            <div className="wb-modal-footer">
                                <button className="wb-cancel-btn" onClick={() => setConfirmId(null)}>Cancel</button>
                                <button className="wb-danger-btn" onClick={() => { removeNetwork(confirmId); setConfirmId(null); }}>Remove</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ── Security section ── */
const LOCK_OPTIONS = [
    { label: "1 minute",  ms: 1 * 60_000 },
    { label: "5 minutes", ms: 5 * 60_000 },
    { label: "10 minutes", ms: 10 * 60_000 },
    { label: "20 minutes", ms: 20 * 60_000 },
    { label: "30 minutes", ms: 30 * 60_000 },
    { label: "1 hour",    ms: 60 * 60_000 },
    { label: "Never",     ms: 0 },
];

type SecView = "main" | "change-password";

function SecuritySection() {
    const { autoLockMs, setAutoLock, changePassword, hideAmounts, setHideAmounts } = useWallet();
    const [secView,   setSecView]   = useState<SecView>("main");
    const [curPw,     setCurPw]     = useState("");
    const [newPw,     setNewPw]     = useState("");
    const [confirmPw, setConfirmPw] = useState("");
    const [pwVis,     setPwVis]     = useState({ cur: false, new: false, confirm: false });
    const [pwErr,     setPwErr]     = useState("");
    const [pwOk,      setPwOk]      = useState(false);
    const [saving,    setSaving]    = useState(false);

    function resetPwForm() {
        setCurPw(""); setNewPw(""); setConfirmPw("");
        setPwVis({ cur: false, new: false, confirm: false });
        setPwErr(""); setPwOk(false);
    }

    async function handleChangePassword() {
        if (!curPw)             { setPwErr("Enter your current password.");          return; }
        if (newPw.length < 8)   { setPwErr("New password must be at least 8 characters."); return; }
        if (newPw !== confirmPw){ setPwErr("Passwords don't match.");                return; }
        setSaving(true); setPwErr("");
        const ok = await changePassword(curPw, newPw);
        setSaving(false);
        if (ok) { setPwOk(true); setTimeout(() => { setSecView("main"); resetPwForm(); }, 1500); }
        else    { setPwErr("Current password is incorrect."); }
    }

    /* ── change-password sub-view ── */
    if (secView === "change-password") return (
        <div className="wb-section-content">
            <div className="wb-sc-back-header">
                <button className="wb-back-btn" onClick={() => { setSecView("main"); resetPwForm(); }}>← Back</button>
                <span className="wb-sc-title">Change Password</span>
            </div>
            <div className="wb-acc-subview">
                {pwOk ? (
                    <div className="wb-security-ok">
                        <Check size={22} color="var(--green)" />
                        <span>Password updated successfully.</span>
                    </div>
                ) : (
                    <>
                        {(["cur","new","confirm"] as const).map(field => {
                            const val     = field === "cur" ? curPw : field === "new" ? newPw : confirmPw;
                            const setVal  = field === "cur" ? setCurPw : field === "new" ? setNewPw : setConfirmPw;
                            const visible = pwVis[field];
                            const label   = field === "cur" ? "Current Password" : field === "new" ? "New Password" : "Confirm New Password";
                            return (
                                <div key={field} className="wb-field">
                                    <label className="wb-field-label">{label}</label>
                                    <div className="wb-pk-wrap">
                                        <input className="wb-input" type={visible ? "text" : "password"}
                                            placeholder="••••••••" value={val}
                                            onChange={e => { setVal(e.target.value); setPwErr(""); }} />
                                        <button className="wb-pk-eye" type="button"
                                            onClick={() => setPwVis(v => ({ ...v, [field]: !v[field] }))}>
                                            {visible ? <EyeOff size={14} /> : <Eye size={14} />}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                        {pwErr && <div className="wb-error-text">{pwErr}</div>}
                        <div className="wb-form-actions">
                            <button className="wb-cancel-btn" onClick={() => { setSecView("main"); resetPwForm(); }}>Cancel</button>
                            <button className="wb-save-btn" onClick={handleChangePassword} disabled={saving || !curPw || !newPw || !confirmPw}>
                                {saving ? <><span className="wb-btn-spinner" /> Saving…</> : "Update Password"}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );

    /* ── main view ── */
    return (
        <div className="wb-section-content">
            <div className="wb-sc-header">
                <div><div className="wb-sc-title">Security & Privacy</div><div className="wb-sc-desc">Lock, password, and privacy settings</div></div>
            </div>

            <div className="wb-setting-group">
                <div className="wb-setting-group-title">Session</div>

                {/* Auto-lock */}
                <div className="wb-setting-item wb-setting-item--col">
                    <div className="wb-setting-item-left">
                        <Clock size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Auto-Lock Timeout</div>
                            <div className="wb-setting-sub">Lock wallet after inactivity</div>
                        </div>
                    </div>
                    <div className="wb-lock-options">
                        {LOCK_OPTIONS.map(opt => (
                            <button key={opt.ms}
                                className={`wb-lock-opt${autoLockMs === opt.ms ? " active" : ""}`}
                                onClick={() => setAutoLock(opt.ms)}>
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Change password */}
                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <Lock size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Change Password</div>
                            <div className="wb-setting-sub">Update your wallet unlock password</div>
                        </div>
                    </div>
                    <button className="wb-add-btn" onClick={() => setSecView("change-password")}>
                        <Pencil size={11} /> Change
                    </button>
                </div>
            </div>

            <div className="wb-setting-group">
                <div className="wb-setting-group-title">Privacy</div>

                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <EyeOff size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Hide Amounts</div>
                            <div className="wb-setting-sub">Mask balances and transaction values</div>
                        </div>
                    </div>
                    <button
                        className={`wb-toggle${hideAmounts ? " on" : ""}`}
                        onClick={() => setHideAmounts(!hideAmounts)}
                        aria-pressed={hideAmounts}
                    >
                        <span className="wb-toggle-thumb" />
                    </button>
                </div>

                {/* TODO: error logs and analytics need to be implemented in future */}
                {/* <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <SlidersHorizontal size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Analytics & Error Reporting</div>
                            <div className="wb-setting-sub">Help improve Plato by sharing error logs</div>
                        </div>
                    </div>
                    <button
                        className={`wb-toggle${analytics ? " on" : ""}`}
                        onClick={() => setAnalytics(!analytics)}
                        aria-pressed={analytics}
                    >
                        <span className="wb-toggle-thumb" />
                    </button>
                </div> */}
            </div>
        </div>
    );
}

/* ── Connected Sites section ── */
function SitesSection() {
    const { disconnectSite } = useWallet();
    const [sites, setSites] = useState<Record<string, string[]>>({});
    useEffect(() => {
        import("../../lib/storage").then(({ storage }) => storage.getConnectedSites().then(s => setSites(s ?? {})));
    }, []);

    async function handleDisconnect(origin: string) {
        await disconnectSite(origin);
        setSites(prev => { const next = { ...prev }; delete next[origin]; return next; });
    }

    const entries = Object.entries(sites).filter(([, a]) => a.length > 0);
    return (
        <div className="wb-section-content">
            <div className="wb-sc-header"><div><div className="wb-sc-title">Connected Sites</div><div className="wb-sc-desc">DApps with access to your accounts</div></div></div>
            {entries.length === 0 ? (
                <div className="wb-empty-state sm"><Unplug size={28} className="wb-empty-icon" /><span>No connected sites</span></div>
            ) : (
                <div className="wb-setting-group">
                    {entries.map(([origin, addrs]) => (
                        <div key={origin} className="wb-setting-item">
                            <div className="wb-setting-item-left">
                                <Globe size={15} className="wb-setting-icon" />
                                <div>
                                    <div className="wb-setting-label">{origin}</div>
                                    <div className="wb-setting-sub">{addrs.length} account{addrs.length > 1 ? "s" : ""} connected</div>
                                </div>
                            </div>
                            <button className="wb-danger-btn" onClick={() => handleDisconnect(origin)}>Disconnect</button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ── Advanced section ── */
type AdvView = "main" | "export-phrase" | "export-pk";

function AdvancedSection() {
    const {
        reset, exportMnemonic, exportPrivateKey,
        activeWalletId, wallets, selectedAccount, accounts,
        rpcTimeout, debugLogs, setRpcTimeout, setDebugLogs,
    } = useWallet();

    const activeWallet  = wallets.find(w => w.id === activeWalletId);
    const activeAccount = accounts.find(a => a.address === selectedAccount);

    const [confirming,    setConfirming]    = useState(false);
    const [advView,       setAdvView]       = useState<AdvView>("main");
    const [isPhrase,      setIsPhrase]      = useState(false);
    const [exportPw,      setExportPw]      = useState("");
    const [exportPwVis,   setExportPwVis]   = useState(false);
    const [secret,        setSecret]        = useState("");
    const [secretCopied,  setSecretCopied]  = useState(false);
    const [exportErr,     setExportErr]     = useState("");

    const [rpcSecs,       setRpcSecs]       = useState(() => String(Math.round(rpcTimeout / 1000)));
    const [rpcSaved,      setRpcSaved]      = useState(false);
    const [rpcErr,        setRpcErr]        = useState("");

    async function saveRpcTimeout() {
        const n = parseInt(rpcSecs, 10);
        if (!rpcSecs.trim() || isNaN(n)) { setRpcErr("Timeout cannot be empty."); return; }
        const clamped = Math.max(1, Math.min(60, n));
        await setRpcTimeout(clamped * 1000);
        setRpcSecs(String(clamped));
        setRpcErr("");
        setRpcSaved(true);
        setTimeout(() => setRpcSaved(false), 1500);
    }

    function openExport(phrase: boolean) {
        setIsPhrase(phrase);
        setExportPw(""); setExportPwVis(false);
        setSecret(""); setSecretCopied(false); setExportErr("");
        setAdvView(phrase ? "export-phrase" : "export-pk");
    }

    function goMain() {
        setAdvView("main");
        setExportPw(""); setSecret(""); setExportErr("");
    }

    async function reveal() {
        if (!exportPw) return;
        try {
            const result = isPhrase
                ? await exportMnemonic(activeWalletId, exportPw)
                : await exportPrivateKey(selectedAccount, exportPw);
            setSecret(result); setExportPw("");
        } catch (e) { setExportErr(String(e).replace(/^Error:\s*/, "")); }
    }

    if (advView === "export-phrase" || advView === "export-pk") {
        const title = isPhrase
            ? `Backup Phrase — ${activeWallet?.name}`
            : `Private Key — ${activeAccount?.name}`;
        return (
            <div className="wb-section-content">
                <div className="wb-sc-back-header">
                    <button className="wb-back-btn" onClick={goMain}>← Back</button>
                    <span className="wb-sc-title">{title}</span>
                </div>
                <div className="wb-acc-subview">
                    <div className="wb-export-warning">
                        <AlertTriangle size={15} />
                        <span>Never share your {isPhrase ? "recovery phrase" : "private key"} with anyone. Anyone who has it can access your funds.</span>
                    </div>

                    {!secret ? (
                        <>
                            <div className="wb-field">
                                <label className="wb-field-label">Enter your password to continue</label>
                                <div className="wb-pk-wrap">
                                    <input className="wb-input" autoFocus
                                        type={exportPwVis ? "text" : "password"} placeholder="••••••••"
                                        value={exportPw}
                                        onChange={e => { setExportPw(e.target.value); setExportErr(""); }}
                                        onKeyDown={e => e.key === "Enter" && reveal()} />
                                    <button className="wb-pk-eye" type="button" onClick={() => setExportPwVis(v => !v)}>
                                        {exportPwVis ? <EyeOff size={14} /> : <Eye size={14} />}
                                    </button>
                                </div>
                            </div>
                            {exportErr && <div className="wb-error-text">{exportErr}</div>}
                            <div className="wb-form-actions">
                                <button className="wb-cancel-btn" onClick={goMain}>Cancel</button>
                                <button className="wb-save-btn" disabled={!exportPw} onClick={reveal}>Reveal</button>
                            </div>
                        </>
                    ) : isPhrase ? (
                        <>
                            <div className="wb-mnemonic-grid">
                                {secret.split(" ").map((w, i) => (
                                    <div key={i} className="wb-mnemonic-word">
                                        <span className="wb-mnemonic-num">{i + 1}</span>
                                        <span className="wb-mnemonic-val">{w}</span>
                                    </div>
                                ))}
                            </div>
                            <button className="wb-export-copy-btn" onClick={() => {
                                navigator.clipboard.writeText(secret).catch(() => {});
                                setSecretCopied(true); setTimeout(() => setSecretCopied(false), 1500);
                            }}>
                                {secretCopied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy Phrase</>}
                            </button>
                            <button className="wb-cancel-btn" style={{ alignSelf: "flex-start" }} onClick={goMain}>Done</button>
                        </>
                    ) : (
                        <>
                            <div className="wb-export-pk-box">
                                <span className="wb-export-pk-text">{secret}</span>
                            </div>
                            <button className="wb-export-copy-btn" onClick={() => {
                                navigator.clipboard.writeText(secret).catch(() => {});
                                setSecretCopied(true); setTimeout(() => setSecretCopied(false), 1500);
                            }}>
                                {secretCopied ? <><Check size={13} /> Copied!</> : <><Copy size={13} /> Copy Key</>}
                            </button>
                            <button className="wb-cancel-btn" style={{ alignSelf: "flex-start" }} onClick={goMain}>Done</button>
                        </>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="wb-section-content">
            <div className="wb-sc-header"><div><div className="wb-sc-title">Advanced</div><div className="wb-sc-desc">Developer options and wallet management</div></div></div>
            <div className="wb-setting-group">
                <div className="wb-setting-group-title">Developer</div>

                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <SlidersHorizontal size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">RPC Timeout</div>
                            <div className="wb-setting-sub">Max wait for network requests</div>
                        </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                        <div className="wb-rpc-timeout-wrap">
                            <input
                                className={`wb-rpc-timeout-input${rpcErr ? " error" : ""}`}
                                type="number" min={1} max={60}
                                value={rpcSecs}
                                onChange={e => { setRpcSecs(e.target.value); setRpcErr(""); }}
                                onKeyDown={e => e.key === "Enter" && saveRpcTimeout()}
                            />
                            <span className="wb-rpc-timeout-unit">s</span>
                            <button className="wb-add-btn" onClick={saveRpcTimeout}>
                                {rpcSaved ? <><Check size={11} /> Saved</> : "Save"}
                            </button>
                        </div>
                        {rpcErr && <span className="wb-error-text">{rpcErr}</span>}
                    </div>
                </div>

                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <Info size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Debug Logs</div>
                            <div className="wb-setting-sub">Print RPC + tx logs to console</div>
                        </div>
                    </div>
                    <button
                        className={`wb-toggle${debugLogs ? " on" : ""}`}
                        onClick={() => setDebugLogs(!debugLogs)}
                        aria-pressed={debugLogs}
                    >
                        <span className="wb-toggle-thumb" />
                    </button>
                </div>
            </div>
            <div className="wb-setting-group">
                <div className="wb-setting-group-title">Data</div>
                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <Shield size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Backup Seed Phrase</div>
                            <div className="wb-setting-sub">{activeWallet?.name}</div>
                        </div>
                    </div>
                    <button className="wb-add-btn" onClick={() => openExport(true)}>
                        <KeyRound size={11} /> Backup
                    </button>
                </div>
                <div className="wb-setting-item">
                    <div className="wb-setting-item-left">
                        <Download size={15} className="wb-setting-icon" />
                        <div>
                            <div className="wb-setting-label">Export Private Key</div>
                            <div className="wb-setting-sub">{activeAccount?.name}</div>
                        </div>
                    </div>
                    <button className="wb-add-btn" onClick={() => openExport(false)}>
                        <KeyRound size={11} /> Export
                    </button>
                </div>
            </div>
            <div className="wb-setting-group danger-group">
                <div className="wb-setting-group-title danger">Danger Zone</div>
                <div className="wb-setting-item danger-item">
                    <div className="wb-setting-item-left">
                        <AlertTriangle size={15} className="wb-setting-icon danger" />
                        <div><div className="wb-setting-label">Reset Wallet</div><div className="wb-setting-sub">Permanently delete all wallet data</div></div>
                    </div>
                    {confirming ? (
                        <div style={{ display: "flex", gap: 6 }}>
                            <button className="wb-cancel-btn" onClick={() => setConfirming(false)}>Cancel</button>
                            <button className="wb-danger-btn" onClick={() => { reset(); setConfirming(false); }}>Confirm Reset</button>
                        </div>
                    ) : (
                        <button className="wb-danger-btn" onClick={() => setConfirming(true)}>Reset</button>
                    )}
                </div>
            </div>
        </div>
    );
}

/* ── Settings root ── */
function SettingsView({ initialSection }: { initialSection?: SettingsKey }) {
    const [section, setSection] = useState<SettingsKey>(initialSection ?? "accounts");

    const NAV: { key: SettingsKey; label: string; desc: string; Icon: React.FC<{ size?: number; className?: string }> }[] = [
        { key: "accounts",  label: "Accounts",       desc: "Wallets & accounts",  Icon: Users            },
        { key: "networks",  label: "Networks",        desc: "RPC & chain config",  Icon: Network          },
        { key: "security",  label: "Security",        desc: "Lock & password",     Icon: Shield           },
        { key: "sites",     label: "Connected Sites", desc: "DApp permissions",    Icon: Globe            },
        { key: "advanced",  label: "Advanced",        desc: "Developer & reset",   Icon: SlidersHorizontal },
    ];

    return (
        <div className="wb-settings-layout">
            <div className="wb-settings-nav">
                <div className="wb-settings-nav-label">Settings</div>
                {NAV.map(({ key, label, desc, Icon }) => (
                    <button key={key} className={`wb-settings-nav-item ${section === key ? "active" : ""}`}
                        onClick={() => setSection(key)}>
                        <div className={`wb-settings-nav-icon ${section === key ? "active" : ""}`}><Icon size={15} /></div>
                        <div className="wb-settings-nav-text">
                            <span className="wb-settings-nav-name">{label}</span>
                            <span className="wb-settings-nav-desc">{desc}</span>
                        </div>
                        <ChevronRight size={13} className="wb-settings-nav-arrow" />
                    </button>
                ))}
            </div>
            <div className="wb-settings-content">
                {section === "accounts"  && <AccountsSection  />}
                {section === "networks"  && <NetworksSection  />}
                {section === "security"  && <SecuritySection  />}
                {section === "sites"     && <SitesSection     />}
                {section === "advanced"  && <AdvancedSection  />}
            </div>
        </div>
    );
}

/* ══════════════════════════════════════════════════════════════════════════
   ROOT
══════════════════════════════════════════════════════════════════════════ */
function Centered({ children }: { children: React.ReactNode }) {
    return <div className="wb-centered"><div className="wb-centered-card">{children}</div></div>;
}

/* DApp request builder helpers (mirrors popup MainUI) */
const SIGN_METHODS    = new Set(["personal_sign", "eth_sign", "eth_signTypedData_v4"]);
const CONNECT_METHODS = new Set(["eth_requestAccounts", "eth_accounts"]);
const CHAIN_METHODS   = new Set(["wallet_addEthereumChain", "wallet_switchEthereumChain"]);
const ERC20_TRANSFER  = "0xa9059cbb";
const ERC20_ABI       = new ethers.Interface(["function transfer(address,uint256)"]);

function buildTxRequest(req: DAppRequest, symbol: string, rpcUrl: string, tokens?: TokenWithBalance[]): TxRequest {
    const tx   = (req.params as Record<string, string>[])[0] ?? {};
    const data = tx.data ?? "";

    if (tokens && data.startsWith(ERC20_TRANSFER) && data.length >= 138) {
        const token = tokens.find(t => t.contractAddress.toLowerCase() === (tx.to ?? "").toLowerCase());
        if (token) {
            const recipient = "0x" + data.slice(34, 74);
            const amount    = parseFloat(ethers.formatUnits(BigInt("0x" + data.slice(74, 138)), token.decimals)).toFixed(4);
            return {
                origin: req.origin, from: tx.from ?? "", fromName: "", to: tx.to ?? "",
                value: "0", symbol, gasEstimate: "~", hexData: data, rpcUrl,
                tokenTransfer: { recipient, amount, tokenSymbol: token.symbol },
            };
        }
    }

    return {
        origin: req.origin, from: tx.from ?? "", fromName: "", to: tx.to ?? "",
        value: tx.value ? ethers.formatEther(BigInt(tx.value)) : "0",
        symbol, gasEstimate: "~", hexData: data, rpcUrl,
    };
}

function buildMsgRequest(req: DAppRequest, fromName: string, from: string): MsgRequest {
    let message = "";
    if (req.method === "eth_sign") {
        const [, hash] = req.params as string[];
        message = hash;
    } else if (req.method === "personal_sign") {
        const [p0] = req.params as string[];
        try { message = ethers.toUtf8String(p0); } catch { message = p0; }
    } else if (req.method === "eth_signTypedData_v4") {
        const [, raw] = req.params as [string, string];
        try { message = JSON.stringify(typeof raw === "string" ? JSON.parse(raw) : raw, null, 2); } catch { message = String(raw); }
    }
    return { origin: req.origin, from, fromName, message, method: req.method };
}

function buildTxSignRequest(req: DAppRequest, symbol: string, fromName: string, from: string): TxSignRequest {
    const tx    = (req.params as Record<string, string>[])[0] ?? {};
    const value = tx.value ? ethers.formatEther(BigInt(tx.value)) : "0";
    return { origin: req.origin, from, fromName, to: tx.to ?? "", value, symbol, gasEstimate: "~", hexData: tx.data ?? "" };
}

function TabModal({ children }: { children: React.ReactNode }) {
    return (
        <div className="wb-overlay" style={{ zIndex: 500 }}>
            <div style={{
                position: "relative",
                width: 390,
                height: 600,
                maxHeight: "90vh",
                borderRadius: "var(--radius-xl)",
                overflow: "hidden",
                boxShadow: "0 24px 80px rgba(0,0,0,0.7)",
            }}>
                {children}
            </div>
        </div>
    );
}

export default function TabApp() {
    const status         = useWallet(s => s.status);
    const init           = useWallet(s => s.init);
    const updateActivity = useWallet(s => s.updateActivity);

    const [active,           setActive]           = useState<NavKey>("dashboard");
    const [modal,            setModal]            = useState<"none" | "send" | "receive">("none");
    const [broadcast,        setBroadcast]        = useState<BroadcastData | null>(null);
    const [manualTx,         setManualTx]         = useState<TxRequest | null>(null);
    const [detailToken,      setDetailToken]      = useState<TokenWithBalance | null>(null);
    const [sendInitTokenId,  setSendInitTokenId]  = useState<string | null>(null);

    useEffect(() => { init(); }, [init]);

    /* mirror popup: reset auto-lock timer on any user interaction */
    useEffect(() => {
        if (status !== "unlocked") return;
        const h = () => updateActivity();
        window.addEventListener("mousemove", h, { passive: true });
        window.addEventListener("keydown",   h, { passive: true });
        window.addEventListener("click",     h, { passive: true });
        return () => {
            window.removeEventListener("mousemove", h);
            window.removeEventListener("keydown",   h);
            window.removeEventListener("click",     h);
        };
    }, [status, updateActivity]);

    if (status === "loading")       return <div className="wb-root" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}><PlatoLoader size={52} /></div>;
    if (status === "uninitialized") return <Centered><Onboarding /></Centered>;
    if (status === "locked")        return <Centered><LockScreen /></Centered>;

    const {
        accounts, selectedAccount, selectedNetwork, networks, tokens,
        pendingRequests, approveDApp, rejectDApp, closeNotificationPopup,
        sendTx, setError,
    } = useWallet.getState();

    const account = accounts.find(a => a.address === selectedAccount)
        ?? { name: "Account", address: selectedAccount, index: 0 };

    const dapp = pendingRequests[0] ?? null;

    async function handleDAppApprove(gas?: { limit: bigint; price: bigint }) {
        if (!dapp) return;
        const result = await approveDApp(dapp.id, gas);
        if (dapp.method === "eth_sendTransaction" && result.hash) {
            const tx = (dapp.params as Record<string, string>[])[0] ?? {};
            const feeEstimate = useWallet.getState().history.find(t => t.hash === result.hash)?.gasEstimate;
            setBroadcast({
                hash: result.hash, from: selectedAccount, fromName: account.name,
                to: tx.to ?? "", value: ethers.formatEther(BigInt(tx.value ?? "0x0")),
                symbol: selectedNetwork.symbol, networkName: selectedNetwork.name,
                explorerUrl: selectedNetwork.explorerUrl, rpcUrl: selectedNetwork.rpcUrl,
                feeEstimate,
            });
        }
    }

    async function handleDAppSign(): Promise<string> {
        if (!dapp) return "";
        const result = await approveDApp(dapp.id);
        return typeof result.result === "string" ? result.result : "";
    }

    async function handleManualTxConfirm(gas?: { limit: bigint; price: bigint }) {
        if (!manualTx) return;
        try {
            const tt = manualTx.tokenTransfer
                ? { ...manualTx.tokenTransfer, contractAddress: manualTx.to }
                : undefined;
            const hash = await sendTx(manualTx.to, manualTx.value, manualTx.hexData, gas ? { gasLimit: gas.limit, gasPrice: gas.price } : undefined, tt);
            const feeEstimate = useWallet.getState().history.find(t => t.hash === hash)?.gasEstimate;
            setManualTx(null);
            setBroadcast({
                hash, from: selectedAccount, fromName: account.name,
                to: manualTx.to, value: manualTx.value,
                symbol: selectedNetwork.symbol, networkName: selectedNetwork.name,
                explorerUrl: selectedNetwork.explorerUrl, rpcUrl: selectedNetwork.rpcUrl,
                feeEstimate,
            });
        } catch (e) { setError(String(e)); }
    }

    return (
        <div className="wb-root">
            {modal === "send"    && <SendModal    initialTokenId={sendInitTokenId ?? undefined} onClose={() => { setModal("none"); setSendInitTokenId(null); }} onSent={(tx) => { setModal("none"); setSendInitTokenId(null); setManualTx(tx); }} />}
            {modal === "receive" && <ReceiveModal onClose={() => setModal("none")} />}

            {manualTx && (
                <TabModal>
                    <TxConfirm tx={manualTx} onConfirm={handleManualTxConfirm} onReject={() => setManualTx(null)} />
                </TabModal>
            )}

            {broadcast && (
                <TabModal>
                    <TxBroadcast data={broadcast} onClose={() => { setBroadcast(null); closeNotificationPopup(); }} />
                </TabModal>
            )}

            {dapp && CONNECT_METHODS.has(dapp.method) && (
                <TabModal>
                    <ConnectRequest req={dapp} account={selectedAccount} accName={account.name} onApprove={handleDAppApprove} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}
            {dapp && dapp.method === "eth_sendTransaction" && (
                <TabModal>
                    <TxConfirm tx={buildTxRequest(dapp, selectedNetwork.symbol, selectedNetwork.rpcUrl, tokens)} onConfirm={handleDAppApprove} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}
            {dapp && dapp.method === "wallet_watchAsset" && (
                <TabModal>
                    <WatchAsset req={dapp} onApprove={async () => { await handleDAppApprove(); }} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}
            {dapp && dapp.method === "eth_signTransaction" && (
                <TabModal>
                    <TxSign req={buildTxSignRequest(dapp, selectedNetwork.symbol, account.name, selectedAccount)} onSign={handleDAppSign} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}
            {dapp && CHAIN_METHODS.has(dapp.method) && (
                <TabModal>
                    <ChainRequest req={dapp} networks={networks} onApprove={handleDAppApprove} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}
            {dapp && SIGN_METHODS.has(dapp.method) && (
                <TabModal>
                    <MsgSign req={buildMsgRequest(dapp, account.name, selectedAccount)} onSign={handleDAppApprove} onReject={() => rejectDApp(dapp.id)} />
                </TabModal>
            )}

            <Sidebar active={active} onChange={setActive} />

            {detailToken && (
                <TokenDetail
                    token={detailToken}
                    networkName={selectedNetwork.name}
                    onClose={() => setDetailToken(null)}
                    onSend={() => { setSendInitTokenId(detailToken.id); setDetailToken(null); setModal("send"); }}
                />
            )}

            <main className="wb-main">
                <BackupBanner />
                {active === "dashboard" && <DashboardView onSend={() => setModal("send")} onReceive={() => setModal("receive")} onTokenClick={setDetailToken} />}
                {active === "activity"  && <ActivityView />}
                {active === "tokens"    && <TokensView onTokenClick={setDetailToken} />}
                {active === "settings"  && <SettingsView />}
            </main>
        </div>
    );
}
