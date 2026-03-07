import React from 'react'
import { useApi } from '../components/useApi'
import { useNavigate } from 'react-router-dom'

export default function EventStream() {
  const stats = useApi('/api/events/stats')
  const byType = useApi('/api/events/by-type')
  const recent = useApi('/api/events/recent')
  const navigate = useNavigate()

  return (
    <div>
      <div className="page-header">
        <h2>📡 Live Event Stream</h2>
        <p>Raw user events flowing from the TravelPlan app via Zerobus Ingest</p>
      </div>

      {stats.data && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-value">{parseInt(stats.data.total_events).toLocaleString()}</div>
            <div className="stat-label">Total Events</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.data.total_users}</div>
            <div className="stat-label">Unique Users</div>
          </div>
          <div className="stat-card">
            <div className="stat-value">{stats.data.total_sessions}</div>
            <div className="stat-label">Sessions</div>
          </div>
          <div className="stat-card">
            <div className="stat-value" style={{fontSize: 16}}>{stats.data.last_event}</div>
            <div className="stat-label">Latest Event</div>
          </div>
        </div>
      )}

      <div style={{display: 'grid', gridTemplateColumns: '280px 1fr', gap: 16}}>
        <div className="card">
          <div className="card-title">Events by Type</div>
          {byType.data && byType.data.map(row => (
            <div key={row.event_type} style={{
              display: 'flex', justifyContent: 'space-between', padding: '6px 0',
              borderBottom: '1px solid #21262d', fontSize: 13,
            }}>
              <span>{row.event_type}</span>
              <span style={{color: '#58a6ff', fontWeight: 600}}>{row.count}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Recent Events</span>
            <button className="btn" onClick={recent.refresh}>↻ Refresh</button>
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>User</th>
                  <th>City</th>
                  <th>Platform</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {recent.data && recent.data.map((e, i) => (
                  <tr key={i}>
                    <td style={{fontSize: 11, color: '#8b949e', whiteSpace: 'nowrap'}}>{e.event_timestamp}</td>
                    <td><span className="event-type-badge">{e.event_type}</span></td>
                    <td>
                      <a href="#" onClick={(ev) => { ev.preventDefault(); navigate(`/user/${e.user_id}`) }}
                         style={{fontSize: 12}}>{e.user_id.substring(0, 18)}</a>
                    </td>
                    <td>{e.city}</td>
                    <td>{e.platform}</td>
                    <td style={{maxWidth: 250}}>{e.event_properties?.substring(0, 80)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
