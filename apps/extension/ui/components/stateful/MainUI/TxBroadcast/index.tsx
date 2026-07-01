import { useEffect, useState } from "react";
import "./txbroadcast.css";
import { Copy, Check, ExternalLink, X } from "lucide-react";
import { ethers } from "ethers";
import { eth } from "../../../../../lib/rpc";

export type BroadcastData = {
    hash: string;
    from: string;
    fromName: string;
    to: string;
    value: string;
    symbol: string;
    networkName: string;
    explorerUrl: string;
    rpcUrl: string;
    feeEstimate?: string;
};

type Props = {
    data: BroadcastData;
    onClose: () => void;
};

export default function TxBroadcast({ data, onClose }: Props) {
    const [status, setStatus] = useState<"pending" | "confirmed" | "failed">("pending");
    const [fee,    setFee]    = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        let cancelled = false;
        (async function poll() {
            for (let i = 0; i < 40; i++) {
                await new Promise<void>(r => setTimeout(r, 3000));
                if (cancelled) return;
                try {
                    const receipt = await eth.getReceipt(data.rpcUrl, data.hash);
                    if (!receipt) continue;
                    if (!cancelled) {
                        setStatus(receipt.status === "0x1" ? "confirmed" : "failed");
                        const receiptPrice = receipt.effectiveGasPrice ?? receipt.gasPrice;
                        if (receiptPrice) {
                            const feeEth = parseFloat(
                                ethers.formatEther(BigInt(receipt.gasUsed) * BigInt(receiptPrice))
                            ).toFixed(8);
                            setFee(feeEth);
                        }
                    }
                    return;
                } catch { /* retry */ }
            }
        })();
        return () => { cancelled = true; };
    }, [data.hash, data.rpcUrl]);

    function copyHash() {
        navigator.clipboard.writeText(data.hash).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    const confirmed = status === "confirmed";
    const failed    = status === "failed";

    return (
        <div className="txb-screen">
            <div className="txb-status-area">
                <div className={`txb-icon-wrap ${status}`}>
                    {confirmed ? (
                        <svg className="txb-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="20 6 9 17 4 12" />
                        </svg>
                    ) : failed ? (
                        <X size={26} strokeWidth={2.5} className="txb-fail-icon" />
                    ) : (
                        <div className="txb-spinner" />
                    )}
                </div>

                <h2 className="txb-status-title">
                    {confirmed ? "Transaction Confirmed" : failed ? "Transaction Failed" : "Broadcasting..."}
                </h2>
                <p className="txb-status-sub">
                    {confirmed
                        ? "Your transaction was included in a block"
                        : failed
                            ? "The transaction was reverted by the network"
                            : "Your transaction has been sent to the network"}
                </p>
            </div>

            <div className="txb-body">
                <div className="txb-hash-row">
                    <span className="txb-hash-label">Tx Hash</span>
                    <div className="txb-hash-val">
                        <span className="txb-hash">{data.hash}</span>
                        <button className="txb-icon-btn" onClick={copyHash}>
                            {copied ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                        <a className="txb-icon-btn" href={`${data.explorerUrl}/tx/${data.hash}`} target="_blank" rel="noreferrer">
                            <ExternalLink size={12} />
                        </a>
                    </div>
                </div>

                <div className="txb-section">
                    {([
                        { label: "Status",  value: status,        accent: true },
                        { label: "Network", value: data.networkName },
                        { label: "From",    value: `${data.fromName} (${data.from})` },
                        { label: "To",      value: data.to },
                        { label: "Value",   value: `${data.value} ${data.symbol}` },
                        fee
                            ? { label: "Fee",      value: `${fee} ${data.symbol}`,              accent: false }
                            : data.feeEstimate
                                ? { label: "Est. Fee", value: `${data.feeEstimate} ${data.symbol}`, accent: false }
                                : null,
                    ] as ({ label: string; value: string; accent?: boolean } | null)[])
                        .filter((row): row is { label: string; value: string; accent?: boolean } => row !== null)
                        .map(({ label, value, accent }, i, arr) => (
                        <div key={label} className={`txb-detail-row ${i < arr.length - 1 ? "bordered" : ""}`}>
                            <span className="txb-detail-label">{label}</span>
                            <span className={`txb-detail-val ${accent ? `val-${status}` : ""}`}>
                                {accent && <span className={`txb-status-dot ${status}`} />}
                                {accent ? status.charAt(0).toUpperCase() + status.slice(1) : value}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            <div className="txb-footer">
                <button className="txb-explorer-btn" onClick={() => window.open(`${data.explorerUrl}/tx/${data.hash}`, "_blank")}>
                    <ExternalLink size={14} />
                    View on Explorer
                </button>
                <button className="txb-close-btn" onClick={onClose}>Close</button>
            </div>
        </div>
    );
}
