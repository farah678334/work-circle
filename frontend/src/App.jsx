// All the app's pages (routes) in one place.

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import Chats from './pages/Chats.jsx'
import Meetings from './pages/Meetings.jsx'
import Files from './pages/Files.jsx'
import Attendance from './pages/Attendance.jsx'
import Complaints from './pages/Complaints.jsx'
import Track from './pages/Track.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public page */}
          <Route path="/login" element={<Login />} />
          {/* Follow an anonymous request: no login needed */}
          <Route path="/track" element={<Track />} />

          {/* Pages that need login. They all share the sidebar Layout. */}
          <Route
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Navigate to="/chats" replace />} />
            <Route path="/chats" element={<Chats />} />
            {/* One open chat, e.g. /chats/1234-... (same page, chat id in the address) */}
            <Route path="/chats/:chatId" element={<Chats />} />
            <Route path="/meetings" element={<Meetings />} />
            <Route path="/files" element={<Files />} />
            {/* One open folder, e.g. /files/1234-... */}
            <Route path="/files/:folderId" element={<Files />} />
            <Route path="/attendance" element={<Attendance />} />
            <Route path="/complaints" element={<Complaints />} />
            {/* One open request, e.g. /complaints/1234-...?from=inbox */}
            <Route path="/complaints/:requestId" element={<Complaints />} />
          </Route>

          {/* Unknown address: go to Chats (which asks for login if needed) */}
          <Route path="*" element={<Navigate to="/chats" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
