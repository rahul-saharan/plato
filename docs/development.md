# Plato Wallet — Developer Reference

## Stack
- **Runtime**: Chrome MV3 extension (manifest v3)
- **UI**: React 19 + Zustand 5 + ethers v6 + Lucide icons
- **Build**: Vite 8 (dual config — popup/tab + content scripts)
- **Language**: TypeScript strict

---

## Commands

```bash
npm run dev      # Vite dev server (popup UI preview only, not the extension)
npm run build    # Full extension build → dist/
npx tsc --noEmit --skipLibCheck   # Type-check only
```

## Loading the Extension (Chrome)

1. `npm run build`
2. Open `chrome://extensions` → Enable **Developer mode**
3. Click **Load unpacked** → select the `dist/` folder
4. After any code change: `npm run build` → click **Reload** on the extension card

---

## Project Layout

```
apps/extension/
├── background/         # Service worker (MV3)
│   ├── index.ts        # Message router
│   ├── plugin-system/  # Plugin core
│   └── plugins/        # wallet.ts, chains.ts
├── content/
│   ├── inpage.ts       # window.ethereum injected into MAIN world
│   └── bridge.ts       # Relays messages: inpage ↔ background
├── lib/
│   ├── config.ts       # All constants (networks, auto-lock, gas, colors)
│   ├── rpc.ts          # ethers provider helpers
│   └── storage.ts      # browser.storage wrappers (local + session)
├── store/
│   └── index.ts        # Zustand store — single source of truth
├── ui/
│   ├── popup/          # Popup entry (360×600)
│   ├── tab/            # Full-page tab UI (App.tsx + tab.css)
│   │   └── tab.css     # All wb-* classes for the tab UI
│   └── components/
│       └── stateful/   # LockScreen, Onboarding, Header, MainUI/*
├── types.ts            # Shared types (Network, AccountMeta, WalletGroup…)
├── index.html          # Popup entry point
└── tab.html            # Tab entry point
```

---

## Architecture

### Message Flow
```
DApp page
  └─ window.ethereum (inpage.ts, MAIN world)
       └─ window.postMessage
            └─ bridge.ts (ISOLATED world)
                 └─ browser.runtime.sendMessage
                      └─ background/index.ts
                           └─ plugins/wallet.ts → responds
```

### State (store/index.ts)
- Single Zustand store, accessed via `useWallet()` in React or `useWallet.getState()` outside React.
- Sensitive data lives **in-memory only**: `_password`, `_mnemonics: Map<walletId, mnemonic>`, `_wallets: Map<address, ethers.Wallet>`
- Encrypted vaults (`VaultData`) are persisted to `browser.storage.local` via `lib/storage.ts`
- Session password is stored in `browser.storage.session` (cleared when browser closes)

### Two UIs
| | Popup | Tab |
|---|---|---|
| Entry | `index.html` → `ui/popup/App.tsx` | `tab.html` → `ui/tab/App.tsx` |
| CSS prefix | `wallet-*` (global theme) | `wb-*` (tab-only) |
| Size | 360×600 fixed | Full viewport, sidebar layout |

---

## Key Files to Know

| File | Purpose |
|---|---|
| `lib/config.ts` | Default networks, token colors, `AUTO_LOCK_MS`, gas buffer |
| `store/index.ts` | All wallet actions: unlock, send, sign, approve, export… |
| `lib/storage.ts` | Typed wrappers for every stored key |
| `ui/tab/App.tsx` | All tab UI sections (Dashboard, Activity, Tokens, Settings) |
| `ui/tab/tab.css` | Complete `wb-*` stylesheet |
| `background/plugins/wallet.ts` | Handles DApp RPC requests from bridge |

---

## CSS Conventions (Tab UI)

- All tab classes use `wb-` prefix — never overlap with popup classes.
- No gradients. Flat solid colors only.
- Variables live in `ui/styles/theme.css`: `--bg-base`, `--accent`, `--red`, `--green`, `--border`, etc.
- Dropdowns that escape scroll containers use `position: fixed` via the `useFloatingMenu()` hook.

---

## Crypto Notes

- HD wallets: BIP-39 mnemonic → BIP-44 path `m/44'/60'/0'/0/{index}` via ethers `HDNodeWallet`
- Encryption: AES-GCM 256 with PBKDF2 key derivation (see `lib/rpc.ts` encrypt/decrypt helpers)
- Imported accounts (private key) get their own `VaultData` stored in `WalletGroup.importedVaults`
- `exportMnemonic` / `exportPrivateKey` both require password re-entry even when unlocked

---

## Code Rules

**No comments unless the WHY is non-obvious.** Names explain what; comments explain why.

**No premature abstraction.** Three similar blocks are fine. Only extract when a fourth appears and the pattern is stable.

**No defensive code for impossible cases.** Don't validate internal data you just created. Only validate at system boundaries (user input, RPC responses, storage reads).

**No error handling for things that can't fail.** `storage.getWallets()` returning `undefined` is handled once in `init()` — not in every caller.

**Flat async, no nested `.then()`.** Always `await`; only use `.then()` for fire-and-forget like `navigator.clipboard.writeText`.

---

## Structure Rules

**One concern per file.** `store/index.ts` owns all wallet state. `lib/config.ts` owns all constants. `lib/storage.ts` owns all persistence keys. Never scatter these.

**New constants go in `lib/config.ts`.** No magic numbers or hardcoded strings elsewhere — not in components, not in the store.

**New storage keys go in `lib/storage.ts`.** Add a typed getter/setter pair. Never call `browser.storage` directly outside that file.

**New store actions go in `store/index.ts`.** Components never import `browser`, `ethers`, or `storage` directly — they call store actions.

**Popup components are reusable.** `TxConfirm`, `TxSign`, `ConnectRequest`, etc. live in `ui/components/stateful/MainUI/` and are shared by both popup and tab. Don't fork them.

---

## UI Patterns

**Overlays**: render at the bottom of the JSX tree so they sit above everything. Never use `z-index` races — just render last.

**Dropdowns inside scroll containers**: use `useFloatingMenu()` (measures with `getBoundingClientRect`, renders `position: fixed`). Never use `position: absolute` inside `overflow: auto` parents.

**Sub-views**: replace the section content in-place (not a route). Use a `view` state union type — e.g. `type AccView = { type: "list" } | { type: "rename-wallet"; walletId: string; … }`. Each variant maps 1-to-1 with a rendered block. No nested routers.

**Active item protection**: guard destructive actions with `item.id !== activeId` — applies to wallets, networks, accounts.

**Per-item copy state**: use `useState<string | null>` tracking the copied item's ID/address, not a shared boolean. Prevents all copy buttons lighting up at once.

**Settings sections**: each section (`AccountsSection`, `NetworksSection`, etc.) is self-contained — its own state, its own sub-view logic. `SettingsView` only decides which section to render.

**Dark theme only.** No gradients. No light-mode variants. CSS variables from `theme.css` only — no hardcoded hex in JSX `style` props except inside `avatarColor()` / network color logic.
