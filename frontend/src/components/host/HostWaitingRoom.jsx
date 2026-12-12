import useRoom from '../../hooks/useRoom'

export default function HostWaitingRoom({ code, userId, onStart }) {
  const { room, error } = useRoom(code)
  const members = room?.participants || []

  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <h1 className="text-2xl font-bold">Đợi mọi người vào</h1>
      <p className="break-all text-sm text-stone-500">Mã {code}</p>
      {error && <p className="mt-1 text-sm text-red-700">{error}</p>}

      <ul className="mt-4 divide-y divide-stone-200 border-y border-stone-200">
        {members.map((m) => (
          <li key={m.user_id} className="flex gap-3 py-3">
            <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-700" />
            <div className="flex-1">
              <p className="font-semibold">
                {m.user_name}{' '}
                <span className="font-normal text-stone-500">
                  {m.user_id === userId ? '(bạn)' : m.role === 'host' ? '(chủ trì)' : ''}
                </span>
              </p>
              <p className="text-sm text-stone-500">Đã vào phòng</p>
            </div>
          </li>
        ))}
        {members.length === 0 && <li className="py-3 text-stone-500">Đang tải danh sách…</li>}
      </ul>

      <p className="mt-4 text-sm text-stone-500">
        Mỗi máy gửi âm thanh từ mic của chính người đó, kèm tên và thời điểm nói. Máy chủ xếp lại theo thời gian
        thành một lời thoại chung, nên biết chắc câu nào là của ai.
      </p>

      <div className="mt-auto pt-6">
        <button onClick={onStart} className="rounded-lg bg-blue-900 px-6 py-3 font-semibold text-white">
          Bắt đầu ghi
        </button>
      </div>
    </div>
  )
}