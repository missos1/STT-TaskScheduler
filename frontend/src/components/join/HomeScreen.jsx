import { useState } from 'react'
import ServerSetting from '../common/ServerSetting'

export default function HomeScreen({ user, onSignOut, onJoin, onCreate }) {
  const [code, setCode] = useState('')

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

      <ServerSetting onSaved={() => onSignOut?.()} />
    </div>
  )
}
