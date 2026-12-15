import { getServerAddress } from './settings'

export async function getServerBaseUrl() {
  const addr = await getServerAddress()
  const secure = !/^(localhost|\d+\.\d+\.\d+\.\d+)(:\d+)?$/.test(addr)
  return `${secure ? 'https' : 'http'}://${addr}`
}

async function request(method, path, body) {
  const res = await fetch(`${await getServerBaseUrl()}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await res.text()
  let data = null
  try { data = text ? JSON.parse(text) : null } catch { /* không phải JSON */ }
  console.log('[API]', method, path, res.status, data)
  if (!res.ok) throw new Error(data?.detail ? JSON.stringify(data.detail) : `Lỗi ${res.status}`)
  return data
}

export const loginUser = ({ userId, userName, email }) =>
  request('POST', '/api/login', { user_id: userId, user_name: userName, email })

export const getUserRooms = (userId) =>
  request('GET', `/api/users/${encodeURIComponent(userId)}/rooms`)

export const createRoom = ({ hostUserId, hostName, title, meetCode }) =>
  request('POST', '/api/rooms/create', {
    host_user_id: hostUserId,
    host_name: hostName,
    ...(title ? { title } : {}),
    ...(meetCode ? { meet_code: meetCode } : {}),
  })

export const checkRoom = (sessionId) =>
  request('GET', `/api/rooms/${encodeURIComponent(sessionId)}`)

export const joinRoom = (sessionId, { userId, userName }) =>
  request('POST', `/api/rooms/${encodeURIComponent(sessionId)}/join`, {
    user_id: userId,
    user_name: userName,
  })

export const setRoomMeetCode = (sessionId, { hostUserId, hostToken, meetCode }) =>
  request('PATCH', `/api/rooms/${encodeURIComponent(sessionId)}/meet-code`, {
    host_user_id: hostUserId,
    host_token: hostToken,
    meet_code: meetCode,
  })

export const startRoom = (sessionId, { hostUserId, hostToken }) =>
  request('POST', `/api/rooms/${encodeURIComponent(sessionId)}/start`, {
    host_user_id: hostUserId,
    host_token: hostToken,
  })

export const closeRoom = (sessionId, { hostUserId, hostToken }) =>
  request('POST', `/api/rooms/${encodeURIComponent(sessionId)}/close`, {
    host_user_id: hostUserId,
    host_token: hostToken,
  })