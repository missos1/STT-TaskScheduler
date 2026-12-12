import { useState } from 'react'
import useRoom from '../../hooks/useRoom'

export default function WaitingRoom({ sessionId, userId, onLeave, onEnterRoom }) {
  const [micOn, setMicOn] = useState(true)
  const { room, error } = useRoom(sessionId)
  const hostName = room?.host_name || '...'

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <h1 className="text-2xl font-bold">Bạn đã vào</h1>
      <p className="text-stone-500">Phòng của {hostName}. Đang chờ bắt đầu ghi.</p>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}

      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`h-2.5 w-2.5 rounded-full ${micOn ? 'bg-emerald-700' : 'bg-stone-400'}`} />
          <span>{micOn ? 'Mic của bạn đang bật' : 'Mic của bạn đang tắt'}</span>
        </div>
        <button onClick={() => setMicOn(!micOn)} className="text-sm text-blue-900 underline">
          {micOn ? 'Tắt mic' : 'Bật mic'}
        </button>
      </div>

      <h2 className="mt-6 font-semibold">Đang ở đây ({room?.participants?.length ?? 0})</h2>
      <ul className="mt-2 divide-y divide-stone-200 border-y border-stone-200">
        {(room?.participants || []).map((p) => (
          <li key={p.user_id} className="flex justify-between py-3">
            <span>{p.user_name}</span>
            <span className="text-stone-500">
              {p.role === 'host' ? 'chủ trì' : ''}
              {p.user_id === userId ? ' bạn' : ''}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-stone-700">
        Khi {hostName} bắt đầu, bấm “Vào phòng ghi” để bắt đầu gửi âm thanh. Nếu phòng bị đóng, bạn sẽ tự được
        chuyển sang màn kết quả.
      </p>

      <div className="mt-auto flex items-center justify-between pt-6">
        <button onClick={onLeave} className="text-red-700">
          Rời cuộc họp
        </button>
        <button onClick={onEnterRoom} className="rounded-lg bg-blue-900 px-5 py-2 font-semibold text-white">
          Vào phòng ghi
        </button>
      </div>
    </div>
  )
}