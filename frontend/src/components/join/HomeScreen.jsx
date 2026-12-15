import { useEffect, useState } from 'react'
import ServerSetting from '../common/ServerSetting'
import { getUserRooms } from '../../services/rooms'

const STATUS_BADGE = {
  waiting: { label: 'Đang chờ', cls: 'bg-stone-200 text-stone-700' },
  recording: { label: 'Đang ghi', cls: 'bg-red-100 text-red-700' },
  processing: { label: 'Đang xử lý', cls: 'bg-amber-100 text-amber-800' },
  ready: { label: 'Hoàn tất', cls: 'bg-emerald-100 text-emerald-800' },
}

const pad = (n) => String(n).padStart(2, '0')

function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`
}

export default function HomeScreen({
  user,
  refreshKey = 0,
  onSignOut,
  onJoin,
  onCreate,
  onOpenSummary,
}) {
  const [code, setCode] = useState('')
  const [recent, setRecent] = useState([])
  const [recentLoading, setRecentLoading] = useState(false)
  const [recentError, setRecentError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)
  const userId = user?.id

  useEffect(() => {
    if (!userId) return undefined
    let cancelled = false
    async function load() {
      setRecentLoading(true)
      setRecentError('')
      try {
        const data = await getUserRooms(userId)
        if (!cancelled) setRecent(data?.rooms || [])
      } catch (e) {
        if (!cancelled) setRecentError(e.message || 'Không tải được danh sách gần đây')
      } finally {
        if (!cancelled) setRecentLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [userId, refreshKey, reloadTick])

  const loadRecent = () => setReloadTick((n) => n + 1)

  return (
    <div className="min-h-screen bg-stone-50 p-6 text-stone-900">
      <h1 className="text-2xl font-bold">Ghi chú cuộc họp</h1>

      <div className="mt-2 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {user?.picture && (
            <img
              src={user.picture}
              alt={user.name}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-full"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-stone-800">{user?.name}</p>
            <p className="truncate text-xs text-stone-500">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onSignOut?.()}
          className="shrink-0 text-xs text-stone-500 underline hover:text-stone-800"
        >
          Đăng xuất
        </button>
      </div>

      <section className="mt-6">
        <h2 className="font-semibold">Vào một cuộc họp</h2>
        <label className="mt-2 block text-sm text-stone-500">Mã cuộc họp</label>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder=""
          className="mt-1 w-full rounded-lg border border-emerald-700 bg-white px-4 py-3 text-2xl font-bold tracking-widest"
        />
        <button
          onClick={() => onJoin?.(code)}
          disabled={!code.trim()}
          className="mt-3 rounded-lg bg-blue-900 px-5 py-3 font-semibold text-white disabled:opacity-40"
        >
          Vào cuộc họp này
        </button>
      </section>

      <hr className="my-6 border-stone-200" />

      <section>
        <h2 className="font-semibold">Bạn chủ trì?</h2>
        <p className="mt-1 text-stone-600">
          Mở một cuộc họp mới, bạn sẽ có mã và link để gửi cho mọi người.
        </p>
        <button
          onClick={() => onCreate?.()}
          className="mt-3 rounded-lg border border-stone-300 bg-white px-5 py-3"
        >
          Tạo cuộc họp mới
        </button>
      </section>

      <hr className="my-6 border-stone-200" />

      <section>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Gần đây</h2>
          <button
            type="button"
            onClick={loadRecent}
            disabled={recentLoading}
            className="text-xs text-blue-900 underline disabled:opacity-40"
          >
            {recentLoading ? 'Đang tải…' : 'Làm mới'}
          </button>
        </div>

        {recentError && <p className="mt-2 text-xs text-red-700">{recentError}</p>}

        {!recentLoading && !recentError && recent.length === 0 && (
          <p className="mt-2 text-sm text-stone-500">Chưa có cuộc họp nào gần đây.</p>
        )}

        {recent.length > 0 && (
          <ul className="mt-3 divide-y divide-stone-200 rounded-lg border border-stone-200 bg-white">
            {recent.map((room) => {
              const badge = STATUS_BADGE[room.status] || {
                label: room.status,
                cls: 'bg-stone-100 text-stone-600',
              }
              return (
                <li key={room.session_id}>
                  <button
                    type="button"
                    onClick={() => onOpenSummary?.(room.session_id)}
                    className="flex w-full items-start justify-between gap-3 px-3.5 py-3 text-left hover:bg-stone-50"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-stone-900">
                        {room.title || `Cuộc họp ${room.session_id.slice(0, 8)}`}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-stone-500">
                        {formatDate(room.created_at)}
                        {room.role === 'host' ? ' · Chủ trì' : ` · ${room.host_name}`}
                      </p>
                    </div>
                    <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <ServerSetting onSaved={() => onSignOut?.()} />
    </div>
  )
}
