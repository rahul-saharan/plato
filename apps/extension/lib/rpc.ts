import { DEFAULT_RPC_TIMEOUT } from "./config";

let _rpcTimeout = DEFAULT_RPC_TIMEOUT;
let _debugLogs  = false;

export function setRpcTimeout(ms: number) { _rpcTimeout = ms; }
export function setDebugLogs(on: boolean) { _debugLogs  = on; }

export function debugLog(...args: unknown[]) {
    if (_debugLogs) console.log("[Plato]", ...args);
}

export async function rpcCall<T = unknown>(url: string, method: string, params: unknown[] = []): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), _rpcTimeout);

    debugLog(`rpc → ${method}`, params);

    try {
        const res = await fetch(url, {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
            signal:  controller.signal,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.error) throw new Error(json.error.message ?? "RPC error");
        debugLog(`rpc ← ${method}`, json.result);
        return json.result as T;
    } catch (err) {
        if ((err as Error).name === "AbortError") throw new Error(`RPC timeout (${_rpcTimeout}ms): ${method}`);
        throw err;
    } finally {
        clearTimeout(timer);
    }
}

export const eth = {
    getBalance:  (url: string, addr: string) =>
        rpcCall<string>(url, "eth_getBalance", [addr, "latest"]),

    getNonce:    (url: string, addr: string) =>
        rpcCall<string>(url, "eth_getTransactionCount", [addr, "latest"]),

    getGasPrice: (url: string) =>
        rpcCall<string>(url, "eth_gasPrice"),

    estimateGas: (url: string, tx: object) =>
        rpcCall<string>(url, "eth_estimateGas", [tx]),

    sendRaw:     (url: string, hex: string) =>
        rpcCall<string>(url, "eth_sendRawTransaction", [hex]),

    call:        (url: string, tx: object) =>
        rpcCall<string>(url, "eth_call", [tx, "latest"]),

    chainId:     (url: string) =>
        rpcCall<string>(url, "eth_chainId"),

    getReceipt:  (url: string, hash: string) =>
        rpcCall<{ status: string; gasUsed: string; effectiveGasPrice?: string; gasPrice?: string } | null>(url, "eth_getTransactionReceipt", [hash]),
};
