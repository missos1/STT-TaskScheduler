import { useEffect, useState } from 'react'
import { useSummary } from '../../hooks/useSummary'
import { getTranscript } from '../../services/summaryApi'
import TaskList from '../tasks/TaskList'
import SummaryPending from './SummaryPending'
import SummaryView from './SummaryView'

const TABS = [
  { id: 'summary', label: 'Tóm tắt' },
  { id: 'tasks', label: 'Việc' },
  { id: 'transcript', label: 'Lời thoại' },
]

const pad = (n) => String(n).padStart(2, '0')

// "2026-11-19T09:00:00+07:00" -> "09:00, 19/11" (local time)
function formatMeetingTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${pad(date.getHours())}:${pad(date.getMinutes())}, ${pad(date.getDate())}/${pad(date.getMonth() + 1)}`
}

function formatEntryTime(timestampMs) {
  if (typeof timestampMs !== 'number' || Number.isNaN(timestampMs)) return ''
  const d = new Date(timestampMs)
  if (Number.isNaN(d.getTime())) return ''
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

/**
 * Side-panel screen for viewing a meeting's summary, tasks, and transcript.
 * Props: sessionId (UUID of the meeting session), onBack()
 */
export default function MeetingResultPanel({ sessionId, onBack }) {
  const { data, error, retry } = useSummary(sessionId)
  const [tab, setTab] = useState('summary')
  const [highlightedTranscriptId, setHighlightedTranscriptId] = useState(null)
  const [transcriptState, setTranscriptState] = useState({
    sessionId: null,
    items: [],
    error: '',
  })

  function fetchTranscript() {
    if (!sessionId) return
    getTranscript(sessionId)
      .then((res) => {
        setTranscriptState({ sessionId, items: res.transcript || [], error: '' })
      })
      .catch((err) => {
        setTranscriptState((prev) => ({
          sessionId,
          items: prev.sessionId === sessionId ? prev.items : [],
          error: err.message || 'Không tải được lời thoại',
        }))
      })
  }

  function handleSelectTab(nextTab) {
    setTab(nextTab)
    if (!isReady) return
    if (nextTab === 'transcript') {
      fetchTranscript()
    } else {
      retry()
    }
  }

  function handleJumpToTranscript(entryId) {
    handleSelectTab('transcript')
    setHighlightedTranscriptId(entryId)
    requestAnimationFrame(() => {
      const el = document.getElementById(`transcript-${entryId}`)
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  }

  const isReady = data?.status === 'ready' && !error
  const transcriptLoading = isReady && transcriptState.sessionId !== sessionId
  const transcript = transcriptState.sessionId === sessionId ? transcriptState.items : []
  const transcriptError = transcriptState.sessionId === sessionId ? transcriptState.error : ''

  useEffect(() => {
    if (!sessionId || !isReady) return undefined
    let cancelled = false
    getTranscript(sessionId)
      .then((res) => {
        if (!cancelled) {
          setTranscriptState({ sessionId, items: res.transcript || [], error: '' })
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setTranscriptState({
            sessionId,
            items: [],
            error: err.message || 'Không tải được lời thoại',
          })
        }
      })
    return () => {
      cancelled = true
    }
  }, [sessionId, isReady])

  return (
    <div className="flex min-h-screen flex-col bg-paper font-sans text-ink">
      <header className="flex flex-col gap-1 px-5 pt-4">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="mb-1 self-start text-sm text-accent underline underline-offset-3"
          >
            ← Quay lại
          </button>
        )}
        <h1 className="text-base font-semibold">{data?.title || 'Kết quả cuộc họp'}</h1>
        <p className="text-[13px] text-muted">
          {sessionId}
          {data?.meeting_time_iso && ` · họp lúc ${formatMeetingTime(data.meeting_time_iso)}`}
        </p>

        {isReady && (
          <nav aria-label="Các mục" className="mt-3 flex gap-5 border-b border-line">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={tab === t.id}
                onClick={() => handleSelectTab(t.id)}
                className={`-mb-px min-h-10 border-b-2 text-sm ${
                  tab === t.id ? 'border-ink font-semibold text-ink' : 'border-transparent text-muted'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {!isReady ? (
        <SummaryPending status={data?.status} error={error} onRetry={retry} />
      ) : (
        <main className="min-h-0 flex-1 overflow-y-auto px-5">
          {/* Tabs stay mounted (just hidden) so task edits survive tab switches. */}
          <div hidden={tab !== 'summary'}>
            <SummaryView
              summary={data.summary}
              decisions={data.decisions}
              taskCount={data.tasks.length}
              onOpenTasks={() => handleSelectTab('tasks')}
            />
          </div>
          <div hidden={tab !== 'tasks'}>
            <TaskList
              sessionId={sessionId}
              initialTasks={data.tasks}
              meetingTimeIso={data.meeting_time_iso}
              participants={data.participants || []}
              transcript={transcript}
              onJumpToTranscript={handleJumpToTranscript}
            />
          </div>
          <div hidden={tab !== 'transcript'} className="py-4">
            {transcriptLoading && <p className="text-sm text-muted">Đang tải lời thoại…</p>}
            {transcriptError && <p className="text-sm text-danger">{transcriptError}</p>}
            {!transcriptLoading && !transcriptError && transcript.length === 0 && (
              <p className="text-sm text-muted">Chưa có lời thoại nào cho cuộc họp này.</p>
            )}
            {!transcriptLoading && transcript.length > 0 && (
              <ul className="space-y-3">
                {transcript.map((entry) => {
                  const isHighlighted = highlightedTranscriptId === entry.id
                  return (
                    <li
                      key={entry.id}
                      id={`transcript-${entry.id}`}
                      className={`border-b border-line pb-2.5 last:border-b-0 ${
                        isHighlighted ? '-mx-2 rounded-md bg-accent/10 px-2 pt-1.5' : ''
                      }`}
                    >
                      <p className="text-xs text-muted">
                        <span className="font-semibold text-ink">{entry.user_name}</span>
                        {' · '}
                        {formatEntryTime(entry.timestamp_ms)}
                      </p>
                      <p className="mt-0.5 text-sm leading-relaxed text-ink">{entry.text}</p>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </main>
      )}
    </div>
  )
}
