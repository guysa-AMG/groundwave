import { File } from 'expo-file-system'
//final deployed address
const ServerUrl = "https://groundwave-liart.vercel.app"
//local run url
//const ServerUrl = process.env.EXPO_PUBLIC_API_URL || 'http://10.0.2.2:8000'

async function persistFile(_blob: Uint8Array, _name: string) {}

async function readData(uri:string) {
   let audioFile = new File(uri);
   return await audioFile.arrayBuffer()
}
let sendData = async (ciphertext: Uint8Array, keyBase64: string, meta: string) => {
  const formData = new FormData()
  const ciphertextBuffer = new ArrayBuffer(ciphertext.byteLength)
  new Uint8Array(ciphertextBuffer).set(ciphertext)
  formData.append(
    'audio',
    new Blob([ciphertextBuffer], { type: 'application/octet-stream' }),
    'groundwave-drop.bin',
  )
  formData.append('key', keyBase64)
  formData.append('meta', meta)

  const response = await fetch(`${ServerUrl}/upload`, {
    method: 'POST',
    body: formData,
  })
  if (!response.ok) {
    throw new Error(`Upload failed: ${await response.text()}`)
  }
  return (await response.json()) as { cid: string; size: number }
}

async function registerDrop(dropAddress: string) {
  const response = await fetch(`${ServerUrl}/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dropAddress }),
  })
  if (!response.ok) throw new Error(`Registration failed: ${await response.text()}`)
  return response.json()
}

export { persistFile, readData, sendData, registerDrop, ServerUrl }
