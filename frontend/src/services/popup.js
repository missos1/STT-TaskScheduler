const hasExtensionRuntime =
  typeof chrome !== 'undefined' && typeof chrome.runtime?.sendMessage === 'function'
const LIVE_TRANSCRIPT_KEY = 'liveTranscript'

export function isExtensionEnv() {
  return hasExtensionRuntime
}

async function send(message) {
  if (!hasExtensionRuntime) return { ok: false, meeting: null }
  try {
    return await chrome.runtime.sendMessage(message)
  } catch {
    return { ok: false, meeting: null }
  }
}

export async function getActiveMeeting() {
  const res = await send({ type: 'GET_ACTIVE_MEETING' })
  return res?.meeting || null
}

export async function openMeetingPopup(payload) {
  return send({ type: 'OPEN_MEETING_POPUP', payload })
}

export async function focusMeetingPopup() {
  return send({ type: 'FOCUS_MEETING_POPUP' })
}

export async function closeMeetingPopup() {
  return send({ type: 'CLOSE_MEETING_POPUP' })
}

export async function updateActiveMeeting(patch) {
  return send({ type: 'UPDATE_ACTIVE_MEETING', patch })
}

export async function syncMeetState(tabId) {
  return send({ type: 'SYNC_MEET_STATE', tabId })
}

export async function syncMeetMicState(tabId) {
  return syncMeetState(tabId)
}

export function subscribeActiveMeeting(onChange) {
  if (!hasExtensionRuntime) return () => {}

  const onMessage = (message) => {
    if (message?.type === 'ACTIVE_MEETING_CHANGED') {
      onChange(message.meeting || null)
    }
  }
  chrome.runtime.onMessage.addListener(onMessage)

  const onStorage = (changes, areaName) => {
    if (areaName === 'session' && Object.prototype.hasOwnProperty.call(changes, 'activeMeeting')) {
      onChange(changes.activeMeeting.newValue || null)
    }
  }
  chrome.storage?.onChanged?.addListener(onStorage)

  return () => {
    chrome.runtime.onMessage.removeListener(onMessage)
    chrome.storage?.onChanged?.removeListener(onStorage)
  }
}

export async function getLiveTranscript() {
  if (!hasExtensionRuntime || !chrome.storage?.session) return null
  try {
    const res = await chrome.storage.session.get(LIVE_TRANSCRIPT_KEY)
    return res[LIVE_TRANSCRIPT_KEY] || null
  } catch {
    return null
  }
}

export async function setLiveTranscript(payload) {
  if (!hasExtensionRuntime || !chrome.storage?.session) return
  try {
    if (payload) {
      await chrome.storage.session.set({ [LIVE_TRANSCRIPT_KEY]: payload })
    } else {
      await chrome.storage.session.remove(LIVE_TRANSCRIPT_KEY)
    }
  } catch {
    /* bỏ qua nếu storage không sẵn sàng */
  }
}

export function subscribeLiveTranscript(onChange) {
  if (!hasExtensionRuntime || !chrome.storage?.onChanged) return () => {}

  const onStorage = (changes, areaName) => {
    if (areaName === 'session' && Object.prototype.hasOwnProperty.call(changes, LIVE_TRANSCRIPT_KEY)) {
      onChange(changes[LIVE_TRANSCRIPT_KEY].newValue || null)
    }
  }
  chrome.storage.onChanged.addListener(onStorage)

  return () => {
    chrome.storage.onChanged.removeListener(onStorage)
  }
}
