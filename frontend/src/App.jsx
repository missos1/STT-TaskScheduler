import { useEffect, useState } from 'react'
import LoginScreen from './components/join/LoginScreen'
import HomeScreen from './components/join/HomeScreen'
import PreJoinScreen from './components/join/PreJoinScreen'
import CreateMeeting from './components/host/CreateMeeting'
import RecordingScreen from './components/transcript/RecordingScreen'
import MeetingResultPanel from './components/summary/MeetingResultPanel'
import { getSavedUser, signIn, signOut } from './services/auth'

export default function App() {
  const [screen, setScreen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('demo') === 'summary' ? 'summary' : 'home'
  })
  const [isHost, setIsHost] = useState(false)
  const [deviceId, setDeviceId] = useState('')
  const [user, setUser] = useState(null)
  const [authReady, setAuthReady] = useState(false)

  useEffect(() => {
    getSavedUser()
      .then(setUser)
      .finally(() => setAuthReady(true))
  }, [])

  const handleSignIn = async () => {
    const u = await signIn()
    setUser(u)
  }

  const handleSignOut = async () => {
    await signOut()
    setUser(null)
    setScreen('home')
  }

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm text-stone-500">
        Đang tải…
      </div>
    )
  }

  if (!user) {
    return <LoginScreen onSignIn={handleSignIn} />
  }

  switch (screen) {
    case 'prejoin':
      return (
        <PreJoinScreen
          defaultName={user?.name}
          onBack={() => setScreen('home')}
          onEnter={(info) => {
            setDeviceId(info.deviceId)
            setIsHost(false)
            setScreen('recording')
          }}
        />
      )
    case 'create':
      return (
        <CreateMeeting
          hostName={user?.name}
          onBack={() => setScreen('home')}
          onOpenRoom={(info) => {
            if (info?.deviceId) setDeviceId(info.deviceId)
            setIsHost(true)
            setScreen('recording')
          }}
        />
      )
    case 'recording':
      return (
        <RecordingScreen
          isHost={isHost}
          deviceId={deviceId}
          userId={user?.id}
          userName={user?.name}
          onStop={() => setScreen('summary')}
          onLeave={() => setScreen('home')}
        />
      )
    case 'summary':
      return <MeetingResultPanel sessionId="f89c1282-c45d-45b7-b3fe-1c098aa0f1c3" />
    default:
      return (
        <HomeScreen
          user={user}
          onSignOut={handleSignOut}
          onJoin={() => setScreen('prejoin')}
          onCreate={() => setScreen('create')}
        />
      )
  }
}