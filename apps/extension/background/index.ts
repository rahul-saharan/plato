import { registerPlugin, initDispatcher } from "./plugin-system/core";
import chainsPlugin from "./plugins/chains";
import walletPlugin from "./plugins/wallet";

registerPlugin(chainsPlugin);
registerPlugin(walletPlugin);
initDispatcher();
