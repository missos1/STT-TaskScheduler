// Hàm tự khép kín (không phụ thuộc biến/hàm bên ngoài) để vừa chạy như content script,
// vừa có thể inject dự phòng qua chrome.scripting.executeScript cho các tab Meet mở sẵn.
export function startMeetMicMonitor() {
  const MONITOR_VERSION = 2
  const existing = window.__MEETING_ASSISTANT_MEET_MONITOR__
  if (existing && existing.version === MONITOR_VERSION) {
    return existing.getState()
  }
  if (existing && typeof existing.dispose === 'function') {
    existing.dispose()
  }

  const MEET_CODE_PATH_RE = /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\/|$)/i
  const MIC_SHORTCUT_RE = /(ctrl|⌘)\s*\+\s*d\b/i
  const MIC_LABEL_RE = /(micr[oô]|microphone|\bmic\b)/i
  const CAM_LABEL_RE = /(camera|máy ảnh|webcam|(ctrl|⌘)\s*\+\s*e\b)/i
  const MUTED_LABEL_RE = /^(turn on|bật|unmute)\b/i
  const UNMUTED_LABEL_RE = /^(turn off|tắt|mute)\b/i
  const LEAVE_LABEL_RE = /(leave call|end call|rời khỏi cuộc gọi|kết thúc cuộc gọi)/i

  function getLabel(el) {
    return (
      el.getAttribute('aria-label') ||
      el.getAttribute('data-tooltip') ||
      el.getAttribute('title') ||
      ''
    ).trim()
  }

  function isVisible(el) {
    if (!el) return false
    const rect = el.getBoundingClientRect()
    return rect.width > 0 && rect.height > 0
  }

  function findMicButton() {
    const candidates = Array.from(
      document.querySelectorAll('button[data-is-muted], [role="button"][data-is-muted]'),
    )

    // Ưu tiên 1: nút có phím tắt Ctrl+D / ⌘+D (ổn định trên hầu hết ngôn ngữ Google Meet)
    for (const el of candidates) {
      const label = getLabel(el)
      if (MIC_SHORTCUT_RE.test(label) && !CAM_LABEL_RE.test(label)) {
        return el
      }
    }

    // Ưu tiên 2: nút có nhãn chứa mic / micrô / microphone và không phải camera
    for (const el of candidates) {
      const label = getLabel(el)
      if (MIC_LABEL_RE.test(label) && !CAM_LABEL_RE.test(label)) {
        return el
      }
    }

    // Dự phòng: tìm theo aria-label nếu Google Meet đổi thuộc tính data-is-muted
    const allButtons = Array.from(
      document.querySelectorAll('button[aria-label], [role="button"][aria-label]'),
    )
    for (const el of allButtons) {
      const label = getLabel(el)
      if ((MIC_SHORTCUT_RE.test(label) || MIC_LABEL_RE.test(label)) && !CAM_LABEL_RE.test(label)) {
        return el
      }
    }

    return null
  }

  function findLeaveButton() {
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'))

    // Ưu tiên 1: icon Material "call_end" (không phụ thuộc ngôn ngữ giao diện)
    for (const btn of buttons) {
      if (!isVisible(btn)) continue
      const icons = btn.querySelectorAll('i, span')
      for (const icon of icons) {
        if (icon.childElementCount === 0 && icon.textContent?.trim() === 'call_end') {
          return btn
        }
      }
    }

    // Ưu tiên 2: nhãn nút rời cuộc gọi (Anh / Việt)
    for (const btn of buttons) {
      if (!isVisible(btn)) continue
      const label = getLabel(btn)
      if (LEAVE_LABEL_RE.test(label)) {
        return btn
      }
    }

    return null
  }

  function readMutedState() {
    const btn = findMicButton()
    if (!btn) return null

    const dataMuted = btn.getAttribute('data-is-muted')
    if (dataMuted === 'true') return true
    if (dataMuted === 'false') return false

    const ariaPressed = btn.getAttribute('aria-pressed')
    if (ariaPressed === 'true') return true
    if (ariaPressed === 'false') return false

    const label = getLabel(btn)
    if (MUTED_LABEL_RE.test(label)) return true
    if (UNMUTED_LABEL_RE.test(label)) return false

    return null
  }

  function readInCallState() {
    if (!MEET_CODE_PATH_RE.test(window.location.pathname || '')) {
      return false
    }
    return Boolean(findLeaveButton())
  }

  function readState() {
    return {
      muted: readMutedState(),
      inCall: readInCallState(),
    }
  }

  let lastMuted = undefined
  let lastInCall = undefined
  let rafPending = false

  function emitIfChanged(force = false) {
    const state = readState()
    if (!force && state.muted === lastMuted && state.inCall === lastInCall) {
      return state
    }
    lastMuted = state.muted
    lastInCall = state.inCall
    try {
      chrome.runtime
        .sendMessage({
          type: 'MEET_STATE',
          muted: state.muted,
          inCall: state.inCall,
        })
        .catch(() => {
          /* background chưa sẵn sàng hoặc không có cuộc họp đang mở */
        })
    } catch {
      /* extension context có thể đã bị reload */
    }
    return state
  }

  function scheduleCheck() {
    if (rafPending) return
    rafPending = true
    window.requestAnimationFrame(() => {
      rafPending = false
      emitIfChanged(false)
    })
  }

  const observer = new MutationObserver(scheduleCheck)
  if (document.body) {
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-is-muted', 'aria-label', 'aria-pressed', 'data-tooltip'],
    })
  }

  // Dự phòng nhẹ phòng trường hợp DOM thay đổi trước khi body kịp mount hoặc bị bỏ sót
  const intervalId = window.setInterval(() => emitIfChanged(false), 1500)

  const onMessage = (message, _sender, sendResponse) => {
    if (message?.type === 'GET_MEET_STATE' || message?.type === 'GET_MEET_MIC_STATE') {
      const state = emitIfChanged(false)
      sendResponse({ ok: true, muted: state.muted, inCall: state.inCall })
      return false
    }
    return false
  }
  chrome.runtime.onMessage.addListener(onMessage)

  window.__MEETING_ASSISTANT_MEET_MONITOR__ = {
    version: MONITOR_VERSION,
    getMuted: () => readMutedState(),
    getState: () => readState(),
    dispose: () => {
      observer.disconnect()
      window.clearInterval(intervalId)
      chrome.runtime.onMessage.removeListener(onMessage)
    },
  }

  return emitIfChanged(true)
}

// Tự khởi chạy khi được nạp dưới dạng content script trên trang Google Meet.
if (typeof window !== 'undefined' && window.location?.hostname === 'meet.google.com') {
  startMeetMicMonitor()
}
