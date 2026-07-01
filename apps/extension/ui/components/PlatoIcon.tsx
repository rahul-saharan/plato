import { useId } from "react";
import "./plato-icon.css";

export function PlatoLogo({ size = 80 }: { size?: number }) {
    const id = useId();
    const clip = `plo-${id}`;
    return (
        <svg viewBox="0 0 80 80" width={size} height={size} className="plato-logo">
            <defs>
                <clipPath id={clip}>
                    <circle cx="40" cy="40" r="28" />
                </clipPath>
            </defs>
            <circle cx="40" cy="40" r="28" fill="#1B1D2E" />
            <g clipPath={`url(#${clip})`}>
                <ellipse cx="40" cy="40" rx="28" ry="9"  fill="none" stroke="#38BDF8" strokeWidth="2.5" className="plo-eq"  />
                <ellipse cx="40" cy="40" rx="9"  ry="28" fill="none" stroke="#A78BFA" strokeWidth="2.5" className="plo-mer" />
            </g>
            <circle cx="40" cy="40" r="28" fill="none" stroke="#5865F2" strokeWidth="3" className="plo-border" />
        </svg>
    );
}

export function PlatoLoader({ size = 32 }: { size?: number }) {
    const id = useId();
    const clip = `pl-${id}`;
    return (
        <svg viewBox="0 0 80 80" width={size} height={size} className="plato-loader">
            <defs>
                <clipPath id={clip}>
                    <circle cx="40" cy="40" r="28" />
                </clipPath>
            </defs>
            <circle cx="40" cy="40" r="28" fill="#1B1D2E" />
            <g clipPath={`url(#${clip})`}>
                <ellipse cx="40" cy="40" rx="28" ry="9"  fill="none" stroke="#38BDF8" strokeWidth="2.5" className="pl-eq"  />
                <ellipse cx="40" cy="40" rx="9"  ry="28" fill="none" stroke="#A78BFA" strokeWidth="2.5" className="pl-mer" />
            </g>
            <circle cx="40" cy="40" r="28" fill="none" stroke="#5865F2" strokeWidth="3" />
        </svg>
    );
}
