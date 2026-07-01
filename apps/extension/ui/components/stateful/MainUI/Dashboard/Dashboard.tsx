import "./dashboard.css";
import { ArrowUpRight, ArrowDownLeft, Plus, ArrowLeftRight, Eye, EyeOff, Trash2, X, RefreshCw } from "lucide-react";
import { fmt2 } from "../../../../../lib/config";
import { useState } from "react";
import { useWallet } from "../../../../../store";
import ConfirmModal from "../../../stateless/ConfirmModal";
import { PlatoLoader } from "../../../PlatoIcon";
import TokenDetail from "../TokenDetail";
import type { TokenWithBalance } from "../../../../../types";

type Props = { onSend: () => void; onSendToken: (tokenId: string) => void; onReceive: () => void };

export default function Dashboard({ onSend, onSendToken, onReceive }: Props) {
    const {
        balance, balanceLoading, selectedNetwork, tokens,
        addToken, removeToken, refreshBalance, fetchTokenBalances, setError, error,
    } = useWallet();

    const [hidden,         setHidden]         = useState(false);
    const [modalOpen,      setModal]          = useState(false);
    const [contractInput,  setContractInput]  = useState("");
    const [confirmAddr,    setConfirmAddr]    = useState<string | null>(null);
    const [detailToken,    setDetailToken]    = useState<TokenWithBalance | null>(null);
    const [adding,         setAdding]         = useState(false);

    async function handleAddToken() {
        if (!contractInput.trim()) return;
        setAdding(true);
        setError(null);
        await addToken(contractInput.trim());
        setAdding(false);
        if (!useWallet.getState().error) {
            setContractInput("");
            setModal(false);
        }
    }

    function closeModal() {
        setContractInput("");
        setError(null);
        setModal(false);
    }

    async function handleRefresh() {
        await Promise.all([refreshBalance(), fetchTokenBalances()]);
    }

    const tokenToRemove = confirmAddr ? tokens.find(t => t.contractAddress === confirmAddr) : null;

    return (
        <div className="dashboard">
            <div className="balance-card">
                <div className="balance-top">
                    <span className="balance-label">Balance</span>
                    <div className="balance-top-actions">
                        <button className="hide-btn" onClick={handleRefresh} disabled={balanceLoading} title="Refresh">
                            <RefreshCw size={13} className={balanceLoading ? "spin" : ""} />
                        </button>
                        <button className="hide-btn" onClick={() => setHidden(h => !h)}>
                            {hidden ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                    </div>
                </div>

                <div className="balance-amount" title={hidden ? undefined : balance}>
                    {hidden ? "••••••" : balanceLoading ? <PlatoLoader size={28} /> : <span className="bal-val">{fmt2(balance)}</span>}
                </div>
                <div className="balance-symbol">{selectedNetwork.symbol}</div>

                <div className="net-badge">
                    <span className="net-badge-dot" style={{ background: selectedNetwork.color }} />
                    <span>{selectedNetwork.name}</span>
                </div>

                <div className="action-row">
                    <button className="action-btn primary" onClick={onSend}>
                        <div className="action-icon"><ArrowUpRight size={17} strokeWidth={2.2} /></div>
                        <span className="action-label">Send</span>
                    </button>
                    <button className="action-btn" onClick={onReceive}>
                        <div className="action-icon"><ArrowDownLeft size={17} strokeWidth={2.2} /></div>
                        <span className="action-label">Receive</span>
                    </button>
                    {/* <button className="action-btn">
                        <div className="action-icon"><Plus size={17} strokeWidth={2.2} /></div>
                        <span className="action-label">Buy</span>
                    </button>
                    <button className="action-btn">
                        <div className="action-icon"><ArrowLeftRight size={17} strokeWidth={2.2} /></div>
                        <span className="action-label">Swap</span>
                    </button> */}
                </div>
            </div>

            <div className="assets-row">
                <span className="assets-label">Assets</span>
                <button className="assets-add-btn" onClick={() => setModal(true)}>
                    <Plus size={13} />
                    <span>Add Token</span>
                </button>
            </div>

            <div className="token-list">
                {tokens.length === 0 && (
                    <div className="token-empty">No tokens added yet</div>
                )}
                {tokens.map(token => (
                    <div key={token.id} className="token-row" onClick={() => setDetailToken(token)}>
                        <div className="token-icon" style={{ background: token.color }}>
                            {token.symbol[0]}
                        </div>
                        <div className="token-meta">
                            <span className="token-symbol">{token.symbol}</span>
                            <span className="token-name">{token.name}</span>
                        </div>
                        <div className="token-balance">
                            <span className="token-amount" title={hidden ? undefined : token.balance}>{hidden ? "••••" : fmt2(token.balance)}</span>
                            <span className="token-sym-small">{token.symbol}</span>
                        </div>
                        <button className="token-remove" onClick={e => { e.stopPropagation(); setConfirmAddr(token.contractAddress); }}>
                            <Trash2 size={13} />
                        </button>
                    </div>
                ))}
            </div>

            {/* ── Add Token modal ── */}
            {modalOpen && (
                <div className="modal-overlay" onClick={closeModal}>
                    <div className="modal-card" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <span className="modal-title">Add Token</span>
                            <button className="modal-close" onClick={closeModal}><X size={16} /></button>
                        </div>
                        <div className="modal-body">
                            <div className="atp-field">
                                <label className="atp-label">Contract Address</label>
                                <input
                                    className="atp-input"
                                    value={contractInput}
                                    placeholder="0x..."
                                    onChange={e => { setContractInput(e.target.value); setError(null); }}
                                    spellCheck={false}
                                />
                                <span className="atp-hint">Token name, symbol and decimals will be fetched automatically</span>
                            </div>
                            {error && <span className="atp-error">{error}</span>}
                        </div>
                        <div className="modal-footer">
                            <button className="modal-cancel-btn" onClick={closeModal}>Cancel</button>
                            <button
                                className="modal-submit-btn"
                                onClick={handleAddToken}
                                disabled={adding || !contractInput.trim()}
                            >
                                {adding ? "Fetching…" : "Add Token"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {confirmAddr && tokenToRemove && (
                <ConfirmModal
                    message={`Remove ${tokenToRemove.symbol} from your wallet?`}
                    onConfirm={() => { removeToken(confirmAddr); setConfirmAddr(null); }}
                    onCancel={() => setConfirmAddr(null)}
                />
            )}

            {detailToken && (
                <TokenDetail
                    token={detailToken}
                    networkName={selectedNetwork.name}
                    onClose={() => setDetailToken(null)}
                    onSend={() => { setDetailToken(null); onSendToken(detailToken.id); }}
                />
            )}
        </div>
    );
}
