# Plato Wallet — DApp Integration Guide

The official reference for integrating a DApp with the Plato Wallet browser extension.
Plato is an **EVM-only** wallet that injects an [EIP-1193](https://eips.ethereum.org/EIPS/eip-1193)
provider and announces itself via [EIP-6963](https://eips.ethereum.org/EIPS/eip-6963).

Every example below is a real `provider.request({ method, params })` payload. You can try them
live in [`scripts/test-dapp.html`](../scripts/test-dapp.html).

---

## 1. Detecting the provider

Plato injects the provider into the page's MAIN world as both `window.ethereum` and
`window.plato.ethereum`, and announces it over EIP-6963.

```js
// Option A — standard injected provider
const provider = window.ethereum;

// Option B — Plato namespace (avoids clashing with other wallets)
const provider = window.plato?.ethereum;

// Option C — EIP-6963 multi-wallet discovery (recommended)
window.addEventListener("eip6963:announceProvider", (e) => {
  // e.detail.info  → { uuid, name: "Plato Wallet", icon, rdns: "io.platowallet" }
  // e.detail.provider → the EIP-1193 provider
});
window.dispatchEvent(new Event("eip6963:requestProvider"));
```

Identity flags & convenience getters on the provider:

| Property | Value |
|---|---|
| `provider.isPlato` / `provider._isPlato` | `true` |
| `provider.chainId` | current chain id, hex string (e.g. `"0x1"`) |
| `provider.selectedAddress` | active account or `null` |
| `provider.networkVersion` | current chain id, decimal string |

Legacy helpers `enable()`, `send()`, and `sendAsync()` are supported but `request()` is preferred.

---

## 2. Connecting

### `eth_requestAccounts`
Prompts the user to approve the connection. If the origin is already approved, it resolves
immediately **without** a popup.

```js
await provider.request({ method: "eth_requestAccounts", params: [] });
// → ["0xYourAddress"]
```

### `eth_accounts`
Returns the connected accounts for this origin, or `[]` if not connected. Never shows a popup.

```js
await provider.request({ method: "eth_accounts", params: [] });
// → [] | ["0xYourAddress"]
```

---

## 3. Chain & network

`eth_chainId` and `net_version` are answered directly by the wallet (no popup).

```js
await provider.request({ method: "eth_chainId",  params: [] }); // → "0x1"
await provider.request({ method: "net_version",  params: [] }); // → "1"
```

### `wallet_switchEthereumChain`
Switches the active network. **The chain must already be configured in the wallet** — otherwise
the request is rejected with the message `Chain <hexId> not configured`.

```js
await provider.request({
  method: "wallet_switchEthereumChain",
  params: [{ chainId: "0x89" }],   // Polygon
});
// → null on success
```

### `wallet_addEthereumChain`
Adds a network (auto-assigning a color) and switches to it.

```js
await provider.request({
  method: "wallet_addEthereumChain",
  params: [{
    chainId:            "0xaa36a7",                 // 11155111 — Sepolia
    chainName:          "Sepolia Testnet",
    nativeCurrency:     { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
    rpcUrls:            ["https://ethereum-sepolia-rpc.publicnode.com"],
    blockExplorerUrls:  ["https://sepolia.etherscan.io"],
  }],
});
// → null on success (network added + switched to, chainChanged emitted)
```

### Events

```js
provider.on("chainChanged",    (chainId) => { /* "0x89" — reload recommended */ });
provider.on("accountsChanged", (accounts) => { /* ["0x…"] or [] */ });
provider.on("connect",         (info)   => { /* { chainId } */ });
provider.on("disconnect",      (error)  => { /* { message } */ });
```

---

## 4. Message signing

All signing methods open an approval screen and return a `0x`-prefixed 65-byte signature.

### `personal_sign`
First param is the **hex-encoded** message, second is the signer address.

```js
const msg = "0x" + [...new TextEncoder().encode("Hello from my DApp")]
  .map(b => b.toString(16).padStart(2, "0")).join("");
await provider.request({ method: "personal_sign", params: [msg, account] });
```

### `eth_sign`
Signs a raw 32-byte hash. Params are `[address, hash]`. No Ethereum prefix is added.

```js
await provider.request({
  method: "eth_sign",
  params: [account, "0x" + "a".repeat(64)],
});
```

### `eth_signTypedData_v4`
EIP-712 typed data. Second param is the typed-data object (a JSON string or object).

```js
await provider.request({
  method: "eth_signTypedData_v4",
  params: [account, JSON.stringify({
    domain:      { name: "My DApp", version: "1", chainId: 1 },
    types: {
      EIP712Domain: [
        { name: "name",    type: "string"  },
        { name: "version", type: "string"  },
        { name: "chainId", type: "uint256" },
      ],
      Message: [
        { name: "content",   type: "string"  },
        { name: "sender",    type: "address" },
        { name: "timestamp", type: "uint256" },
      ],
    },
    primaryType: "Message",
    message:     { content: "Signature test", sender: account, timestamp: 1714300000 },
  })],
});
```

---

## 5. Transactions

### `eth_sendTransaction`
Signs **and broadcasts**. Values are hex wei. Gas and nonce are optional — the wallet estimates
gas and fetches the nonce when omitted. Resolves with the transaction hash.

```js
await provider.request({
  method: "eth_sendTransaction",
  params: [{
    from:  account,
    to:    "0xRecipient",
    value: "0x38D7EA4C68000",   // 0.001 ETH (optional, defaults to 0x0)
    data:  "0x",                // optional calldata
    // gas, gasPrice, nonce — optional, wallet fills in
  }],
});
// → "0xTransactionHash"
```

### `eth_signTransaction`
Signs **without** broadcasting and returns the RLP-encoded signed transaction. `gas` is required
here (no auto-estimate for sign-only).

```js
await provider.request({
  method: "eth_signTransaction",
  params: [{ from: account, to: "0xRecipient", value: "0x0", data: "0x", gas: "0x5208" }],
});
// → "0x02f8…" (broadcast later with your own eth_sendRawTransaction)
```

---

## 6. Contract deployment

Deploying a contract is an `eth_sendTransaction` with **no `to` field** and the contract's
**creation bytecode** as `data`. The wallet signs and broadcasts it as a contract-creation
transaction and resolves with the transaction hash.

> **Reading the deployed address:** Plato does **not** proxy raw read RPCs (see §9). To learn the
> deployed contract address, poll `eth_getTransactionReceipt` against your own RPC endpoint and
> read `receipt.contractAddress`.

The reference contract used by the test suite lives in
[`scripts/contracts/SimpleStorage.sol`](../scripts/contracts/SimpleStorage.sol) with its compiled artifact
(ABI + bytecode + selectors) in [`scripts/contracts/SimpleStorage.json`](../scripts/contracts/SimpleStorage.json).

```solidity
// SimpleStorage.sol
contract SimpleStorage {
    uint256 private value;
    event ValueChanged(address indexed setter, uint256 newValue);
    function set(uint256 _value) public { value = _value; emit ValueChanged(msg.sender, _value); }
    function get() public view returns (uint256) { return value; }
}
```

| Function | Selector |
|---|---|
| `set(uint256)` | `0x60fe47b1` |
| `get()` | `0x6d4ce63c` |

### Deploy

```js
import artifact from "./contracts/SimpleStorage.json" assert { type: "json" };

// 1. Send the creation transaction through the wallet (no `to`)
const hash = await provider.request({
  method: "eth_sendTransaction",
  params: [{ from: account, data: artifact.bytecode }],
});

// 2. Wait for the receipt via YOUR RPC (the wallet does not proxy reads)
async function waitForReceipt(rpcUrl, txHash) {
  for (let i = 0; i < 60; i++) {
    const res = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_getTransactionReceipt", params: [txHash] }),
    });
    const { result } = await res.json();
    if (result) return result;       // result.contractAddress, result.status
    await new Promise(r => setTimeout(r, 3000));
  }
  throw new Error("receipt not found");
}

const receipt = await waitForReceipt(MY_RPC_URL, hash);
const contractAddress = receipt.contractAddress;
```

### Interacting with the deployed contract

**Writes** go through the wallet (`eth_sendTransaction`):

```js
function toUint256(n) { return BigInt(n).toString(16).padStart(64, "0"); }

// set(42)
await provider.request({
  method: "eth_sendTransaction",
  params: [{ from: account, to: contractAddress, data: "0x60fe47b1" + toUint256(42) }],
});
```

**Reads** go to your own RPC (`eth_call`), since Plato does not proxy reads:

```js
// get()
const res  = await fetch(MY_RPC_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0", id: 1, method: "eth_call",
    params: [{ to: contractAddress, data: "0x6d4ce63c" }, "latest"],
  }),
});
const value = BigInt((await res.json()).result).toString(); // → "42"
```

---

## 7. Watching tokens

### `wallet_watchAsset` (EIP-747)
Asks the wallet to add an ERC-20 to the user's token list. Plato fetches on-chain metadata for the
address; resolves with `true`.

```js
await provider.request({
  method: "wallet_watchAsset",
  params: [{
    type: "ERC20",
    options: {
      address:  "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",  // USDC
      symbol:   "USDC",
      decimals: 6,
      image:    "",
    },
  }],
});
// → true
```

---

## 8. Method support matrix

| Method | Supported | Popup | Notes |
|---|---|---|---|
| `eth_requestAccounts` | Yes | yes¹ | ¹ no popup if origin already approved |
| `eth_accounts` | Yes | no | |
| `eth_chainId` | Yes | no | answered directly |
| `net_version` | Yes | no | answered directly |
| `wallet_switchEthereumChain` | Yes | yes | chain must be configured |
| `wallet_addEthereumChain` | Yes | yes | adds + switches |
| `wallet_watchAsset` | Yes | yes | ERC-20 |
| `personal_sign` | Yes | yes | |
| `eth_sign` | Yes | yes | raw hash |
| `eth_signTypedData_v4` | Yes | yes | EIP-712 |
| `eth_sendTransaction` | Yes | yes | incl. contract deployment (omit `to`) |
| `eth_signTransaction` | Yes | yes | sign only, `gas` required |
| `eth_getBalance`, `eth_call`, `eth_blockNumber`, `eth_estimateGas`, `eth_getTransactionReceipt`, `eth_getLogs`, … | No | — | **not proxied** — use your own RPC (see §9) |
| `wallet_requestPermissions` / `getPermissions` / `revokePermissions` (EIP-2255) | No | — | not implemented |

Any method not in the supported list is rejected with the message `Unsupported method: <name>`.

---

## 9. Reads are not proxied

Plato is a signing wallet, not an RPC proxy. Read-only JSON-RPC calls
(`eth_call`, `eth_getBalance`, `eth_getTransactionReceipt`, `eth_blockNumber`, `eth_getLogs`, …)
are **not** forwarded to a node and will be rejected as `Unsupported method`.

For reads, query a node directly from your DApp. Determine the active chain via
`eth_chainId`, then `fetch()` your own RPC endpoint for that chain:

```js
const chainId = await provider.request({ method: "eth_chainId", params: [] });
const rpcUrl  = RPC_BY_CHAIN[chainId];  // your own map of chainId → RPC URL
// fetch(rpcUrl, { method: "POST", body: JSON.stringify({ jsonrpc:"2.0", id:1, method, params }) })
```

---

## 10. Errors

Rejected or failed requests reject the promise with an `Error` whose `.code` is `4001`
(user rejected / request failed) and `.message` describing the cause.

```js
try {
  await provider.request({ method: "eth_requestAccounts", params: [] });
} catch (err) {
  if (err.code === 4001) {
    // user rejected, chain not configured, unsupported method, signing failure, etc.
  }
}
```

---

*Generated for Plato Wallet. Try every payload live in [`scripts/test-dapp.html`](../scripts/test-dapp.html).*
