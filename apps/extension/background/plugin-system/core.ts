import browser from "webextension-polyfill";

export type Plugin = {
    id:   string;
    type: "singleton" | "multi";
    init(): void;
    /** Return true to claim a runtime.sendMessage (keeps channel open). */
    handleMessage?(
        msg:          unknown,
        sender:       browser.Runtime.MessageSender,
        sendResponse: (response: unknown) => void,
    ): true | void;
    /** Return true to claim a message arriving on a named port. */
    handlePortMessage?(msg: unknown, port: browser.Runtime.Port): true | void;
    handleConnect?(port: browser.Runtime.Port): void;
};

const registry = new Map<string, Plugin>();

export function registerPlugin(plugin: Plugin) {
    registry.set(plugin.id, plugin);
    plugin.init();
}

export function getPlugin(id: string) {
    return registry.get(id);
}

export function initDispatcher() {
    // One-shot runtime messages (legacy / chain queries that still use sendMessage)
    browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        for (const plugin of registry.values()) {
            if (!plugin.handleMessage) continue;
            const handled = plugin.handleMessage(msg, sender, sendResponse);
            if (handled) return true as const;
        }
        return undefined as unknown as true;
    });

    // Port connections (popup + content scripts)
    browser.runtime.onConnect.addListener(port => {
        // Let plugins do port-level setup first
        for (const plugin of registry.values()) {
            plugin.handleConnect?.(port);
        }

        // Route every message arriving on this port through the plugin dispatcher
        port.onMessage.addListener((raw: unknown) => {
            for (const plugin of registry.values()) {
                if (!plugin.handlePortMessage) continue;
                const handled = plugin.handlePortMessage(raw, port);
                if (handled) return;
            }
        });
    });
}
