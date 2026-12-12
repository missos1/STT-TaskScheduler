import { useEffect, useState } from 'react'
import { checkRoom } from '../services/rooms'

export default function useRoom(sessionId, intervalMs = 3000) {
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!sessionId) return
    let alive = true
    const load = () =>
      checkRoom(sessionId)
        .then((r) => {
          if (!alive) return
          setRoom(r)
          setError('')
        })
        .catch(() => alive && setError('Không kết nối được server'))
    load()
    const t = setInterval(load, intervalMs)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [sessionId, intervalMs])

  return { room, error }
}