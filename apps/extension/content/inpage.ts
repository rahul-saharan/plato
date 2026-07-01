// Runs in MAIN world — sets up window.ethereum + window.plato EIP-1193 provider
(function () {
    if ((window as unknown as Record<string, unknown>).__platoInjected) return;
    (window as unknown as Record<string, unknown>).__platoInjected = true;

    type Listener = (...args: unknown[]) => void;

    const _listeners = new Map<string, Set<Listener>>();
    let _chainId    = "0x1";
    let _accounts:  string[] = [];

    function emit(event: string, ...args: unknown[]) {
        _listeners.get(event)?.forEach(fn => { try { fn(...args); } catch { /* ignore */ } });
    }

    let _reqId = 0;
    const _pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }>();

    // Responses from bridge script
    window.addEventListener("message", e => {
        if (e.source !== window || !e.data || e.data.target !== "PLATO_INPAGE") return;
        const { id, result, error } = e.data as { id: number; result?: unknown; error?: { code: number; message: string } };
        const cb = _pending.get(id);
        if (!cb) return;
        _pending.delete(id);
        if (error) {
            const err = new Error(error.message ?? "User rejected the request");
            (err as { code?: number }).code = error.code ?? 4001;
            cb.reject(err);
        } else {
            cb.resolve(result);
        }
    });

    // Provider events pushed from bridge
    window.addEventListener("message", e => {
        if (e.source !== window || !e.data || e.data.target !== "PLATO_EVENT") return;
        const { event, data } = e.data as { event: string; data: unknown };
        if (event === "chainChanged")    { _chainId  = data as string; emit("chainChanged", data); }
        if (event === "accountsChanged") { _accounts = data as string[]; emit("accountsChanged", data); }
        if (event === "connect")    emit("connect",    data);
        if (event === "disconnect") emit("disconnect", data);
    });

    const provider = {
        isPlato:         true,
        _isPlato:        true,

        get chainId()       { return _chainId; },
        get selectedAddress() { return _accounts[0] ?? null; },
        get networkVersion() { return parseInt(_chainId, 16).toString(); },

        request({ method, params = [] }: { method: string; params?: unknown[] }): Promise<unknown> {
            return new Promise((resolve, reject) => {
                const id = ++_reqId;
                _pending.set(id, { resolve, reject });
                window.postMessage({ target: "PLATO_BRIDGE", id, method, params }, "*");
            });
        },

        on(event: string, listener: Listener) {
            if (!_listeners.has(event)) _listeners.set(event, new Set());
            _listeners.get(event)!.add(listener);
            return provider;
        },

        once(event: string, listener: Listener) {
            const wrapped = (...args: unknown[]) => { provider.removeListener(event, wrapped); listener(...args); };
            return provider.on(event, wrapped);
        },

        removeListener(event: string, listener: Listener) {
            _listeners.get(event)?.delete(listener);
            return provider;
        },

        // Legacy compatibility
        enable() { return provider.request({ method: "eth_requestAccounts" }); },

        sendAsync(
            payload: { method: string; params?: unknown[]; id?: number },
            cb: (err: Error | null, res: unknown) => void,
        ) {
            provider.request({ method: payload.method, params: payload.params ?? [] })
                .then(result => cb(null, { jsonrpc: "2.0", id: payload.id, result }))
                .catch(err  => cb(err as Error, null));
        },

        send(
            methodOrPayload: string | { method: string; params?: unknown[] },
            paramsOrCb?: unknown,
        ): unknown {
            if (typeof methodOrPayload === "string") {
                return provider.request({ method: methodOrPayload, params: paramsOrCb as unknown[] ?? [] });
            }
            return provider.request(methodOrPayload);
        },
    };

    // Standard EIP-1193 injection points
    (window as unknown as Record<string, unknown>).ethereum = provider;

    // Plato namespace
    (window as unknown as Record<string, unknown>).plato = { ethereum: provider };

    // EIP-6963: announce provider for wallet selector UIs
    const info = { uuid: "plato-wallet-eip6963", name: "Plato Wallet", icon: "", rdns: "io.platowallet" };
    window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
        detail: Object.freeze({ info, provider }),
    }));
    window.addEventListener("eip6963:requestProvider", () => {
        window.dispatchEvent(new CustomEvent("eip6963:announceProvider", {
            detail: Object.freeze({ info, provider }),
        }));
    });
})();
