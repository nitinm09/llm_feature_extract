import React, { useState } from 'react'
import { useApi } from '../components/useApi'
import { useNavigate } from 'react-router-dom'

export default function TraditionalSegments() {
  const segments = useApi('/api/segments/traditional')
  const [selectedSegment, setSelectedSegment] = useState(null)
  const users = useApi(selectedSegment
    ? `/api/segments/traditional/users?segment=${encodeURIComponent(selectedSegment)}`
    : '/api/segments/traditional/users')
  const navigate = useNavigate()

  return (
    <div>
      <div className="page-header">
        <h2>📊 Traditional Segmentation</h2>
        <p>The "before" — rule-based segments with generic messages sent weekly via email</p>
      </div>

      <div className="card" style={{background: '#1c1c1c', borderColor: '#da3633'}}>
        <div style={{display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16}}>
          <span style={{fontSize: 20}}>⚠️</span>
          <div>
            <div style={{fontWeight: 600, color: '#f0883e'}}>Problems with this approach</div>
            <div style={{fontSize: 13, color: '#8b949e'}}>
              Same message to everyone in a segment • Weekly batch (stale by delivery) •
              No intent/readiness awareness • Email only • No personalization
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title" style={{marginBottom: 16}}>Segments</div>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12}}>
          {segments.data && segments.data.map(seg => (
            <div key={seg.segment_name}
              onClick={() => setSelectedSegment(seg.segment_name)}
              style={{
                background: selectedSegment === seg.segment_name ? '#1c2128' : '#0d1117',
                border: `1px solid ${selectedSegment === seg.segment_name ? '#58a6ff' : '#30363d'}`,
                borderRadius: 8, padding: 16, cursor: 'pointer', transition: 'all 0.15s',
              }}>
              <div style={{fontSize: 24, fontWeight: 700, color: '#da3633'}}>{seg.user_count}</div>
              <div style={{fontWeight: 600, fontSize: 14, marginTop: 4}}>{seg.segment_name}</div>
              <div className="old-msg" style={{marginTop: 8, fontSize: 12}}>{seg.campaign_message}</div>
              <div style={{fontSize: 11, color: '#6e7681', marginTop: 6}}>
                📧 {seg.channel} • 🔄 {seg.frequency}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title" style={{marginBottom: 16}}>
          Users {selectedSegment ? `in "${selectedSegment}"` : '(all)'}
          <span style={{fontSize: 12, color: '#8b949e', marginLeft: 8}}>
            — All receive the same generic message
          </span>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Segment</th>
                <th>Bookings</th>
                <th>Searches</th>
                <th>Avg Flight ₹</th>
                <th>Avg Hotel ₹</th>
                <th>Message (same for all)</th>
              </tr>
            </thead>
            <tbody>
              {users.data && users.data.map(u => (
                <tr key={u.user_id}>
                  <td>
                    <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/user/${u.user_id}`) }}
                       style={{fontSize: 12}}>{u.user_id}</a>
                  </td>
                  <td><span className="badge badge-low">{u.segment_name}</span></td>
                  <td>{u.bookings}</td>
                  <td>{u.searches}</td>
                  <td>₹{parseInt(u.avg_flight_price || 0).toLocaleString()}</td>
                  <td>₹{parseInt(u.avg_hotel_price || 0).toLocaleString()}</td>
                  <td style={{maxWidth: 200, color: '#f0883e'}}>{u.generic_campaign_message?.substring(0, 60)}...</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
