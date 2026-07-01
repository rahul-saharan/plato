import { createSingleton } from "../plugin-system/singleton";
import { storage } from "../../lib/storage";
import browser from "webextension-polyfill";
import type { Plugin } from "../plugin-system/core";

type PendingCtx = { port: browser.Runtime.Port; id: number; method: string };
type QueuedReq  = { id: string; origin: string; method: string; params: unknown[]; tabId?: number };

const POPUP_WIDTH  = 400;
const POPUP_HEIGHT = 600;

const pending  = new Map<string, PendingCtx>();
let popupPort:            browser.Runtime.Port | null = null;
let notificationWindowId: number | null               = null;
let creatingWindow        = false;
let pendingQueue: QueuedReq[] = [];

function sendToContent(ctx: PendingCtx, result?: unknown, error?: { code: number; message: string }) {
    try { ctx.port.postMessage({ id: ctx.id, result, error }); } catch { /* port closed */ }
}

function closeNotificationWindow() {
    if (notificationWindowId === null) return;
    const id = notificationWindowId;
    notificationWindowId = null;
    browser.windows.remove(id).catch(() => {});
}

function queueForApproval(
    id: number, method: string, params: unknown[], origin: string,
    sender: browser.Runtime.MessageSender | undefined, port: browser.Runtime.Port,
) {
    const reqId   = `plato-${Date.now()}-${id}`;
    const tabId   = sender?.tab?.id;
    const dappReq = { id: reqId, origin, method, params, tabId };

    pending.set(reqId, { port, id, method });

    if (popupPort) {
        popupPort.postMessage({ type: "DAPP_REQUEST", payload: dappReq });
        return;
    }

    pendingQueue.push(dappReq);
    void browser.storage.local.set({ pendingDApp: pendingQueue });

    if (notificationWindowId !== null) {
        browser.windows.update(notificationWindowId, { focused: true }).catch(() => {
            notificationWindowId = null;
            void openNotificationWindow(sender);
        });
        return;
    }
    void openNotificationWindow(sender);
}

async function openNotificationWindow(sender?: browser.Runtime.MessageSender) {
    if (creatingWindow || notificationWindowId !== null) return;
    creatingWindow = true;

    let top  = 88;
    let left = 1500;

    try {
        const windowId = sender?.tab?.windowId;
        if (windowId !== undefined) {
            const win = await browser.windows.get(windowId);
            top  = Math.max(0, (win.top  ?? 0) + 88);
            left = Math.max(0, (win.left ?? 0) + (win.width ?? 1920) - POPUP_WIDTH);
        }
    } catch { /* use fallback position */ }

    try {
        const created = await browser.windows.create({
            url:     browser.runtime.getURL("apps/extension/index.html"),
            type:    "popup",
            width:   POPUP_WIDTH,
            height:  POPUP_HEIGHT,
            top,
            left,
            focused: true,
        });
        notificationWindowId = created?.id ?? null;
    } catch { /* ignore */ }
    finally { creatingWindow = false; }
}

const walletPlugin: Plugin = {
    id:   "wallet",
    type: "singleton",

    init() {},

    // ── Popup port lifecycle ──────────────────────────────────────────────────
    handleConnect(port) {
        if (port.name !== "popup") return;
        popupPort = port;

        // Flush any requests that queued while the popup was closed
        browser.storage.local.get("pendingDApp").then(r => {
            const list = Array.isArray(r.pendingDApp) ? r.pendingDApp : r.pendingDApp ? [r.pendingDApp] : [];
            for (const req of list) popupPort?.postMessage({ type: "DAPP_REQUEST", payload: req });
            pendingQueue = [];
            if (list.length) void browser.storage.local.remove("pendingDApp");
        }).catch(() => {});

        port.onDisconnect.addListener(() => {
            popupPort            = null;
            notificationWindowId = null;
            pendingQueue         = [];
        });
    },

    // ── DAPP_RESOLVE messages from the popup come via port ────────────────────
    handlePortMessage(raw, port) {
        if (port.name !== "popup") {
            return this._handleContentPortMessage(raw, port);
        }

        const msg = raw as { type?: string; payload?: { id: string; result?: unknown; error?: string } };
        if (msg.type === "POPUP_CLOSE")      { closeNotificationWindow(); return true; }
        if (msg.type === "DAPP_PENDING_ACK") return true;
        if (msg.type !== "DAPP_RESOLVE") return;

        const { id, result, error } = msg.payload!;
        const ctx = pending.get(id);

        if (!ctx) {
            if (pending.size === 0) closeNotificationWindow();
            return true;
        }

        pending.delete(id);

        if (error) {
            sendToContent(ctx, undefined, { code: 4001, message: error });
        } else {
            sendToContent(ctx, result);
        }

        // For approved eth_sendTransaction keep the window open so TxBroadcast
        // can be shown. The popup sends POPUP_CLOSE when the user dismisses it.
        if (pending.size === 0 && (ctx.method !== "eth_sendTransaction" || !!error)) {
            closeNotificationWindow();
        }
        return true;
    },

    // ── RPC requests from content script ─────────────────────────────────────
    _handleContentPortMessage(raw: unknown, port: browser.Runtime.Port): true | void {
        const msg = raw as { source?: string; id?: number; method?: string; params?: unknown[] };
        if (msg.source !== "PLATO_CONTENT" || msg.id === undefined) return;

        const { id, method, params } = msg as { id: number; method: string; params: unknown[] };
        const sender = port.sender;
        const origin = (sender as { origin?: string }).origin
            ?? new URL(sender?.url ?? "http://unknown").origin;

        // eth_accounts + eth_requestAccounts: check storage first.
        // Return immediately if already connected; only open popup for
        // eth_requestAccounts when the origin has no prior approval.
        if (method === "eth_accounts" || method === "eth_requestAccounts") {
            Promise.all([storage.getConnectedSites(), storage.getAccounts()]).then(([sites, accs]) => {
                const connected = sites?.[origin] ?? [];
                const accounts  = accs
                    ?.filter(a => connected.includes(a.address))
                    .map(a => a.address) ?? [];

                if (accounts.length > 0 || method === "eth_accounts") {
                    // Already authorized — respond directly, no popup needed
                    sendToContent({ port, id, method }, accounts);
                    return;
                }

                // Not yet connected — need user approval
                queueForApproval(id, method, params, origin, sender, port);
            });
            return true;
        }

        // All other methods → queue for user approval in the popup
        queueForApproval(id, method, params, origin, sender, port);
        return true;
    },
} as Plugin & { _handleContentPortMessage(raw: unknown, port: browser.Runtime.Port): true | void };

export default createSingleton(walletPlugin);
