import { useEffect, useRef, useState } from 'react'
import LoginScreen from './components/join/LoginScreen'
import HomeScreen from './components/join/HomeScreen'
import PreJoinScreen from './components/join/PreJoinScreen'
import WaitingRoom from './components/join/WaitingRoom'
import CreateMeeting from './components/host/CreateMeeting'
import HostWaitingRoom from './components/host/HostWaitingRoom'
import RecordingScreen from './components/transcript/RecordingScreen'
import MeetingResultPanel from './components/summary/MeetingResultPanel'
import MeetingInProgress from './components/common/MeetingInProgress'
import { getSavedUser, signIn, signOut } from './services/auth'
import { closeRoom } from './services/rooms'
import {
  focusMeetingPopup,
  getActiveMeeting,
  isExtensionEnv,
  openMeetingPopup,
  subscribeActiveMeeting,
} from './services/popup'

const EMPTY = { sessionId: '', hostToken: '' }

export default function App() {
  const [screen, setScreen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('demo') === 'summary' ? 'summary' : 'home'
  })
  const [isHost, setIsHost] = useState(false)
  const [deviceId, setDeviceId] = useState('')
  const [session, setSession] = useState(EMPTY)
  const [summarySessionId, setSummarySessionId] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [activeMeeting, setActiveMeeting] = useState(null)
  const [popupReady, setPopupReady] = useState(!isExtensionEnv())
  const [recentRefreshKey, setRecentRefreshKey] = useState(0)
  const hadActiveRef = useRef(false)

  useEffect(() => {
    getSavedUser()
      .then(setUser)
      .finally(() => setAuthReady(true))
  }, [])

  useEffect(() => {
    if (!isExtensionEnv()) return undefined
    let mounted = true
    getActiveMeeting()
      .then((meeting) => {
        if (!mounted) return
        hadActiveRef.current = Boolean(meeting)
        setActiveMeeting(meeting)
      })
      .finally(() => {
        if (mounted) setPopupReady(true)
      })

    const unsubscribe = subscribeActiveMeeting((meeting) => {
      if (!mounted) return
      const wasActive = hadActiveRef.current
      hadActiveRef.current = Boolean(meeting)
      setActiveMeeting(meeting)
      if (wasActive && !meeting) {
        setScreen('home')
        setRecentRefreshKey((k) => k + 1)
      }
    })

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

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
    setSummarySessionId('')
    setScreen('home')
  }

  const launchPopupOrFallback = async (payload, fallbackScreen) => {
    if (isExtensionEnv()) {
      const res = await openMeetingPopup(payload)
      if (res?.ok && res.meeting) {
        hadActiveRef.current = true
        setActiveMeeting(res.meeting)
        setScreen('home')
        return
      }
    }
    setScreen(fallbackScreen)
  }

  const stopMeeting = async () => {
    try {
      if (session.hostToken) {
        await closeRoom(session.sessionId, { hostUserId: user.id, hostToken: session.hostToken })
      }
    } catch (e) {
      console.error('closeRoom lỗi', e)
    }
    setSummarySessionId(session.sessionId)
    setScreen('summary')
  }

  if (!authReady || !popupReady) {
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

  if (activeMeeting) {
    return <MeetingInProgress meeting={activeMeeting} onFocus={focusMeetingPopup} />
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
            launchPopupOrFallback(
              {
                sessionId: session.sessionId,
                hostToken: '',
                isHost: false,
                deviceId: info.deviceId,
                displayName: info.name,
                title: info.title || '',
                expectedMeetCode: info.expectedMeetCode || '',
                userId: user.id,
              },
              'waiting',
            )
          }}
        />
      )
    case 'waiting':
      return <WaitingRoom onLeave={() => setScreen('home')} onDemoStart={() => setScreen('recording')} />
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
            launchPopupOrFallback(
              {
                sessionId: room.sessionId,
                hostToken: room.hostToken,
                isHost: true,
                deviceId: room.deviceId,
                displayName: user.name,
                title: room.title || '',
                userId: user.id,
              },
              'hostwait',
            )
          }}
        />
      )
    case 'hostwait':
      return (
        <HostWaitingRoom code={session.sessionId} onStart={() => setScreen('recording')} onWait={() => {}} />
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
      return (
        <MeetingResultPanel
          sessionId={summarySessionId || session.sessionId || 'f89c1282-c45d-45b7-b3fe-1c098aa0f1c3'}
          onBack={() => setScreen('home')}
        />
      )
    default:
      return (
        <HomeScreen
          user={user}
          refreshKey={recentRefreshKey}
          onSignOut={handleSignOut}
          onJoin={(code) => {
            setSession({ ...EMPTY, sessionId: (code || '').trim().toLowerCase() })
            setScreen('prejoin')
          }}
          onCreate={() => setScreen('create')}
          onOpenSummary={(sid) => {
            setSummarySessionId(sid)
            setScreen('summary')
          }}
        />
      )
  }
}