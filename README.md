# Plato Wallet

> Your keys, your crypto. Plato is a clean, secure EVM wallet built as a Chrome MV3 browser extension.

Plato is an **EVM-only** crypto wallet that runs as a browser extension. It manages HD wallets and
imported keys entirely on-device, talks to EVM networks over JSON-RPC, and injects an
[EIP-1193](https://eips.ethereum.org/EIPS/eip-1193) / [EIP-6963](https://eips.ethereum.org/EIPS/eip-6963)
provider so DApps can connect, sign, transact, and deploy contracts.

## Features

- HD wallets (BIP-39 / BIP-44) with multiple wallet groups, accounts, and private-key imports
- Secrets encrypted at rest (AES-GCM + PBKDF2) and held in memory only while unlocked
- Multi-network support — switch, add custom EVM chains, per-network balances & history
- ERC-20 tokens (add by contract address, auto-fetched metadata) and send/receive flows
- Full DApp connectivity: connect, message signing, transactions, contract deployment, watch-asset
- Dual UI — a compact popup and a full-page tab experience sharing the same components

## Tech stack

| Layer | Choice |
|---|---|
| Runtime | Chrome MV3 extension (service worker + content scripts) |
| UI | React 19, Zustand 5, Lucide, antd |
| Crypto / chain | ethers v6 |
| Language | TypeScript (strict) |
| Build | Vite 8 (dual config: UI + content scripts) |

## Build

```bash
npm install
npm run build      # → dist/  (UI + content scripts)
```

Then load it in Chrome:

1. Open `chrome://extensions` and enable **Developer mode**
2. **Load unpacked** → select the `dist/` folder
3. After code changes: `npm run build`, then click **Reload** on the extension card

Other commands:

```bash
npm run dev                        # Vite preview of the UI (not the full extension)
npm run typecheck                  # type-check (tsc --noEmit)
npm test                           # run the unit test suite
node scripts/test-rpc.js           # check every configured network's RPC endpoint
```

To exercise the DApp provider end-to-end (connect, sign, send, deploy a contract), open
[`scripts/test-dapp.html`](scripts/test-dapp.html) in a browser with the extension installed.

## Documentation

- **[Development guide](docs/development.md)** — architecture, project layout, message flow, code & UI conventions.
- **[DApp integration guide](docs/wallet_doc.md)** — the official reference for connecting a DApp: every supported RPC method with real payloads, contract deployment, and the method support matrix.
- **[Contributing](docs/Contributions.md)** — setup, code conventions, security notes, and the pull-request workflow.
