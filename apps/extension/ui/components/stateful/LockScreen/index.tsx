import { useState } from "react";
import "./lockscreen.css";
import { Eye, EyeOff, Lock } from "lucide-react";
import { useWallet } from "../../../../store";
import { PlatoLogo } from "../../PlatoIcon";

export default function LockScreen() {
    const { unlockWallet, error, setError, reset } = useWallet();

    const [password,  setPassword]  = useState("");
    const [showPw,    setShowPw]    = useState(false);
    const [loading,   setLoading]   = useState(false);
    const [resetMode, setResetMode] = useState(false);
    const [resetConfirm, setResetConfirm] = useState("");

    async function handleUnlock() {
        if (!password) return;
        setLoading(true);
        setError(null);
        const ok = await unlockWallet(password);
        if (!ok) setLoading(false);
    }

    async function handleReset() {
        if (resetConfirm.toLowerCase() !== "reset") return;
        await reset();
    }

    if (resetMode) {
        return (
            <div className="ls-screen">
                <div className="ls-card">
                    <div className="ls-icon ls-icon-red">
                        <Lock size={24} />
                    </div>
                    <h2 className="ls-title">Reset Wallet</h2>
                    <p className="ls-sub" style={{ color: "var(--red)" }}>
                        This will permanently delete your wallet from this device.
                        You can only recover it with your recovery phrase.
                    </p>
                    <input
                        className="ls-input"
                        placeholder='Type "reset" to confirm'
                        value={resetConfirm}
                        onChange={e => setResetConfirm(e.target.value)}
                    />
                    <button
                        className="ls-btn ls-btn-danger"
                        disabled={resetConfirm.toLowerCase() !== "reset"}
                        onClick={handleReset}
                    >
                        Delete & Reset Wallet
                    </button>
                    <button className="ls-link" onClick={() => setResetMode(false)}>Cancel</button>
                </div>
            </div>
        );
    }

    return (
        <div className="ls-screen">
            <div className="ls-card">
                <div className="ls-logo-wrap">
                    <PlatoLogo size={80} />
                </div>
                <h2 className="ls-title">Plato Wallet</h2>
                <p className="ls-sub">Enter your password to unlock</p>

                <div className="ls-pw-wrap">
                    <input
                        className={`ls-input ${error ? "error" : ""}`}
                        type={showPw ? "text" : "password"}
                        placeholder="Password"
                        value={password}
                        onChange={e => { setPassword(e.target.value); setError(null); }}
                        onKeyDown={e => e.key === "Enter" && handleUnlock()}
                        autoFocus
                    />
                    <button className="ls-eye" onClick={() => setShowPw(v => !v)}>
                        {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                </div>

                {error && <span className="ls-error">{error}</span>}

                <button
                    className="ls-btn ls-btn-primary"
                    disabled={!password || loading}
                    onClick={handleUnlock}
                >
                    {loading ? "Unlocking…" : "Unlock"}
                </button>

                <button className="ls-link" onClick={() => setResetMode(true)}>
                    Forgot password? Reset wallet
                </button>
            </div>
        </div>
    );
}
