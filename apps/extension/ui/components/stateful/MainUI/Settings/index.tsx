import "./settings.css";
import {
    Copy, Shield, HelpCircle, Network, ChevronRight, Check,
    KeyRound, Eye, EyeOff, AlertTriangle, Download, ExternalLink,
} from "lucide-react";
import { useState } from "react";
import browser from "webextension-polyfill";
import type { Network as NetworkType, AccountMeta } from "../../../../../types";
import NetworkManager from "./NetworkManager";
import { useWallet } from "../../../../../store";

function openInTab() {
    const url = browser.runtime.getURL("apps/extension/tab.html");
    browser.tabs.create({ url }).catch(() => {});
}

type Props = {
    network:         NetworkType;
    account:         AccountMeta;
    networks:        NetworkType[];
    onAddNetwork:    (n: NetworkType) => void;
    onUpdateNetwork: (n: NetworkType) => void;
    onRemoveNetwork: (id: string) => void;
};

type SettingsView = "main" | "networks" | "export-phrase" | "export-pk" | "autolock";

export default function Settings({ network, account, networks, onAddNetwork, onUpdateNetwork, onRemoveNetwork }: Props) {
    const { exportMnemonic, exportPrivateKey, activeWalletId, wallets, autoLockMs, setAutoLock } = useWallet();
    const activeWallet = wallets.find(w => w.id === activeWalletId);

    const [view,         setView]         = useState<SettingsView>("main");
    const [copied,       setCopied]       = useState(false);
    const [exportPw,     setExportPw]     = useState("");
    const [exportPwVis,  setExportPwVis]  = useState(false);
    const [secret,       setSecret]       = useState("");
    const [secretCopied, setSecretCopied] = useState(false);
    const [exportErr,    setExportErr]    = useState("");
    const [isPhrase,     setIsPhrase]     = useState(false);

    function copyAddress() {
        navigator.clipboard.writeText(account.address).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    function openExport(phrase: boolean) {
        setIsPhrase(phrase);
        setExportPw(""); setExportPwVis(false);
        setSecret(""); setSecretCopied(false); setExportErr("");
        setView(phrase ? "export-phrase" : "export-pk");
    }

    function goBack() {
        setView("main");
        setExportPw(""); setSecret(""); setExportErr("");
    }

    async function reveal() {
        if (!exportPw) return;
        try {
            const result = isPhrase
                ? await exportMnemonic(activeWalletId, exportPw)
                : await exportPrivateKey(account.address, exportPw);
            setSecret(result);
            setExportPw("");
        } catch (e) {
            setExportErr(String(e).replace(/^Error:\s*/, ""));
        }
    }

    const LOCK_OPTIONS = [
        { label: "1 min",   ms: 1 * 60_000 },
        { label: "5 min",   ms: 5 * 60_000 },
        { label: "10 min",  ms: 10 * 60_000 },
        { label: "20 min",  ms: 20 * 60_000 },
        { label: "30 min",  ms: 30 * 60_000 },
        { label: "1 hour",  ms: 60 * 60_000 },
        { label: "Never",   ms: 0 },
    ];

    const lockLabel = LOCK_OPTIONS.find(o => o.ms === autoLockMs)?.label ?? "Custom";

    if (view === "autolock") return (
        <div className="settings-page">
            <div className="settings-back-header">
                <button className="settings-back-btn" onClick={() => setView("main")}>← Back</button>
                <span className="settings-subview-title">Auto-Lock</span>
            </div>
            <div className="settings-group">
                <div className="settings-group-title">Lock after inactivity</div>
                <div className="settings-group-body">
                    {LOCK_OPTIONS.map((opt, i) => (
                        <div key={opt.ms}
                            className={`settings-row ${i < LOCK_OPTIONS.length - 1 ? "bordered" : ""} ${autoLockMs === opt.ms ? "active" : ""}`}
                            onClick={() => setAutoLock(opt.ms)}>
                            <span className="sr-label">{opt.label}</span>
                            {autoLockMs === opt.ms && <Check size={14} style={{ color: "var(--accent)", flexShrink: 0 }} />}
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );

    if (view === "networks") {
        return (
            <NetworkManager
                networks={networks}
                activeNetworkId={network.id}
                onAdd={onAddNetwork}
                onUpdate={onUpdateNetwork}
                onRemove={onRemoveNetwork}
                onBack={() => setView("main")}
            />
        );
    }

    if (view === "export-phrase" || view === "export-pk") {
        const title = isPhrase ? "Backup Phrase" : "Export Private Key";
        return (
            <div className="settings-page">
                <div className="settings-back-header">
                    <button className="settings-back-btn" onClick={goBack}>← Back</button>
                    <span className="settings-subview-title">{title}</span>
                </div>

                <div className="export-warning">
                    <AlertTriangle size={14} />
                    <span>Never share your {isPhrase ? "recovery phrase" : "private key"}. Anyone who has it controls your funds.</span>
                </div>

                {!secret ? (
                    <div className="export-form">
                        <div className="export-field">
                            <div className="export-field-label">Password</div>
                            <div className="export-pw-wrap">
                                <input
                                    className="export-input"
                                    type={exportPwVis ? "text" : "password"}
                                    placeholder="••••••••"
                                    autoFocus
                                    value={exportPw}
                                    onChange={e => { setExportPw(e.target.value); setExportErr(""); }}
                                    onKeyDown={e => e.key === "Enter" && reveal()}
                                />
                                <button className="export-eye" type="button" onClick={() => setExportPwVis(v => !v)}>
                                    {exportPwVis ? <EyeOff size={13} /> : <Eye size={13} />}
                                </button>
                            </div>
                        </div>
                        {exportErr && <div className="export-err">{exportErr}</div>}
                        <button className="export-reveal-btn" onClick={reveal} disabled={!exportPw}>
                            Reveal
                        </button>
                    </div>
                ) : isPhrase ? (
                    <div className="export-phrase-wrap">
                        <div className="export-phrase-grid">
                            {secret.split(" ").map((w, i) => (
                                <div key={i} className="export-word">
                                    <span className="export-word-num">{i + 1}</span>
                                    <span className="export-word-val">{w}</span>
                                </div>
                            ))}
                        </div>
                        <button className="export-copy-btn" onClick={() => {
                            navigator.clipboard.writeText(secret).catch(() => {});
                            setSecretCopied(true);
                            setTimeout(() => setSecretCopied(false), 1500);
                        }}>
                            {secretCopied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> Copy Phrase</>}
                        </button>
                        <button className="settings-back-btn" onClick={goBack}>Done</button>
                    </div>
                ) : (
                    <div className="export-pk-wrap">
                        <div className="export-pk-box">{secret}</div>
                        <button className="export-copy-btn" onClick={() => {
                            navigator.clipboard.writeText(secret).catch(() => {});
                            setSecretCopied(true);
                            setTimeout(() => setSecretCopied(false), 1500);
                        }}>
                            {secretCopied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> Copy Key</>}
                        </button>
                        <button className="settings-back-btn" onClick={goBack}>Done</button>
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="settings-page">
            <div className="settings-account-card">
                <div className="sac-avatar" style={{ background: "#5470C6" }}>
                    {account.name[0]}
                </div>
                <div className="sac-info">
                    <div className="sac-name">{account.name}</div>
                    <div className="sac-addr-row">
                        <span className="sac-addr">{account.address.slice(0, 10)}…{account.address.slice(-8)}</span>
                        <button className="sac-copy" onClick={copyAddress}>
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                    </div>
                </div>
                <div className="sac-net">
                    <span className="sac-net-dot" style={{ background: network.color }} />
                    <span className="sac-net-name">{network.shortName}</span>
                </div>
            </div>

            <div className="settings-group">
                <div className="settings-group-title">Network</div>
                <div className="settings-group-body">
                    <div className="settings-row" onClick={() => setView("networks")}>
                        <div className="sr-icon"><Network size={15} /></div>
                        <span className="sr-label">Manage Networks</span>
                        <div className="sr-right">
                            <span className="sr-value">{networks.length}</span>
                            <ChevronRight size={14} className="sr-chevron" />
                        </div>
                    </div>
                </div>
            </div>

            <div className="settings-group">
                <div className="settings-group-title">Security</div>
                <div className="settings-group-body">
                    <div className="settings-row" onClick={() => setView("autolock")}>
                        <div className="sr-icon"><Shield size={15} /></div>
                        <span className="sr-label">Auto-Lock</span>
                        <div className="sr-right">
                            <span className="sr-value">{lockLabel}</span>
                            <ChevronRight size={14} className="sr-chevron" />
                        </div>
                    </div>
                </div>
            </div>

            <div className="settings-group">
                <div className="settings-group-title">Export</div>
                <div className="settings-group-body">
                    <div className="settings-row bordered" onClick={() => openExport(true)}>
                        <div className="sr-icon"><KeyRound size={15} /></div>
                        <span className="sr-label">Backup Phrase</span>
                        <div className="sr-right">
                            <span className="sr-value">{activeWallet?.name}</span>
                            <ChevronRight size={14} className="sr-chevron" />
                        </div>
                    </div>
                    <div className="settings-row" onClick={() => openExport(false)}>
                        <div className="sr-icon"><Download size={15} /></div>
                        <span className="sr-label">Export Private Key</span>
                        <div className="sr-right">
                            <span className="sr-value">{account.name}</span>
                            <ChevronRight size={14} className="sr-chevron" />
                        </div>
                    </div>
                </div>
            </div>

            <div className="settings-group">
                <div className="settings-group-title">Support</div>
                <div className="settings-group-body">
                    <div className="settings-row">
                        <div className="sr-icon"><HelpCircle size={15} /></div>
                        <span className="sr-label">Help & Feedback</span>
                        <div className="sr-right">
                            <ChevronRight size={14} className="sr-chevron" />
                        </div>
                    </div>
                </div>
            </div>

            <button className="settings-tab-btn" onClick={openInTab}>
                <ExternalLink size={13} />
                Open Tab View
            </button>

            <div className="settings-version">Plato Wallet · v0.1.0</div>
        </div>
    );
}
