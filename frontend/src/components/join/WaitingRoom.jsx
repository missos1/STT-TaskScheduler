export default function WaitingRoom({
  meetingTitle = 'Họp đồ án – Sprint 2',
  hostName = 'An',
  people = [],
  onLeave,
  onDemoStart,
}) {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 p-6 text-stone-900">
      <h1 className="text-2xl font-bold">Bạn đã vào</h1>
      <p className="text-stone-500">
        {meetingTitle}. Đang chờ {hostName} bắt đầu ghi.
      </p>

      <h2 className="mt-6 font-semibold">Đang ở đây</h2>
      <ul className="mt-2 divide-y divide-stone-200 border-y border-stone-200">
        {people.map((p) => (
          <li key={p.id || p.name} className={`flex justify-between py-3 ${p.here ? '' : 'text-stone-400'}`}>
            <span>{p.name}</span>
            <span className="text-stone-500">{p.note}</span>
          </li>
        ))}
      </ul>

      <p className="mt-5 text-stone-700">
        Khi {hostName} bắt đầu, lời thoại và các việc được giao sẽ hiện dần ở đây. Bạn có thể đóng side panel,
        việc ghi vẫn tiếp tục cho tới khi bạn tắt mic hoặc rời đi.
      </p>

      <div className="mt-auto flex items-center justify-between pt-6">
        <button type="button" onClick={onLeave} className="text-red-700">
          Rời cuộc họp
        </button>
        {onDemoStart && (
          <button type="button" onClick={onDemoStart} className="text-sm text-stone-500 underline">
            Demo: khi {hostName} bấm bắt đầu →
          </button>
        )}
      </div>
    </div>
  )
}