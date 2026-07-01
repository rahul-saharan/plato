import { useState, useRef, useEffect } from "react";
import "./networkmanager.css";
import { ArrowLeft, Plus, MoreVertical, Pencil, Trash2, Check } from "lucide-react";
import type { Network } from "../../../../../types";
import ConfirmModal from "../../../stateless/ConfirmModal";

const PRESET_COLORS = [
    "#627EEA", "#8247E5", "#28A0F0", "#7B68EE",
    "#E8831A", "#2DAA57", "#C93B3B", "#F3BA2F",
    "#5470C6", "#E91E8C",
];

type FormData = {
    name: string;
    rpcUrl: string;
    chainId: string;
    symbol: string;
    explorerUrl: string;
    color: string;
};

const EMPTY_FORM: FormData = {
    name: "", rpcUrl: "", chainId: "", symbol: "", explorerUrl: "", color: PRESET_COLORS[0],
};

type Props = {
    networks: Network[];
    activeNetworkId: string;
    onAdd: (n: Network) => void;
    onUpdate: (n: Network) => void;
    onRemove: (id: string) => void;
    onBack: () => void;
};

function NetworkRowMenu({ network, onEdit, onRequestRemove }: { network: Network; onEdit: () => void; onRequestRemove: () => void }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        function handler(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        }
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    return (
        <div className="nm-menu-wrap" ref={ref}>
            <button className="nm-dots-btn" onClick={() => setOpen(p => !p)}>
                <MoreVertical size={15} />
            </button>

            {open && (
                <div className="nm-row-dropdown">
                    <button
                        className="nm-row-option"
                        onClick={() => { onEdit(); setOpen(false); }}
                    >
                        <Pencil size={13} />
                        <span>Edit</span>
                    </button>
                    <button
                        className="nm-row-option danger"
                        onClick={() => { onRequestRemove(); setOpen(false); }}
                    >
                        <Trash2 size={13} />
                        <span>Remove</span>
                    </button>
                </div>
            )}
        </div>
    );
}

