import { Plugin } from "./core";

export const createSingleton = (plugin: Plugin) => {
    let initialized = false;

    return {
        ...plugin,
        init() {
            if (initialized) return;
            initialized = true;
            plugin.init();
        }
    };
};