import express, { Application, Request, Response } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import compression from 'compression'
import { createHash } from 'node:crypto'
import unknownEndpoint from './middlewares/unknownEndpoint'
import errorHandler from './middlewares/errorHandler'
import multer from 'multer'
import bs58 from 'bs58'
import nacl from 'tweetnacl'
import {
  getAddressEncoder,
  getProgramDerivedAddress,
  type Address,
} from '@solana/addresses'

const app: Application = express()
const REQUEST_LIMIT = process.env.REQUEST_LIMIT || '100kb'

// middleware
app.disable('x-powered-by')
app.use(cors())
app.use(helmet())
app.use(compression())
app.use(express.urlencoded({ extended: true, limit: REQUEST_LIMIT }))
app.use(express.json({ limit: REQUEST_LIMIT }))
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } })

const ciphertextKeys = new Map<string, string>()
type DropAccountData = {
  creator: string
  cid: string
  geohash: string
  price: string
}

type RpcAccountInfo = {
  owner: string
  data: [string, string]
}

const registeredDrops = new Map<string, DropAccountData>()
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz'
const addressEncoder = getAddressEncoder()
const programAddress = (process.env.GROUNDWAVE_PROGRAM_ID || 'BneHHhN7nSXgjZytQWLsi1TRY7xMz83FxpkKgoCb1n2d') as Address
const dropDiscriminator = createHash('sha256').update('account:Drop').digest().subarray(0, 8)
const receiptDiscriminator = createHash('sha256').update('account:UnlockReceipt').digest().subarray(0, 8)

async function fetchChainAccount(address: string): Promise<RpcAccountInfo | null> {
  const rpcUrl = process.env.SOLANA_RPC_URL || 'https://api.devnet.solana.com'
  const response = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getAccountInfo',
      params: [address, { encoding: 'base64', commitment: 'confirmed' }],
    }),
  })
  if (!response.ok) throw new Error(`Solana RPC returned HTTP ${response.status}`)
  const payload = (await response.json()) as {
    error?: { message?: string }
    result?: { value: RpcAccountInfo | null }
  }
  if (payload.error) throw new Error(payload.error.message || 'Solana RPC request failed')
  return payload.result?.value ?? null
}

function decodeDropAccount(account: RpcAccountInfo): DropAccountData | null {
  if (account.owner !== programAddress) return null
  const data = Buffer.from(account.data[0], 'base64')
  if (data.length < 8 + 32 + 8 + 4 + 7 + 32 + 8 + 1) return null
  if (!data.subarray(0, 8).equals(dropDiscriminator)) return null

  const creator = bs58.encode(data.subarray(8, 40))
  const cidLength = data.readUInt32LE(48)
  const cidStart = 52
  const geohashStart = cidStart + cidLength
  const priceOffset = geohashStart + 7 + 32
  if (priceOffset + 9 > data.length) return null

  return {
    creator,
    cid: data.toString('utf8', cidStart, geohashStart),
    geohash: data.toString('utf8', geohashStart, geohashStart + 7),
    price: data.readBigUInt64LE(priceOffset).toString(),
  }
}

function geohash(latitude: number, longitude: number, precision = 7): string {
  let even = true
  let bit = 0
  let ch = 0
  let hash = ''
  let latMin = -90
  let latMax = 90
  let lonMin = -180
  let lonMax = 180

  while (hash.length < precision) {
    if (even) {
      const mid = (lonMin + lonMax) / 2
      if (longitude >= mid) {
        ch |= 1 << (4 - bit)
        lonMin = mid
      } else {
        lonMax = mid
      }
    } else {
      const mid = (latMin + latMax) / 2
      if (latitude >= mid) {
        ch |= 1 << (4 - bit)
        latMin = mid
      } else {
        latMax = mid
      }
    }

    even = !even
    if (bit < 4) {
      bit++
    } else {
      hash += BASE32[ch]
      bit = 0
      ch = 0
    }
  }
  return hash
}

// health check
app.get('/', (req: Request, res: Response) => {
  res.status(200).json({
    'health-check': 'OK: top level api working',
  })
})

app.post('/upload', upload.single('audio'), async (req: Request, res: Response, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Encrypted audio file is required' })
    }

    const key = req.body.key
    if (typeof key !== 'string' || key.length === 0) {
      return res.status(400).json({ error: 'Ciphertext key is required' })
    }

    const pinataJwt = process.env.PINATA_JWT
    if (!pinataJwt) {
      return res.status(503).json({ error: 'PINATA_JWT is not configured' })
    }

    const form = new FormData()
    form.append(
      'file',
      new Blob([new Uint8Array(req.file.buffer)], { type: req.file.mimetype || 'application/octet-stream' }),
      'groundwave-drop.bin',
    )
    form.append('pinataOptions', JSON.stringify({ cidVersion: 1 }))

    const pinataResponse = await fetch('https://api.pinata.cloud/pinning/pinFileToIPFS', {
      method: 'POST',
      headers: { Authorization: `Bearer ${pinataJwt}` },
      body: form,
    })

    if (!pinataResponse.ok) {
      const detail = await pinataResponse.text()
      return res.status(502).json({ error: 'IPFS upload failed', detail })
    }

    const payload = (await pinataResponse.json()) as { IpfsHash: string }
    ciphertextKeys.set(payload.IpfsHash, key)

    return res.status(201).json({
      cid: payload.IpfsHash,
      size: req.file.size,
    })
  } catch (error) {
    next(error)
  }
})

