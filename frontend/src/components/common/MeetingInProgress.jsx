export default function MeetingInProgress({ meeting, onFocus }) {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-600" />
        Cuộc họp đang diễn ra
      </div>

      <h1 className="mt-2 text-2xl font-bold">{meeting?.title || 'Cuộc họp đang mở'}</h1>
      {meeting?.sessionId && (
        <p className="mt-1 break-all text-sm text-stone-500">Mã phòng: {meeting.sessionId}</p>
      )}
      <p className="mt-1 text-sm text-stone-600">
        {meeting?.isHost ? 'Bạn là chủ trì' : 'Bạn đang tham gia với tư cách thành viên'}
      </p>

      <p className="mt-5 rounded-lg border border-stone-200 bg-white p-4 text-sm leading-relaxed text-stone-600">
        Đang kết nối tới máy chủ. Khi cuộc họp kết thúc, biên bản sẽ xuất hiện trong mục{' '}
        <span className="font-semibold text-stone-800">Gần đây</span>.
      </p>

      <button
        type="button"
        onClick={onFocus}
        className="mt-auto rounded-lg bg-blue-900 py-3 font-semibold text-white"
      >
        Mở cửa sổ cuộc họp
      </button>
    </div>
  )
}
