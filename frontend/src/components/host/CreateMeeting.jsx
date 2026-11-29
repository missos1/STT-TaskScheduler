import { useEffect, useRef, useState } from 'react'
import { createRoom } from '../../services/rooms'

const GROUPS = ['Đồ án HCI · 4 người', 'Nhóm khác']

export default function CreateMeeting({ hostName = 'Hoàng', onBack, onOpenRoom }) {
  const [title, setTitle] = useState('Họp đồ án – Sprint 2')
  const [group, setGroup] = useState(GROUPS[0])
  const [needApproval, setNeedApproval] = useState(true)
  const [copied, setCopied] = useState(false)
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const started = useRef(false)

  const create = async () => {
    setLoading(true)
    setError('')
    try {
      const r = await createRoom({ hostName })
      setRoom(r)
    } catch (e) {
      setError(e.message || 'Không tạo được phòng')
    } finally {
      setLoading(false)
    }
  }

  // Tạo phòng 1 lần khi vào màn (ref chặn StrictMode tạo 2 phòng)
  useEffect(() => {
    if (started.current) return
    started.current = true
    create()
  }, []) // eslint-disable-line

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(room.session_id)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <button onClick={onBack} className="self-start text-sm text-blue-900 underline">
        ← Quay lại
      </button>

      <h1 className="mt-4 text-2xl font-bold">Bắt đầu ghi cuộc họp</h1>
      <p className="text-stone-500">Bạn là {hostName}, chủ trì</p>

      <label className="mt-5 text-sm text-stone-500">Tên cuộc họp</label>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="mt-1 rounded-lg border border-stone-300 bg-white px-4 py-3"
      />

      <label className="mt-4 text-sm text-stone-500">Nhóm</label>
      <select
        value={group}
        onChange={(e) => setGroup(e.target.value)}
        className="mt-1 rounded-lg border border-stone-300 bg-white px-4 py-3"
      >
        {GROUPS.map((g) => (
          <option key={g}>{g}</option>
        ))}
      </select>

      <label className="mt-4 flex items-center gap-3">
        <input
          type="checkbox"
          checked={needApproval}
          onChange={(e) => setNeedApproval(e.target.checked)}
          className="h-5 w-5"
        />
        <span>Thành viên muốn xoá việc đã lưu thì phải xin tôi</span>
      </label>

      <hr className="my-5 border-stone-200" />

      <h2 className="font-semibold">Mời mọi người</h2>
      <p className="mt-1 text-stone-600">Gửi mã phòng này cho mọi người để họ nhập khi vào cuộc họp:</p>

      {loading && <p className="mt-2 text-stone-500">Đang tạo phòng…</p>}
      {error && (
        <div className="mt-2 text-red-700">
          {error}{' '}
          <button onClick={create} className="underline">
            Thử lại
          </button>
        </div>
      )}
      {room && (
        <div className="mt-2">
          <p className="break-all text-lg font-bold">{room.session_id}</p>
          <button onClick={copy} className="mt-1 text-sm text-blue-900 underline">
            {copied ? 'Đã chép' : 'Sao chép mã'}
          </button>
        </div>
      )}

      <p className="mt-6 text-sm text-stone-500">
        Mỗi người tự bật mic của mình và phải đồng ý trước khi được ghi. Âm thanh được gửi lên máy chủ của nhóm
        và dịch vụ chuyển giọng nói thành chữ.
      </p>

      <button
        onClick={() =>
          onOpenRoom?.({
            sessionId: room.session_id,
            hostToken: room.host_token,
            userId: room.host_user_id,
            userName: hostName,
          })
        }
        disabled={!room || !title.trim()}
        className="mt-auto rounded-lg bg-blue-900 py-3 font-semibold text-white disabled:opacity-40"
      >
        Mở phòng chờ
      </button>
    </div>
  )
}