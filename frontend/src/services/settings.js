const KEY = 'serverAddress'
const DEFAULT = 'localhost:8000'

const hasChrome = typeof chrome !== 'undefined' && chrome.storage?.local

export async function getServerAddress() {
  try {
    if (hasChrome) {
      const r = await chrome.storage.local.get(KEY)
      return r[KEY] || DEFAULT
    }
    return localStorage.getItem(KEY) || DEFAULT
  } catch {
    return DEFAULT
  }
}

export async function setServerAddress(value) {
  const v = value.trim().replace(/^(https?|wss?):\/\//, '').replace(/\/+$/, '')
  if (hasChrome) await chrome.storage.local.set({ [KEY]: v })
  else localStorage.setItem(KEY, v)
  return v
}

export async function getUserId() {
  const KEY = 'userId'
  try {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      const r = await chrome.storage.local.get(KEY)
      if (r[KEY]) return r[KEY]
      const id = crypto.randomUUID().slice(0, 8)
      await chrome.storage.local.set({ [KEY]: id })
      return id
    }
  } catch {
    /* dùng localStorage bên dưới */
  }
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = crypto.randomUUID().slice(0, 8)
    localStorage.setItem(KEY, id)
  }
  return id
}