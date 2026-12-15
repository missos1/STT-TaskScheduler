import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import MeetingPopup from './components/popup/MeetingPopup'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <MeetingPopup />
  </StrictMode>,
)
