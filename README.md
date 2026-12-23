# Proof of Climb

An on-chain build-in-public journal for the **Build Station Winter Challenge** on Solana.

- **Live demo:** https://sogga714.github.io/proof-of-climb/
- **Demo video (75s, captioned):** https://github.com/sogga714/proof-of-climb/releases/download/demo-v1/proof-of-climb-demo.mp4
- **Under the hood:** https://sogga714.github.io/proof-of-climb/under-the-hood.html
- **Demo wallet's real devnet trail:** https://sogga714.github.io/proof-of-climb/?wallet=6r7xcLoLXLSjxUAhhU8sNkM8b2Jynn9ZDfggR9hWhk2a
- **Pitch deck:** `public/proof-of-climb-deck.pdf`

Every update you log is signed with your wallet and written to Solana devnet as a Memo program instruction. No backend, no database, no account — the chain is the database, and the trail lives at a shareable URL.

## What it does

- **Connect Phantom** (devnet) or paste a wallet URL `?wallet=<address>` to view someone's trail read-only.
- **Claim devnet SOL** in one click (`requestAirdrop` 0.5 SOL) so no real money is needed.
- **Log a climb**: type a 280-character update, pick a milestone tag (Setup, Wallet, Transaction, First program, Demo, Other), and sign one transaction.
- **On-chain trail**: the app reads the wallet's transaction history, parses `spl-memo` instructions, and renders only this app's entries as a timeline with a streak counter.
- **Climb goal**: set a target number of updates and an optional label. The goal is signed and stored as an on-chain memo (`POCG1|target|unix-ms|label`), and the dashboard tracks progress since the goal was set. One transaction, no backend.
- **Share link / X share** so the trail can be posted for the challenge.
- **Demo preview** shows sample entries before you connect.

## How it works

- Climb memo: `POC1|<tag>|<unix-ms>|<text>`
- Goal memo: `POCG1|<target>|<unix-ms>|<label>`
- Memo program: `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`
- Client: React + TypeScript + Vite + `@solana/web3.js`
- Reads through the public devnet RPC (`https://api.devnet.solana.com`), so there is no server component at all.

## Run locally

```bash
npm install
npm run dev
```

Then open the printed local URL in a browser with Phantom installed and set to **Devnet**.

```bash
npm run build   # type-check + production build into dist/
```

## Demo script (2 minutes)

1. Open the app and show the sample trail.
2. Connect Phantom (devnet) or install/switch to devnet if prompted.
3. Click **Get 0.5 devnet SOL** and show the balance update.
4. Log an update — sign in Phantom — and show it appear in the trail with a link to Solana Explorer.
5. Open the share link in a new tab to show the read-only public trail.
