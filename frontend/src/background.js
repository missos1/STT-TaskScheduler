import { closeRoom } from './services/rooms'
import { startMeetMicMonitor } from './content/meetMonitor'

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })

const STORAGE_KEY = 'activeMeeting'
const POPUP_PATH = 'meeting-popup.html'
const MEET_ROOM_URL_RE = /^https:\/\/meet\.google\.com\/([a-z]{3}-[a-z]{4}-[a-z]{3})(?:[/?#]|$)/i

function extractMeetCode(url) {
  const m = typeof url === 'string' ? url.match(MEET_ROOM_URL_RE) : null
  return m ? m[1].toLowerCase() : ''
}

function isMeetRoomUrl(url) {
  return Boolean(extractMeetCode(url))
}

async function readStoredMeeting() {
  const res = await chrome.storage.session.get(STORAGE_KEY)
  return res[STORAGE_KEY] || null
}

async function writeStoredMeeting(meeting) {
  if (meeting) {
    await chrome.storage.session.set({ [STORAGE_KEY]: meeting })
  } else {
    await chrome.storage.session.remove([STORAGE_KEY, 'liveTranscript'])
  }
  chrome.runtime.sendMessage({ type: 'ACTIVE_MEETING_CHANGED', meeting }).catch(() => {
    /* không có side panel hoặc view nào đang mở */
  })
}

async function getValidMeeting() {
  const meeting = await readStoredMeeting()
  if (!meeting?.windowId) return null
  try {
    await chrome.windows.get(meeting.windowId)
    return meeting
  } catch {
    await writeStoredMeeting(null)
    return null
  }
}

async function openMeetingPopup(payload) {
  const existing = await getValidMeeting()
  if (existing) {
    try {
      await chrome.windows.update(existing.windowId, { focused: true })
    } catch {
      /* bỏ qua nếu không focus được */
    }
    return { ok: true, alreadyOpen: true, meeting: existing }
  }

  const win = await chrome.windows.create({
    url: chrome.runtime.getURL(POPUP_PATH),
    type: 'popup',
    width: 420,
    height: 680,
    focused: true,
  })

  const meeting = {
    windowId: win.id,
    sessionId: payload.sessionId || '',
    hostToken: payload.hostToken || '',
    isHost: Boolean(payload.isHost),
    deviceId: payload.deviceId || '',
    displayName: payload.displayName || '',
    title: payload.title || '',
    userId: payload.userId || '',
    meetingTabId: payload.meetingTabId ?? null,
    meetCode: payload.meetCode || '',
    expectedMeetCode: payload.expectedMeetCode || '',
    meetMuted: typeof payload.meetMuted === 'boolean' ? payload.meetMuted : null,
    meetInCall: typeof payload.meetInCall === 'boolean' ? payload.meetInCall : null,
    meetWasInCall: Boolean(payload.meetWasInCall || payload.meetInCall === true),
  }
  await writeStoredMeeting(meeting)
  return { ok: true, alreadyOpen: false, meeting }
}

async function focusMeetingPopup() {
  const existing = await getValidMeeting()
  if (!existing) return { ok: false, meeting: null }
  try {
    await chrome.windows.update(existing.windowId, { focused: true })
    return { ok: true, meeting: existing }
  } catch {
    await writeStoredMeeting(null)
    return { ok: false, meeting: null }
  }
}

async function closeMeetingPopup() {
  const existing = await getValidMeeting()
  if (!existing) return { ok: true }
  await writeStoredMeeting(null)
  try {
    await chrome.windows.remove(existing.windowId)
  } catch {
    /* cửa sổ đã đóng rồi */
  }
  return { ok: true }
}

async function applyMeetState(tabId, { muted, inCall, forceWasInCall = false }) {
  const current = await readStoredMeeting()
  if (!current || current.meetingTabId == null || current.meetingTabId !== tabId) {
    return null
  }
  const nextMuted = muted === undefined ? current.meetMuted : typeof muted === 'boolean' ? muted : null
  const nextInCall =
    inCall === undefined ? current.meetInCall : typeof inCall === 'boolean' ? inCall : null
  const nextWasInCall = Boolean(current.meetWasInCall || forceWasInCall || nextInCall === true)

  if (
    current.meetMuted !== nextMuted ||
    current.meetInCall !== nextInCall ||
    current.meetWasInCall !== nextWasInCall
  ) {
    const updated = {
      ...current,
      meetMuted: nextMuted,
      meetInCall: nextInCall,
      meetWasInCall: nextWasInCall,
    }
    await writeStoredMeeting(updated)
    return updated
  }
  return current
}

async function syncMeetState(tabId) {
  if (tabId == null) return { muted: null, inCall: null }

  let muted = null
  let inCall = null
  try {
    const res = await chrome.tabs.sendMessage(tabId, { type: 'GET_MEET_STATE' })
    if (res) {
      if (typeof res.muted === 'boolean') muted = res.muted
      if (typeof res.inCall === 'boolean') inCall = res.inCall
    }
  } catch {
    // Tab Meet mở từ trước khi nạp extension -> inject monitor dự phòng.
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: startMeetMicMonitor,
      })
      const val = results?.[0]?.result
      if (val && typeof val === 'object') {
        if (typeof val.muted === 'boolean') muted = val.muted
        if (typeof val.inCall === 'boolean') inCall = val.inCall
      } else if (typeof val === 'boolean') {
        muted = val
      }
    } catch {
      /* không đọc được tab (tab đã đóng hoặc không còn quyền) */
    }
  }

  await applyMeetState(tabId, { muted, inCall })
  return { muted, inCall }
}

