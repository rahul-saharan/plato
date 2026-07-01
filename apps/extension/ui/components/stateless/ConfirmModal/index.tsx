import "./confirmmodal.css";
import { AlertTriangle } from "lucide-react";

type Props = {
    message: string;
    onConfirm: () => void;
    onCancel: () => void;
};

export default function ConfirmModal({ message, onConfirm, onCancel }: Props) {
    return (
        <div className="confirm-overlay" onClick={onCancel}>
            <div className="confirm-card" onClick={e => e.stopPropagation()}>
                <div className="confirm-icon">
                    <AlertTriangle size={22} />
                </div>
                <p className="confirm-message">{message}</p>
                <div className="confirm-actions">
                    <button className="confirm-cancel" onClick={onCancel}>Cancel</button>
                    <button className="confirm-ok" onClick={onConfirm}>Remove</button>
                </div>
            </div>
        </div>
    );
}
