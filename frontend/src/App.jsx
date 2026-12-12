import { useEffect, useState } from 'react'
import LoginScreen from './components/join/LoginScreen'
import HomeScreen from './components/join/HomeScreen'
import PreJoinScreen from './components/join/PreJoinScreen'
import WaitingRoom from './components/join/WaitingRoom'
import CreateMeeting from './components/host/CreateMeeting'
import HostWaitingRoom from './components/host/HostWaitingRoom'
import RecordingScreen from './components/transcript/RecordingScreen'
import MeetingResultPanel from './components/summary/MeetingResultPanel'
import { getSavedUser, signIn, signOut } from './services/auth'
import { checkRoom, closeRoom } from './services/rooms'

const EMPTY = { sessionId: '', hostToken: '' }

export default function App() {
  const [screen, setScreen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('demo') === 'summary' ? 'summary' : 'home'
  })
  const [isHost, setIsHost] = useState(false)
  const [deviceId, setDeviceId] = useState('')
  const [session, setSession] = useState(EMPTY)
  const [displayName, setDisplayName] = useState('')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    getSavedUser()
      .then(setUser)
      .finally(() => setAuthReady(true))
  }, [])

  // Thành viên tự sang màn kết quả khi Host đóng phòng
  useEffect(() => {
    if (screen !== 'recording' || isHost || !session.sessionId) return
    const t = setInterval(() => {
      checkRoom(session.sessionId)
        .then((r) => r.active === false && setScreen('summary'))
        .catch(() => {})
    }, 3000)
    return () => clearInterval(t)
  }, [screen, isHost, session.sessionId])

  const handleSignIn = async () => {
    setAuthError('')
    try {
      setUser(await signIn())
    } catch (e) {
      setAuthError(e.message || 'Đăng nhập thất bại')
    }
  }

  const handleSignOut = async () => {
    await signOut()
    setUser(null)
    setSession(EMPTY)
    setScreen('home')
  }

  const stopMeeting = async () => {
    try {
      if (session.hostToken) {
        await closeRoom(session.sessionId, { hostUserId: user.id, hostToken: session.hostToken })
      }
    } catch (e) {
      console.error('closeRoom lỗi', e)
    }
    setScreen('summary')
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm text-stone-500">
        Đang tải…
      </div>
    )
  }

  if (!user) {
    return (
      <>
        <LoginScreen onSignIn={handleSignIn} />
        {authError && <p className="px-6 pb-6 text-sm text-red-700">{authError}</p>}
      </>
    )
  }

  switch (screen) {
    case 'prejoin':
      return (
        <PreJoinScreen
          sessionId={session.sessionId}
          userId={user.id}
          defaultName={user.name}
          onBack={() => setScreen('home')}
          onEnter={(info) => {
            setDeviceId(info.deviceId)
            setDisplayName(info.name)
            setIsHost(false)
            setScreen('waiting')
          }}
        />
      )
    case 'waiting':
      return (
        <WaitingRoom
          sessionId={session.sessionId}
          userId={user.id}
          onLeave={() => setScreen('home')}
          onEnterRoom={() => setScreen('recording')}
        />
      )
    case 'create':
      return (
        <CreateMeeting
          hostName={user.name}
          hostUserId={user.id}
          onBack={() => setScreen('home')}
          onOpenRoom={(room) => {
            setSession({ sessionId: room.sessionId, hostToken: room.hostToken })
            setDeviceId(room.deviceId)
            setDisplayName(user.name)
            setIsHost(true)
            setScreen('hostwait')
          }}
        />
      )
    case 'hostwait':
      return (
        <HostWaitingRoom
          code={session.sessionId}
          userId={user.id}
          onStart={() => setScreen('recording')}
        />
      )
    case 'recording':
      return (
        <RecordingScreen
          isHost={isHost}
          deviceId={deviceId}
          code={session.sessionId}
          userId={user.id}
          userName={displayName || user.name}
          onStop={stopMeeting}
          onLeave={() => setScreen('home')}
        />
      )
    case 'summary':
      return <MeetingResultPanel sessionId={session.sessionId || 'f89c1282-c45d-45b7-b3fe-1c098aa0f1c3'} />
    default:
      return (
        <HomeScreen
          user={user}
          onSignOut={handleSignOut}
          onJoin={(code) => {
            setSession({ ...EMPTY, sessionId: (code || '').trim().toLowerCase() })
            setScreen('prejoin')
          }}
          onCreate={() => setScreen('create')}
        />
      )
  }
}