import { useEffect, useState } from "react";
import "./watchasset.css";
import { Coins, AlertTriangle, Check } from "lucide-react";
import { ethers } from "ethers";
import { eth } from "../../../../../lib/rpc";
import { TOKEN_COLORS } from "../../../../../lib/config";
import { useWallet } from "../../../../../store";
import type { DAppRequest } from "../../../../../types";

type AssetOptions = { address: string; symbol?: string; decimals?: number };

function parseAsset(params: unknown): AssetOptions | null {
    const p = Array.isArray(params) ? params[0] : params;
    if (!p || typeof p !== "object") return null;
    const { options } = p as { options?: { address?: string } };
    if (!options?.address) return null;
    return options as AssetOptions;
}

const ERC20 = new ethers.Interface([
    "function name()     view returns (string)",
    "function symbol()   view returns (string)",
    "function decimals() view returns (uint8)",
]);

type Props = { req: DAppRequest; onApprove: () => Promise<void>; onReject: () => void };

export default function WatchAsset({ req, onApprove, onReject }: Props) {
    const { selectedNetwork, tokens } = useWallet();
    const asset = parseAsset(req.params);

    const [loading,  setLoading]  = useState(true);
    const [adding,   setAdding]   = useState(false);
    const [meta,     setMeta]     = useState<{ name: string; symbol: string; decimals: number } | null>(null);
    const [err,      setErr]      = useState("");

    const address     = asset?.address ?? "";
    const alreadyHave = tokens.some(t => t.contractAddress.toLowerCase() === address.toLowerCase());
    const color       = TOKEN_COLORS[address.charCodeAt(address.length - 1) % TOKEN_COLORS.length];
    const shortAddr   = address ? address.slice(0, 10) + "…" + address.slice(-8) : "";

    useEffect(() => {
        if (!address) { setErr("Invalid token address"); setLoading(false); return; }
        const c = (fn: string) =>
            eth.call(selectedNetwork.rpcUrl, { to: address, data: ERC20.encodeFunctionData(fn, []) })
               .then(r => ERC20.decodeFunctionResult(fn, r)[0]);
        Promise.all([c("name"), c("symbol"), c("decimals")])
            .then(([name, symbol, decimals]) => {
                setMeta({ name: name as string, symbol: symbol as string, decimals: Number(decimals) });
            })
            .catch(() => setErr("Could not verify token on this network"))
            .finally(() => setLoading(false));
    }, []);

    async function handleAdd() {
        setAdding(true);
        try { await onApprove(); } catch { setAdding(false); }
    }

    const symbol = meta?.symbol ?? asset?.symbol ?? "?";
    const name   = meta?.name   ?? "Unknown Token";

    return (
        <div className="wa-screen">
            <div className="wa-header">
                <div className="wa-origin-pill">
                    <Coins size={11} />
                    <span>{req.origin}</span>
                </div>
                <h2 className="wa-title">Add Token</h2>
            </div>

            <div className="wa-body">
                {loading ? (
                    <div className="wa-loading">Verifying token…</div>
                ) : err ? (
                    <div className="wa-err-banner"><AlertTriangle size={13} />{err}</div>
                ) : (
                    <div className="wa-token-card">
                        <div className="wa-token-icon" style={{ background: color }}>
                            {symbol[0]?.toUpperCase()}
                        </div>
                        <div className="wa-token-info">
                            <span className="wa-token-symbol">{symbol}</span>
                            <span className="wa-token-name">{name}</span>
                            <span className="wa-token-addr">{shortAddr}</span>
                        </div>
                    </div>
                )}

                {alreadyHave && (
                    <div className="wa-already">
                        <Check size={13} /> Already in your wallet
                    </div>
                )}

                {!err && !loading && (
                    <div className="wa-details">
                        <div className="wa-detail-row">
                            <span className="wa-detail-label">Address</span>
                            <span className="wa-detail-val">{shortAddr}</span>
                        </div>
                        <div className="wa-detail-row">
                            <span className="wa-detail-label">Symbol</span>
                            <span className="wa-detail-val">{symbol}</span>
                        </div>
                        <div className="wa-detail-row">
                            <span className="wa-detail-label">Decimals</span>
                            <span className="wa-detail-val">{meta?.decimals}</span>
                        </div>
                        <div className="wa-detail-row">
                            <span className="wa-detail-label">Network</span>
                            <span className="wa-detail-val">{selectedNetwork.name}</span>
                        </div>
                    </div>
                )}

                <div className="wa-warning">
                    <AlertTriangle size={13} />
                    <span>Only add tokens from sources you trust.</span>
                </div>
            </div>

            <div className="wa-footer">
                <button className="wa-reject-btn" onClick={onReject}>Reject</button>
                <button
                    className="wa-add-btn"
                    onClick={handleAdd}
                    disabled={adding || !!err || loading}
                >
                    {adding ? "Adding…" : alreadyHave ? "Already Added" : "Add Token"}
                </button>
            </div>
        </div>
    );
}
