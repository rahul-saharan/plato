import { useState } from "react";
import "./backupbanner.css";
import { AlertTriangle, Copy, Check } from "lucide-react";
import { useWallet } from "../../../../store";
import { BACKUP_CONFIRM_WORD } from "../../../../lib/config";

export default function BackupBanner() {
    const mnemonicBackedUp      = useWallet(s => s.mnemonicBackedUp);
    const confirmMnemonicBackup = useWallet(s => s.confirmMnemonicBackup);
    const exportMnemonic        = useWallet(s => s.exportMnemonic);
    const activeWalletId        = useWallet(s => s.activeWalletId);

    const [open,     setOpen]     = useState(false);
    const [password, setPassword] = useState("");
    const [phrase,   setPhrase]   = useState("");
    const [error,    setError]    = useState("");
    const [copied,   setCopied]   = useState(false);
    const [word,     setWord]     = useState("");
    const [busy,     setBusy]     = useState(false);

    if (mnemonicBackedUp) return null;

    function close() {
        setOpen(false);
        setPassword(""); setPhrase(""); setError(""); setWord(""); setCopied(false);
    }

    async function reveal() {
        setError(""); setBusy(true);
        try {
            setPhrase(await exportMnemonic(activeWalletId, password));
        } catch (e) {
            setError(String(e instanceof Error ? e.message : e));
        } finally {
            setBusy(false);
        }
    }

    function copyPhrase() {
        navigator.clipboard.writeText(phrase).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    return (
        <div className="bk-banner">
            <div className="bk-row">
                <AlertTriangle size={15} />
                <span className="bk-msg">You haven't backed up your recovery phrase.</span>
                {!open && <button className="bk-action" onClick={() => setOpen(true)}>Back up now</button>}
            </div>

            {open && !phrase && (
                <div className="bk-confirm">
                    <p className="bk-hint">Enter your password to reveal your recovery phrase so you can save it.</p>
                    <input
                        className="bk-input"
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={e => { setPassword(e.target.value); setError(""); }}
                        autoComplete="current-password"
                    />
                    {error && <span className="bk-error">{error}</span>}
                    <div className="bk-buttons">
                        <button className="bk-cancel" onClick={close}>Later</button>
                        <button className="bk-confirm-btn" disabled={!password || busy} onClick={reveal}>
                            {busy ? "Revealing…" : "Reveal phrase"}
                        </button>
                    </div>
                </div>
            )}

            {open && phrase && (
                <div className="bk-confirm">
                    <p className="bk-hint">Write these 12 words down in order and store them somewhere safe. Never share them.</p>
                    <div className="bk-words">
                        {phrase.split(" ").map((w, i) => (
                            <div key={i} className="bk-word"><span className="bk-word-num">{i + 1}</span>{w}</div>
                        ))}
                    </div>
                    <button className="bk-copy" onClick={copyPhrase}>
                        {copied ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy to clipboard</>}
                    </button>
                    <p className="bk-hint">Type <strong>{BACKUP_CONFIRM_WORD}</strong> to confirm you have saved it.</p>
                    <input
                        className="bk-input"
                        placeholder={BACKUP_CONFIRM_WORD}
                        value={word}
                        onChange={e => setWord(e.target.value)}
                        spellCheck={false}
                        autoComplete="off"
                    />
                    <div className="bk-buttons">
                        <button className="bk-cancel" onClick={close}>Later</button>
                        <button
                            className="bk-confirm-btn"
                            disabled={word.trim() !== BACKUP_CONFIRM_WORD}
                            onClick={() => { void confirmMnemonicBackup(); }}
                        >
                            Confirm
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
