# Privacy Policy

_Last updated: 2026-07-01_

Plato Wallet ("Plato", "we") is a self-custodial browser-extension wallet. This policy explains what
data Plato handles and where it goes. The short version: **Plato has no backend, no analytics, and no
account system. Your keys and data stay on your device.**

## What we collect

**Nothing is sent to us.** Plato has no servers and does not operate any data-collection,
analytics, or telemetry service. We do not have accounts, and we cannot see your addresses,
balances, transactions, or activity.

## Data stored on your device

All of the following is stored locally in your browser's extension storage and never leaves your
device except as described under "Third parties" below:

- Your **encrypted** seed phrase / private keys (AES-GCM, encrypted with a key derived from your
  password via PBKDF2). The password is never stored on disk; it is held in memory only while the
  wallet is unlocked.
- Wallet, account, network, and token settings.
- Per-network transaction history.
- The list of websites (origins) you have connected to a wallet.

Clearing the extension's data or removing the extension deletes all of this. **If you lose your seed
phrase, no one — including us — can recover your funds.**

## Third parties

To function as an EVM wallet, Plato sends requests to the **RPC endpoints** configured for each
network (the public defaults, or any custom RPC you add). When it does so, that RPC provider can see
the request and the originating IP address, as is inherent to any blockchain interaction. RPC
providers operate under their own privacy policies, which we do not control.

When you connect to a decentralized application (DApp), that site can see the wallet address(es) you
approve for it. You control which sites are connected and can disconnect them at any time.

## Permissions

The extension requests broad host access so it can inject its provider into web pages you visit
(this is how DApps detect a wallet). Plato does **not** read page content, and it only acts on a page
when you explicitly approve a request in the wallet UI.

## Children

Plato is not directed to children under 13 and does not knowingly collect data from them.

## Changes

We may update this policy; material changes will be noted in the repository. Continued use after an
update constitutes acceptance of the revised policy.

## Contact

For privacy questions, contact `plato.wallet@gmail.com`.
