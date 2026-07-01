type ButtonProps = { label: string; onClick?: () => void };

export const Button = ({ label, onClick }: ButtonProps) => (
    <button className="btn" onClick={onClick}>
        {label}
    </button>
);