import { useEffect, useRef, useState } from 'react'
import { closeMeetingPopup, getActiveMeeting } from '../../services/popup'
import { closeRoom, startRoom } from '../../services/rooms'
import { sendLeave } from '../../services/socket'
import RecordingScreen from '../transcript/RecordingScreen'

export default function MeetingPopup() {
  const [meeting, setMeeting] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const closingRef = useRef(false)
  const startedRef = useRef(false)

  useEffect(() => {
    getActiveMeeting()
      .then(setMeeting)
      .finally(() => setLoaded(true))
  }, [])

  // Host: chuyển phòng waiting -> recording (chỉ gọi 1 lần)
  useEffect(() => {
    if (!meeting?.isHost || startedRef.current) return
    startedRef.current = true
    startRoom(meeting.sessionId, { hostUserId: meeting.userId, hostToken: meeting.hostToken }).catch((e) =>
      console.error('startRoom lỗi', e),
    )
  }, [meeting])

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

  const finish = async () => {
    closingRef.current = true
    await closeMeetingPopup()
    window.close()
  }

  // Host bấm Dừng: đóng phòng để server tạo biên bản
  const handleStop = async () => {
    try {
      await closeRoom(meeting.sessionId, { hostUserId: meeting.userId, hostToken: meeting.hostToken })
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
        Đang tải cuộc họp…
      </div>
    )
  }

  if (!meeting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-stone-50 p-6 text-center text-stone-900">
        <p className="text-base font-semibold">Không tìm thấy phiên cuộc họp đang hoạt động.</p>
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

  return (
    <RecordingScreen
      title={meeting.title || 'Cuộc họp'}
      isHost={meeting.isHost}
      deviceId={meeting.deviceId}
      code={meeting.sessionId}
      userId={meeting.userId}
      userName={meeting.displayName}
      onStop={handleStop}
      onLeave={handleLeave}
      onRoomClosed={finish}
    />
  )
}