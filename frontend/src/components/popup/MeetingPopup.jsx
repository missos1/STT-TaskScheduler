import { useEffect, useRef, useState } from 'react'
import { closeMeetingPopup, getActiveMeeting } from '../../services/popup'

export default function MeetingPopup() {
  const [meeting, setMeeting] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const closingRef = useRef(false)

  useEffect(() => {
    getActiveMeeting()
      .then(setMeeting)
      .finally(() => setLoaded(true))
  }, [])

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

  const handleClose = async () => {
    closingRef.current = true
    await closeMeetingPopup()
    window.close()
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
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-600" />
        Cửa sổ cuộc họp đang mở
      </div>

      <h1 className="mt-2 text-xl font-bold">{meeting.title || 'Cuộc họp'}</h1>
      <p className="mt-1 break-all text-xs text-stone-500">Mã phòng: {meeting.sessionId}</p>
      <p className="mt-1 text-sm text-stone-600">
        Vai trò: {meeting.isHost ? 'Chủ trì' : 'Thành viên'} · {meeting.displayName}
      </p>

      <div className="mt-6 rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-600">
        Đang trong quá trình thu âm. Khi cuộc họp kết thúc, biên bản sẽ xuất hiện trong mục{' '}
      </div>

      <button
        type="button"
        onClick={handleClose}
        className="mt-auto rounded-lg border border-red-300 bg-white py-2.5 text-sm font-semibold text-red-700"
      >
        Đóng cửa sổ cuộc họp
      </button>
    </div>
  )
}
