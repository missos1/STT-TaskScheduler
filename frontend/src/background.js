import { closeRoom } from './services/rooms'

chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })

const STORAGE_KEY = 'activeMeeting'
const POPUP_PATH = 'meeting-popup.html'

async function readStoredMeeting() {
  const res = await chrome.storage.session.get(STORAGE_KEY)
  return res[STORAGE_KEY] || null
}

async function writeStoredMeeting(meeting) {
  if (meeting) {
    await chrome.storage.session.set({ [STORAGE_KEY]: meeting })
  } else {
    await chrome.storage.session.remove(STORAGE_KEY)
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

async function updateActiveMeeting(patch) {
  const existing = await getValidMeeting()
  if (!existing) return { ok: false, meeting: null }
  const updated = { ...existing, ...patch, windowId: existing.windowId }
  await writeStoredMeeting(updated)
  return { ok: true, meeting: updated }
}

chrome.windows.onRemoved.addListener(async (windowId) => {
  const existing = await readStoredMeeting()
  if (existing && existing.windowId === windowId) {
    await writeStoredMeeting(null)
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

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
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
    default:
      return false
  }

  promise
    .then(sendResponse)
    .catch((err) => sendResponse({ ok: false, error: err?.message || String(err) }))
  return true
})
