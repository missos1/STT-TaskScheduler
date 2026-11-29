import { useState } from 'react'
import HomeScreen from './components/join/HomeScreen'
import PreJoinScreen from './components/join/PreJoinScreen'
import WaitingRoom from './components/join/WaitingRoom'
import CreateMeeting from './components/host/CreateMeeting'
import HostWaitingRoom from './components/host/HostWaitingRoom'
import RecordingScreen from './components/transcript/RecordingScreen'
import MeetingResultPanel from './components/summary/MeetingResultPanel'
import { closeRoom } from './services/rooms'

const EMPTY = { sessionId: '', hostToken: '', userId: '', userName: '' }

export default function App() {
  const [screen, setScreen] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('demo') === 'summary' ? 'summary' : 'home'
  })
  const [isHost, setIsHost] = useState(false)
  const [deviceId, setDeviceId] = useState('')
  const [session, setSession] = useState(EMPTY)

  const stopMeeting = async () => {
    try {
      if (session.hostToken) await closeRoom(session.sessionId, session.hostToken)
    } catch (e) {
      console.error('closeRoom lỗi', e)
    }
    setScreen('summary')
  }

  switch (screen) {
    case 'prejoin':
      return (
        <PreJoinScreen
          sessionId={session.sessionId}
          onBack={() => setScreen('home')}
          onEnter={(info) => {
            setDeviceId(info.deviceId)
            setSession((s) => ({ ...s, userId: info.userId, userName: info.name }))
            setIsHost(false)
            setScreen('waiting')
          }}
        />
      )
    case 'waiting':
      return <WaitingRoom onLeave={() => setScreen('home')} onDemoStart={() => setScreen('recording')} />
    case 'create':
      return (
        <CreateMeeting
          onBack={() => setScreen('home')}
          onOpenRoom={(room) => {
            setSession({
              sessionId: room.sessionId,
              hostToken: room.hostToken,
              userId: room.userId,
              userName: room.userName,
            })
            setIsHost(true)
            setScreen('hostwait')
          }}
        />
      )
    case 'hostwait':
      return (
        <HostWaitingRoom
          code={session.sessionId}
          onStart={() => setScreen('recording')}
          onWait={() => {}}
        />
      )
    case 'recording':
      return (
        <RecordingScreen
          isHost={isHost}
          deviceId={deviceId}
          code={session.sessionId}
          userId={session.userId}
          userName={session.userName}
          onStop={stopMeeting}
          onLeave={() => setScreen('home')}
        />
      )
    case 'summary':
      return <MeetingResultPanel sessionId={session.sessionId || 'f89c1282-c45d-45b7-b3fe-1c098aa0f1c3'} />
    default:
      return (
        <HomeScreen
          onJoin={(code) => {
            setSession({ ...EMPTY, sessionId: (code || '').trim().toLowerCase() })
            setScreen('prejoin')
          }}
          onCreate={() => setScreen('create')}
        />
      )
  }
}