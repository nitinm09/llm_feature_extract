import React, { useState } from 'react'
import { useApi } from '../components/useApi'
import { UrgencyBadge, ChannelBadge, ScoreBadge } from '../components/Badge'
import { useNavigate } from 'react-router-dom'

const COHORT_INFO = {
  hot_lead_confident: { emoji: '🔥', desc: 'High readiness, low churn — close the deal' },
  hot_lead_at_risk: { emoji: '🚨', desc: 'Ready to book but might leave — act NOW' },
  active_planner: { emoji: '📋', desc: 'Actively planning, needs a nudge to commit' },
  price_watcher: { emoji: '💰', desc: 'Comparing prices, trigger on price drop' },
  window_shopper_churning: { emoji: '👀', desc: 'Browsing but losing interest — re-engage' },
  early_explorer: { emoji: '🗺️', desc: 'Just starting to explore — inspire them' },
  engaged_undecided: { emoji: '🤔', desc: 'Interested but hasn\'t committed to a direction' },
  casual_browser: { emoji: '😴', desc: 'Low engagement — light touch only' },
}

export default function MicroCohorts() {
  const cohorts = useApi('/api/cohorts/micro')
  const [tab, setTab] = useState('cohorts')
  const [selectedCohort, setSelectedCohort] = useState(null)
  const users = useApi(selectedCohort
    ? `/api/cohorts/micro/users?cohort=${encodeURIComponent(selectedCohort)}`
    : '/api/cohorts/micro/users')
  const nudges = useApi('/api/nudges/queue')
  const navigate = useNavigate()

  return (
    <div>
      <div className="page-header">
        <h2>🎯 Agent-Powered Micro-Cohorts</h2>
        <p>The "after" — LLM-extracted intent signals driving personalized, timely engagement</p>
      </div>

      <div className="card" style={{background: '#0d2117', borderColor: '#238636'}}>
        <div style={{display: 'flex', gap: 8, alignItems: 'center'}}>
          <span style={{fontSize: 20}}>✅</span>
          <div>
            <div style={{fontWeight: 600, color: '#3fb950'}}>How this is different</div>
            <div style={{fontSize: 13, color: '#8b949e'}}>
              Unique message per user • Right channel (push/WhatsApp/email) •
              Intent + readiness + churn risk scoring • Sent within minutes, not weeks
            </div>
          </div>
        </div>
      </div>

      <div className="tab-bar">
        <div className={`tab ${tab === 'cohorts' ? 'active' : ''}`} onClick={() => setTab('cohorts')}>Cohort Overview</div>
        <div className={`tab ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>User Details</div>
        <div className={`tab ${tab === 'nudges' ? 'active' : ''}`} onClick={() => setTab('nudges')}>Nudge Queue</div>
      </div>

      {tab === 'cohorts' && (
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12}}>
          {cohorts.data && cohorts.data.map(c => {
            const info = COHORT_INFO[c.micro_cohort] || { emoji: '📌', desc: '' }
            return (
              <div key={`${c.micro_cohort}-${c.urgency}`}
                onClick={() => { setSelectedCohort(c.micro_cohort); setTab('users') }}
                className="card" style={{cursor: 'pointer', transition: 'all 0.15s'}}>
                <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                  <span style={{fontSize: 28}}>{info.emoji}</span>
                  <UrgencyBadge urgency={c.urgency} />
                </div>
                <div style={{fontSize: 16, fontWeight: 700, marginTop: 8}}>
                  {c.micro_cohort.replace(/_/g, ' ')}
                </div>
                <div style={{fontSize: 12, color: '#8b949e', marginTop: 4}}>{info.desc}</div>
                <div style={{display: 'flex', gap: 16, marginTop: 12}}>
                  <div>
                    <div style={{fontSize: 24, fontWeight: 700, color: '#58a6ff'}}>{c.user_count}</div>
                    <div style={{fontSize: 11, color: '#8b949e'}}>Users</div>
                  </div>
                  <div>
                    <div style={{fontSize: 24, fontWeight: 700, color: '#3fb950'}}>{(parseFloat(c.avg_readiness) * 100).toFixed(0)}%</div>
                    <div style={{fontSize: 11, color: '#8b949e'}}>Avg Readiness</div>
                  </div>
                  <div>
                    <div style={{fontSize: 14, fontWeight: 600, marginTop: 6}}><ChannelBadge channel={c.primary_channel} /></div>
                    <div style={{fontSize: 11, color: '#8b949e', marginTop: 4}}>{c.timing}</div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {tab === 'users' && (
        <div className="card">
          <div className="card-header">
            <span className="card-title">
              {selectedCohort ? `Users in "${selectedCohort.replace(/_/g, ' ')}"` : 'All Users'}
            </span>
            {selectedCohort && (
              <button className="btn" onClick={() => setSelectedCohort(null)}>Show All</button>
            )}
          </div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>City</th>
                  <th>Cohort</th>
                  <th>Urgency</th>
                  <th>Intent</th>
                  <th>Readiness</th>
                  <th>Churn</th>
                  <th>Channel</th>
                  <th>Agent Nudge</th>
                </tr>
              </thead>
              <tbody>
                {users.data && users.data.map(u => (
                  <tr key={u.user_id}>
                    <td>
                      <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/user/${u.user_id}`) }}
                         style={{fontSize: 12}}>{u.user_id}</a>
                    </td>
                    <td>{u.home_city}</td>
                    <td style={{fontSize: 12}}>{u.micro_cohort?.replace(/_/g, ' ')}</td>
                    <td><UrgencyBadge urgency={u.urgency} /></td>
                    <td>{u.travel_intent}</td>
                    <td>{u.booking_readiness_score && <ScoreBadge score={u.booking_readiness_score} />}</td>
                    <td><UrgencyBadge urgency={u.churn_risk} /></td>
                    <td><ChannelBadge channel={u.recommended_channel} /></td>
                    <td style={{maxWidth: 200}}>{u.agent_nudge?.substring(0, 80)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'nudges' && (
        <div className="card">
          <div className="card-title" style={{marginBottom: 16}}>Nudge Queue — Ordered by Priority</div>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Priority</th>
                  <th>User</th>
                  <th>Cohort</th>
                  <th>Urgency</th>
                  <th>Channel</th>
                  <th>Timing</th>
                  <th>Personalized Message</th>
                </tr>
              </thead>
              <tbody>
                {nudges.data && nudges.data.map((n, i) => (
                  <tr key={i}>
                    <td style={{fontWeight: 700, color: '#58a6ff', fontSize: 16}}>{n.priority_score}</td>
                    <td>
                      <a href="#" onClick={(e) => { e.preventDefault(); navigate(`/user/${n.user_id}`) }}
                         style={{fontSize: 12}}>{n.user_id}</a>
                    </td>
                    <td style={{fontSize: 12}}>{n.micro_cohort?.replace(/_/g, ' ')}</td>
                    <td><UrgencyBadge urgency={n.urgency} /></td>
                    <td><ChannelBadge channel={n.channel} /></td>
                    <td style={{fontSize: 12}}>{n.send_timing}</td>
                    <td style={{maxWidth: 300}}>
                      <div className="nudge-msg">{n.personalized_message}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
