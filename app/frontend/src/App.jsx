import React, { useState } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import EventStream from './pages/EventStream'
import TraditionalSegments from './pages/TraditionalSegments'
import MicroCohorts from './pages/MicroCohorts'
import Pipeline from './pages/Pipeline'
import Comparison from './pages/Comparison'
import UserDetail from './pages/UserDetail'

const NAV_ITEMS = [
  { path: '/', label: 'Event Stream', icon: '📡' },
  { path: '/traditional', label: 'Traditional (Before)', icon: '📊' },
  { path: '/micro-cohorts', label: 'Micro-Cohorts (After)', icon: '🎯' },
  { path: '/comparison', label: 'Before vs After', icon: '⚡' },
  { path: '/pipeline', label: 'Run Pipeline', icon: '⚙️' },
]

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <h1>TPL Personalization</h1>
          <p>Agent-Powered Feature Extraction</p>
        </div>
        {NAV_ITEMS.map(item => (
          <div
            key={item.path}
            className={`nav-item ${location.pathname === item.path ? 'active' : ''}`}
            onClick={() => navigate(item.path)}
          >
            <span className="nav-icon">{item.icon}</span>
            {item.label}
          </div>
        ))}
      </aside>
      <main className="main-content">
        <Routes>
          <Route path="/" element={<EventStream />} />
          <Route path="/traditional" element={<TraditionalSegments />} />
          <Route path="/micro-cohorts" element={<MicroCohorts />} />
          <Route path="/comparison" element={<Comparison />} />
          <Route path="/pipeline" element={<Pipeline />} />
          <Route path="/user/:userId" element={<UserDetail />} />
        </Routes>
      </main>
    </div>
  )
}
