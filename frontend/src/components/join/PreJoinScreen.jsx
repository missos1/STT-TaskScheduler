import { useEffect, useState } from 'react'
import useMic from '../../hooks/useMic'
import { checkRoom, joinRoom } from '../../services/rooms'

export default function PreJoinScreen({ sessionId, userId, defaultName = 'Hoàng', onBack, onEnter }) {
  const [name, setName] = useState(defaultName)
  const [agree, setAgree] = useState(false)
  const [room, setRoom] = useState(null)
  const [error, setError] = useState('')
  const [joining, setJoining] = useState(false)
  const { status, devices, deviceId, setDeviceId, level, openPermissionTab } = useMic()

  useEffect(() => {
    let alive = true
    checkRoom(sessionId)
      .then((r) => {
        if (!alive) return
        if (r.active === false) setError('Phòng này đã đóng.')
        setRoom(r)
      })
      .catch(() => alive && setError('Không tìm thấy phòng. Kiểm tra lại mã hoặc địa chỉ server.'))
    return () => {
      alive = false
    }
  }, [sessionId])

  const canEnter = name.trim() && agree && status === 'granted' && room?.active !== false && !joining

  const enter = async () => {
    setJoining(true)
    setError('')
    try {
      const joined = await joinRoom(sessionId, { userId, userName: name.trim() })
      onEnter?.({
        name: name.trim(),
        deviceId,
        title: room?.title || '',
        expectedMeetCode: joined?.meet_code || room?.meet_code || '',
      })
    } catch (e) {
      setError(e.message || 'Không vào được phòng')
      setJoining(false)
    }
  }

  const others = room ? room.participants.map((p) => p.user_name).join(', ') : ''

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <button onClick={onBack} className="self-start text-sm text-blue-900 underline">
        ← Nhập mã khác
      </button>

      <p className="mt-4 text-sm text-stone-500">Bước 2/2 · Trước khi vào</p>
      <h1 className="text-2xl font-bold">{room ? `Phòng của ${room.host_name}` : 'Đang kiểm tra phòng…'}</h1>
      {room && <p className="text-stone-500">Đã vào: {others || 'chưa có ai'}</p>}
      {error && <p className="mt-2 text-red-700">{error}</p>}

      <label className="mt-6 text-sm text-stone-500">Tên hiện trong lời thoại</label>
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="mt-1 rounded-lg border border-stone-300 bg-white px-4 py-3"
      />

      <label className="mt-4 text-sm text-stone-500">Micro</label>
      {status === 'granted' ? (
        <select
          value={deviceId}
          onChange={(e) => setDeviceId(e.target.value)}
          className="mt-1 rounded-lg border border-stone-300 bg-white px-4 py-3"
        >
          {devices.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || 'Micro'}
            </option>
          ))}
        </select>
      ) : (
        <button
          onClick={openPermissionTab}
          className="mt-1 rounded-lg border border-stone-300 bg-white px-4 py-3 text-left text-blue-900 underline"
        >
          {status === 'denied' ? 'Micro bị chặn. Bấm để thử cấp lại' : 'Bấm để cấp quyền micro'}
        </button>
      )}

      <div className="mt-3 flex items-center gap-3 text-sm">
        <span className="text-stone-500">Thử nói một câu</span>
        <div className="h-2 flex-1 rounded bg-stone-200">
          <div className="h-2 rounded bg-emerald-700 transition-all" style={{ width: `${level * 100}%` }} />
        </div>
        <span className="font-medium text-emerald-700">{level > 0.15 ? 'Nghe rõ' : 'Chưa nghe thấy'}</span>
      </div>
      <p className="mt-2 text-sm text-stone-500">
        Nên đeo tai nghe. Nếu bật loa ngoài, mic của bạn sẽ thu luôn giọng người khác.
      </p>

      <hr className="my-5 border-stone-200" />

      <label className="flex items-start gap-3 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={agree}
          onChange={(e) => setAgree(e.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0"
        />
        <span>
          Tôi đồng ý ghi giọng nói của mình, lưu lời thoại trên máy chủ nhóm và gửi văn bản lời thoại tới dịch vụ
          AI bên ngoài để tóm tắt, trích xuất công việc. Tôi có thể tắt mic hoặc rời đi bất cứ lúc nào.
        </span>
      </label>

      <button
        onClick={enter}
        disabled={!canEnter}
        className="mt-auto rounded-lg bg-blue-900 py-3 font-semibold text-white disabled:opacity-40"
      >
        {joining ? 'Đang vào…' : 'Vào và bật mic'}
      </button>
    </div>
  )
}