
# Groundwave
A location-based audio layer for the real world drop voice notes, local tips, and stories that unlock when people arrive.
> Proof-of-presence audio on Solana. Voice drops that can only be heard
> where they were recorded, paid for in micropayments, owned by the creator.

[Demo video (2:30)](<link>) · [Live demo](<vercel link>) · [Download APK](<release link>) · [Program on Explorer](<link>)

## Submission summary

| Requirement | Where to find it |
|---|---|
| Project name and description | This section |
| Unique Rust program on Solana | `programs/groundwave/` (Anchor) |
| Deployed on devnet | [`<PROGRAM_ID>`](<explorer link>) |
| Public repo, README, setup | This repo, see [Setup](#setup) |
| Demo video (< 3 min) | [Link](<link>) |
| Live demo link | [Link](<link>) |
| Native Android app from official template | `app/` (scaffolded with `npx solana-mobile@latest create`, template: `<name>`; first commit is the untouched template) |
| Working MWA connect and sign flow | `app/src/<path>`; see [Judge quickstart](#judge-quickstart) |
| Installable APK | [GitHub Release v<x>](<link>), SHA-256: `<hash>` |

## What it does

<3 to 4 sentences: record a voice note, it is encrypted and pinned to IPFS,
registered on-chain with a coarse geohash, and unlockable only when a listener
is physically within ~20 m and pays the unlock fee.>

Why it needs a phone: microphone (record), location + on-device geofencing
(access control), push notifications (discovery).

## Judge quickstart

**3 minutes, from a desk, no travel required.**

1. Install the APK: <link>. Android 8+ (or emulator with the Fake Wallet).
2. Open the app and tap **Connect Wallet** (Mobile Wallet Adapter).
   Need devnet SOL? <faucet instructions>
3. Tap **Record**, say something (max 30 s), tap **Drop**, and approve the transaction.
   Your drop appears on [Explorer](<link>).
4. Open **Settings → Demo Mode** (simulates being at a drop; real GPS gating is on by default).
5. Open any pre-seeded drop (list below), tap **Unlock**, approve the payment,
   and the audio decrypts and plays on-device.
6. Check the on-chain result: the unlock receipt PDA and the payment split
   (<explorer links to an example transaction>).

Pre-seeded devnet drops: `<PDA 1>`, `<PDA 2>`, `<PDA 3>`
Backend health check: `<worker URL>/health`

## Deployed addresses (devnet)

| Item | Address |
|---|---|
| Program | [`<ID>`](<link>) |
| Example Drop PDA | [`<addr>`](<link>) |
| Example Unlock receipt PDA | [`<addr>`](<link>) |
| Example unlock transaction | [`<sig>`](<link>) |
| <Badge mint, if built> | [`<addr>`](<link>) |

Verify yourself: `solana program show <ID> --url devnet`

## Architecture

![system design](groundwave_system_design.png)

1. **Drop:** the app encrypts audio on-device (XSalsa20-Poly1305 via `tweetnacl`)
   and uploads the ciphertext through the backend to IPFS.
2. **Register:** `create_drop` stores the CID, geohash (precision 7), location
   commitment, price, and creator in a Drop PDA.
3. **Unlock:** `unlock` transfers the fee (<95/5> split), writes an Unlock
   receipt PDA, and <mints badge>.
4. **Key release:** the backend verifies the receipt PDA on-chain, a wallet
   signature, and the location claim, then returns the decryption key.
5. **Play:** the app decrypts locally. Plaintext never touches a server.

## Solana integration (every item links to code)

| Component | Used for | Code |
|---|---|---|
| Anchor program | Drops, unlock, payment split, receipts | `programs/groundwave/src/lib.rs` |
| Mobile Wallet Adapter | Connect and sign | `app/src/<file>` |
| `@solana/web3.js` | Transactions, PDA derivation | `app/src/<file>` |
| <Token-2022> | <Non-transferable badge> | `programs/.../<file>` |
| <Helius RPC> | <Reads and webhooks> | `app/src/<file>` |
| <SGT check> | <Free first unlock for Seeker owners> | `<file>` |

## Tests

```bash
anchor test
```
<CI badge>. Covers: <create_drop, unlock happy path, double-unlock, wrong payer>.

## Trust model and known limitations

- **Key-release service is a trusted component.** Roadmap: Lit Protocol or TEE.
- **GPS can be spoofed.** Mitigations today: <mock-location detection>.
  Roadmap: Play Integrity, Wi-Fi/BLE corroboration.
- **Demo Mode bypasses the location check** and exists only for judging.
- Devnet only. Tested on: <Seeker / Pixel X / emulator with Fake Wallet>.
- <Anything not built is stated here, not claimed above.>

## Setup

**Prerequisites:** Node <v>, Rust <v>, Solana CLI <v>, Anchor <v>, Android Studio / JDK <v>.

```bash
git clone <repo> && cd groundwave

# Program
cd programs/groundwave && anchor build && anchor test
anchor deploy --provider.cluster devnet

# Backend
cd worker && cp .env.example .env   # PINATA_JWT, RPC_URL, ...
npm i && npm run dev

# App
cd app && cp .env.example .env
npm i && npx expo run:android
```

Env vars: see `.env.example` in each folder.

## Roadmap

<3 to 4 bullets, clearly labeled as not built.>

## License

MIT license can be found in the LICENSE file