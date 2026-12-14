import { useCallback, useEffect, useRef, useState } from 'react'
import { closeMeetingPopup, getActiveMeeting, updateActiveMeeting } from '../../services/popup'
import { closeRoom, startRoom } from '../../services/rooms'
import { connect, disconnect, sendLeave } from '../../services/socket'
import HostWaitingRoom from '../host/HostWaitingRoom'
import WaitingRoom from '../join/WaitingRoom'
import RecordingScreen from '../transcript/RecordingScreen'

// Chỉ ghi âm khi có một tab Google Meet đang mở: đó là "nguồn" của cuộc họp.
const MEET_URL_PATTERN = 'https://meet.google.com/*'
const NO_TAB_SECONDS = 6

const pad = (n) => String(n).padStart(2, '0')
const fmtClock = (timestampMs) => {
  const d = new Date(typeof timestampMs === 'number' && !Number.isNaN(timestampMs) ? timestampMs : Date.now())
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export default function MeetingPopup() {
  const [meeting, setMeeting] = useState(null)
  const [loaded, setLoaded] = useState(false)
  // checking -> none | confirm -> ready
  const [tabCheck, setTabCheck] = useState('checking')
  const [meetTabs, setMeetTabs] = useState([])
  const [tabError, setTabError] = useState('')
  const [countdown, setCountdown] = useState(NO_TAB_SECONDS)
  const [roomState, setRoomState] = useState(null)
  const [wsState, setWsState] = useState('đang kết nối')
  const [lines, setLines] = useState([])
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  const closingRef = useRef(false)
  const cleanedRef = useRef(false)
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

  // Bước 1: kiểm tra tab Google Meet trước khi làm bất cứ điều gì.
  useEffect(() => {
    if (!meeting) return undefined
    let cancelled = false

    chrome.tabs
      .query({ url: MEET_URL_PATTERN })
      .then((tabs) => {
        if (cancelled) return
        const list = (tabs || []).filter((tab) => tab.id != null)
        const savedId = meeting.meetingTabId
        // Tab đã chọn trước đó vẫn còn mở -> dùng luôn.
        if (savedId != null && list.some((tab) => tab.id === savedId)) {
          setTabCheck('ready')
          return
        }
        if (list.length === 0) {
          setTabCheck('none')
          return
        }
        setMeetTabs(list)
        setTabCheck('confirm')
      })
      .catch(() => {
        if (cancelled) return
        // Không đọc được danh sách tab: chỉ chạy tiếp khi đã lưu tab từ trước.
        setTabCheck(meeting.meetingTabId != null ? 'ready' : 'none')
      })

    return () => {
      cancelled = true
    }
  }, [meeting])

  // Không có tab Meet: host xoá phòng chờ cho đỡ rác DB, rồi đóng cửa sổ.
  const closeWithoutTab = useCallback(async () => {
    if (cleanedRef.current) return
    cleanedRef.current = true

    if (meeting?.isHost && meeting?.hostToken) {
      try {
        await closeRoom(meeting.sessionId, {
          hostUserId: meeting.userId,
          hostToken: meeting.hostToken,
        })
      } catch (e) {
        console.error('closeRoom khi không có tab Meet lỗi', e)
      }
    }

    await finish()
  }, [meeting, finish])

  // Đếm ngược tự đóng khi không tìm thấy tab Meet.
  useEffect(() => {
    if (tabCheck !== 'none') return undefined
    if (countdown <= 0) {
      closeWithoutTab()
      return undefined
    }
    const timer = setTimeout(() => setCountdown((n) => n - 1), 1000)
    return () => clearTimeout(timer)
  }, [tabCheck, countdown, closeWithoutTab])

  // Người dùng xác nhận tab Meet -> lưu meetingTabId để background theo dõi.
  const confirmMeetTab = async (tab) => {
    setTabError('')
    try {
      const res = await updateActiveMeeting({
        meetingTabId: tab.id,
        meetTitle: tab.title || '',
        meetUrl: tab.url || '',
      })
      if (res && res.ok === false) throw new Error(res.error || 'Không lưu được tab')
      setMeeting((m) => (m ? { ...m, meetingTabId: tab.id } : m))
      setTabCheck('ready')
    } catch (e) {
      setTabError(e?.message || 'Không xác nhận được tab')
    }
  }

  // Bước 2: một kết nối WebSocket chung, chỉ mở sau khi đã xác nhận tab.
  useEffect(() => {
    if (!meeting || tabCheck !== 'ready') return undefined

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
          } else if (msg.type === 'room_closed') {
            // Host huỷ phòng chờ (server xoá phiên) cũng chỉ gửi message này.
            finish()
          } else if (msg.type === 'error' && msg.code === 'room_closed') {
            finish()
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
  }, [meeting, tabCheck, finish])

  // Chặn tắt cửa sổ bằng nút X khi đang trong cuộc họp (phải bấm nút của app
  // để đóng phòng đúng cách). Các màn kiểm tra tab không cần chặn.
  useEffect(() => {
    if (!meeting || tabCheck !== 'ready') return undefined
    const onBeforeUnload = (e) => {
      if (closingRef.current) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [meeting, tabCheck])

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

  if (tabCheck === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm text-stone-500">
        Đang kiểm tra tab Google Meet…
      </div>
    )
  }

  if (tabCheck === 'none') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-stone-50 p-6 text-center text-stone-700">
        <p className="text-base font-semibold">Không tìm thấy tab Google Meet nào đang mở.</p>
        <p className="text-sm text-stone-500">
          {meeting.isHost
            ? 'Phòng chờ sẽ bị xoá và cửa sổ này tự đóng'
            : 'Cửa sổ này sẽ tự đóng'}{' '}
          sau {countdown} giây.
        </p>
        <p className="text-xs text-stone-400">
          Mở meet.google.com, vào phòng họp rồi bấm lại biểu tượng tiện ích.
        </p>
        <button
          type="button"
          onClick={closeWithoutTab}
          className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm"
        >
          Đóng ngay
        </button>
      </div>
    )
  }

  if (tabCheck === 'confirm') {
    return (
      <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
        <h1 className="text-lg font-bold">Chọn tab đang họp</h1>
        <p className="mt-1 text-sm text-stone-500">
          Tiện ích sẽ gắn phiên ghi âm với tab Google Meet bạn chọn.
        </p>

        <ul className="mt-4 space-y-2">
          {meetTabs.map((tab) => (
            <li key={tab.id}>
              <button
                type="button"
                onClick={() => confirmMeetTab(tab)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-left hover:border-blue-900"
              >
                <p className="truncate text-sm font-medium">{tab.title || 'Google Meet'}</p>
                <p className="truncate text-xs text-stone-500">{tab.url}</p>
              </button>
            </li>
          ))}
        </ul>

        {tabError && <p className="mt-3 text-sm text-red-600">{tabError}</p>}

        <p className="mt-auto pt-4 text-xs text-stone-400">
          Không thấy cuộc họp của bạn? Mở meet.google.com rồi thử lại.
        </p>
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
