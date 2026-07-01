import { useEffect } from "react";
import 'antd/dist/reset.css';
import { useWallet } from "../../store";
import UI          from "../components/stateful/MainUI";
import Onboarding  from "../components/stateful/Onboarding";
import LockScreen  from "../components/stateful/LockScreen";
import { PlatoLoader } from "../components/PlatoIcon";

export const isFullTab = new URLSearchParams(window.location.search).get('mode') === 'tab';

export default function App() {
    const status         = useWallet(s => s.status);
    const init           = useWallet(s => s.init);
    const updateActivity = useWallet(s => s.updateActivity);

    useEffect(() => { init(); }, [init]);

    useEffect(() => {
        if (!isFullTab) return;
        document.body.classList.add('full-tab');
        return () => document.body.classList.remove('full-tab');
    }, []);

    // Reset the 20-minute auto-lock timer on any user interaction
    useEffect(() => {
        if (status !== "unlocked") return;
        const handle = () => updateActivity();
        window.addEventListener("mousemove", handle, { passive: true });
        window.addEventListener("keydown",   handle, { passive: true });
        window.addEventListener("click",     handle, { passive: true });
        return () => {
            window.removeEventListener("mousemove", handle);
            window.removeEventListener("keydown",   handle);
            window.removeEventListener("click",     handle);
        };
    }, [status, updateActivity]);

    if (status === "loading")       return <div style={{ width: "100%", height: "100%", background: "var(--bg-base)", display: "flex", alignItems: "center", justifyContent: "center" }}><PlatoLoader size={40} /></div>;
    if (status === "uninitialized") return <Onboarding />;
    if (status === "locked")        return <LockScreen />;
    return <UI />;
}
