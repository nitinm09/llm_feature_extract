import React from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useApi } from '../components/useApi'
import { UrgencyBadge, ChannelBadge, ScoreBadge } from '../components/Badge'

export default function UserDetail() {
  const { userId } = useParams()
  const { data, loading } = useApi(`/api/users/${userId}`)
  const navigate = useNavigate()

  if (loading) return <div className="loading"><span className="spinner" />Loading user profile...</div>
  if (!data) return <div className="loading">User not found</div>

  const { preferences: pref, insights, cohort, nudge, events, traditional: trad } = data

  return (
    <div>
      <div className="page-header">
        <div style={{display: 'flex', gap: 16, alignItems: 'center'}}>
          <button className="btn" onClick={() => navigate(-1)}>← Back</button>
          <div>
            <h2>User Profile: {userId}</h2>
            <p>{pref?.home_city || 'Unknown'} • {pref?.preferred_platform || ''} • {events?.length || 0} events</p>
          </div>
        </div>
      </div>

      {/* Before vs After comparison for this user */}
      {nudge && (
        <div className="comparison-grid" style={{marginBottom: 24}}>
          <div className="comparison-panel before">
            <div className="comparison-label before">❌ TRADITIONAL</div>
            <div className="detail-row">
              <span className="detail-label">Segment</span>
              <span className="detail-value">{trad?.segment_name || 'General'}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Channel</span>
              <span className="detail-value">📧 Email</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Timing</span>
              <span className="detail-value">Weekly batch</span>
            </div>
            <div style={{marginTop: 12}}>
              <div className="old-msg">{trad?.generic_campaign_message || 'Plan your next trip with TravelPlan.'}</div>
            </div>
          </div>
          <div className="comparison-arrow">→</div>
          <div className="comparison-panel after">
            <div className="comparison-label after">✅ AGENT-POWERED</div>
            <div className="detail-row">
              <span className="detail-label">Micro-Cohort</span>
              <span className="detail-value">{cohort?.micro_cohort?.replace(/_/g, ' ')}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Channel</span>
              <span className="detail-value"><ChannelBadge channel={nudge.channel} /></span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Timing</span>
              <span className="detail-value" style={{color: '#3fb950'}}>{nudge.send_timing}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Priority</span>
              <span className="detail-value" style={{color: '#58a6ff', fontWeight: 700}}>{nudge.priority_score}</span>
            </div>
            <div style={{marginTop: 12}}>
              <div className="nudge-msg">{nudge.personalized_message}</div>
            </div>
            {nudge.upsell_opportunity && nudge.upsell_opportunity !== 'null' && (
              <div style={{marginTop: 8, fontSize: 12, color: '#a371f7'}}>
                💡 Upsell: {nudge.upsell_opportunity}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="user-detail-grid">
        {/* Agent Insights */}
        {insights && insights.length > 0 && (
          <div className="card">
            <div className="card-title" style={{marginBottom: 12}}>🤖 Agent Insights (Latest Session)</div>
            {(() => {
              const latest = insights[0]
              return (
                <>
                  <div className="detail-row">
                    <span className="detail-label">Travel Intent</span>
                    <span className="detail-value">{latest.travel_intent}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Budget Segment</span>
                    <span className="detail-value">{latest.budget_segment}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Destination Type</span>
                    <span className="detail-value">{latest.destination_type}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Booking Readiness</span>
                    <span className="detail-value">
                      {latest.booking_readiness_score && <ScoreBadge score={latest.booking_readiness_score} />}
                    </span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Price Sensitivity</span>
                    <span className="detail-value">{latest.price_sensitivity}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Travel Style</span>
                    <span className="detail-value">{latest.preferred_travel_style}</span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Churn Risk</span>
                    <span className="detail-value"><UrgencyBadge urgency={latest.churn_risk} /></span>
                  </div>
                  <div className="detail-row">
                    <span className="detail-label">Decision Factors</span>
                    <span className="detail-value" style={{fontSize: 12}}>
                      {latest.key_decision_factors}
                    </span>
                  </div>
                  <div style={{marginTop: 12}}>
                    <div style={{fontSize: 12, color: '#8b949e', marginBottom: 6}}>Recommended Nudge:</div>
                    <div className="nudge-msg">{latest.recommended_nudge}</div>
                  </div>
                  {latest.upsell_opportunity && latest.upsell_opportunity !== 'null' && (
                    <div style={{marginTop: 8}}>
                      <div style={{fontSize: 12, color: '#8b949e', marginBottom: 6}}>Upsell Opportunity:</div>
                      <div style={{fontSize: 13, color: '#a371f7'}}>{latest.upsell_opportunity}</div>
                    </div>
                  )}
                </>
              )
            })()}
          </div>
        )}

        {/* User Preferences */}
        {pref && (
          <div className="card">
            <div className="card-title" style={{marginBottom: 12}}>📋 User Preferences (Historical)</div>
            <div className="detail-row">
              <span className="detail-label">Home City</span>
              <span className="detail-value">{pref.home_city}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Destinations Explored</span>
              <span className="detail-value" style={{fontSize: 12}}>{pref.explored_destinations}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Cabin Class</span>
              <span className="detail-value">{pref.preferred_cabin_class}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Avg Flight Price</span>
              <span className="detail-value">₹{parseInt(pref.avg_flight_price_viewed || 0).toLocaleString()}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Star Rating Pref</span>
              <span className="detail-value">{pref.avg_star_rating_preference} ★</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Preferred Room</span>
              <span className="detail-value">{pref.preferred_room_type}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Total Bookings</span>
              <span className="detail-value">{pref.total_bookings}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Total Spend</span>
              <span className="detail-value">₹{parseInt(pref.total_spend_inr || 0).toLocaleString()}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Spend Tier</span>
              <span className="detail-value">{pref.spend_tier}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Conversion Rate</span>
              <span className="detail-value">{pref.conversion_rate_pct}%</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Traveller Type</span>
              <span className="detail-value">{pref.traveller_type}</span>
            </div>
            <div className="detail-row">
              <span className="detail-label">Payment</span>
              <span className="detail-value">{pref.preferred_payment_method}</span>
            </div>
          </div>
        )}
      </div>

      {/* Event Timeline */}
      <div className="card" style={{marginTop: 16}}>
        <div className="card-title" style={{marginBottom: 12}}>📜 Event Timeline ({events?.length || 0} events)</div>
        <div style={{maxHeight: 400, overflowY: 'auto'}}>
          {events && events.map((e, i) => {
            let props = {}
            try { props = JSON.parse(e.event_properties || '{}') } catch {}
            const dest = props.destination || props.hotel_name || props.airline || ''
            const price = props.price_inr || props.price_per_night_inr || props.total_amount_inr || ''
            return (
              <div key={i} className="event-item">
                <span style={{fontSize: 11, color: '#6e7681', minWidth: 130}}>{e.event_timestamp}</span>
                <span className="event-type-badge">{e.event_type}</span>
                {dest && <span style={{color: '#58a6ff'}}>{dest}</span>}
                {price && <span style={{color: '#3fb950'}}>₹{parseInt(price).toLocaleString()}</span>}
                <span style={{color: '#6e7681', fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis'}}>
                  {e.event_properties?.substring(0, 100)}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
