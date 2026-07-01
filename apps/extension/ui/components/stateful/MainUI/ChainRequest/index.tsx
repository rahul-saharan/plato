import "./chainrequest.css";
import { Globe, Network, AlertTriangle, ArrowLeftRight } from "lucide-react";
import type { DAppRequest, Network as NetworkType } from "../../../../../types";

type Props = {
    req:       DAppRequest;
    networks:  NetworkType[];           // existing configured networks
    onApprove: () => void;
    onReject:  () => void;
};

function Row({ label, value }: { label: string; value: string }) {
    return (
        <div className="chr-detail-row">
            <span className="chr-detail-label">{label}</span>
            <span className="chr-detail-value">{value}</span>
        </div>
    );
}

export default function ChainRequest({ req, networks, onApprove, onReject }: Props) {
    const isAdd = req.method === "wallet_addEthereumChain";

    // ── wallet_addEthereumChain ───────────────────────────────────────────────
    if (isAdd) {
        const [chain] = req.params as [Record<string, unknown>];
        const chainId    = parseInt(chain.chainId as string, 16).toString();
        const name       = (chain.chainName as string) ?? "Unknown Network";
        const rpcUrl     = (chain.rpcUrls as string[])?.[0] ?? "—";
        const symbol     = (chain.nativeCurrency as Record<string, string>)?.symbol ?? "ETH";
        const explorerUrl = (chain.blockExplorerUrls as string[])?.[0] ?? "—";

        const alreadyAdded = networks.some(n => n.chainId === chainId);

        return (
            <div className="chr-screen">
                <div className="chr-header">
                    <div className="chr-origin">
                        <Globe size={11} className="chr-origin-icon" />
                        <span>{req.origin}</span>
                    </div>
                    <h2 className="chr-title">
                        {alreadyAdded ? "Network Already Added" : "Add Network"}
                    </h2>
                </div>

                <div className="chr-body">
                    <div className="chr-icon-wrap">
                        <Network size={28} strokeWidth={1.5} />
                    </div>

                    <div className="chr-network-name">{name}</div>

                    {alreadyAdded && (
                        <div className="chr-warning">
                            <AlertTriangle size={14} />
                            <span>This network is already in your list. Approving will switch to it.</span>
                        </div>
                    )}

                    <div className="chr-details">
                        <Row label="Chain ID"    value={chainId} />
                        <Row label="Currency"    value={symbol} />
                        <Row label="RPC URL"     value={rpcUrl} />
                        <Row label="Explorer"    value={explorerUrl !== "—" ? explorerUrl : "—"} />
                    </div>

                    <div className="chr-notice">
                        <AlertTriangle size={13} />
                        <span>Only add networks from sites you trust. A malicious RPC could steal your funds.</span>
                    </div>
                </div>

                <div className="chr-footer">
                    <button className="chr-reject-btn"  onClick={onReject}>Cancel</button>
                    <button className="chr-approve-btn" onClick={onApprove}>
                        {alreadyAdded ? "Switch" : "Add Network"}
                    </button>
                </div>
            </div>
        );
    }

    // ── wallet_switchEthereumChain ────────────────────────────────────────────
    const [{ chainId: hexId }] = req.params as [{ chainId: string }];
    const targetChainId = parseInt(hexId, 16).toString();
    const targetNetwork = networks.find(n => n.chainId === targetChainId);

    if (!targetNetwork) {
        return (
            <div className="chr-screen">
                <div className="chr-header">
                    <div className="chr-origin">
                        <Globe size={11} className="chr-origin-icon" />
                        <span>{req.origin}</span>
                    </div>
                    <h2 className="chr-title">Switch Network</h2>
                </div>
                <div className="chr-body">
                    <div className="chr-icon-wrap chr-icon-warn">
                        <AlertTriangle size={28} strokeWidth={1.5} />
                    </div>
                    <div className="chr-network-name">Unknown Network</div>
                    <div className="chr-warning">
                        <AlertTriangle size={14} />
                        <span>Chain ID {hexId} is not in your network list. Add it first via wallet_addEthereumChain.</span>
                    </div>
                </div>
                <div className="chr-footer">
                    <button className="chr-approve-btn" style={{ flex: 1 }} onClick={onReject}>Dismiss</button>
                </div>
            </div>
        );
    }

    return (
        <div className="chr-screen">
            <div className="chr-header">
                <div className="chr-origin">
                    <Globe size={11} className="chr-origin-icon" />
                    <span>{req.origin}</span>
                </div>
                <h2 className="chr-title">Switch Network</h2>
            </div>

            <div className="chr-body">
                <div className="chr-switch-icon-wrap">
                    <ArrowLeftRight size={26} strokeWidth={1.5} />
                </div>

                <div className="chr-switch-card">
                    <span className="chr-switch-label">Switch to</span>
                    <div className="chr-switch-net">
                        <span className="chr-net-dot" style={{ background: targetNetwork.color }} />
                        <span className="chr-network-name" style={{ margin: 0 }}>{targetNetwork.name}</span>
                    </div>
                    <div className="chr-details" style={{ marginTop: 10 }}>
                        <Row label="Chain ID" value={targetNetwork.chainId} />
                        <Row label="Currency" value={targetNetwork.symbol} />
                    </div>
                </div>

                <div className="chr-notice">
                    <AlertTriangle size={13} />
                    <span>This will change the active network for this session.</span>
                </div>
            </div>

            <div className="chr-footer">
                <button className="chr-reject-btn"  onClick={onReject}>Cancel</button>
                <button className="chr-approve-btn" onClick={onApprove}>Switch</button>
            </div>
        </div>
    );
}
