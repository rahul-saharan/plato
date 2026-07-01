import "./msgsign.css";
import { Globe, AlertTriangle } from "lucide-react";

export type MsgRequest = {
    origin: string;
    from: string;
    fromName: string;
    message: string;
    method: string;
};

type Props = {
    req: MsgRequest;
    onSign: () => void;
    onReject: () => void;
};

export default function MsgSign({ req, onSign, onReject }: Props) {
    const isRawSign = req.method === "eth_sign";
    return (
        <div className="msg-screen">
            <div className="msg-header">
                <div className="msg-origin">
                    <div className="msg-origin-icon"><Globe size={13} /></div>
                    <span className="msg-origin-label">{req.origin}</span>
                </div>
                <h2 className="msg-title">Signature Request</h2>
            </div>

            <div className="msg-body">
                {isRawSign && (
                    <div className="msg-danger">
                        <AlertTriangle size={16} />
                        <span><strong>Dangerous:</strong> this is a raw <strong>eth_sign</strong> request. It signs an opaque hash that could authorize a transaction or token transfer. Only continue if you fully trust this site.</span>
                    </div>
                )}

                <div className="msg-alert">
                    <AlertTriangle size={16} />
                    <span><strong>{req.origin}</strong> is requesting your signature</span>
                </div>

                <div className="msg-section">
                    <span className="msg-section-label">Signing As</span>
                    <div className="msg-signer">
                        <div className="msg-signer-avatar">{req.fromName[0]}</div>
                        <div className="msg-signer-info">
                            <span className="msg-signer-name">{req.fromName}</span>
                            <span className="msg-signer-addr">{req.from}</span>
                        </div>
                    </div>
                </div>

                <div className="msg-section">
                    <span className="msg-section-label">{isRawSign ? "Raw hash" : "Message"}</span>
                    <div className="msg-content">{req.message}</div>
                </div>

                <div className="msg-warning">
                    <AlertTriangle size={13} />
                    <span>Only sign messages from sites you trust. Signing can grant access to your account.</span>
                </div>
            </div>

            <div className="msg-footer">
                <button className="msg-reject-btn" onClick={onReject}>Reject</button>
                <button className="msg-sign-btn" onClick={onSign}>Sign</button>
            </div>
        </div>
    );
}