export default function NetworkManager({ networks, activeNetworkId, onAdd, onUpdate, onRemove, onBack }: Props) {
    const [view, setView]           = useState<"list" | "form">("list");
    const [editing, setEditing]     = useState<Network | null>(null);
    const [form, setForm]           = useState<FormData>(EMPTY_FORM);
    const [errors, setErrors]       = useState<Partial<Record<keyof FormData, string>>>({});
    const [confirmId, setConfirmId] = useState<string | null>(null);

    function openAdd() {
        setEditing(null);
        setForm(EMPTY_FORM);
        setErrors({});
        setView("form");
    }

    function openEdit(n: Network) {
        setEditing(n);
        setForm({ name: n.name, rpcUrl: n.rpcUrl, chainId: n.chainId, symbol: n.symbol, explorerUrl: n.explorerUrl, color: n.color });
        setErrors({});
        setView("form");
    }

    function validate(): boolean {
        const e: Partial<Record<keyof FormData, string>> = {};
        if (!form.name.trim())    e.name    = "Required";
        if (!form.rpcUrl.trim())  e.rpcUrl  = "Required";
        if (!form.chainId.trim()) e.chainId = "Required";
        if (!form.symbol.trim())  e.symbol  = "Required";
        setErrors(e);
        return Object.keys(e).length === 0;
    }

    function save() {
        if (!validate()) return;
        const network: Network = {
            id:          editing?.id ?? `custom-${Date.now()}`,
            name:        form.name.trim(),
            shortName:   form.name.trim().split(" ")[0].slice(0, 10),
            color:       form.color,
            chainId:     form.chainId.trim(),
            rpcUrl:      form.rpcUrl.trim(),
            symbol:      form.symbol.trim(),
            explorerUrl: form.explorerUrl.trim(),
            builtIn:     editing?.builtIn ?? false,
        };
        editing ? onUpdate(network) : onAdd(network);
        setView("list");
    }

    function set(key: keyof FormData, value: string) {
        setForm(f => ({ ...f, [key]: value }));
    }

    if (view === "form") {
        return (
            <div className="nm-page">
                <div className="nm-topbar">
                    <button className="nm-back-btn" onClick={() => setView("list")}>
                        <ArrowLeft size={16} />
                    </button>
                    <span className="nm-topbar-title">{editing ? "Edit Network" : "Add Network"}</span>
                </div>

                <div className="nm-form">
                    <div className="nm-field">
                        <label className="nm-label">Network Name</label>
                        <input className={`nm-input ${errors.name ? "error" : ""}`} value={form.name} placeholder="e.g. My Chain" onChange={e => set("name", e.target.value)} />
                        {errors.name && <span className="nm-error">{errors.name}</span>}
                    </div>

                    <div className="nm-field">
                        <label className="nm-label">RPC URL</label>
                        <input className={`nm-input ${errors.rpcUrl ? "error" : ""}`} value={form.rpcUrl} placeholder="https://rpc.example.com" onChange={e => set("rpcUrl", e.target.value)} />
                        {errors.rpcUrl && <span className="nm-error">{errors.rpcUrl}</span>}
                    </div>

                    <div className="nm-row-2col">
                        <div className="nm-field">
                            <label className="nm-label">Chain ID</label>
                            <input className={`nm-input ${errors.chainId ? "error" : ""}`} value={form.chainId} placeholder="e.g. 1" onChange={e => set("chainId", e.target.value)} />
                            {errors.chainId && <span className="nm-error">{errors.chainId}</span>}
                        </div>
                        <div className="nm-field">
                            <label className="nm-label">Symbol</label>
                            <input className={`nm-input ${errors.symbol ? "error" : ""}`} value={form.symbol} placeholder="e.g. ETH" onChange={e => set("symbol", e.target.value)} />
                            {errors.symbol && <span className="nm-error">{errors.symbol}</span>}
                        </div>
                    </div>

                    <div className="nm-field">
                        <label className="nm-label">
                            Block Explorer URL
                            <span className="nm-optional">optional</span>
                        </label>
                        <input className="nm-input" value={form.explorerUrl} placeholder="https://explorer.example.com" onChange={e => set("explorerUrl", e.target.value)} />
                    </div>

                    <div className="nm-field">
                        <label className="nm-label">Color</label>
                        <div className="nm-color-grid">
                            {PRESET_COLORS.map(c => (
                                <button
                                    key={c}
                                    className={`nm-swatch ${form.color === c ? "selected" : ""}`}
                                    style={{ background: c }}
                                    onClick={() => set("color", c)}
                                >
                                    {form.color === c && <Check size={10} color="#fff" strokeWidth={3} />}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button className="nm-save-btn" onClick={save}>
                        {editing ? "Save Changes" : "Add Network"}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="nm-page">
            <div className="nm-topbar">
                <button className="nm-back-btn" onClick={onBack}>
                    <ArrowLeft size={16} />
                </button>
                <span className="nm-topbar-title">Networks</span>
                <button className="nm-add-btn" onClick={openAdd}>
                    <Plus size={14} />
                    <span>Add</span>
                </button>
            </div>

            <div className="nm-list">
                {networks.map(n => (
                    <div key={n.id} className={`nm-net-row ${n.id === activeNetworkId ? "active" : ""}`}>
                        <span className="nm-net-dot" style={{ background: n.color }} />
                        <div className="nm-net-info">
                            <span className="nm-net-name">{n.name}</span>
                            <span className="nm-net-meta">{n.symbol} · Chain {n.chainId}</span>
                        </div>
                        {n.id === activeNetworkId && <span className="nm-active-tag">Active</span>}
                        <NetworkRowMenu
                            network={n}
                            onEdit={() => openEdit(n)}
                            onRequestRemove={() => setConfirmId(n.id)}
                        />
                    </div>
                ))}
            </div>

            {confirmId && (
                <ConfirmModal
                    message={`Remove "${networks.find(n => n.id === confirmId)?.name}"? This cannot be undone.`}
                    onConfirm={() => { onRemove(confirmId); setConfirmId(null); }}
                    onCancel={() => setConfirmId(null)}
                />
            )}
        </div>
    );
}
