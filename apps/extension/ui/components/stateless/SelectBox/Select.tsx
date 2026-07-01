import { ChevronDown, ChevronUp } from 'lucide-react';

type Props = {
    open: boolean;
    selected: string;
    setOpen: (open: any) => void;
    items: string[];
    onChange: (selected: string) => void;
}

export default function Select({ open, selected, setOpen, items, onChange }: Props) {
    return (
        <div className="account-wrapper">
            <div
                className="account-display"
                onClick={() => setOpen((p: boolean) => !p)}
            >
                <div>{selected}</div>
                <div>
                    {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                </div>
            </div>
            {open && (
                <div className="account-dropdown">
                    {items.map((item) => (
                        <div
                            key={item}
                            className={`account-item ${item === selected ? "active" : ""}`}
                            onClick={() => {
                                onChange(item);
                                setOpen(false);
                            }}
                        >
                            {item}
                        </div>
                    ))}
                </div>
            )}
        </div>)
}
