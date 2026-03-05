import React from 'react'

export function UrgencyBadge({ urgency }) {
  const cls = {
    critical: 'badge-critical', high: 'badge-high',
    medium: 'badge-medium', low: 'badge-low',
  }[urgency] || 'badge-low'
  return <span className={`badge ${cls}`}>{urgency}</span>
}

export function ChannelBadge({ channel }) {
  const cls = {
    push_notification: 'badge-push', whatsapp: 'badge-whatsapp',
    email: 'badge-email', in_app_banner: 'badge-in_app',
  }[channel] || 'badge-low'
  const label = {
    push_notification: 'Push', whatsapp: 'WhatsApp',
    email: 'Email', in_app_banner: 'In-App',
  }[channel] || channel
  return <span className={`badge ${cls}`}>{label}</span>
}

export function ScoreBadge({ score }) {
  const s = parseFloat(score)
  const color = s >= 0.8 ? '#238636' : s >= 0.5 ? '#d29922' : '#da3633'
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: 12,
      fontSize: 11, fontWeight: 700, background: color, color: '#fff',
    }}>
      {(s * 100).toFixed(0)}%
    </span>
  )
}
