import { USE_MOCK } from '../constants/api'
import { MOCK_SUMMARY, MOCK_SUMMARY_PROCESSING } from '../mocks/summaryMock'
import { getServerBaseUrl } from './rooms'

// Small fetch wrapper: JSON in, JSON out, throw on non-2xx.
async function request(path, options = {}) {
  const baseUrl = await getServerBaseUrl()
  const response = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} on ${path}`)
  }
  return response.json()
}

// Fake network latency for mock mode.
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Mock mode answers "processing" for the first calls, then "ready",
// so the polling + loading screen can be seen without a backend.
let mockSummaryCalls = 0

/**
 * GET /api/rooms/{session_id}/summary
 * Returns { session_id, title?, status, meeting_time_iso?, summary, decisions[], tasks[] }
 */
export async function getSummary(sessionId) {
  if (USE_MOCK) {
    await wait(400)
    mockSummaryCalls += 1
    return mockSummaryCalls < 3 ? MOCK_SUMMARY_PROCESSING : MOCK_SUMMARY
  }
  return request(`/api/rooms/${encodeURIComponent(sessionId)}/summary`)
}

/**
 * GET /api/rooms/{session_id}/transcript
 * Returns { session_id, status, transcript: [{ id, user_id, user_name, timestamp_ms, text }] }
 */
export async function getTranscript(sessionId) {
  if (USE_MOCK) {
    await wait(200)
    return { session_id: sessionId, status: 'ready', transcript: [] }
  }
  return request(`/api/rooms/${encodeURIComponent(sessionId)}/transcript`)
}

/**
 * POST /api/rooms/{session_id}/tasks/confirm
 * tasks:   [{ id, task_description, assignee, due_date_iso, priority }]
 * targets: ["google_calendar", "notion", ...]
 * options: { googleAccessToken? }
 * Returns { session_id, confirmed_count, synced_count, results: [{ task_id, target, status, event_link?, error? }] }
 */
export async function confirmTasks(sessionId, tasks, targets, { googleAccessToken } = {}) {
  if (USE_MOCK) {
    await wait(600)
    const results = tasks.flatMap((task) =>
      targets.map((target) => ({ task_id: task.id, target, status: 'synced' })),
    )
    return { session_id: sessionId, synced_count: tasks.length, results }
  }
  const body = { targets, tasks }
  if (googleAccessToken) {
    body.google_access_token = googleAccessToken
  }
  return request(`/api/rooms/${encodeURIComponent(sessionId)}/tasks/confirm`, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

/**
 * PATCH /api/rooms/{session_id}/tasks/{task_id}
 * Persist task edits or status changes immediately to the backend DB.
 */
export async function updateTaskApi(sessionId, taskId, fields) {
  if (USE_MOCK) {
    await wait(150)
    return { id: taskId, ...fields }
  }
  return request(
    `/api/rooms/${encodeURIComponent(sessionId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(fields),
    },
  )
}
