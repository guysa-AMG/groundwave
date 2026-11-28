# Groundwave Backend

Express/TypeScript API for encrypted audio upload and key release.

## Setup

```bash
cp .env.example .env
npm install
npm run dev
```

Required environment variables:

- `PINATA_JWT` - Pinata JWT for IPFS uploads
- `GROUNDWAVE_PROGRAM_ID` - deployed Groundwave program ID
- `SOLANA_RPC_URL` - devnet RPC URL
- `DEMO_MODE=true` - enables judge Demo Mode

## Endpoints

- `GET /` - health check
- `POST /upload` - uploads encrypted audio and temporarily stores the ciphertext key
- `POST /register` - verifies a Drop PDA on-chain and indexes it for discovery
- `GET /drops` - lists registered demo drops
- `POST /unlock` - verifies the signed location claim, geohash cell, Drop and receipt PDAs before key release

The proximity check is only as trustworthy as the device-provided GPS claim and the
precision-7 geohash; it is a demo access gate, not proof against GPS spoofing.

## Validation

```bash
npm run build
npm test
```
