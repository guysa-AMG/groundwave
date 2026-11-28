import {
  appendTransactionMessageInstruction,
  assertIsTransactionWithBlockhashLifetime,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  getSignatureFromTransaction,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
} from '@solana/kit'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  fetchDrop,
  fetchUnlockReceipt,
  findDropPda,
  findReceiptPda,
  getCreateDropInstructionAsync,
  getUnlockInstructionAsync,
} from '../src'
import { createFundedSigner } from './create-funded-signer'

const rpcUrl = process.env.ANCHOR_PROVIDER_URL!
const rpc = createSolanaRpc(rpcUrl)
const rpcSubscriptions = createSolanaRpcSubscriptions(rpcUrl.replace('http', 'ws').replace('8899', '8900'))
const sendAndConfirm = sendAndConfirmTransactionFactory({ rpc, rpcSubscriptions })

describe('groundwave', () => {
  let creator: KeyPairSigner
  let listener: KeyPairSigner
  const dropId = 1n

  beforeAll(async () => {
    creator = await createFundedSigner({ rpc, rpcSubscriptions })
    listener = await createFundedSigner({ rpc, rpcSubscriptions })
  })

  it('creates a drop PDA', async () => {
    const instruction = await getCreateDropInstructionAsync({
      creator,
      dropId,
      cid: 'bafy-groundwave-test',
      geohash: new TextEncoder().encode('u4pruyd'),
      locationCommitment: new Uint8Array(32),
      price: 1000000n,
    })

    await sendInstruction({ instruction, payer: creator })
    const [dropAddress] = await findDropPda({ creator: creator.address, dropId })
    const drop = await fetchDrop(rpc, dropAddress)

    expect(drop.data.cid).toBe('bafy-groundwave-test')
    expect(drop.data.creator).toBe(creator.address)
    expect(drop.data.price).toBe(1000000n)
  })

  it('creates an unlock receipt and rejects a duplicate unlock', async () => {
    const [dropAddress] = await findDropPda({ creator: creator.address, dropId })
    const instruction = await getUnlockInstructionAsync({
      payer: listener,
      creator: creator.address,
      drop: dropAddress,
    })

    const balanceBefore = (await rpc.getBalance(creator.address).send()).value
    await sendInstruction({ instruction, payer: listener })
    const balanceAfter = (await rpc.getBalance(creator.address).send()).value
    const [receiptAddress] = await findReceiptPda({ drop: dropAddress, payer: listener.address })
    const receipt = await fetchUnlockReceipt(rpc, receiptAddress)

    expect(receipt.data.drop).toBe(dropAddress)
    expect(receipt.data.payer).toBe(listener.address)
    expect(balanceAfter - balanceBefore).toBe(1000000n)

    await expect(sendInstruction({ instruction, payer: listener })).rejects.toThrow()
  })
})

async function sendInstruction({ instruction, payer }: { instruction: Instruction; payer: KeyPairSigner }) {
  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send()
  const transaction = await pipe(
    createTransactionMessage({ version: 0 }),
    (tx) => setTransactionMessageFeePayerSigner(payer, tx),
    (tx) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, tx),
    (tx) => appendTransactionMessageInstruction(instruction, tx),
    (tx) => signTransactionMessageWithSigners(tx),
  )
  assertIsTransactionWithBlockhashLifetime(transaction)
  await sendAndConfirm(transaction, { commitment: 'confirmed' })
  return getSignatureFromTransaction(transaction)
}
