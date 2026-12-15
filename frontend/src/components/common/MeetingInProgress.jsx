import { useEffect, useRef, useState } from 'react'
import { getLiveTranscript, subscribeLiveTranscript } from '../../services/popup'

export default function MeetingInProgress({ meeting, onFocus }) {
  const [live, setLive] = useState(null)
  const endRef = useRef(null)

  useEffect(() => {
    let alive = true
    const apply = (data) => {
      if (!alive) return
      if (data && data.sessionId === meeting?.sessionId) {
        setLive(data)
      } else {
        setLive(null)
      }
    }

    getLiveTranscript().then(apply)
    const unsubscribe = subscribeLiveTranscript(apply)
    return () => {
      alive = false
      unsubscribe()
    }
  }, [meeting?.sessionId])

  const lines = live?.lines || []
  const isRecording = live?.status === 'recording'

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines.length])

  return (
    <div className="flex h-screen flex-col bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <div
            className={`flex items-center gap-2 text-xs font-medium ${
              isRecording ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            <span
              className={`h-2 w-2 animate-pulse rounded-full ${
                isRecording ? 'bg-red-600' : 'bg-emerald-600'
              }`}
            />
            {isRecording ? 'Đang ghi âm' : 'Cuộc họp đang diễn ra'}
          </div>
          <button
            type="button"
            onClick={onFocus}
            className="rounded-lg bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Mở cửa sổ họp
          </button>
        </div>

        <h1 className="mt-1.5 text-lg font-bold">{meeting?.title || 'Cuộc họp đang mở'}</h1>
        {meeting?.sessionId && (
          <p className="mt-0.5 break-all text-xs text-stone-500">Mã phòng: {meeting.sessionId}</p>
        )}
        <p className="mt-0.5 text-xs text-stone-500">
          {meeting?.isHost ? 'Bạn là chủ trì' : 'Bạn đang tham gia với tư cách thành viên'}
        </p>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        {lines.length === 0 ? (
          <div className="rounded-lg border border-stone-200 bg-white p-4 text-sm leading-relaxed text-stone-600">
            {isRecording
              ? 'Đang nghe… lời thoại trực tiếp sẽ hiện ở đây.'
              : 'Đang chờ chủ trì bắt đầu ghi. Khi cuộc họp kết thúc, biên bản sẽ xuất hiện trong mục Gần đây.'}
          </div>
        ) : (
          <ul className="space-y-3">
            {lines.map((l) => (
              <li key={l.id}>
                <p className="text-xs text-stone-500">
                  <span className="font-semibold text-stone-700">{l.speaker}</span> · {l.time}
                </p>
                <p className="text-sm leading-relaxed">{l.text}</p>
              </li>
            ))}
          </ul>
        )}
        <div ref={endRef} />
      </div>
    </div>
  )
}
