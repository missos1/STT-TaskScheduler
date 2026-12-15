import { useState } from 'react'
import { SYNC_TARGETS } from '../../constants/tasks'
import { getAccessToken, refreshAccessToken } from '../../services/auth'
import { confirmTasks } from '../../services/summaryApi'
import { toConfirmPayload } from './taskFormat'

/**
 * Sticky footer: pick targets, then send every approved task in ONE call
 * to POST /tasks/confirm.
 * Props: sessionId, tasks (approved, not yet synced), pendingCount, onSent(results)
 */
export default function SendTasksBar({ sessionId, tasks, pendingCount, onSent }) {
  const [targets, setTargets] = useState(['google_calendar'])
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState(null) // { kind: "ok" | "error", text }

  const canSend = tasks.length > 0 && targets.length > 0 && !sending

  // Add or remove one target id from the selected list.
  function toggleTarget(id) {
    setTargets((current) =>
      current.includes(id) ? current.filter((t) => t !== id) : [...current, id],
    )
  }

  async function handleSend() {
    setSending(true)
    setMessage(null)
    try {
      const payload = tasks.map(toConfirmPayload)
      const needsGoogle = targets.includes('google_calendar')
      let googleAccessToken = needsGoogle ? await getAccessToken(true) : undefined

      let response = await confirmTasks(sessionId, payload, targets, { googleAccessToken })

      // Nếu Google access token hết hạn (401), xoá cache rồi xin token mới và thử lại 1 lần.
      const calResults = response.results.filter((r) => r.target === 'google_calendar')
      if (needsGoogle && calResults.some((r) => r.status === 'token_expired')) {
        googleAccessToken = await refreshAccessToken(googleAccessToken)
        response = await confirmTasks(sessionId, payload, targets, { googleAccessToken })
      }

      onSent(response.results)

      const finalCal = response.results.filter((r) => r.target === 'google_calendar')
      const syncedCount = finalCal.filter((r) => r.status === 'synced').length
      const permDenied = finalCal.some((r) => r.status === 'permission_denied')
      const failed = finalCal.find((r) => r.status === 'failed' || r.status === 'token_expired')

      if (permDenied) {
        setMessage({
          kind: 'error',
          text: 'Chưa có quyền Google Calendar. Hãy đăng xuất rồi đăng nhập lại để cấp quyền.',
        })
      } else if (failed && syncedCount === 0) {
        setMessage({
          kind: 'error',
          text: `Không thể tạo lịch trên Google Calendar: ${failed.error || failed.status}`,
        })
      } else if (syncedCount > 0) {
        setMessage({
          kind: 'ok',
          text: `Đã đồng bộ ${syncedCount} việc lên Google Calendar.`,
        })
      } else {
        setMessage({
          kind: 'ok',
          text: `Đã lưu ${response.confirmed_count ?? tasks.length} việc (dịch vụ đã chọn chưa cấu hình).`,
        })
      }
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err?.message || 'Gửi chưa được. Kiểm tra kết nối rồi thử lại.',
      })
    } finally {
      setSending(false)
    }
  }
 
  return (
    <div className="sticky bottom-0 flex flex-col gap-2.5 border-t border-line bg-paper py-3.5">
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
        <legend className="mb-1 text-[13px] text-muted">Gửi tới</legend>
        {SYNC_TARGETS.map((target) => (
          <label key={target.id} className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={targets.includes(target.id)}
              onChange={() => toggleTarget(target.id)}
            />
            {target.label}
          </label>
        ))}
      </fieldset>
 
      <button
        type="button"
        onClick={handleSend}
        disabled={!canSend}
        className="min-h-11 rounded-md bg-accent text-[15px] font-medium text-white disabled:opacity-50"
      >
        {sending
          ? 'Đang gửi…'
          : tasks.length > 0
            ? `Gửi ${tasks.length} việc đã lưu`
            : 'Lưu ít nhất một việc để gửi'}
      </button>
 
      {pendingCount > 0 && (
        <p className="text-[13px] text-muted">{pendingCount} việc chưa xem sẽ không được gửi.</p>
      )}
      {message && (
        <p role="status" className={`text-[13px] ${message.kind === 'ok' ? 'text-ok' : 'text-danger'}`}>
          {message.text}
        </p>
      )}
    </div>
  )
}
