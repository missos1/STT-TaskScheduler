import { useCallback, useEffect, useRef, useState } from 'react'

export default function useRecorder({ deviceId, onChunk, initialMuted = false }) {
  const [recording, setRecording] = useState(false)
  const [muted, setMutedState] = useState(Boolean(initialMuted))
  const [error, setError] = useState('')
  const ref = useRef({})
  const mutedRef = useRef(Boolean(initialMuted))
  const onChunkRef = useRef(onChunk)

  useEffect(() => {
    onChunkRef.current = onChunk
  }, [onChunk])

  const setMuted = useCallback((nextMuted) => {
    const value = Boolean(nextMuted)
    mutedRef.current = value
    setMutedState(value)
    const { stream } = ref.current
    stream?.getAudioTracks().forEach((t) => {
      t.enabled = !value
    })
  }, [])

  const start = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      })
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !mutedRef.current
      })
      const ctx = new AudioContext()
      await ctx.audioWorklet.addModule(chrome.runtime.getURL('pcm-worklet.js'))
      const src = ctx.createMediaStreamSource(stream)
      const node = new AudioWorkletNode(ctx, 'pcm-processor')
      node.port.onmessage = (e) => {
        if (!mutedRef.current) onChunkRef.current?.(e.data)
      }
      src.connect(node)
      ref.current = { stream, ctx, node, src }
      setRecording(true)
      setError('')
    } catch (e) {
      setError(e.message || 'Không bật được mic')
    }
  }, [deviceId])

  const stop = useCallback(() => {
    const { stream, ctx, node, src } = ref.current
    src?.disconnect()
    node?.disconnect()
    stream?.getTracks().forEach((t) => t.stop())
    ctx?.close()
    ref.current = {}
    setRecording(false)
  }, [])

  return { recording, muted, error, start, stop, setMuted }
}