# Contributing to Plato Wallet

Thanks for your interest in improving Plato. This guide covers how to set up the project, the
conventions we follow, and how to get a change merged. Plato is a crypto wallet, so correctness and
security matter more than speed — please read the security note before sending key-handling changes.

## Getting started

```bash
npm install
npm run build      # builds the extension into dist/
```

Load `dist/` as an unpacked extension (see the [development guide](development.md) for the full
Chrome setup and architecture overview). Useful commands:

```bash
npm run dev                        # Vite preview of the UI (not the full extension)
npm run build                      # full extension build -> dist/
npm run typecheck                  # type-check (tsc --noEmit)
npm test                           # run the unit test suite
node scripts/test-rpc.js           # check every configured network's RPC endpoint
```

To exercise the DApp provider end-to-end, open [`scripts/test-dapp.html`](../scripts/test-dapp.html)
in a browser with the extension installed. The supported RPC methods are documented in the
[integration guide](wallet_doc.md).

## Before you start coding

- Read the [development guide](development.md) — it documents the architecture, the message flow,
  and the file-layout rules. Most review comments are about not following those rules.
- For anything non-trivial, open an issue first so we can agree on the approach.

## Code conventions

These are enforced in review (full detail in the [development guide](development.md)):

- **TypeScript strict.** `npx tsc --noEmit --skipLibCheck` must pass with zero errors.
- **No emoji anywhere** — not in code, comments, docs, or CLI output. Use plain words or ASCII.
- **No gradients.** Flat solid colors only; use the CSS variables from `theme.css`. Dark theme only.
- **No comments unless the why is non-obvious.** Names explain what; comments explain why.
- **No premature abstraction.** Extract only when a stable pattern repeats a fourth time.
- **Validate only at boundaries** (user input, RPC responses, storage reads) — not internal data.
- **One concern per file.** Constants live in `lib/config.ts`, persistence in `lib/storage.ts`,
  state and actions in `store/index.ts`. Components never import `browser`, `ethers`, or `storage`
  directly — they call store actions.
- CSS prefixes are scoped: `wallet-*` for the popup, `wb-*` for the tab UI. Never mix them.

## Security

Plato handles private keys and seed phrases. When contributing:

- **Never commit secrets** — no private keys, mnemonics, API keys, or `.env` files.
- Keep sensitive material in memory only; never log it, never persist it unencrypted, never send it
  off-device.
- Changes to `lib/crypto.ts`, `store/index.ts` (signing/approval paths), or the content-script
  bridge get extra scrutiny. Explain the threat model in your PR description.
- If you discover a vulnerability, do **not** open a public issue — report it privately per
  `SECURITY.md`.

## Pull requests

1. Fork and branch off `main` (e.g. `feat/token-search`, `fix/double-popup`).
2. Keep PRs focused — one logical change per PR.
3. Make sure the build, type-check, and tests all pass:
   ```bash
   npm run build && npm run typecheck && npm test
   ```
4. Write a clear description: what changed, why, and how you verified it. For UI changes include a
   screenshot; for DApp/RPC changes note how you tested it against `scripts/test-dapp.html`.
5. Reference any related issue.

### Commit messages

Use short, descriptive, imperative messages, optionally prefixed by type:

```
Feat: add token search to the assets list
Fix: prevent double approval popup
Docs: document contract deployment flow
```

## Reporting issues

Open an issue with: what you expected, what happened, steps to reproduce, the network/chain in use,
and your browser version. For DApp integration problems, include the failing
`provider.request({ method, params })` payload.
