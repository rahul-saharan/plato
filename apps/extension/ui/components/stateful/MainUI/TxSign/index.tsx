import { useState } from "react";
import "./txsign.css";
import { Globe, ChevronDown, ChevronUp, Copy, Check, AlertTriangle } from "lucide-react";

export type TxSignRequest = {
    origin: string;
    from: string;
    fromName: string;
    to: string;
    value: string;
    symbol: string;
    gasEstimate: string;
    hexData: string;
};

type Props = {
    req:      TxSignRequest;
    onSign:   () => Promise<string>;
    onReject: () => void;
};

export default function TxSign({ req, onSign, onReject }: Props) {
    const [dataOpen,  setDataOpen]  = useState(false);
    const [signedHex, setSignedHex] = useState<string | null>(null);
    const [loading,   setLoading]   = useState(false);
    const [copied,    setCopied]    = useState(false);

    async function handleSign() {
        setLoading(true);
        try {
            const hex = await onSign();
            setSignedHex(hex);
        } finally {
            setLoading(false);
        }
    }

    function copyHex() {
        if (!signedHex) return;
        navigator.clipboard.writeText(signedHex).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    if (signedHex !== null) {
        return (
            <div className="txs-screen">
                <div className="txs-signed-area">
                    <div className="txs-signed-icon">
                        <Check size={26} strokeWidth={2.5} />
                    </div>
                    <h2 className="txs-signed-title">Transaction Signed</h2>
                    <p className="txs-signed-sub">The signed transaction was returned to {req.origin}</p>
                </div>

                <div className="txs-signed-body">
                    <div className="txs-hex-card">
                        <div className="txs-hex-label">
                            <span>Signed Transaction</span>
                            <button className="txs-copy-btn" onClick={copyHex}>
                                {copied ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy</>}
                            </button>
                        </div>
                        <div className="txs-hex-value">{signedHex}</div>
                    </div>
                </div>

                <div className="txs-footer">
                    <button className="txs-close-btn" onClick={onReject}>Close</button>
                </div>
            </div>
        );
    }

    return (
        <div className="txs-screen">
            <div className="txs-header">
                <div className="txs-origin">
                    <div className="txs-origin-icon"><Globe size={13} /></div>
                    <span className="txs-origin-label">{req.origin}</span>
                </div>
                <h2 className="txs-title">Sign Transaction</h2>
            </div>

            <div className="txs-body">
                <div className="txs-notice">
                    <AlertTriangle size={15} />
                    <span>This will <strong>sign</strong> the transaction but <strong>not</strong> send it to the network.</span>
                </div>

                <div className="txs-section">
                    <div className="txs-row">
                        <span className="txs-row-label">From</span>
                        <div className="txs-row-val">
                            <span className="txs-name">{req.fromName}</span>
                            <span className="txs-addr">{req.from}</span>
                        </div>
                    </div>
                    <div className="txs-divider" />
                    <div className="txs-row">
                        <span className="txs-row-label">To</span>
                        <div className="txs-row-val">
                            <span className="txs-addr">{req.to}</span>
                        </div>
                    </div>
                </div>

                <div className="txs-section">
                    <div className="txs-row">
                        <span className="txs-row-label">Value</span>
                        <span className="txs-amount">{req.value} {req.symbol}</span>
                    </div>
                    <div className="txs-divider" />
                    <div className="txs-row">
                        <span className="txs-row-label">Gas (est.)</span>
                        <span className="txs-gas">{req.gasEstimate} {req.symbol}</span>
                    </div>
                </div>

                {req.hexData && (
                    <div className="txs-section">
                        <button className="txs-data-toggle" onClick={() => setDataOpen(p => !p)}>
                            <span>Data</span>
                            <span className="txs-data-len">{req.hexData.length} bytes</span>
                            {dataOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>
                        {dataOpen && <div className="txs-data-box">{req.hexData}</div>}
                    </div>
                )}
            </div>

            <div className="txs-footer">
                <button className="txs-reject-btn" onClick={onReject} disabled={loading}>Reject</button>
                <button className="txs-sign-btn" onClick={handleSign} disabled={loading}>
                    {loading ? "Signing…" : "Sign"}
                </button>
            </div>
        </div>
    );
}
