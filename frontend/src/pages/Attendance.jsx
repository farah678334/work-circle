// Attendance page.
// "My attendance" (TCP-26) is for everyone.
// "Team" (TCP-27) is only for HR, the director, admin and heads of department.

import { useState } from 'react'
import { useAuth } from '../AuthContext.jsx'
import MyAttendance from '../components/MyAttendance.jsx'
import TeamAttendance from '../components/TeamAttendance.jsx'

// The roles that may see the Team tab (the backend checks the same list)
const teamRoles = ['hr', 'director', 'admin', 'head']

export default function Attendance() {
  const { user } = useAuth()
  const canSeeTeam = teamRoles.includes(user.role)

  const [tab, setTab] = useState('mine') // 'mine' or 'team'

  return (
    <div className="page attendance-page">
      <h1>Attendance</h1>

      {/* Staff only have one view, so they get no tabs at all */}
      {canSeeTeam && (
        <div className="tabs" role="tablist">
          <button
            role="tab"
            aria-selected={tab === 'mine'}
            className={tab === 'mine' ? 'tab active' : 'tab'}
            onClick={() => setTab('mine')}
          >
            My attendance
          </button>
          <button
            role="tab"
            aria-selected={tab === 'team'}
            className={tab === 'team' ? 'tab active' : 'tab'}
            onClick={() => setTab('team')}
          >
            Team
          </button>
        </div>
      )}

      {canSeeTeam && tab === 'team' ? <TeamAttendance /> : <MyAttendance />}
    </div>
  )
}
