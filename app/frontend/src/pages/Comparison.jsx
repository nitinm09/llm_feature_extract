import React, { useState } from 'react'
import { useApi } from '../components/useApi'
import { UrgencyBadge, ChannelBadge, ScoreBadge } from '../components/Badge'
import { useNavigate } from 'react-router-dom'

export default function Comparison() {
  const data = useApi('/api/comparison/side-by-side')
  const [selected, setSelected] = useState(null)
  const navigate = useNavigate()

  const user = selected ? data.data?.find(d => d.user_id === selected) : null

  return (
    <div>
      <div className="page-header">
        <h2>⚡ Before vs After — Side by Side</h2>
        <p>Same users, dramatically different experiences. Click a user to see the full comparison.</p>
      </div>

      {user && (
        <div className="comparison-grid" style={{marginBottom: 24}}>
          <div className="comparison-panel before">
            <div className="comparison-label before">❌ TRADITIONAL APPROACH</div>
            <div className="detail-row">
              <span className="detail-label">Segment</span>
              <span className="detail-value">{user.old_segment || 'General'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Channel</span>
              <span className="detail-value">📧 Email</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Timing</span>
              <span className="detail-value">Weekly batch</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Personalization</span>
              <span className="detail-value" style={{color: '#da3633'}}>None — same message to all</span>
            </div>
            <div style={{marginTop: 12}}>
              <div style={{fontSize: 12, color: '#8b949e', marginBottom: 6}}>Message sent:</div>
              <div className="old-msg">{user.old_message}</div>
            </div>
          </div>

          <div className="comparison-arrow">→</div>

          <div className="comparison-panel after">
            <div className="comparison-label after">✅ AGENT-POWERED</div>
            <div className="detail-row">
              <span className="detail-label">Micro-Cohort</span>
              <span className="detail-value">{user.new_cohort?.replace(/_/g, ' ')}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Channel</span>
              <span className="detail-value"><ChannelBadge channel={user.new_channel} /></span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Timing</span>
              <span className="detail-value" style={{color: '#3fb950'}}>{user.new_timing}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Readiness</span>
              <span className="detail-value"><ScoreBadge score={user.booking_readiness_score} /></span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Churn Risk</span>
              <span className="detail-value"><UrgencyBadge urgency={user.churn_risk} /></span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Intent</span>
              <span className="detail-value">{user.travel_intent}</span>
            </div>
            <div style={{marginTop: 12}}>
              <div style={{fontSize: 12, color: '#8b949e', marginBottom: 6}}>Personalized message:</div>
              <div className="nudge-msg">{user.new_message}</div>
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <span className="card-title">All Users — Click to Compare</span>
          <button className="btn" onClick={() => navigate('/user/' + selected)} disabled={!selected}>
            View Full Profile →
          </button>
        </div>
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>City</th>
                <th>Old Segment</th>
                <th>Old Message</th>
                <th>→</th>
                <th>New Cohort</th>
                <th>Urgency</th>
                <th>Channel</th>
                <th>Readiness</th>
                <th>Priority</th>
              </tr>
            </thead>
            <tbody>
              {data.data && data.data.map(row => (
                <tr key={row.user_id}
                    onClick={() => setSelected(row.user_id)}
                    style={{
                      cursor: 'pointer',
                      background: selected === row.user_id ? '#1c2128' : undefined,
                    }}>
                  <td style={{fontSize: 12}}>{row.user_id}</td>
                  <td>{row.home_city}</td>
                  <td style={{color: '#f0883e', fontSize: 12}}>{row.old_segment}</td>
                  <td style={{maxWidth: 150, color: '#6e7681', fontSize: 11}}>{row.old_message?.substring(0, 50)}...</td>
                  <td style={{color: '#30363d'}}>→</td>
                  <td style={{fontSize: 12, color: '#3fb950'}}>{row.new_cohort?.replace(/_/g, ' ')}</td>
                  <td><UrgencyBadge urgency={row.new_urgency} /></td>
                  <td><ChannelBadge channel={row.new_channel} /></td>
                  <td>{row.booking_readiness_score && <ScoreBadge score={row.booking_readiness_score} />}</td>
                  <td style={{fontWeight: 700, color: '#58a6ff'}}>{row.priority_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