app.post('/unlock', async (req: Request, res: Response) => {
  const { cid, walletAddress, dropAddress, message, signature, demoMode, locationClaim } = req.body

  if (
    typeof cid !== 'string' ||
    typeof walletAddress !== 'string' ||
    typeof dropAddress !== 'string' ||
    typeof message !== 'string' ||
    typeof signature !== 'string' ||
    typeof locationClaim !== 'string' ||
    typeof demoMode !== 'boolean'
  ) {
    return res.status(400).json({ error: 'Missing unlock fields' })
  }

  let publicKey: Uint8Array
  try {
    publicKey = bs58.decode(walletAddress)
    if (publicKey.length !== 32) throw new Error('Invalid public key length')
  } catch {
    return res.status(400).json({ error: 'Invalid wallet address' })
  }

  let signatureBytes: Uint8Array
  try {
    signatureBytes = Uint8Array.from(Buffer.from(signature, 'base64url'))
    if (signatureBytes.length !== nacl.sign.signatureLength) throw new Error('Invalid signature length')
  } catch {
    return res.status(400).json({ error: 'Invalid signature' })
  }

  const expectedMessage = `groundwave-unlock:${dropAddress}:${walletAddress}:${locationClaim}`
  if (message !== expectedMessage) {
    return res.status(400).json({ error: 'Invalid signed unlock message' })
  }
  if (!nacl.sign.detached.verify(new TextEncoder().encode(message), signatureBytes, publicKey)) {
    return res.status(401).json({ error: 'Invalid wallet signature' })
  }

  if (demoMode && process.env.DEMO_MODE !== 'true') {
    return res.status(403).json({ error: 'Demo mode is disabled' })
  }

  const coordinates = locationClaim.split(',').map(Number)
  const [latitude, longitude] = coordinates
  if (
    coordinates.length !== 2 ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({ error: 'Invalid location claim' })
  }

  try {
    const dropAddressBytes = addressEncoder.encode(dropAddress as Address)
    const walletAddressBytes = addressEncoder.encode(walletAddress as Address)
    const dropAccount = await fetchChainAccount(dropAddress)
    if (!dropAccount) return res.status(404).json({ error: 'Drop account not found on-chain' })
    const decodedDrop = decodeDropAccount(dropAccount)
    if (!decodedDrop) return res.status(400).json({ error: 'Invalid Drop account' })
    if (decodedDrop.cid !== cid) return res.status(400).json({ error: 'CID does not match the on-chain Drop' })
    if (geohash(latitude, longitude) !== decodedDrop.geohash) {
      return res.status(403).json({ error: 'You are not in the Drop location cell' })
    }

    const [receiptAddress] = await getProgramDerivedAddress({
      programAddress,
      seeds: [new TextEncoder().encode('unlock'), dropAddressBytes, walletAddressBytes],
    })

    const receiptAccount = await fetchChainAccount(receiptAddress)
    if (!receiptAccount) return res.status(403).json({ error: 'Unlock receipt not found on-chain' })
    if (receiptAccount.owner !== programAddress) {
      return res.status(403).json({ error: 'Unlock receipt has an invalid owner' })
    }
    const receiptData = Buffer.from(receiptAccount.data[0], 'base64')
    if (
      receiptData.length < 73 ||
      !receiptData.subarray(0, 8).equals(Buffer.from(receiptDiscriminator)) ||
      !receiptData.subarray(8, 40).equals(Buffer.from(dropAddressBytes)) ||
      !receiptData.subarray(40, 72).equals(Buffer.from(walletAddressBytes))
    ) {
      return res.status(403).json({ error: 'Unlock receipt contents are invalid' })
    }
  } catch (error) {
    return res.status(502).json({
      error: 'Could not verify the on-chain unlock',
      detail: error instanceof Error ? error.message : 'RPC verification failed',
    })
  }

  const key = ciphertextKeys.get(cid)
  if (!key) {
    return res.status(404).json({ error: 'Ciphertext key is not available' })
  }
  return res.status(200).json({ key })
})

app.post('/register', async (req: Request, res: Response) => {
  const { dropAddress } = req.body
  if (typeof dropAddress !== 'string') {
    return res.status(400).json({ error: 'Drop address is required' })
  }

  let addressBytes: Uint8Array
  try {
    addressBytes = bs58.decode(dropAddress)
    if (addressBytes.length !== 32) throw new Error('Invalid address length')
  } catch {
    return res.status(400).json({ error: 'Invalid Drop address' })
  }

  try {
    const account = await fetchChainAccount(dropAddress)
    if (!account) return res.status(404).json({ error: 'Drop account not found on-chain' })
    const dropData = decodeDropAccount(account)
    if (!dropData) return res.status(400).json({ error: 'Address is not a valid Groundwave Drop' })

    registeredDrops.set(dropAddress, dropData)
    return res.status(201).json({ dropAddress, cid: dropData.cid })
  } catch (error) {
    return res.status(502).json({
      error: 'Could not verify Drop account',
      detail: error instanceof Error ? error.message : 'RPC verification failed',
    })
  }
})

app.get('/drops', (_req: Request, res: Response) => {
  return res.status(200).json({
    drops: Array.from(registeredDrops, ([dropAddress, drop]) => ({ dropAddress, ...drop })),
  })
})

// Handle unknown endpoints
app.use(unknownEndpoint)

// Handle errors passed to next() or thrown in handlers
app.use(errorHandler)

export default app
