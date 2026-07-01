import { useState, useEffect, useRef } from "react";
import "./send.css";
import { X, ArrowUpRight, Clock, Users } from "lucide-react";
import { ethers } from "ethers";
import { eth } from "../../../../../lib/rpc";
import { fmt2 } from "../../../../../lib/config";
import { useWallet } from "../../../../../store";
import type { Network, AccountMeta, TokenWithBalance } from "../../../../../types";

type Props = {
    network:        Network;
    account:        AccountMeta;
    balance:        string;
    initialTokenId?: string;
    onSend:         (to: string, amount: string, data: string, gasEstimate: string, tokenTransfer?: { recipient: string; amount: string; tokenSymbol: string }) => void;
    onClose:        () => void;
};

const ERC20_ABI = new ethers.Interface(["function transfer(address,uint256)"]);

const AVATAR_COLORS = ["#5470C6", "#E8831A", "#2DAA57", "#C93B3B", "#7B3FE4", "#0EA5E9"];
function avatarColor(s: string) { return AVATAR_COLORS[s.charCodeAt(s.length - 1) % AVATAR_COLORS.length]; }
function shortAddr(a: string)   { return a.slice(0, 6) + "…" + a.slice(-4); }

export default function Send({ network, account, balance, initialTokenId, onSend, onClose }: Props) {
    const { wallets, tokens, history } = useWallet();

    const [to,              setTo]              = useState("");
    const [amount,          setAmount]          = useState("");
    const [gasEst,          setGasEst]          = useState<string | null>(null);
    const [estLoad,         setEstLoad]         = useState(false);
    const [error,           setError]           = useState("");
    const [focused,         setFocused]         = useState(false);
    const [selectedTokenId, setSelectedTokenId] = useState<string | null>(initialTokenId ?? null);

    const inputRef = useRef<HTMLInputElement>(null);
    const dropRef  = useRef<HTMLDivElement>(null);

    const selectedToken: TokenWithBalance | null = selectedTokenId
        ? (tokens.find(t => t.id === selectedTokenId) ?? null)
        : null;

    const activeBalance = selectedToken ? selectedToken.balance : balance;
    const activeSymbol  = selectedToken ? selectedToken.symbol  : network.symbol;

    /* ── Recipient suggestions ── */
    const allAccounts = wallets.flatMap(w => w.accounts.map(a => ({ ...a, walletName: w.name })));
    const ownAccounts = allAccounts.filter(a => a.address !== account.address);

    const recentRecipients = (() => {
        const seen = new Set<string>(allAccounts.map(a => a.address));
        const result: { address: string; label: string }[] = [];
        for (const tx of history) {
            if ((tx.type === "send" || tx.type === "contract") && tx.to && !seen.has(tx.to)) {
                seen.add(tx.to);
                result.push({ address: tx.to, label: shortAddr(tx.to) });
                if (result.length >= 5) break;
            }
        }
        return result;
    })();

    const showDrop = focused && !ethers.isAddress(to) && (ownAccounts.length > 0 || recentRecipients.length > 0);

    function pick(addr: string) {
        setTo(addr);
        setError("");
        setFocused(false);
        inputRef.current?.blur();
    }

    /* close dropdown on outside click */
    useEffect(() => {
        function h(e: MouseEvent) {
            if (dropRef.current && !dropRef.current.contains(e.target as Node) &&
                inputRef.current && !inputRef.current.contains(e.target as Node)) {
                setFocused(false);
            }
        }
        document.addEventListener("mousedown", h);
        return () => document.removeEventListener("mousedown", h);
    }, []);

    /* gas estimation */
    useEffect(() => {
        if (!ethers.isAddress(to) || !amount || parseFloat(amount) <= 0) {
            setGasEst(null);
            return;
        }
        const t = setTimeout(async () => {
            setEstLoad(true);
            try {
                let callParams: { from: string; to: string; value: string; data?: string };
                if (selectedToken) {
                    const data = ERC20_ABI.encodeFunctionData("transfer", [
                        to, ethers.parseUnits(amount, selectedToken.decimals),
                    ]);
                    callParams = { from: account.address, to: selectedToken.contractAddress, value: "0x0", data };
                } else {
                    callParams = {
                        from: account.address, to,
                        value: "0x" + ethers.parseEther(amount).toString(16),
                    };
                }
                const [gasPriceHex, gasLimitHex] = await Promise.all([
                    eth.getGasPrice(network.rpcUrl),
                    eth.estimateGas(network.rpcUrl, callParams).catch(() => selectedToken ? "0x186a0" : "0x5208"),
                ]);
                const fee = ethers.formatEther(BigInt(gasPriceHex) * BigInt(gasLimitHex));
                setGasEst(parseFloat(fee).toFixed(8));
            } catch { setGasEst(null); }
            setEstLoad(false);
        }, 600);
        return () => clearTimeout(t);
    }, [to, amount, network, account, selectedToken]);

    function validate(): boolean {
        if (!ethers.isAddress(to))                             { setError("Invalid recipient address"); return false; }
        if (!amount || parseFloat(amount) <= 0)                { setError("Enter a valid amount");      return false; }
        if (parseFloat(amount) > parseFloat(activeBalance))    { setError("Insufficient balance");      return false; }
        return true;
    }

    function handleSend() {
        if (!validate()) return;
        if (selectedToken) {
            let data: string;
            try {
                data = ERC20_ABI.encodeFunctionData("transfer", [
                    to, ethers.parseUnits(amount, selectedToken.decimals),
                ]);
            } catch { setError("Invalid amount"); return; }
            onSend(
                selectedToken.contractAddress, "0", data, gasEst ?? "~",
                { recipient: to, amount, tokenSymbol: selectedToken.symbol },
            );
        } else {
            onSend(to, amount, "0x", gasEst ?? "~0.00002");
        }
    }

    return (
        <div className="send-screen">
            <div className="send-header">
                <div className="send-title-row">
                    <ArrowUpRight size={16} />
                    <span className="send-title">Send</span>
                </div>
                <button className="send-close" onClick={onClose}><X size={16} /></button>
            </div>

            <div className="send-body">
                <div className="send-from-card">
                    <div className="send-from-label">From</div>
                    <div className="send-from-row">
                        <div className="send-avatar">{account.name[0]}</div>
                        <div className="send-from-info">
                            <span className="send-from-name">{account.name}</span>
                            <span className="send-from-addr">{shortAddr(account.address)}</span>
                        </div>
                        <span className="send-avail" title={activeBalance}>{fmt2(activeBalance)} {activeSymbol}</span>
                    </div>
                </div>

                {/* ── Asset selector ── */}
                {tokens.length > 0 && (
                    <div className="send-field">
                        <label className="send-label">Asset</label>
                        <div className="send-token-picker">
                            <button
                                className={`send-token-chip ${!selectedToken ? "active" : ""}`}
                                onClick={() => { setSelectedTokenId(null); setAmount(""); setError(""); }}
                            >
                                {network.symbol}
                            </button>
                            {tokens.map(t => (
                                <button
                                    key={t.id}
                                    className={`send-token-chip ${selectedToken?.id === t.id ? "active" : ""}`}
                                    onClick={() => { setSelectedTokenId(t.id); setAmount(""); setError(""); }}
                                >
                                    <span className="send-token-dot" style={{ background: t.color }} />
                                    {t.symbol}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                <div className="send-field">
                    <label className="send-label">Recipient Address</label>
                    <div className="send-to-wrap">
                        <input
                            ref={inputRef}
                            className={`send-input ${error && !ethers.isAddress(to) ? "error" : ""}`}
                            placeholder="0x…"
                            value={to}
                            onChange={e => { setTo(e.target.value); setError(""); }}
                            onFocus={() => setFocused(true)}
                            spellCheck={false}
                            autoComplete="off"
                        />
                        {showDrop && (
                            <div className="send-suggestions" ref={dropRef}>
                                {ownAccounts.length > 0 && (
                                    <>
                                        <div className="send-sugg-group"><Users size={11} /> My Accounts</div>
                                        {ownAccounts.map(a => (
                                            <button key={a.address} className="send-sugg-row" onMouseDown={() => pick(a.address)}>
                                                <div className="send-sugg-avatar" style={{ background: avatarColor(a.name) }}>
                                                    {a.name[0].toUpperCase()}
                                                </div>
                                                <div className="send-sugg-info">
                                                    <span className="send-sugg-name">{a.name}</span>
                                                    <span className="send-sugg-addr">{a.walletName} · {shortAddr(a.address)}</span>
                                                </div>
                                            </button>
                                        ))}
                                    </>
                                )}
                                {recentRecipients.length > 0 && (
                                    <>
                                        <div className="send-sugg-group"><Clock size={11} /> Recent</div>
                                        {recentRecipients.map(r => (
                                            <button key={r.address} className="send-sugg-row" onMouseDown={() => pick(r.address)}>
                                                <div className="send-sugg-avatar" style={{ background: avatarColor(r.address) }}>
                                                    {r.address[2].toUpperCase()}
                                                </div>
                                                <div className="send-sugg-info">
                                                    <span className="send-sugg-name send-sugg-mono">{shortAddr(r.address)}</span>
                                                    <span className="send-sugg-addr">Recent recipient</span>
                                                </div>
                                            </button>
                                        ))}
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                <div className="send-field">
                    <label className="send-label">Amount</label>
                    <div className="send-amount-wrap">
                        <input
                            className={`send-input ${error && parseFloat(amount) > parseFloat(activeBalance) ? "error" : ""}`}
                            type="number"
                            placeholder="0.0"
                            value={amount}
                            min="0"
                            step="any"
                            onChange={e => { setAmount(e.target.value); setError(""); }}
                        />
                        <span className="send-sym">{activeSymbol}</span>
                        <button className="send-max" onClick={() => setAmount(activeBalance)}>MAX</button>
                    </div>
                </div>

                {error && <span className="send-error">{error}</span>}

                <div className="send-gas-row">
                    <span className="send-gas-label">Estimated Gas</span>
                    <span className="send-gas-val">
                        {estLoad ? "Calculating…" : gasEst ? `≈ ${gasEst} ${network.symbol}` : "—"}
                    </span>
                </div>
            </div>

            <div className="send-footer">
                <button className="send-cancel" onClick={onClose}>Cancel</button>
                <button className="send-btn" onClick={handleSend}>Review →</button>
            </div>
        </div>
    );
}
