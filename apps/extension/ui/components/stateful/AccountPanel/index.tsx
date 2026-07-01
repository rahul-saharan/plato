import { useState, useRef } from "react";
import "./accountpanel.css";
import {
    X, ChevronDown, ChevronRight, Check, Copy, Pencil,
    Plus, Download, Trash2, MoreVertical, RefreshCw, Eye, EyeOff,
} from "lucide-react";
import { useWallet } from "../../../../store";
import type { WalletGroup, AccountMeta } from "../../../../types";

const AVATAR_COLORS = ["#5470C6", "#E8831A", "#2DAA57", "#C93B3B", "#7B3FE4", "#0EA5E9"];
function avatarColor(s: string) {
    return AVATAR_COLORS[s.charCodeAt(s.length - 1) % AVATAR_COLORS.length];
}
function shortAddr(addr: string) { return addr.slice(0, 6) + "…" + addr.slice(-4); }

type View =
    | { type: "list" }
    | { type: "create" }
    | { type: "import-wallet" }
    | { type: "import-account"; walletId: string }
    | { type: "rename-wallet"; walletId: string; current: string }
    | { type: "rename-account"; address: string; walletId: string; current: string };

type Props = { onClose: () => void };

export default function AccountPanel({ onClose }: Props) {
    const {
        wallets, activeWalletId, selectedAccount,
        selectAccount, addAccount, importAccount,
        addWallet, removeWallet, renameWallet,
        removeAccount, renameAccount,
        genMnemonic, checkMnemonic,
    } = useWallet();

    const [view, setView]             = useState<View>({ type: "list" });
    const [expanded, setExpanded]     = useState<Set<string>>(() => new Set([activeWalletId]));
    const [openMenu, setOpenMenu]     = useState<string | null>(null);
    const [copied, setCopied]         = useState<string | null>(null);
    const [renameVal, setRenameVal]   = useState("");
    const [mnemonicWords, setWords]   = useState<string[]>([]);
    const [mnemonicInput, setMInput]  = useState("");
    const [walletName, setWalletName] = useState("");
    const [pkInput, setPkInput]       = useState("");
    const [pkVisible, setPkVisible]   = useState(false);
    const [backedUp, setBackedUp]     = useState(false);
    const [err, setErr]               = useState("");

    // Add-account popup
    const [addAccFor, setAddAccFor]   = useState<{ walletId: string; defaultName: string } | null>(null);
    const [addAccName, setAddAccName] = useState("");

    const menuRef = useRef<HTMLDivElement>(null);

    function toggleExpand(id: string) {
        setExpanded(prev => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    }

    function copyAddr(addr: string) {
        navigator.clipboard.writeText(addr).catch(() => {});
        setCopied(addr);
        setTimeout(() => setCopied(null), 1500);
    }

    function handleSelectAccount(address: string) {
        selectAccount(address);
        onClose();
    }

    // ── Add account popup ─────────────────────────────────────────────────────
    function openAddAccount(group: WalletGroup) {
        const defaultName = `Account ${group.accounts.length + 1}`;
        setAddAccName(defaultName);
        setAddAccFor({ walletId: group.id, defaultName });
    }

    async function confirmAddAccount() {
        if (!addAccFor) return;
        await addAccount(addAccFor.walletId, addAccName.trim() || addAccFor.defaultName);
        setAddAccFor(null);
    }

    // ── Create wallet ─────────────────────────────────────────────────────
    function openCreateWallet() {
        const phrase = genMnemonic();
        setWords(phrase.split(" "));
        setWalletName(`Wallet ${wallets.length + 1}`);
        setBackedUp(false);
        setErr("");
        setView({ type: "create" });
    }

    async function confirmCreateWallet() {
        if (!backedUp) { setErr("Please confirm you backed up your phrase."); return; }
        const name = walletName.trim() || `Wallet ${wallets.length + 1}`;
        try {
            await addWallet(name, mnemonicWords.join(" "));
            setView({ type: "list" });
        } catch (e) { setErr(String(e)); }
    }

    // ── Import wallet by mnemonic ─────────────────────────────────────────────
    function openImportWallet() {
        setMInput("");
        setWalletName(`Wallet ${wallets.length + 1}`);
        setErr("");
        setView({ type: "import-wallet" });
    }

    async function confirmImportWallet() {
        if (!checkMnemonic(mnemonicInput)) { setErr("Invalid recovery phrase."); return; }
        const name = walletName.trim() || `Wallet ${wallets.length + 1}`;
        try {
            await addWallet(name, mnemonicInput.trim());
            setView({ type: "list" });
        } catch (e) { setErr(String(e)); }
    }

    // ── Import account by private key ─────────────────────────────────────────
    function openImportAccount(walletId: string) {
        setPkInput("");
        setPkVisible(false);
        setErr("");
        setView({ type: "import-account", walletId });
    }

    async function confirmImportAccount() {
        if (view.type !== "import-account") return;
        try {
            await importAccount(pkInput.trim(), view.walletId);
            setView({ type: "list" });
        } catch (e) { setErr(String(e)); }
    }

    // ── Rename wallet ─────────────────────────────────────────────────────────
    function openRenameWallet(walletId: string, current: string) {
        setRenameVal(current);
        setErr("");
        setView({ type: "rename-wallet", walletId, current });
    }

    async function confirmRenameWallet() {
        if (view.type !== "rename-wallet" || !renameVal.trim()) return;
        await renameWallet(view.walletId, renameVal.trim());
        setView({ type: "list" });
    }

    // ── Rename account ────────────────────────────────────────────────────────
    function openRenameAccount(address: string, walletId: string, current: string) {
        setRenameVal(current);
        setErr("");
        setView({ type: "rename-account", address, walletId, current });
    }

    async function confirmRenameAccount() {
        if (view.type !== "rename-account" || !renameVal.trim()) return;
        await renameAccount(view.address, renameVal.trim());
        setView({ type: "list" });
    }

    // ── Context menu ──────────────────────────────────────────────────────────
    function AccountMenu({ group, acc }: { group: WalletGroup; acc: AccountMeta }) {
        const menuKey = `${group.id}:${acc.address}`;
        const isOpen  = openMenu === menuKey;

        return (
            <div className="ap-menu-wrap" ref={menuRef}>
                <button
                    className="ap-icon-btn"
                    onClick={e => { e.stopPropagation(); setOpenMenu(isOpen ? null : menuKey); }}
                >
                    <MoreVertical size={13} />
                </button>
                {isOpen && (
                    <div className="ap-ctx-menu" onClick={e => e.stopPropagation()}>
                        <button className="ap-ctx-row" onClick={() => { copyAddr(acc.address); setOpenMenu(null); }}>
                            <Copy size={12} />
                            {copied === acc.address ? "Copied!" : "Copy Address"}
                        </button>
                        <button className="ap-ctx-row" onClick={() => { openRenameAccount(acc.address, group.id, acc.name); setOpenMenu(null); }}>
                            <Pencil size={12} /> Rename
                        </button>
                        {group.accounts.length > 1 && acc.address !== selectedAccount && (
                            <button className="ap-ctx-row danger" onClick={() => { removeAccount(acc.address); setOpenMenu(null); }}>
                                <Trash2 size={12} /> Remove
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    }

    function WalletMenu({ group }: { group: WalletGroup }) {
        const isOpen = openMenu === group.id;
        return (
            <div className="ap-menu-wrap">
                <button
                    className="ap-icon-btn"
                    onClick={e => { e.stopPropagation(); setOpenMenu(isOpen ? null : group.id); }}
                >
                    <MoreVertical size={13} />
                </button>
                {isOpen && (
                    <div className="ap-ctx-menu" onClick={e => e.stopPropagation()}>
                        <button className="ap-ctx-row" onClick={() => { openRenameWallet(group.id, group.name); setOpenMenu(null); }}>
                            <Pencil size={12} /> Rename
                        </button>
                        {wallets.length > 1 && (
                            <button className="ap-ctx-row danger" onClick={() => { removeWallet(group.id); setOpenMenu(null); }}>
                                <Trash2 size={12} /> Remove Wallet
                            </button>
                        )}
                    </div>
                )}
            </div>
        );
    }

    // ── Sub-views ─────────────────────────────────────────────────────────────
    if (view.type === "create") {
        return (
            <div className="ap-panel" onClick={() => setOpenMenu(null)}>
                <div className="ap-header">
                    <button className="ap-back" onClick={() => setView({ type: "list" })}><X size={16} /></button>
                    <span className="ap-title">Create Wallet</span>
                </div>
                <div className="ap-body">
                    <div className="ap-field">
                        <label className="ap-label">Wallet Name</label>
                        <input className="ap-input" value={walletName} onChange={e => setWalletName(e.target.value)} placeholder="Wallet 2" />
                    </div>
                    <div className="ap-section-label">Recovery Phrase — save it somewhere safe</div>
                    <div className="ap-mnemonic-grid">
                        {mnemonicWords.map((w, i) => (
                            <div key={i} className="ap-word">
                                <span className="ap-word-num">{i + 1}</span>
                                <span className="ap-word-val">{w}</span>
                            </div>
                        ))}
                    </div>
                    <label className="ap-checkbox-row">
                        <input type="checkbox" checked={backedUp} onChange={e => setBackedUp(e.target.checked)} />
                        <span>I've saved my recovery phrase</span>
                    </label>
                    {err && <div className="ap-err">{err}</div>}
                </div>
                <div className="ap-footer">
                    <button className="ap-btn-secondary" onClick={() => setView({ type: "list" })}>Cancel</button>
                    <button className="ap-btn-primary" onClick={confirmCreateWallet} disabled={!backedUp}>Create</button>
                </div>
            </div>
        );
    }

    if (view.type === "import-wallet") {
        return (
            <div className="ap-panel" onClick={() => setOpenMenu(null)}>
                <div className="ap-header">
                    <button className="ap-back" onClick={() => setView({ type: "list" })}><X size={16} /></button>
                    <span className="ap-title">Import Wallet</span>
                </div>
                <div className="ap-body">
                    <div className="ap-field">
                        <label className="ap-label">Wallet Name</label>
                        <input className="ap-input" value={walletName} onChange={e => setWalletName(e.target.value)} placeholder="Imported Wallet" />
                    </div>
                    <div className="ap-field">
                        <label className="ap-label">Recovery Phrase (12 or 24 words)</label>
                        <textarea
                            className="ap-textarea"
                            placeholder="Enter your recovery phrase separated by spaces"
                            value={mnemonicInput}
                            onChange={e => { setMInput(e.target.value); setErr(""); }}
                        />
                    </div>
                    {err && <div className="ap-err">{err}</div>}
                </div>
                <div className="ap-footer">
                    <button className="ap-btn-secondary" onClick={() => setView({ type: "list" })}>Cancel</button>
                    <button className="ap-btn-primary" onClick={confirmImportWallet}>Import</button>
                </div>
            </div>
        );
    }

    if (view.type === "import-account") {
        return (
            <div className="ap-panel" onClick={() => setOpenMenu(null)}>
                <div className="ap-header">
                    <button className="ap-back" onClick={() => setView({ type: "list" })}><X size={16} /></button>
                    <span className="ap-title">Import Account</span>
                </div>
                <div className="ap-body">
                    <div className="ap-import-info">
                        Imported accounts are only accessible within this browser session unless your private key is re-entered.
                    </div>
                    <div className="ap-field">
                        <label className="ap-label">Private Key</label>
                        <div className="ap-pk-wrap">
                            <input
                                className="ap-input"
                                type={pkVisible ? "text" : "password"}
                                placeholder="0x..."
                                value={pkInput}
                                onChange={e => { setPkInput(e.target.value); setErr(""); }}
                                spellCheck={false}
                            />
                            <button className="ap-pk-eye" onClick={() => setPkVisible(v => !v)}>
                                {pkVisible ? <EyeOff size={13} /> : <Eye size={13} />}
                            </button>
                        </div>
                    </div>
                    {err && <div className="ap-err">{err}</div>}
                </div>
                <div className="ap-footer">
                    <button className="ap-btn-secondary" onClick={() => setView({ type: "list" })}>Cancel</button>
                    <button className="ap-btn-primary" onClick={confirmImportAccount} disabled={!pkInput.trim()}>Import</button>
                </div>
            </div>
        );
    }

    if (view.type === "rename-wallet" || view.type === "rename-account") {
        const isWallet = view.type === "rename-wallet";
        return (
            <div className="ap-panel" onClick={() => setOpenMenu(null)}>
                <div className="ap-header">
                    <button className="ap-back" onClick={() => setView({ type: "list" })}><X size={16} /></button>
                    <span className="ap-title">Rename {isWallet ? "Wallet" : "Account"}</span>
                </div>
                <div className="ap-body">
                    <div className="ap-field">
                        <label className="ap-label">New Name</label>
                        <input
                            className="ap-input"
                            value={renameVal}
                            autoFocus
                            onChange={e => setRenameVal(e.target.value)}
                            onKeyDown={e => e.key === "Enter" && (isWallet ? confirmRenameWallet() : confirmRenameAccount())}
                        />
                    </div>
                </div>
                <div className="ap-footer">
                    <button className="ap-btn-secondary" onClick={() => setView({ type: "list" })}>Cancel</button>
                    <button
                        className="ap-btn-primary"
                        onClick={isWallet ? confirmRenameWallet : confirmRenameAccount}
                        disabled={!renameVal.trim()}
                    >
                        Save
                    </button>
                </div>
            </div>
        );
    }

    // ── Main list view ────────────────────────────────────────────────────────
    return (
        <div className="ap-panel" onClick={() => setOpenMenu(null)}>
            <div className="ap-header">
                <span className="ap-title">My Accounts</span>
                <button className="ap-close" onClick={onClose}><X size={16} /></button>
            </div>

            <div className="ap-body">
                {wallets.map(group => (
                    <div key={group.id} className="ap-wallet-section">
                        <div
                            className={`ap-wallet-header ${group.id === activeWalletId ? "active" : ""}`}
                            onClick={() => toggleExpand(group.id)}
                        >
                            <div className="ap-wallet-left">
                                {expanded.has(group.id)
                                    ? <ChevronDown size={14} className="ap-chevron" />
                                    : <ChevronRight size={14} className="ap-chevron" />
                                }
                                <span className="ap-wallet-name">{group.name}</span>
                                <span className="ap-wallet-count">{group.accounts.length}</span>
                            </div>
                            <WalletMenu group={group} />
                        </div>

                        {expanded.has(group.id) && (
                            <div className="ap-accounts">
                                {group.accounts.map(acc => {
                                    const isSelected = acc.address === selectedAccount;
                                    return (
                                        <div
                                            key={acc.address}
                                            className={`ap-account-row ${isSelected ? "selected" : ""}`}
                                            onClick={() => handleSelectAccount(acc.address)}
                                        >
                                            <div className="ap-acc-avatar" style={{ background: avatarColor(acc.name) }}>
                                                {acc.name[0].toUpperCase()}
                                            </div>
                                            <div className="ap-acc-info">
                                                <div className="ap-acc-name-row">
                                                    <span className="ap-acc-name">{acc.name}</span>
                                                    {acc.imported && <span className="ap-badge">Imported</span>}
                                                </div>
                                                <span className="ap-acc-addr">{shortAddr(acc.address)}</span>
                                            </div>
                                            {isSelected && <Check size={14} className="ap-selected-check" />}
                                            <AccountMenu group={group} acc={acc} />
                                        </div>
                                    );
                                })}

                                <div className="ap-wallet-actions">
                                    <button
                                        className="ap-action-btn"
                                        onClick={e => { e.stopPropagation(); openAddAccount(group); }}
                                    >
                                        <Plus size={13} />
                                        Add Account
                                    </button>
                                    <button
                                        className="ap-action-btn"
                                        onClick={e => { e.stopPropagation(); openImportAccount(group.id); }}
                                    >
                                        <Download size={13} />
                                        Import Account
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            <div className="ap-panel-footer">
                <button className="ap-footer-btn" onClick={openCreateWallet}>
                    <Plus size={14} />
                    Create Wallet
                </button>
                <button className="ap-footer-btn" onClick={openImportWallet}>
                    <RefreshCw size={14} />
                    Import Wallet
                </button>
            </div>

            {/* ── Add-account name popup ── */}
            {addAccFor && (
                <div className="ap-popup-backdrop" onClick={() => setAddAccFor(null)}>
                    <div className="ap-popup" onClick={e => e.stopPropagation()}>
                        <div className="ap-popup-title">New Account</div>
                        <input
                            className="ap-input"
                            value={addAccName}
                            autoFocus
                            placeholder={addAccFor.defaultName}
                            onChange={e => setAddAccName(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === "Enter")  confirmAddAccount();
                                if (e.key === "Escape") setAddAccFor(null);
                            }}
                        />
                        <div className="ap-popup-actions">
                            <button className="ap-btn-secondary" onClick={() => setAddAccFor(null)}>Cancel</button>
                            <button className="ap-btn-primary"   onClick={confirmAddAccount}>Add</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