async function handleMeetState(tabId, payload = {}) {
  if (tabId == null) return { ok: true }
  const updated = await applyMeetState(tabId, {
    muted: payload.muted,
    inCall: payload.inCall,
  })
  return {
    ok: true,
    muted: updated?.meetMuted ?? null,
    inCall: updated?.meetInCall ?? null,
  }
}

async function updateActiveMeeting(patch) {
  const existing = await getValidMeeting()
  if (!existing) return { ok: false, meeting: null }
  const updated = { ...existing, ...patch, windowId: existing.windowId }
  await writeStoredMeeting(updated)
  if (patch?.meetingTabId != null) {
    const state = await syncMeetState(patch.meetingTabId)
    const latest = await readStoredMeeting()
    return {
      ok: true,
      meeting: latest || {
        ...updated,
        meetMuted: state.muted,
        meetInCall: state.inCall,
        meetWasInCall: Boolean(updated.meetWasInCall || state.inCall === true),
      },
    }
  }
  return { ok: true, meeting: updated }
}

chrome.windows.onRemoved.addListener(async (windowId) => {
  const existing = await readStoredMeeting()
  if (!existing || existing.windowId !== windowId) return
  await writeStoredMeeting(null)

  // Host tắt popup bằng nút X (không qua nút Dừng ghi/Huỷ phòng): vẫn đóng phòng trên server.
  if (existing.isHost && existing.hostToken) {
    try {
      await closeRoom(existing.sessionId, {
        hostUserId: existing.userId,
        hostToken: existing.hostToken,
      })
    } catch (e) {
      console.warn('[meeting] closeRoom khi đóng popup bằng nút X thất bại', e)
    }
  }
})

// Người dùng đóng tab Google Meet: host đóng phòng để tạo biên bản, rồi tắt popup.
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const meeting = await readStoredMeeting()
  if (!meeting || meeting.meetingTabId == null || meeting.meetingTabId !== tabId) return

  if (meeting.isHost && meeting.hostToken) {
    try {
      await closeRoom(meeting.sessionId, {
        hostUserId: meeting.userId,
        hostToken: meeting.hostToken,
      })
    } catch (e) {
      console.warn('[meeting] closeRoom khi tab Meet bị đóng thất bại', e)
    }
  }

  await closeMeetingPopup()
})

// Theo dõi chuyển trang trên tab Meet đang gắn (rời về trang chủ Meet hoặc mở web khác).
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const meeting = await readStoredMeeting()
  if (!meeting || meeting.meetingTabId == null || meeting.meetingTabId !== tabId) return

  const url = changeInfo.url || tab?.url || ''
  const nextCode = extractMeetCode(url)
  if (changeInfo.url && (!nextCode || (meeting.meetCode && nextCode !== meeting.meetCode))) {
    await applyMeetState(tabId, { muted: null, inCall: false, forceWasInCall: true })
    return
  }

  if (changeInfo.status === 'complete' && nextCode && (!meeting.meetCode || nextCode === meeting.meetCode)) {
    await syncMeetState(tabId)
  }
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type) return false

  let promise
  switch (message.type) {
    case 'GET_ACTIVE_MEETING':
      promise = getValidMeeting().then((meeting) => ({ ok: true, meeting }))
      break
    case 'OPEN_MEETING_POPUP':
      promise = openMeetingPopup(message.payload || {})
      break
    case 'FOCUS_MEETING_POPUP':
      promise = focusMeetingPopup()
      break
    case 'CLOSE_MEETING_POPUP':
      promise = closeMeetingPopup()
      break
    case 'UPDATE_ACTIVE_MEETING':
      promise = updateActiveMeeting(message.patch || {})
      break
    case 'MEET_STATE':
    case 'MEET_MIC_STATE':
      promise = handleMeetState(sender?.tab?.id ?? null, {
        muted: message.muted,
        inCall: message.inCall,
      })
      break
    case 'SYNC_MEET_STATE':
    case 'SYNC_MEET_MIC_STATE':
      promise = getValidMeeting().then(async (meeting) => {
        const targetTabId = message.tabId ?? meeting?.meetingTabId ?? null
        const state = await syncMeetState(targetTabId)
        return { ok: true, muted: state.muted, inCall: state.inCall }
      })
      break
    default:
      return false
  }

  promise
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }))
  return true
})
