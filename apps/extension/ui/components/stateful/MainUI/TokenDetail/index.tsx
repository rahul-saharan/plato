import { useState } from "react";
import "./tokendetail.css";
import { X, Copy, Check, ArrowUpRight } from "lucide-react";
import { fmt2 } from "../../../../../lib/config";
import type { TokenWithBalance } from "../../../../../types";

type Props = {
    token:       TokenWithBalance;
    networkName: string;
    onClose:     () => void;
    onSend:      () => void;
};

export default function TokenDetail({ token, networkName, onClose, onSend }: Props) {
    const [copied, setCopied] = useState(false);

    function copy() {
        navigator.clipboard.writeText(token.contractAddress).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    const shortAddr = token.contractAddress.slice(0, 10) + "…" + token.contractAddress.slice(-8);

    return (
        <div className="td-overlay" onClick={onClose}>
            <div className="td-card" onClick={e => e.stopPropagation()}>
                <div className="td-header">
                    <div className="td-icon" style={{ background: token.color }}>
                        {token.symbol[0].toUpperCase()}
                    </div>
                    <div className="td-header-info">
                        <span className="td-name">{token.name}</span>
                        <span className="td-symbol">{token.symbol}</span>
                    </div>
                    <button className="td-close-btn" onClick={onClose}><X size={15} /></button>
                </div>

                <div className="td-balance">
                    <span className="td-bal-label">Balance</span>
                    <div className="td-bal-row">
                        <span className="td-bal-amount" title={token.balance}>{fmt2(token.balance)}</span>
                        <span className="td-bal-sym">{token.symbol}</span>
                    </div>
                    <span className="td-bal-raw">{parseFloat(token.balance).toFixed(6)} {token.symbol}</span>
                </div>

                <div className="td-details">
                    <div className="td-row">
                        <span className="td-row-label">Contract</span>
                        <div className="td-row-addr-wrap">
                            <span className="td-row-mono">{shortAddr}</span>
                            <button className="td-copy-btn" onClick={copy}>
                                {copied ? <Check size={11} /> : <Copy size={11} />}
                            </button>
                        </div>
                    </div>
                    <div className="td-row">
                        <span className="td-row-label">Decimals</span>
                        <span className="td-row-val">{token.decimals}</span>
                    </div>
                    <div className="td-row">
                        <span className="td-row-label">Network</span>
                        <span className="td-row-val">{networkName}</span>
                    </div>
                </div>

                <div className="td-footer">
                    <button className="td-dismiss-btn" onClick={onClose}>Close</button>
                    <button className="td-send-btn" onClick={onSend}>
                        <ArrowUpRight size={14} /> Send {token.symbol}
                    </button>
                </div>
            </div>
        </div>
    );
}
