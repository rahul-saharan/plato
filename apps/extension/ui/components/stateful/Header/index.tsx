import { useState, useRef, useEffect } from "react";
import "./header.css";
import { ChevronDown, Check, MoreHorizontal, Copy, LogOut, ChevronRight, Maximize2 } from "lucide-react";
import browser from "webextension-polyfill";
import { useWallet } from "../../../../store";
import type { Network, AccountMeta } from "../../../../types";

const isFullTab = new URLSearchParams(window.location.search).get('mode') === 'tab';

function openInTab() {
    const url = browser.runtime.getURL('apps/extension/tab.html');
    browser.tabs.create({ url }).catch(() => {});
}

type Props = {
    network:             Network;
    networks:            Network[];
    account:             AccountMeta;
    onNetworkChange:     (n: Network) => void;
    onOpenAccountPanel:  () => void;
    onLock:              () => void;
};

const AVATAR_COLORS = ["#5470C6", "#E8831A", "#2DAA57", "#C93B3B", "#7B3FE4"];
function avatarColor(name: string) {
    return AVATAR_COLORS[name.charCodeAt(name.length - 1) % AVATAR_COLORS.length];
}

function useOutsideClick(ref: React.RefObject<HTMLElement | null>, cb: () => void) {
    useEffect(() => {
        function handler(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) cb();
        }
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, [ref, cb]);
}

function shortAddr(addr: string) {
    return addr.length > 12 ? addr.slice(0, 6) + "…" + addr.slice(-4) : addr;
}

export default function Header({ network, networks, account, onNetworkChange, onOpenAccountPanel, onLock }: Props) {
    const [netOpen,  setNetOpen]  = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [copied,   setCopied]   = useState(false);

    const activeTabOrigin = useWallet(s => s.activeTabOrigin);
    const isTabConnected  = useWallet(s => s.isTabConnected);

    const siteHostname = (() => {
        try { return activeTabOrigin ? new URL(activeTabOrigin).hostname : null; } catch { return null; }
    })();

    const netRef  = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useOutsideClick(netRef,  () => setNetOpen(false));
    useOutsideClick(menuRef, () => setMenuOpen(false));

    function copyAddress() {
        navigator.clipboard.writeText(account.address).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    return (
        <div className="header" style={{ flexDirection: "column", gap: 0, padding: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "10px 12px", width: "100%" }}>
            {/* Network selector */}
            <div
                className="net-pill"
                ref={netRef}
                onClick={() => { setNetOpen(p => !p); setMenuOpen(false); }}
            >
                <span className="net-dot" style={{ background: network.color }} />
                <span className="net-name">{network.shortName}</span>
                <ChevronDown size={11} className={`pill-chevron ${netOpen ? "open" : ""}`} />

                {netOpen && (
                    <div className="hdr-dropdown net-dropdown">
                        <div className="dropdown-title">Select Network</div>
                        {networks.map(n => (
                            <div
                                key={n.id}
                                className={`dropdown-row ${n.id === network.id ? "active" : ""}`}
                                onClick={e => { e.stopPropagation(); onNetworkChange(n); setNetOpen(false); }}
                            >
                                <span className="net-dot" style={{ background: n.color }} />
                                <span className="dr-label">{n.name}</span>
                                {n.id === network.id && <Check size={13} className="dr-check" />}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Account pill — opens the account panel */}
            <div className="acc-pill" onClick={() => { setNetOpen(false); setMenuOpen(false); onOpenAccountPanel(); }}>
                <div className="acc-avatar" style={{ background: avatarColor(account.name) }}>
                    {account.name[0]}
                </div>
                <div className="acc-text">
                    <span className="acc-name">{account.name}</span>
                    <span className="acc-addr">{shortAddr(account.address)}</span>
                </div>
                <ChevronRight size={12} className="pill-chevron" />
            </div>

            {/* Menu */}
            <div className="menu-wrap" ref={menuRef}>
                <button className="menu-btn" onClick={() => { setMenuOpen(p => !p); setNetOpen(false); }}>
                    <MoreHorizontal size={18} />
                </button>

                {menuOpen && (
                    <div className="hdr-dropdown menu-dropdown">
                        <div className="dropdown-row" onClick={() => { copyAddress(); setMenuOpen(false); }}>
                            <Copy size={14} />
                            <span className="dr-label">{copied ? "Copied!" : "Copy Address"}</span>
                        </div>
                        {!isFullTab && (
                            <div className="dropdown-row" onClick={() => { openInTab(); setMenuOpen(false); }}>
                                <Maximize2 size={14} />
                                <span className="dr-label">Open in Tab</span>
                            </div>
                        )}
                        <div className="dropdown-divider" />
                        <div className="dropdown-row danger" onClick={() => { onLock(); setMenuOpen(false); }}>
                            <LogOut size={14} />
                            <span className="dr-label">Lock Wallet</span>
                        </div>
                    </div>
                )}
            </div>
          </div>

          {/* Connected site strip — only shown when the active tab is connected */}
          {isTabConnected && siteHostname && (
              <div className="hdr-site-strip">
                  <span className="hdr-site-dot" />
                  <span className="hdr-site-origin">{siteHostname}</span>
                  <span className="hdr-site-label">Connected</span>
              </div>
          )}
        </div>
    );
}
