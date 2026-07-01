import { createSingleton } from "../plugin-system/singleton";
import { storage } from "../../lib/storage";
import type { Plugin } from "../plugin-system/core";

const CHAIN_METHODS = new Set(["eth_chainId", "net_version"]);

async function resolveChain(method: string) {
    const [nets, selectedId] = await Promise.all([
        storage.getNetworks(),
        storage.getSelectedNetwork(),
    ]);
    const network = nets?.find(n => n.id === (selectedId ?? "ethereum")) ?? { chainId: "1" };
    return method === "eth_chainId"
        ? "0x" + parseInt(network.chainId).toString(16)
        : network.chainId;
}

const chainsPlugin: Plugin = {
    id:   "chains",
    type: "singleton",

    init() {},

    // Port message from content bridge (primary path)
    handlePortMessage(raw, port) {
        const msg = raw as { source?: string; id?: number; method?: string };
        if (msg.source !== "PLATO_CONTENT" || msg.id === undefined) return;
        if (!CHAIN_METHODS.has(msg.method ?? "")) return;

        const { id, method } = msg as { id: number; method: string };
        resolveChain(method).then(result => port.postMessage({ id, result }));
        return true;
    },

    // Legacy sendMessage path (kept for compatibility)
    handleMessage(msg, _sender, sendResponse) {
        const m = msg as { source?: string; payload?: { id: string; method: string } };
        if (m.source !== "PLATO_CONTENT" || !m.payload) return;
        if (!CHAIN_METHODS.has(m.payload.method)) return;

        const { id, method } = m.payload;
        resolveChain(method).then(result =>
            sendResponse({ jsonrpc: "2.0", id, result })
        );
        return true;
    },
};

export default createSingleton(chainsPlugin);
