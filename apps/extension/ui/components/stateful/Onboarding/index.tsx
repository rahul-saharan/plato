import { useState } from "react";
import "./onboarding.css";
import { Eye, EyeOff, Copy, Check, AlertTriangle, ChevronLeft } from "lucide-react";
import { useWallet } from "../../../../store";
import { BACKUP_CONFIRM_PHRASE } from "../../../../lib/config";
import { PlatoLogo, PlatoLoader } from "../../PlatoIcon";

type Step = "welcome" | "create-show" | "create-verify" | "import" | "password";
type Mode = "create" | "import";

export default function Onboarding() {
    const { genMnemonic, checkMnemonic, createWallet } = useWallet();

    const [step,      setStep]      = useState<Step>("welcome");
    const [mode,      setMode]      = useState<Mode>("create");
    const [mnemonic,  setMnemonic]  = useState("");
    const [importVal, setImportVal] = useState("");
    const [password,  setPassword]  = useState("");
    const [confirm,   setConfirm]   = useState("");
    const [showPw,    setShowPw]    = useState(false);
    const [showCfm,   setShowCfm]   = useState(false);
    const [copied,        setCopied]        = useState(false);
    const [backupConfirm, setBackupConfirm] = useState("");
    const [backedUp,      setBackedUp]      = useState(false);
    const [loading,       setLoading]       = useState(false);
    const [error,     setError]     = useState("");

    function startCreate() {
        setMnemonic(genMnemonic());
        setMode("create");
        setStep("create-show");
    }

    function startImport() {
        setMode("import");
        setStep("import");
    }

    function copyMnemonic() {
        navigator.clipboard.writeText(mnemonic).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    function proceedToPassword() {
        const phrase = mode === "create" ? mnemonic : importVal.trim();
        if (!checkMnemonic(phrase)) {
            setError("Invalid recovery phrase. Check for typos.");
            return;
        }
        setError("");
        setStep("password");
    }

    async function finish() {
        setError("");
        if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
        // eslint-disable-next-line security/detect-possible-timing-attacks
        if (password !== confirm) { setError("Passwords do not match"); return; }
        setLoading(true);
        try {
            const phrase = mode === "create" ? mnemonic : importVal.trim();
            await createWallet(phrase, password, mode === "create" ? backedUp : true);
        } catch (e) {
            setError(String(e));
            setLoading(false);
        }
    }

    const words = mnemonic.split(" ");

    return (
        <div className="ob-screen">
            {/* Welcome */}
            {step === "welcome" && (
                <div className="ob-card">
                    <div className="ob-logo">
                        <PlatoLogo size={72} />
                        <span className="ob-logo-name">Plato Wallet</span>
                    </div>
                    <p className="ob-tagline">Own your crypto.</p>
                    <div className="ob-actions">
                        <button className="ob-btn-primary" onClick={startCreate}>Create Wallet</button>
                        <button className="ob-btn-ghost"   onClick={startImport}>Import Existing Wallet</button>
                    </div>
                </div>
            )}

            {/* Show mnemonic */}
            {step === "create-show" && (
                <div className="ob-card ob-card-scroll">
                    <button className="ob-back" onClick={() => setStep("welcome")}><ChevronLeft size={16} /> Back</button>
                    <h2 className="ob-title">Your Recovery Phrase</h2>
                    <p className="ob-sub">Write these 12 words down in order and store them somewhere safe. Never share them with anyone.</p>

                    <div className="ob-words">
                        {words.map((w, i) => (
                            <div key={i} className="ob-word">
                                <span className="ob-word-num">{i + 1}</span>
                                <span className="ob-word-val">{w}</span>
                            </div>
                        ))}
                    </div>

                    <button className="ob-copy-btn" onClick={copyMnemonic}>
                        {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy to clipboard</>}
                    </button>

                    <div className="ob-warning">
                        <AlertTriangle size={14} />
                        <span>Anyone with this phrase can access your funds. Keep it offline and secret.</span>
                    </div>

                    <div className="ob-confirm">
                        <label className="ob-label">Type to confirm you saved it</label>
                        <input
                            className="ob-input"
                            placeholder={BACKUP_CONFIRM_PHRASE}
                            value={backupConfirm}
                            onChange={e => setBackupConfirm(e.target.value)}
                            spellCheck={false}
                            autoComplete="off"
                        />
                        <span className="ob-confirm-hint">Type: {BACKUP_CONFIRM_PHRASE}</span>
                    </div>

                    <button
                        className="ob-btn-primary"
                        disabled={backupConfirm.trim() !== BACKUP_CONFIRM_PHRASE}
                        onClick={() => { setBackedUp(true); setStep("password"); }}
                    >
                        Continue
                    </button>
                    <button
                        className="ob-btn-ghost"
                        onClick={() => { setBackedUp(false); setStep("password"); }}
                    >
                        Skip for now
                    </button>
                </div>
            )}

            {/* Import phrase */}
            {step === "import" && (
                <div className="ob-card ob-card-scroll">
                    <button className="ob-back" onClick={() => setStep("welcome")}><ChevronLeft size={16} /> Back</button>
                    <h2 className="ob-title">Import Wallet</h2>
                    <p className="ob-sub">Enter your 12 or 24-word recovery phrase separated by spaces.</p>

                    <textarea
                        className={`ob-phrase-input ${error ? "error" : ""}`}
                        placeholder="word1 word2 word3 ..."
                        value={importVal}
                        onChange={e => { setImportVal(e.target.value); setError(""); }}
                        rows={4}
                        spellCheck={false}
                        autoComplete="off"
                    />
                    {error && <span className="ob-error">{error}</span>}

                    <button className="ob-btn-primary" onClick={proceedToPassword}>Continue</button>
                </div>
            )}

            {/* Set password */}
            {step === "password" && (
                <div className="ob-card ob-card-scroll">
                    <button className="ob-back" onClick={() => setStep(mode === "create" ? "create-show" : "import")}>
                        <ChevronLeft size={16} /> Back
                    </button>
                    <h2 className="ob-title">Create Password</h2>
                    <p className="ob-sub">This password encrypts your wallet on this device. It cannot be recovered.</p>

                    <div className="ob-field">
                        <label className="ob-label">Password</label>
                        <div className="ob-pw-wrap">
                            <input
                                className="ob-input"
                                type={showPw ? "text" : "password"}
                                placeholder="Minimum 8 characters"
                                value={password}
                                onChange={e => { setPassword(e.target.value); setError(""); }}
                                autoComplete="new-password"
                            />
                            <button className="ob-pw-eye" onClick={() => setShowPw(v => !v)}>
                                {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                        </div>
                    </div>

                    <div className="ob-field">
                        <label className="ob-label">Confirm Password</label>
                        <div className="ob-pw-wrap">
                            <input
                                className="ob-input"
                                type={showCfm ? "text" : "password"}
                                placeholder="Re-enter password"
                                value={confirm}
                                onChange={e => { setConfirm(e.target.value); setError(""); }}
                                autoComplete="new-password"
                            />
                            <button className="ob-pw-eye" onClick={() => setShowCfm(v => !v)}>
                                {showCfm ? <EyeOff size={14} /> : <Eye size={14} />}
                            </button>
                        </div>
                    </div>

                    {error && <span className="ob-error">{error}</span>}

                    <button
                        className="ob-btn-primary"
                        disabled={loading}
                        onClick={finish}
                    >
                        {loading ? <><PlatoLoader size={16} /> Creating…</> : mode === "create" ? "Create Wallet" : "Import Wallet"}
                    </button>
                </div>
            )}
        </div>
    );
}
