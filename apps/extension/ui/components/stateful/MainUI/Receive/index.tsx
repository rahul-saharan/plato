import { useEffect, useRef, useState } from "react";
import "./receive.css";
import { X, Copy, Check } from "lucide-react";
import QRCodeLib from "qrcode";
import { useWallet } from "../../../../../store";

export default function Receive({ onClose }: { onClose: () => void }) {
    const { selectedAccount, selectedNetwork } = useWallet();
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!canvasRef.current || !selectedAccount) return;
        QRCodeLib.toCanvas(canvasRef.current, selectedAccount, {
            width: 200,
            margin: 2,
            color: { dark: "#7c5cfc", light: "#00000000" },
            errorCorrectionLevel: "M",
        });
    }, [selectedAccount]);

    function copy() {
        navigator.clipboard.writeText(selectedAccount).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    }

    const short = selectedAccount.slice(0, 10) + "…" + selectedAccount.slice(-8);

    return (
        <div className="receive-screen">
            <div className="receive-header">
                <div className="receive-title-row">
                    <ArrowDownLeftIcon />
                    <span className="receive-title">Receive {selectedNetwork.symbol}</span>
                </div>
                <button className="receive-close" onClick={onClose}><X size={16} /></button>
            </div>

            <div className="receive-body">
                <div className="receive-qr-wrap">
                    <div className="receive-qr-corners">
                        <span className="rqr-corner tl" />
                        <span className="rqr-corner tr" />
                        <span className="rqr-corner bl" />
                        <span className="rqr-corner br" />
                    </div>
                    <canvas ref={canvasRef} />
                </div>

                <div className="receive-addr-block">
                    <span className="receive-addr-label">Your {selectedNetwork.name} Address</span>
                    <span className="receive-addr-val" title={selectedAccount}>{short}</span>
                </div>

                <button className="receive-copy-btn" onClick={copy}>
                    {copied ? <Check size={14} /> : <Copy size={14} />}
                    {copied ? "Copied!" : "Copy Address"}
                </button>

            </div>
        </div>
    );
}

function ArrowDownLeftIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="17" y1="7" x2="7" y2="17" />
            <polyline points="17 17 7 17 7 7" />
        </svg>
    );
}
