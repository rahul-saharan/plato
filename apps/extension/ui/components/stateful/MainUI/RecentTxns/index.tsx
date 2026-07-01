import { useState, useEffect } from "react";
import "./recenttxns.css";
import { ArrowDownLeft, ArrowUpRight, ExternalLink, ChevronLeft, Copy, Check } from "lucide-react";
import { ethers } from "ethers";
import { useWallet } from "../../../../../store";
import { eth } from "../../../../../lib/rpc";
import type { TxRecord } from "../../../../../types";

const STATUS_COLOR: Record<string, string> = {
    confirmed: "var(--green)",
    pending:   "var(--yellow)",
    failed:    "var(--red)",
};

function timeAgo(ts: number): string {
    const diff = Date.now() - ts;
    const m = Math.floor(diff / 60_000);
    if (m < 1)   return "just now";
    if (m < 60)  return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24)  return `${h}h ago`;
    return `${Math.floor(h / 24)}d ago`;
}

function shortAddr(addr: string) {
    return addr.length > 14 ? addr.slice(0, 6) + "…" + addr.slice(-4) : addr;
}

function CopyBtn({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);
    function copy() {
        navigator.clipboard.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }
    return (
        <button className="txd-copy-btn" onClick={copy} title="Copy">
            {copied ? <Check size={11} /> : <Copy size={11} />}
        </button>
    );
}

function TxDetail({ tx, explorerUrl, rpcUrl, onClose }: { tx: TxRecord; explorerUrl: string; rpcUrl: string; onClose: () => void }) {
    const isSend = tx.type === "send" || tx.type === "contract";
    const [resolvedFee, setResolvedFee] = useState<string | null>(tx.gasUsed ?? null);
    const patchTxFee = useWallet(s => s.patchTxFee);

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
        { label: "Hash",     value: tx.hash,      mono: true },
        { label: "From",     value: tx.from,      mono: true },
        { label: "To",       value: tx.to,        mono: true },
        { label: "Value",    value: `${tx.value} ${tx.symbol}` },
        ...(feeValue ? [{ label: feeLabel, value: `${feeValue} ${tx.symbol}` }] : []),
        { label: "Type",     value: tx.type === "contract" ? "Contract" : isSend ? "Send" : "Receive" },
        { label: "Time",     value: new Date(tx.timestamp).toLocaleString() },
    ];

    return (
        <div className="txd-overlay">
            <div className="txd-header">
                <button className="txd-back" onClick={onClose}>
                    <ChevronLeft size={18} />
                </button>
                <span className="txd-title">Transaction Details</span>
            </div>

            <div className="txd-status-row">
                <span className="txd-status-dot" style={{ background: STATUS_COLOR[tx.status] }} />
                <span className="txd-status-label" style={{ color: STATUS_COLOR[tx.status] }}>
                    {tx.status.charAt(0).toUpperCase() + tx.status.slice(1)}
                </span>
                <span className="txd-time-chip">{timeAgo(tx.timestamp)}</span>
            </div>

            <div className="txd-body">
                <div className="txd-section">
                    {rows.map(({ label, value, mono }, i, arr) => (
                        <div key={label} className={`txd-row ${i < arr.length - 1 ? "bordered" : ""}`}>
                            <span className="txd-label">{label}</span>
                            <div className="txd-val-wrap">
                                <span className={`txd-val ${mono ? "mono" : ""}`}>{value}</span>
                                {mono && <CopyBtn text={value} />}
                            </div>
                        </div>
                    ))}
                </div>

                {tx.tokenTransfer && (
                    <div className="txd-section txd-token-section">
                        <div className="txd-section-title">Token Transfer</div>
                        {[
                            { label: "Token",     value: tx.tokenTransfer.tokenSymbol },
                            { label: "Recipient", value: tx.tokenTransfer.recipient, mono: true },
                            { label: "Amount",    value: `${tx.tokenTransfer.amount} ${tx.tokenTransfer.tokenSymbol}` },
                            { label: "Contract",  value: tx.tokenTransfer.contractAddress, mono: true },
                        ].map(({ label, value, mono }, i, arr) => (
                            <div key={label} className={`txd-row ${i < arr.length - 1 ? "bordered" : ""}`}>
                                <span className="txd-label">{label}</span>
                                <div className="txd-val-wrap">
                                    <span className={`txd-val ${mono ? "mono" : ""}`}>{value}</span>
                                    {mono && <CopyBtn text={value} />}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {explorerUrl && (
                <div className="txd-footer">
                    <a
                        className="txd-explorer-btn"
                        href={`${explorerUrl}/tx/${tx.hash}`}
                        target="_blank"
                        rel="noreferrer"
                    >
                        <ExternalLink size={14} />
                        View on Explorer
                    </a>
                </div>
            )}
        </div>
    );
}

export default function RecentTxns() {
    const { history, networks, selectedNetwork } = useWallet();
    const [selectedTx, setSelectedTx] = useState<TxRecord | null>(null);

    if (selectedTx) {
        const net = networks.find(n => n.id === selectedTx.networkId) ?? selectedNetwork;
        return (
            <TxDetail
                tx={selectedTx}
                explorerUrl={net.explorerUrl}
                rpcUrl={net.rpcUrl}
                onClose={() => setSelectedTx(null)}
            />
        );
    }

    if (history.length === 0) {
        return (
            <div className="txns-page">
                <div className="txns-header">
                    <span className="txns-title">Activity</span>
                </div>
                <div className="txns-empty">No transactions yet</div>
            </div>
        );
    }

    return (
        <div className="txns-page">
            <div className="txns-header">
                <span className="txns-title">Activity</span>
            </div>

            <div className="txns-list">
                {history.map(tx => {
                    const isSend = tx.type === "send" || tx.type === "contract";
                    const net    = networks.find(n => n.id === tx.networkId) ?? selectedNetwork;

                    return (
                        <div key={tx.hash} className="tx-row" onClick={() => setSelectedTx(tx)}>
                            <div className={`tx-icon-wrap ${isSend ? "sent" : "received"}`}>
                                {isSend
                                    ? <ArrowUpRight size={16} strokeWidth={2.5} />
                                    : <ArrowDownLeft size={16} strokeWidth={2.5} />
                                }
                            </div>

                            <div className="tx-body">
                                <div className="tx-line1">
                                    <span className="tx-type">
                                        {tx.type === "contract" ? "Contract" : isSend ? "Sent" : "Received"}
                                    </span>
                                    <span className={`tx-amount ${isSend ? "sent" : "received"}`}>
                                        {isSend ? "−" : "+"}{tx.value} {tx.symbol}
                                    </span>
                                </div>
                                <div className="tx-line2">
                                    <span className="tx-to">
                                        {isSend ? "To: " : "From: "}
                                        <span className="tx-addr">{shortAddr(isSend ? tx.to : tx.from)}</span>
                                    </span>
                                </div>
                                <div className="tx-line3">
                                    <span className="tx-status-dot" style={{ background: STATUS_COLOR[tx.status] }} />
                                    <span className="tx-status" style={{ color: STATUS_COLOR[tx.status] }}>{tx.status}</span>
                                    <span className="tx-sep">·</span>
                                    <span className="tx-time">{timeAgo(tx.timestamp)}</span>
                                    {net.explorerUrl && (
                                        <a
                                            className="tx-link"
                                            href={`${net.explorerUrl}/tx/${tx.hash}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title="View on explorer"
                                            onClick={e => e.stopPropagation()}
                                        >
                                            <ExternalLink size={11} />
                                        </a>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
