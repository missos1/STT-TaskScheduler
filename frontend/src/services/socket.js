import { getServerAddress } from './settings'

let ws = null

// Frame = 8 byte float64 (little-endian, mili giây) + dữ liệu Int16 PCM
export function buildFrame(pcmBuffer, timestampMs) {
  const out = new ArrayBuffer(8 + pcmBuffer.byteLength)
  new DataView(out).setFloat64(0, timestampMs, true)
  new Uint8Array(out, 8).set(new Uint8Array(pcmBuffer))
  return out
}

export async function connect({ code, userId, userName, meetCode, onOpen, onClose, onError, onMessage }) {
  disconnect()
  const addr = await getServerAddress()
  const secure = !/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(addr)
  const proto = secure ? 'wss' : 'ws'
  const url =
    `${proto}://${addr}/ws/meet/${encodeURIComponent(code)}` +
    `?user_id=${encodeURIComponent(userId)}&user_name=${encodeURIComponent(userName)}` +
    (meetCode ? `&meet_code=${encodeURIComponent(meetCode)}` : '')
  console.log('[WS] connecting to', url)

  const sock = new WebSocket(url)
  ws = sock
  sock.binaryType = 'arraybuffer'
  sock.onopen = () => {
    if (ws !== sock) return
    console.log('[WS] open')
    onOpen?.()
  }
  sock.onclose = (e) => {
    console.log('[WS] closed', e.code, e.reason)
    if (ws !== sock) return
    onClose?.(e)
  }
  sock.onerror = () => {
    if (ws !== sock) return
    console.log('[WS] error')
    onError?.('Không kết nối được server')
  }
  sock.onmessage = (e) => {
    if (ws !== sock) return
    onMessage?.(e.data)
  }
}

export function sendAudio(pcmBuffer) {
  if (ws?.readyState !== WebSocket.OPEN) return false
  ws.send(buildFrame(pcmBuffer, Date.now()))
  return true
}

// Báo server cắt dứt điểm phát ngôn đang dở (khi người dùng tắt mic)
export function sendFlush() {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'flush' }))
  }
}

// Báo server mình rời phòng
export function sendLeave() {
  if (ws?.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: 'leave' }))
  }
}

export function isConnected() {
  return ws?.readyState === WebSocket.OPEN
}

export function disconnect() {
  const s = ws
  ws = null
  s?.close()
}