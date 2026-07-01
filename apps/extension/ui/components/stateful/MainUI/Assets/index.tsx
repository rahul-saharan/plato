import { useState } from "react";
import "./assets.css";
import { Plus, Trash2, Layers } from "lucide-react";

type Token = {
    id: string;
    name: string;
    symbol: string;
    balance: string;
    contractAddress: string;
    decimals: number;
    color: string;
};

const TOKEN_COLORS = ["#5470C6", "#2775CA", "#7B3FE4", "#2A5ADA", "#E8831A", "#2DAA57", "#C93B3B"];

type FormState = { contractAddress: string; name: string; symbol: string; decimals: string };
type FormErrors = Partial<FormState>;

const EMPTY_FORM: FormState = { contractAddress: "", name: "", symbol: "", decimals: "18" };

export default function Assets() {
    const [view, setView]     = useState<"list" | "add">("list");
    const [tokens, setTokens] = useState<Token[]>([]);
    const [form, setForm]     = useState<FormState>(EMPTY_FORM);
    const [errors, setErrors] = useState<FormErrors>({});

    function set(key: keyof FormState, value: string) {
        setForm(f => ({ ...f, [key]: value }));
    }

    function validate(): boolean {
        const e: FormErrors = {};
        if (!form.contractAddress.trim()) e.contractAddress = "Required";
        else if (tokens.some(t => t.contractAddress.toLowerCase() === form.contractAddress.trim().toLowerCase())) e.contractAddress = "Token already added";
        if (!form.name.trim())            e.name = "Required";
        if (!form.symbol.trim())          e.symbol = "Required";
        if (!form.decimals.trim())        e.decimals = "Required";
        setErrors(e);
        return Object.keys(e).length === 0;
    }

    function addToken() {
        if (!validate()) return;
        setTokens(prev => [...prev, {
            id:              Date.now().toString(),
            name:            form.name.trim(),
            symbol:          form.symbol.trim().toUpperCase(),
            balance:         "0",
            contractAddress: form.contractAddress.trim(),
            decimals:        parseInt(form.decimals) || 18,
            color:           TOKEN_COLORS[tokens.length % TOKEN_COLORS.length],
        }]);
        setForm(EMPTY_FORM);
        setErrors({});
        setView("list");
    }

    function removeToken(id: string) {
        setTokens(prev => prev.filter(t => t.id !== id));
    }

    function cancelAdd() {
        setForm(EMPTY_FORM);
        setErrors({});
        setView("list");
    }

    if (view === "add") {
        return (
            <div className="assets-page">
                <div className="assets-topbar">
                    <span className="assets-title">Add Token</span>
                    <button className="assets-cancel-btn" onClick={cancelAdd}>Cancel</button>
                </div>

                <div className="atf-form">
                    <div className="atf-field">
                        <label className="atf-label">Contract Address</label>
                        <input
                            className={`atf-input ${errors.contractAddress ? "error" : ""}`}
                            value={form.contractAddress}
                            placeholder="0x..."
                            onChange={e => set("contractAddress", e.target.value)}
                        />
                        {errors.contractAddress && <span className="atf-error">{errors.contractAddress}</span>}
                    </div>

                    <div className="atf-2col">
                        <div className="atf-field">
                            <label className="atf-label">Token Name</label>
                            <input
                                className={`atf-input ${errors.name ? "error" : ""}`}
                                value={form.name}
                                placeholder="e.g. USD Coin"
                                onChange={e => set("name", e.target.value)}
                            />
                            {errors.name && <span className="atf-error">{errors.name}</span>}
                        </div>
                        <div className="atf-field">
                            <label className="atf-label">Symbol</label>
                            <input
                                className={`atf-input ${errors.symbol ? "error" : ""}`}
                                value={form.symbol}
                                placeholder="USDC"
                                onChange={e => set("symbol", e.target.value)}
                            />
                            {errors.symbol && <span className="atf-error">{errors.symbol}</span>}
                        </div>
                    </div>

                    <div className="atf-field atf-field-sm">
                        <label className="atf-label">Decimals</label>
                        <input
                            className={`atf-input ${errors.decimals ? "error" : ""}`}
                            value={form.decimals}
                            placeholder="18"
                            onChange={e => set("decimals", e.target.value)}
                        />
                        {errors.decimals && <span className="atf-error">{errors.decimals}</span>}
                    </div>

                    <button className="atf-submit" onClick={addToken}>Add Token</button>
                </div>
            </div>
        );
    }

    return (
        <div className="assets-page">
            <div className="assets-topbar">
                <span className="assets-title">Assets</span>
                <button className="assets-add-btn" onClick={() => setView("add")}>
                    <Plus size={14} />
                    <span>Add Token</span>
                </button>
            </div>

            {tokens.length === 0 ? (
                <div className="assets-empty">
                    <Layers size={36} strokeWidth={1.2} />
                    <p className="assets-empty-title">No tokens yet</p>
                    <p className="assets-empty-sub">Add ERC-20 tokens by their contract address</p>
                    <button className="assets-empty-cta" onClick={() => setView("add")}>
                        <Plus size={14} /> Add Token
                    </button>
                </div>
            ) : (
                <div className="assets-list">
                    {tokens.map(token => (
                        <div key={token.id} className="asset-row">
                            <div className="asset-icon" style={{ background: token.color }}>
                                {token.symbol[0]}
                            </div>
                            <div className="asset-meta">
                                <span className="asset-symbol">{token.symbol}</span>
                                <span className="asset-name">{token.name}</span>
                            </div>
                            <div className="asset-balance">
                                <span className="asset-amount">{token.balance}</span>
                                <span className="asset-sym-label">{token.symbol}</span>
                            </div>
                            <button className="asset-remove-btn" onClick={() => removeToken(token.id)}>
                                <Trash2 size={13} />
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
