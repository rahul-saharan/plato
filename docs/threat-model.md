# Plato Wallet — Threat Model

A working document describing what Plato protects, who it protects against, and where the residual
risk lies. It is meant to focus review and is updated as the design changes.

## Assets (what we protect)

| Asset | Sensitivity |
|---|---|
| Seed phrases / mnemonics | Critical — full account recovery |
| Private keys (HD-derived and imported) | Critical — can move funds |
| Unlock password | High — derives the vault encryption key |
| Connected-site list, addresses, tx history | Low/medium — privacy |

## Trust boundaries

- **User device / browser** — trusted. If the OS or browser is compromised, Plato cannot defend the keys.
- **Extension popup/tab (privileged)** — runs the wallet UI and all signing. Holds decrypted secrets in memory only while unlocked.
- **Background service worker** — message router and DApp relay. Does **not** hold decrypted secrets.
- **Content scripts (`inpage` MAIN world, `bridge` ISOLATED world)** — run in the context of arbitrary web pages. **Untrusted input** crosses this boundary.
- **DApp / web page** — untrusted. Can send any request and lie about its identity within what the browser reports.
- **RPC endpoints** — semi-trusted. Can see request metadata and IP; can return malicious/incorrect data.

## Key handling

- Mnemonics are encrypted at rest with AES-GCM-256, key derived via PBKDF2 (210k iterations, SHA-256), random per-vault salt and IV. See [`lib/crypto.ts`](../apps/extension/lib/crypto.ts).
- The password is never persisted to disk; held in memory only while unlocked, plus an optional session copy in `browser.storage.session` (cleared when the browser closes) for the auto-unlock window.
- Decrypted mnemonics/keys live in module-level memory in the popup and are cleared on lock.
- Crypto primitives are the browser's Web Crypto and `ethers` v6 — no hand-rolled cryptography.

## Attackers and mitigations

| Attacker / scenario | Mitigation | Residual risk |
|---|---|---|
| Malicious DApp requesting signatures/transactions | Every signing/transaction/connection requires explicit in-UI approval; origin is shown | User can still approve a malicious request (phishing) |
| `eth_sign` blind-hash phishing | Dedicated red danger banner; raw hash shown, not a friendly message | Method still available; user can override the warning |
| Origin spoofing from content script | Origin derived from `sender` on the background port, not from page-supplied data | Relies on browser reporting the correct sender origin |
| Secrets exfiltration via logs | Secrets never logged; debug logging is gated and avoids key material | A future logging change could regress this — covered by review rules |
| Keys at rest on a stolen device | Vault encrypted; password required to decrypt | Weak user password weakens PBKDF2 protection |
| Malicious/compromised RPC | Reads are not proxied through the wallet; tx are user-confirmed | RPC can show wrong balances or censor; user could be misled |
| Supply-chain (dependency) compromise | `npm audit` in CI (fail on high+), Dependabot, minimal dependency set | A compromised transitive dep is still a real risk |
| Secret accidentally committed | gitleaks + GitHub secret scanning in CI | — |
| Clipboard capture of copied seed/key | User-initiated only | Copied secret sits in the OS clipboard until overwritten |

## Out of scope

- Compromised operating system, browser, or browser extensions with broader permissions.
- Social engineering that convinces the user to reveal their seed phrase.
- Physical access to an unlocked device.
- Bugs in third-party DApps or RPC providers.

## Known limitations

Plato is built with care on audited building blocks (Web Crypto, `ethers`) and runs CodeQL, secret
scanning, dependency audits, and unit tests in CI. A few things are still in progress — we list them
so you can make an informed choice:

- **Not yet independently audited.** Automated checks and self-review are not a substitute for a
  professional audit. Treat Plato as beta: prefer testnets or small amounts until the audit is done.
- **`eth_sign`** (a known phishing vector) is shown with a strong warning but not blocked by default;
  an opt-in toggle (off by default) is planned.
- **Copied secrets** stay on the OS clipboard until overwritten; auto-clear is planned.
- **At-rest security depends on your password** (PBKDF2, 210k iterations) — use a strong, unique one.
- **Tests** cover the crypto/signing primitives; full DApp-approval-flow coverage is in progress.

We will update this list as each item is closed.

## Reporting

Security issues: see [`SECURITY.md`](../SECURITY.md). Do not file public issues for vulnerabilities.
