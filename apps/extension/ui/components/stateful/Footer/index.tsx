import "./footer.css";
import { Wallet, Clock, Settings } from "lucide-react";

const NAV = [
    { id: "home",     Icon: Wallet,   label: "Wallet"   },
    { id: "activity", Icon: Clock,    label: "Activity" },
    { id: "settings", Icon: Settings, label: "Settings" },
];

type Props = {
    active: string;
    onChange: (id: string) => void;
};

export default function Footer({ active, onChange }: Props) {
    return (
        <div className="footer">
            {NAV.map(({ id, Icon, label }) => {
                const isActive = active === id;
                return (
                    <button
                        key={id}
                        className={`footer-tab ${isActive ? "active" : ""}`}
                        onClick={() => onChange(id)}
                    >
                        <div className="tab-icon">
                            <Icon size={20} strokeWidth={isActive ? 2.2 : 1.7} />
                            {isActive && <span className="tab-dot" />}
                        </div>
                        <span className="tab-label">{label}</span>
                    </button>
                );
            })}
        </div>
    );
}
