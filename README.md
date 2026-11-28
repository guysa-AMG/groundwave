# Groundwave

Groundwave is a location-based audio drop MVP for Android and Solana. A creator records
audio, encrypts it on-device, uploads the ciphertext to IPFS, and registers a Drop PDA
on devnet. A listener signs an unlock request, pays the creator, creates an Unlock
receipt PDA, and receives the ciphertext key from the backend before local decryption.

The system design is shown in `groundwave_system_design.png`.

## Repository layout

- `mobile_app/` - Expo/React Native Android app
- `backend/` - Express key-release and IPFS upload API
- `mobile_app/anchor/` - Anchor Drop and Unlock program

## MVP flow

1. Connect a Mobile Wallet Adapter wallet.
2. Record audio and enter the drop details.
3. Encrypt the audio locally with a random 32-byte libsodium key.
4. Upload encrypted ciphertext to Pinata/IPFS through the backend.
5. Create a Drop PDA containing the CID, geohash, location commitment, price, and creator.
6. Select a drop, sign an unlock message, and submit the on-chain unlock instruction.
7. The backend verifies the wallet signature, geohash cell, and Unlock receipt PDA, then releases the key.
8. The app downloads ciphertext and decrypts it locally.

Demo Mode is enabled by default for judge access and substitutes a fixed sample location.

## Prerequisites

- Node.js 22+
- Rust 1.89+
- Solana CLI 3.1.10
- Anchor CLI 1.1.2
- Android Studio/JDK with an Android 8+ device or emulator

## Setup

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

Set `PINATA_JWT` to a Pinata API JWT. Set `DEMO_MODE=true` for the demo.

### Anchor program

```bash
cd mobile_app/anchor
anchor keys sync
anchor build
```

The synced local program ID is written to `lib.rs` and `Anchor.toml`.
To run the integration tests without Surfpool's interactive deployment selection,
start a local validator with the built program in one terminal:

```bash
cd mobile_app/anchor
solana-test-validator --reset --bind-address 127.0.0.1 --gossip-port 8100 \
  --bpf-program BneHHhN7nSXgjZytQWLsi1TRY7xMz83FxpkKgoCb1n2d \
  target/deploy/hello_world.so
```

In another terminal, create an ephemeral local test wallet and run the test suite:

```bash
solana-keygen new --no-bip39-passphrase --outfile /tmp/groundwave-test-wallet.json
cd mobile_app/anchor
ANCHOR_PROVIDER_URL=http://127.0.0.1:8899 \
ANCHOR_WALLET=/tmp/groundwave-test-wallet.json \
anchor test --validator legacy --skip-local-validator --skip-deploy \
  --provider.cluster localnet --provider.wallet /tmp/groundwave-test-wallet.json
```

### Android app

```bash
cd mobile_app
cp .env.example .env
npm install
npm run android
```

Set `EXPO_PUBLIC_API_URL` to the backend URL reachable from the device or emulator.
An emulator can use `http://10.0.2.2:8000`; a physical device needs the backend LAN URL.
Set the backend's `SOLANA_RPC_URL` to the same cluster selected by the app.

## Commands

```bash
cd backend && npm run build && npm test
cd mobile_app && npx tsc --noEmit
cd mobile_app && npm run android:build
cd mobile_app/anchor && anchor build
```

## Trust model and current limitations

- The backend is trusted to hold and release the demo decryption key.
- Keys are held in memory by the backend process and are lost on restart.
- Location is checked against the Drop's precision-7 geohash cell (roughly a 150 m cell,
  depending on latitude); this is coarser than a 20 m radius.
- The signed location claim comes from the device and can be spoofed. It is not a
  cryptographic proof of physical presence. Mock-location mitigation and Play Integrity
  are not implemented.
- The unlock fee currently goes entirely to the Drop creator; protocol treasury fees are
  disabled until a treasury can be securely configured.
- The unlock flow is devnet-only and does not use a badge or token.
- IPFS ciphertext remains encrypted; plaintext is only created on-device.
