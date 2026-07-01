# Security Policy

Plato is a cryptocurrency wallet. A vulnerability here can lead to loss of user funds, so we take
reports seriously and ask that you disclose them responsibly.

## Supported versions

Security fixes are applied to the latest release on the `main` branch. Older versions are not
maintained.

## Reporting a vulnerability

**Do not open a public issue, pull request, or discussion for a security vulnerability.**

Instead, report it privately through either channel:

- GitHub: use **Report a vulnerability** under the repository's **Security** tab (private advisory).
- Email: `plato.wallet@gmail.com`.

Please include:

- A description of the issue and its impact.
- Step-by-step reproduction (a proof of concept if possible).
- Affected version / commit, browser, and network/chain in use.
- Any suggested remediation.

## What to expect

- Acknowledgement of your report within a few business days.
- An assessment and, for confirmed issues, a fix timeline.
- Credit in the release notes once a fix ships, if you would like it.

## Scope

Especially interested in reports affecting:

- Key generation, derivation, encryption, or storage (`lib/crypto.ts`, `lib/storage.ts`).
- The signing and DApp-approval paths (`store/index.ts`, `background/`).
- The content-script bridge and injected provider (`content/`) — origin spoofing, message injection.
- Any path that could exfiltrate a mnemonic or private key off-device.

## Out of scope

- Vulnerabilities in third-party RPC endpoints or DApps.
- Issues requiring a already-compromised operating system or browser.
- Social-engineering of the end user (e.g. tricking them into revealing their seed phrase).

## Disclaimer

This software has **not** yet undergone an independent third-party security audit. Until it has,
use it on testnets or with funds you can afford to lose.
