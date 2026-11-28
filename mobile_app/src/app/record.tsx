import { useEffect, useState } from 'react'
import * as Location from 'expo-location'
import {
  Button,
  Dimensions,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native'
import { AudioModule, RecordingPresets, useAudioRecorder } from 'expo-audio'
import { Mic } from 'lucide-react-native'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import type { Address } from '@solana/kit'
import { from_base64, to_base64 } from 'react-native-libsodium'
import {
  getCreateDropInstructionAsync,
  getUnlockInstructionAsync,
  fetchDrop,
  findDropPda,
} from '../../anchor/src'
import FileDetailsModal, { FileDetails } from '../components/promptBox'
import { commitLocation, decryptChunk, encryptChunk, GenRandomKey } from '../utils/security'
import { encodeGeohash } from '../utils/geohash'
import { readData, registerDrop, sendData, ServerUrl } from '../utils/storage'

const { width } = Dimensions.get('window')
const BUTTON_SIZE = width * 0.4
const DEMO_LOCATION = { latitude: 37.7749, longitude: -122.4194 }

type NearbyDrop = {
  dropAddress: string
  cid: string
  creator: string
  geohash: string
  price: string
}

export default function RecordScreen() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioUri, setAudioUri] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [demoMode, setDemoMode] = useState(true)
  const [status, setStatus] = useState('Connect a wallet to start')
  const [nearbyDrops, setNearbyDrops] = useState<NearbyDrop[]>([])
  const [selectedDrop, setSelectedDrop] = useState<NearbyDrop | null>(null)
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const { account, client, connect, disconnect, getTransactionSigner, sendTransaction, signMessage } =
    useMobileWallet()

  useEffect(() => {
    AudioModule.requestRecordingPermissionsAsync()
    Location.requestForegroundPermissionsAsync()
    refreshDrops()
  }, [])

  useEffect(() => {
    if (account) setStatus('Wallet connected')
  }, [account])

  async function refreshDrops() {
    try {
      const response = await fetch(`${ServerUrl}/drops`)
      if (!response.ok) return
      const payload = (await response.json()) as { drops: NearbyDrop[] }
      setNearbyDrops(payload.drops)
    } catch {
      // Discovery is unavailable until the backend is reachable.
    }
  }

  async function getLocationClaim() {
    if (demoMode) return DEMO_LOCATION
    const permission = await Location.requestForegroundPermissionsAsync()
    if (!permission.granted) throw new Error('Location permission is required')
    const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
    }
  }

  async function toggleRecording() {
    if (!account) {
      await connect()
      return
    }

    if (!isRecording) {
      await audioRecorder.prepareToRecordAsync()
      await audioRecorder.record()
      setIsRecording(true)
      setStatus('Recording...')
      return
    }

    if (audioRecorder.getStatus().isRecording) {
      await audioRecorder.stop()
      setAudioUri(audioRecorder.uri)
      setIsRecording(false)
      setStatus('Recording ready')
      setDetailsOpen(true)
    }
  }

  async function uploadDrop(details: FileDetails) {
    if (!account || !audioUri) return

    try {
      setStatus('Encrypting and uploading...')
      const plain = await readData(audioUri)
      const key = await GenRandomKey()
      const encrypted = await encryptChunk(new Uint8Array(plain), key, 0)
      const keyBase64 = to_base64(key)
      const uploaded = await sendData(encrypted, keyBase64, JSON.stringify(details))

      const location = await getLocationClaim()
      const geohash = encodeGeohash(location.latitude, location.longitude, 7)
      const locationCommitment = await commitLocation(location.latitude, location.longitude)
      const dropId = BigInt(Date.now())
      const creator = getTransactionSigner(account.address, 0n)

      const instruction = await getCreateDropInstructionAsync({
        creator,
        dropId,
        cid: uploaded.cid,
        geohash: new TextEncoder().encode(geohash),
        locationCommitment,
        price: 1000000n,
      })
      await sendTransaction([instruction])

      const [dropAddress] = await findDropPda({ creator: account.address, dropId })
      await registerDrop(dropAddress)

      setAudioUri(null)
      setStatus(`Drop created: ${dropAddress.slice(0, 8)}...`)
      await refreshDrops()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not create drop')
    }
  }

  async function unlockDrop(drop: NearbyDrop) {
    if (!account) {
      await connect()
      return
    }

    try {
      setStatus('Unlocking...')
      const dropAddress = drop.dropAddress as Address
      const dropAccount = await fetchDrop(client.rpc, dropAddress)
      const location = await getLocationClaim()
      const onChainGeohash = new TextDecoder().decode(dropAccount.data.geohash)
      if (encodeGeohash(location.latitude, location.longitude, 7) !== onChainGeohash) {
        setStatus('You are outside this Drop location cell; no payment was sent.')
        return
      }

      const locationClaim = `${location.latitude.toFixed(5)},${location.longitude.toFixed(5)}`
      const message = `groundwave-unlock:${drop.dropAddress}:${account.address}:${locationClaim}`
      const signed = await signMessage(new TextEncoder().encode(message))
      const signature = Array.isArray(signed) ? signed[0] : signed
      const payer = getTransactionSigner(account.address, 0n)

      const unlockInstruction = await getUnlockInstructionAsync({
        payer,
        creator: dropAccount.data.creator,
        drop: dropAddress,
      })
      await sendTransaction([unlockInstruction])

      const unlockResponse = await fetch(`${ServerUrl}/unlock`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          cid: drop.cid,
          walletAddress: account.address,
          dropAddress: drop.dropAddress,
          message,
          signature: to_base64(signature),
          demoMode,
          locationClaim,
        }),
      })
      if (!unlockResponse.ok) throw new Error(await unlockResponse.text())
      const unlockPayload = (await unlockResponse.json()) as { key: string }

      const ciphertextResponse = await fetch(`https://gateway.pinata.cloud/ipfs/${drop.cid}`)
      if (!ciphertextResponse.ok) throw new Error('Could not download encrypted audio')
      const ciphertext = new Uint8Array(await ciphertextResponse.arrayBuffer())
      const plaintext = await decryptChunk(ciphertext, from_base64(unlockPayload.key), 0)
      setStatus(`Unlocked ${plaintext.byteLength} bytes`)
      await refreshDrops()
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not unlock drop')
    }
  }

  return (
    <View style={styles.window}>
      <FileDetailsModal
        visible={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        onSubmit={uploadDrop}
      />

      <View style={styles.walletRow}>
        <Pressable
          style={styles.walletButton}
          onPress={() => (account ? disconnect() : connect())}
        >
          <Text style={styles.walletText}>{account ? 'Disconnect' : 'Connect Wallet'}</Text>
        </Pressable>
        <View style={styles.demoRow}>
          <Text style={styles.demoText}>Demo location</Text>
          <Switch value={demoMode} onValueChange={setDemoMode} />
        </View>
      </View>

      <Text style={styles.status}>{status}</Text>
      <Pressable
        style={[styles.recordButton, { backgroundColor: isRecording ? '#f97316' : '#2563eb' }]}
        onPress={toggleRecording}
      >
        <Mic size={40} color="#fff" />
      </Pressable>
      <Text style={styles.recordText}>{isRecording ? 'Stop Recording' : 'Start Recording'}</Text>

      {nearbyDrops.length > 0 ? (
        <View style={styles.dropList}>
          <Text style={styles.sectionTitle}>Nearby drops</Text>
          {nearbyDrops.map((drop) => (
            <Pressable
              key={drop.dropAddress}
              style={[
                styles.dropItem,
                selectedDrop?.dropAddress === drop.dropAddress && styles.dropItemSelected,
              ]}
              onPress={() => setSelectedDrop(drop)}
            >
              <Text style={styles.dropAddress}>{drop.dropAddress.slice(0, 16)}...</Text>
              <Text style={styles.dropMeta}>{drop.geohash} · {(Number(drop.price) / 1e9).toFixed(4)} SOL</Text>
            </Pressable>
          ))}
          {selectedDrop ? (
            <Button title="Unlock selected drop" onPress={() => unlockDrop(selectedDrop)} />
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  window: { width: '100%', alignItems: 'center' },
  walletRow: { width: '100%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  walletButton: { backgroundColor: '#111827', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  walletText: { color: '#fff', fontWeight: '700' },
  demoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  demoText: { color: '#111827' },
  status: { minHeight: 24, color: '#374151', marginBottom: 12, textAlign: 'center' },
  recordButton: { justifyContent: 'center', alignItems: 'center', width: BUTTON_SIZE, height: BUTTON_SIZE, borderRadius: BUTTON_SIZE / 2 },
  recordText: { color: '#111827', marginTop: 12, fontWeight: '700' },
  dropList: { width: '100%', marginTop: 24 },
  sectionTitle: { color: '#111827', fontSize: 18, fontWeight: '800', marginBottom: 8 },
  dropItem: { backgroundColor: '#f3f4f6', borderRadius: 12, padding: 12, marginBottom: 8 },
  dropItemSelected: { borderWidth: 2, borderColor: '#2563eb' },
  dropAddress: { color: '#111827', fontWeight: '700' },
  dropMeta: { color: '#6b7280', marginTop: 4 },
})
