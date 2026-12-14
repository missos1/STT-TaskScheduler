import { useCallback, useEffect, useRef, useState } from 'react'
import { closeMeetingPopup, getActiveMeeting } from '../../services/popup'
import { closeRoom, startRoom } from '../../services/rooms'
import { connect, disconnect, sendLeave } from '../../services/socket'
import HostWaitingRoom from '../host/HostWaitingRoom'
import WaitingRoom from '../join/WaitingRoom'
import RecordingScreen from '../transcript/RecordingScreen'

const pad = (n) => String(n).padStart(2, '0')
const fmtClock = (timestampMs) => {
  const d = new Date(typeof timestampMs === 'number' && !Number.isNaN(timestampMs) ? timestampMs : Date.now())
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export default function MeetingPopup() {
  const [meeting, setMeeting] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [roomState, setRoomState] = useState(null)
  const [wsState, setWsState] = useState('đang kết nối')
  const [lines, setLines] = useState([])
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  const closingRef = useRef(false)
  const recStartRef = useRef(Date.now())

  useEffect(() => {
    getActiveMeeting()
      .then((m) => setMeeting(m))
      .finally(() => setLoaded(true))
  }, [])

  const finish = useCallback(async () => {
    if (closingRef.current) return
    closingRef.current = true
    disconnect()
    await closeMeetingPopup()
    window.close()
  }, [])

  // Giữ 1 kết nối WebSocket xuyên suốt từ phòng chờ -> ghi âm -> kết thúc
  useEffect(() => {
    if (!meeting) return undefined

    connect({
      code: meeting.sessionId,
      userId: meeting.userId,
      userName: meeting.displayName,
      onOpen: () => setWsState('đã kết nối'),
      onClose: () => setWsState('mất kết nối'),
      onError: (msg) => setWsState(msg),
      onMessage: (data) => {
        if (typeof data !== 'string') return
        try {
          const msg = JSON.parse(data)
          if (msg.type === 'room_state') {
            setRoomState((prev) => {
              if (prev?.status !== 'recording' && msg.status === 'recording') {
                recStartRef.current = Date.now()
              }
              return msg
            })
            if (msg.status === 'processing' || msg.status === 'ready') {
              finish()
            }
          } else if (msg.type === 'transcript_history' && Array.isArray(msg.entries)) {
            setLines(
              msg.entries.map((e) => ({
                id: e.id,
                speaker: e.user_name,
                text: e.text,
                time: fmtClock(e.timestamp_ms),
              })),
            )
          } else if (msg.type === 'transcript') {
            setLines((prev) => [
              ...prev.filter((l) => l.id !== msg.id),
              {
                id: msg.id,
                speaker: msg.user_name,
                text: msg.text,
                time: fmtClock(msg.timestamp_ms),
              },
            ])
          }
        } catch {
          /* bỏ qua tin không phải JSON */
        }
      },
    })

    return () => {
      disconnect()
    }
  }, [meeting, finish])

  // Chặn tắt cửa sổ bằng nút X (phải bấm nút của app để đóng phòng đúng cách)
  useEffect(() => {
    if (!meeting) return undefined
    const onBeforeUnload = (e) => {
      if (closingRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [meeting])

  // Host bấm Bắt đầu ghi ở phòng chờ
  const handleStartRecording = async () => {
    setStarting(true)
    setStartError('')
    try {
      await startRoom(meeting.sessionId, {
        hostUserId: meeting.userId,
        hostToken: meeting.hostToken,
      })
      recStartRef.current = Date.now()
      setRoomState((prev) => (prev ? { ...prev, status: 'recording' } : { status: 'recording' }))
    } catch (e) {
      setStartError(e?.message || 'Không bắt đầu ghi được')
    } finally {
      setStarting(false)
    }
  }

  // Host bấm Dừng ghi hoặc Huỷ phòng
  const handleStop = async () => {
    try {
      await closeRoom(meeting.sessionId, {
        hostUserId: meeting.userId,
        hostToken: meeting.hostToken,
      })
    } catch (e) {
      console.error('closeRoom lỗi', e)
    }
    await finish()
  }

  // Thành viên bấm Rời
  const handleLeave = async () => {
    sendLeave()
    await finish()
  }

  if (!loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm text-stone-500">
        Đang mở cuộc họp…
      </div>
    )
  }

  if (!meeting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-stone-50 p-6 text-center text-stone-700">
        <p className="text-sm">Không có cuộc họp nào đang hoạt động.</p>
        <button
          type="button"
          onClick={() => window.close()}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm"
        >
          Đóng cửa sổ
        </button>
      </div>
    )
  }

  const status = roomState?.status || 'waiting'
  const participants = roomState?.participants || []

  if (status === 'waiting') {
    if (meeting.isHost) {
      const members =
        participants.length > 0
          ? participants.map((p) => ({
              id: p.user_id,
              name: p.user_name,
              you: p.user_id === meeting.userId,
              state: p.online ? 'ok' : 'absent',
              note: p.online ? 'Đã vào phòng chờ' : 'Chưa kết nối',
            }))
          : [
              {
                id: meeting.userId,
                name: meeting.displayName,
                you: true,
                state: 'ok',
                note: 'Đã vào phòng chờ',
              },
            ]

      return (
        <HostWaitingRoom
          code={meeting.sessionId}
          members={members}
          onStart={handleStartRecording}
          onCancel={handleStop}
          starting={starting}
          error={startError}
        />
      )
    }

    const people =
      participants.length > 0
        ? participants.map((p) => ({
            id: p.user_id,
            name: p.user_name,
            here: p.online,
            note:
              p.role === 'host'
                ? 'chủ trì'
                : p.user_id === meeting.userId
                  ? 'bạn'
                  : p.online
                    ? 'đã vào'
                    : 'chưa vào',
          }))
        : [{ id: meeting.userId, name: meeting.displayName, here: true, note: 'bạn' }]

    return (
      <WaitingRoom
        meetingTitle={roomState?.title || meeting.title || 'Cuộc họp'}
        hostName={roomState?.host_name || 'Chủ trì'}
        people={people}
        onLeave={handleLeave}
      />
    )
  }

  return (
    <RecordingScreen
      title={roomState?.title || meeting.title || 'Cuộc họp'}
      isHost={meeting.isHost}
      deviceId={meeting.deviceId}
      code={meeting.sessionId}
      userId={meeting.userId}
      userName={meeting.displayName}
      managedSocket
      externalWsState={wsState}
      externalLines={lines}
      onStop={handleStop}
      onLeave={handleLeave}
    />
  )
}
