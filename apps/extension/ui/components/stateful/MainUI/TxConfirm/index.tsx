import { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import "./txconfirm.css";
import { Globe, ChevronDown, ChevronUp, Copy, Check, Settings2 } from "lucide-react";
import { eth } from "../../../../../lib/rpc";

export type TxRequest = {
    origin: string;
    from: string;
    fromName: string;
    to: string;
    value: string;
    symbol: string;
    gasEstimate: string;
    hexData: string;
    rpcUrl: string;
    tokenTransfer?: { recipient: string; amount: string; tokenSymbol: string };
};

type GasOpts = { limit: bigint; price: bigint };

type Props = {
    tx: TxRequest;
    onConfirm: (gas?: GasOpts) => void | Promise<void>;
    onReject: () => void;
};

export default function TxConfirm({ tx, onConfirm, onReject }: Props) {
    const [dataOpen,   setDataOpen]   = useState(false);
    const [copied,     setCopied]     = useState(false);
    const [editGas,    setEditGas]    = useState(false);
    const [estimating, setEstimating] = useState(!!tx.rpcUrl);
    const [gasLimit,   setGasLimit]   = useState<string>("");
    const [gasPrice,   setGasPrice]   = useState<string>("");

    useEffect(() => {
        if (!tx.rpcUrl) return;
        setEstimating(true);
        Promise.all([
            eth.estimateGas(tx.rpcUrl, {
                from:  tx.from  || undefined,
                to:    tx.to    || undefined,
                value: "0x" + ethers.parseEther(tx.value || "0").toString(16),
                data:  tx.hexData || "0x",
            }).catch(() => "0x5208"),
            eth.getGasPrice(tx.rpcUrl).catch(() => "0x3B9ACA00"),
        ]).then(([limitHex, priceHex]) => {
            const limit = BigInt(limitHex as string) * 12n / 10n;
            const price = BigInt(priceHex as string);
            setGasLimit(limit.toString());
            setGasPrice((Number(price) / 1e9).toFixed(2));
        }).finally(() => setEstimating(false));
    }, []);

    const fee = useMemo(() => {
        try {
            const limit = BigInt(Math.round(Number(gasLimit)));
            const price = BigInt(Math.round(parseFloat(gasPrice) * 1e9));
            return parseFloat(ethers.formatEther(limit * price)).toFixed(8);
        } catch {
            return tx.gasEstimate;
        }
    }, [gasLimit, gasPrice]);

    function copyTo() {
        navigator.clipboard.writeText(tx.tokenTransfer?.recipient ?? tx.to).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    function handleConfirm() {
        try {
            if (gasLimit && gasPrice) {
                const limit = BigInt(Math.round(Number(gasLimit)));
                const price = BigInt(Math.round(parseFloat(gasPrice) * 1e9));
                onConfirm({ limit, price });
            } else {
                onConfirm();
            }
        } catch {
            onConfirm();
        }
    }

    return (
        <div className="txc-screen">
            <div className="txc-header">
                <div className="txc-origin">
                    <div className="txc-origin-icon"><Globe size={13} /></div>
                    <span className="txc-origin-label">{tx.origin}</span>
                </div>
                <h2 className="txc-title">Transaction Request</h2>
            </div>

            <div className="txc-body">
                <div className="txc-section">
                    <div className="txc-row">
                        <span className="txc-row-label">From</span>
                        <div className="txc-row-val">
                            <span className="txc-name">{tx.fromName}</span>
                            <span className="txc-addr">{tx.from}</span>
                        </div>
                    </div>

                    <div className="txc-divider" />

                    <div className="txc-row">
                        <span className="txc-row-label">To</span>
                        <div className="txc-row-val">
                            <span className="txc-addr">{tx.tokenTransfer?.recipient ?? tx.to}</span>
                            <button className="txc-copy-btn" onClick={copyTo}>
                                {copied ? <Check size={11} /> : <Copy size={11} />}
                            </button>
                        </div>
                    </div>

                    {tx.tokenTransfer && (
                        <>
                            <div className="txc-divider" />
                            <div className="txc-row">
                                <span className="txc-row-label">Contract</span>
                                <div className="txc-row-val">
                                    <span className="txc-addr">{tx.to}</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>

                <div className="txc-section">
                    <div className="txc-row">
                        <span className="txc-row-label">Amount</span>
                        <div className="txc-row-val">
                            {tx.tokenTransfer
                                ? <span className="txc-amount">{tx.tokenTransfer.amount} {tx.tokenTransfer.tokenSymbol}</span>
                                : <span className="txc-amount">{tx.value} {tx.symbol}</span>
                            }
                        </div>
                    </div>

                    <div className="txc-divider" />

                    <div className="txc-row txc-gas-row">
                        <span className="txc-row-label">Network Fee</span>
                        <div className="txc-gas-right">
                            {estimating
                                ? <span className="txc-gas-loading">Estimating…</span>
                                : <span className="txc-gas">{fee} {tx.symbol}</span>
                            }
                            <button
                                className={`txc-edit-gas-btn ${editGas ? "active" : ""}`}
                                onClick={() => setEditGas(p => !p)}
                                title="Customize gas"
                            >
                                <Settings2 size={12} />
                            </button>
                        </div>
                    </div>

                    {editGas && (
                        <>
                            <div className="txc-divider" />
                            <div className="txc-gas-fields">
                                <div className="txc-gas-field">
                                    <label className="txc-gas-label">Gas Limit</label>
                                    <input
                                        className="txc-gas-input"
                                        type="number"
                                        value={gasLimit}
                                        onChange={e => setGasLimit(e.target.value)}
                                        min="21000"
                                        placeholder="21000"
                                    />
                                </div>
                                <div className="txc-gas-field">
                                    <label className="txc-gas-label">Gas Price (Gwei)</label>
                                    <input
                                        className="txc-gas-input"
                                        type="number"
                                        value={gasPrice}
                                        onChange={e => setGasPrice(e.target.value)}
                                        min="0"
                                        step="0.1"
                                        placeholder="1.0"
                                    />
                                </div>
                            </div>
                        </>
                    )}
                </div>

                {tx.hexData && (
                    <div className="txc-section txc-data-section">
                        <button className="txc-data-toggle" onClick={() => setDataOpen(p => !p)}>
                            <span>Data</span>
                            <span className="txc-data-len">{tx.hexData.length} bytes</span>
                            {dataOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        {dataOpen && (
                            <div className="txc-data-box">{tx.hexData}</div>
                        )}
                    </div>
                )}

                <div className="txc-warning">
                    Only confirm transactions from sites you trust.
                </div>
            </div>

            <div className="txc-footer">
                <button className="txc-reject-btn" onClick={onReject}>Reject</button>
                <button className="txc-confirm-btn" onClick={handleConfirm} disabled={estimating}>
                    {estimating ? "…" : "Confirm"}
                </button>
            </div>
        </div>
    );
}
