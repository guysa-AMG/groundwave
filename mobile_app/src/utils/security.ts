import sodium from 'react-native-libsodium';

// Random 32-byte content key
async function GenRandomKey(): Promise<Uint8Array<ArrayBufferLike>> {
    await sodium.ready;
    const contentKey = sodium.randombytes_buf(32);
    return contentKey;    
}


async function encryptChunk(plain: Uint8Array, key: Uint8Array, index: number) {
  await sodium.ready;
  const nonce = sodium.randombytes_buf(
    sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES // 24
  );
  // Bind chunk position so chunks can't be reordered or swapped
  const ad = new Uint8Array(new Uint32Array([index]).buffer);

  const cipher = sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(
    plain, ad, null, nonce, key
  );
  // Store nonce alongside the ciphertext
  const out = new Uint8Array(nonce.length + cipher.length);
  out.set(nonce, 0);
  out.set(cipher, nonce.length);
  return out;
}

async function decryptChunk(blob: Uint8Array, key: Uint8Array, index: number) {
  await sodium.ready;
  const n = sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
  const nonce = blob.slice(0, n);
  const cipher = blob.slice(n);
  const ad = new Uint8Array(new Uint32Array([index]).buffer);

  return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(
    null, cipher, ad, nonce, key
  );
}

async function commitLocation(latitude: number, longitude: number): Promise<Uint8Array> {
  await sodium.ready
  const claim = new TextEncoder().encode(`${latitude.toFixed(5)},${longitude.toFixed(5)}`)
  return sodium.crypto_generichash(32, claim, null)
}

export { decryptChunk, encryptChunk, GenRandomKey, commitLocation }
