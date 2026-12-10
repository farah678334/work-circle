// The frame around every page after login: sidebar on the left, page on the right.
// On phones the sidebar becomes a top bar with a "Menu" button.

import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../AuthContext.jsx'

// The sidebar links. Add new pages here.
// (No Meetings page: video calls start from the "Video call" button in each chat.)
const links = [
  { to: '/chats', label: 'Chats' },
  { to: '/files', label: 'Files' },
  { to: '/attendance', label: 'Attendance' },
  { to: '/complaints', label: 'Complaints' },
]

// How each role is written in the sidebar ("hr" must be "HR", not "Hr")
const roleLabels = {
  staff: 'Staff',
  head: 'Head',
  hr: 'HR',
  director: 'Director',
  admin: 'Admin',
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false) // only used on phones

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <div className="layout">
      <aside className={menuOpen ? 'sidebar open' : 'sidebar'}>
        <div className="sidebar-top">
          <span className="brand">Work Circle</span>
          <button className="menu-button" onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? 'Close' : 'Menu'}
          </button>
        </div>

        <nav className="nav">
          {links.map((link) => (
            // NavLink adds the "active" class to the link of the current page
            <NavLink key={link.to} to={link.to} onClick={() => setMenuOpen(false)}>
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="user-box">
          <div className="user-name">{user.full_name}</div>
          <div className="user-meta">
            <span className="role">{roleLabels[user.role] || user.role}</span>
            {/* departments can be empty, so "?." avoids a crash */}
            {user.departments?.name && <span> · {user.departments.name}</span>}
          </div>
          <button className="logout-button" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </aside>

      <main className="content">
        {/* The current page (Chats, Files, ...) is shown here */}
        <Outlet />
      </main>
    </div>
  )
}
