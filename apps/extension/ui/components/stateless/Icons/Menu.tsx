export default function MenuIcon({ onClick }: { onClick?: () => void }) {
    return (<div className="menu-icon" onClick={onClick}>
        <span />
        <span />
        <span />
    </div>)
}