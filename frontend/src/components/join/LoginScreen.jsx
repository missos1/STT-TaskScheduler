import { useState } from 'react'
import ServerSetting from '../common/ServerSetting'

export default function LoginScreen({ onSignIn }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleLogin = async () => {
    setBusy(true)
    setError('')
    try {
      await onSignIn?.()
    } catch (e) {
      setError(e?.message || 'Đăng nhập thất bại')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-stone-50 p-6 text-stone-900">
      <h1 className="text-2xl font-bold">Ghi chú cuộc họp</h1>
      <p className="mt-2 text-sm text-stone-600">
        Đăng nhập bằng tài khoản Google để tham gia hoặc tạo cuộc họp và đồng bộ công việc lên Google Calendar.
      </p>

      <button
        type="button"
        onClick={handleLogin}
        disabled={busy}
        className="mt-6 w-full rounded-lg bg-blue-900 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-50"
      >
        {busy ? 'Đang đăng nhập…' : 'Đăng nhập bằng Google'}
      </button>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <ServerSetting />
    </div>
  )
}
