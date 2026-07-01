import "./connectrequest.css";
import { Globe, ShieldCheck, Eye } from "lucide-react";
import type { DAppRequest } from "../../../../../types";

type Props = {
    req:      DAppRequest;
    account:  string;
    accName:  string;
    onApprove: () => void;
    onReject:  () => void;
};

export default function ConnectRequest({ req, account, accName, onApprove, onReject }: Props) {
    const short = (addr: string) => addr.slice(0, 6) + "…" + addr.slice(-4);

    return (
        <div className="cr-screen">
            <div className="cr-header">
                <div className="cr-origin">
                    <div className="cr-origin-icon"><Globe size={14} /></div>
                    <span className="cr-origin-label">{req.origin}</span>
                </div>
                <h2 className="cr-title">Connect Wallet</h2>
            </div>

            <div className="cr-body">
                <div className="cr-site-card">
                    <div className="cr-site-globe"><Globe size={26} strokeWidth={1.5} /></div>
                    <div className="cr-site-info">
                        <span className="cr-site-name">{req.origin}</span>
                        <span className="cr-site-sub">wants to connect to your wallet</span>
                    </div>
                </div>

                <div className="cr-perms">
                    <div className="cr-perms-title">This site will be able to:</div>
                    <div className="cr-perm-row">
                        <Eye size={14} className="cr-perm-icon" />
                        <span>View your wallet address and balance</span>
                    </div>
                    <div className="cr-perm-row">
                        <ShieldCheck size={14} className="cr-perm-icon" />
                        <span>Request transaction signatures</span>
                    </div>
                </div>

                <div className="cr-account-card">
                    <div className="cr-account-label">Connecting with</div>
                    <div className="cr-account-row">
                        <div className="cr-avatar">{accName[0]}</div>
                        <div className="cr-acc-info">
                            <span className="cr-acc-name">{accName}</span>
                            <span className="cr-acc-addr">{short(account)}</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="cr-footer">
                <button className="cr-reject-btn" onClick={onReject}>Reject</button>
                <button className="cr-approve-btn" onClick={onApprove}>Connect</button>
            </div>
        </div>
    );
}
