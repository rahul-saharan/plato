import browser from "webextension-polyfill";

// Long-lived port keeps the service worker alive during user interaction
let bgPort: browser.Runtime.Port | null = null;

// Map: inpage request id → resolve / reject
const _pending = new Map<number, {
    resolve: (v: unknown) => void;
    reject:  (e: Error)   => void;
}>();

function connect() {
    try {
        bgPort = browser.runtime.connect({ name: "content" });
        const port = bgPort;

        port.onMessage.addListener((raw: unknown) => {
            const msg = raw as {
                id?:    number;
                result?: unknown;
                error?:  { code: number; message: string };
                event?:  string;
                data?:   unknown;
            };

            if (msg.event !== undefined) {
                window.postMessage({ target: "PLATO_EVENT", event: msg.event, data: msg.data }, "*");
                return;
            }

            if (msg.id !== undefined) {
                const cb = _pending.get(msg.id);
                if (!cb) return;
                _pending.delete(msg.id);
                if (msg.error) {
                    const err = Object.assign(new Error(msg.error.message ?? "Request failed"), {
                        code: msg.error.code ?? 4001,
                    });
                    cb.reject(err);
                } else {
                    cb.resolve(msg.result);
                }
            }
        });

        port.onDisconnect.addListener(() => {
            bgPort = null;
            for (const [, cb] of _pending) {
                cb.reject(Object.assign(new Error("Extension context invalidated."), { code: -32603 }));
            }
            _pending.clear();
        });
    } catch {
        bgPort = null;
    }
};

connect();

// Provider events sent from the popup via tabs.sendMessage (accountsChanged, chainChanged…)
browser.runtime.onMessage.addListener((raw: unknown) => {
    const m = raw as { source?: string; payload?: { event: string; data: unknown } };
    if (m.source !== "PLATO_EVENT" || !m.payload) return;
    window.postMessage({ target: "PLATO_EVENT", event: m.payload.event, data: m.payload.data }, "*");
});

// Forward inpage requests → background via port
window.addEventListener("message", e => {
    if (e.source !== window || !e.data || e.data.target !== "PLATO_BRIDGE") return;

    const { id, method, params } = e.data as { id: number; method: string; params: unknown[] };

    _pending.set(id, {
        resolve: result =>
            window.postMessage({ target: "PLATO_INPAGE", id, result }, "*"),
        reject: err =>
            window.postMessage({
                target: "PLATO_INPAGE", id,
                error: { code: (err as { code?: number }).code ?? 4001, message: err.message },
            }, "*"),
    });

    if (!bgPort) connect();
    try {
        bgPort!.postMessage({ source: "PLATO_CONTENT", id, method, params });
    } catch {
        const cb = _pending.get(id);
        if (cb) {
            _pending.delete(id);
            cb.reject(Object.assign(new Error("Extension unavailable"), { code: -32603 }));
        }
    }
});
