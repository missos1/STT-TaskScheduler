import { loginUser } from './rooms'

const USER_KEY = 'googleUser'
const hasChromeStorage = typeof chrome !== 'undefined' && chrome.storage?.local
const hasChromeIdentity = typeof chrome !== 'undefined' && chrome.identity?.getAuthToken

async function saveUser(user) {
  if (hasChromeStorage) {
    if (user) await chrome.storage.local.set({ [USER_KEY]: user })
    else await chrome.storage.local.remove(USER_KEY)
  } else {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_KEY)
  }
}

export async function getSavedUser() {
  try {
    if (hasChromeStorage) {
      const r = await chrome.storage.local.get(USER_KEY)
      return r[USER_KEY] || null
    }
    const raw = localStorage.getItem(USER_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export async function getAccessToken(interactive = true) {
  if (!hasChromeIdentity) {
    throw new Error('Google Sign-In chỉ chạy được trong Chrome Extension')
  }
  const result = await chrome.identity.getAuthToken({ interactive })
  const token = typeof result === 'string' ? result : result?.token
  if (!token) throw new Error('Không lấy được Google token')
  return token
}

export async function refreshAccessToken(oldToken) {
  if (!hasChromeIdentity) {
    throw new Error('Google Sign-In chỉ chạy được trong Chrome Extension')
  }
  if (oldToken) {
    await chrome.identity.removeCachedAuthToken({ token: oldToken }).catch(() => {})
  }
  return getAccessToken(true)
}

export async function signIn() {
  const token = await getAccessToken(true)
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    throw new Error(`Không lấy được thông tin tài khoản (${res.status})`)
  }
  const info = await res.json()
  const user = {
    id: info.sub,
    name: info.name || info.email,
    email: info.email || '',
    picture: info.picture || '',
  }
  await loginUser({ userId: user.id, userName: user.name, email: user.email })
  await saveUser(user)
  return user
}

export async function signOut() {
  if (hasChromeIdentity) {
    try {
      const result = await chrome.identity.getAuthToken({ interactive: false })
      const token = typeof result === 'string' ? result : result?.token
      if (token) {
        await chrome.identity.removeCachedAuthToken({ token })
        await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${encodeURIComponent(token)}`).catch(() => {})
      }
    } catch {
      /* không có token đang lưu */
    }
  }
  await saveUser(null)
}
