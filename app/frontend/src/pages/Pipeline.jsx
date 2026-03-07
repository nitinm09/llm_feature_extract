import React, { useState } from 'react'
import { useApi } from '../components/useApi'

export default function Pipeline() {
  const watermark = useApi('/api/pipeline/watermark')
  const pending = useApi('/api/pipeline/pending')
  const [running, setRunning] = useState({})
  const [runResults, setRunResults] = useState([])
  const [pollInterval, setPollInterval] = useState(null)

  const runPipeline = async (pipeline) => {
    setRunning(prev => ({ ...prev, [pipeline]: true }))
    try {
      const resp = await fetch('/api/pipeline/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pipeline }),
      })
      const results = await resp.json()
      setRunResults(results)

      // Poll for completion
      const runIds = results.filter(r => r.run_id).map(r => r.run_id)
      if (runIds.length > 0) {
        const interval = setInterval(async () => {
          const statuses = await Promise.all(
            runIds.map(id => fetch(`/api/pipeline/run/${id}`).then(r => r.json()))
          )
          const allDone = statuses.every(s =>
            s.state === 'TERMINATED' || s.state === 'SKIPPED' || s.state === 'INTERNAL_ERROR'
          )
          setRunResults(prev => prev.map((r, i) => ({
            ...r,
            state: statuses[i]?.state,
            result_state: statuses[i]?.result_state,
          })))
          if (allDone) {
            clearInterval(interval)
            setRunning({})
            watermark.refresh()
            pending.refresh()
          }
        }, 5000)
        setPollInterval(interval)
      }
    } catch (e) {
      setRunResults([{ pipeline, status: 'error', error: e.message }])
      setRunning(prev => ({ ...prev, [pipeline]: false }))
    }
  }

  const wm = watermark.data?.[0]
  const isAnyRunning = Object.values(running).some(Boolean)

  return (
    <div>
      <div className="page-header">
        <h2>⚙️ Run Pipeline</h2>
        <p>Generate new events, run the agent pipeline, and build micro-cohorts — see incremental processing in action</p>
      </div>

      {/* Pipeline visualization */}
      <div className="card">
        <div className="card-title" style={{marginBottom: 16}}>Pipeline Flow</div>
        <div className="pipeline-steps">
          <div className="pipeline-step">
            <div className="pipeline-step-label">📡 Zerobus Ingest</div>
            <div className="pipeline-step-value">Raw Events</div>
          </div>
          <div className="pipeline-arrow">→</div>
          <div className="pipeline-step">
            <div className="pipeline-step-label">📊 Silver Layer</div>
            <div className="pipeline-step-value">User Preferences</div>
          </div>
          <div className="pipeline-arrow">→</div>
          <div className="pipeline-step active">
            <div className="pipeline-step-label">🤖 Agent Pipeline</div>
            <div className="pipeline-step-value">LLM Feature Extraction</div>
          </div>
          <div className="pipeline-arrow">→</div>
          <div className="pipeline-step">
            <div className="pipeline-step-label">🎯 Micro-Cohorts</div>
            <div className="pipeline-step-value">Cohort + Nudge Queue</div>
          </div>
        </div>
      </div>

      {/* Status */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value" style={{color: pending.data?.pending_events > 0 ? '#d29922' : '#3fb950'}}>
            {pending.data?.pending_events || '0'}
          </div>
          <div className="stat-label">Pending Events</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{pending.data?.pending_users || '0'}</div>
          <div className="stat-label">Pending Users</div>
        </div>
        <div className="stat-card">
          <div className="stat-value" style={{fontSize: 16}}>{wm?.last_processed_timestamp || '-'}</div>
          <div className="stat-label">Last Watermark</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{wm?.events_processed || '0'}</div>
          <div className="stat-label">Total Processed</div>
        </div>
      </div>

      {/* Actions */}
      <div className="card">
        <div className="card-title" style={{marginBottom: 16}}>Pipeline Actions</div>
        <div style={{display: 'flex', gap: 12, flexWrap: 'wrap'}}>
          <button className="btn btn-primary"
            disabled={isAnyRunning}
            onClick={() => runPipeline('user_preferences')}>
            {running.user_preferences ? <><span className="spinner" />Running...</> : '📊 Build User Preferences'}
          </button>
          <button className="btn btn-primary"
            disabled={isAnyRunning}
            onClick={() => runPipeline('agent_extraction')}>
            {running.agent_extraction ? <><span className="spinner" />Running...</> : '🤖 Run Agent Extraction'}
          </button>
          <button className="btn btn-primary"
            disabled={isAnyRunning}
            onClick={() => runPipeline('micro_cohorts')}>
            {running.micro_cohorts ? <><span className="spinner" />Running...</> : '🎯 Build Micro-Cohorts'}
          </button>
          <div style={{borderLeft: '1px solid #30363d', margin: '0 8px'}} />
          <button className="btn btn-danger"
            disabled={isAnyRunning}
            onClick={() => runPipeline('all')}>
            {running.all ? <><span className="spinner" />Running All...</> : '🚀 Run All Pipelines'}
          </button>
        </div>

        {runResults.length > 0 && (
          <div style={{marginTop: 16}}>
            <div style={{fontSize: 13, fontWeight: 600, marginBottom: 8}}>Run Status:</div>
            {runResults.map((r, i) => (
              <div key={i} style={{
                display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0',
                borderBottom: '1px solid #21262d', fontSize: 13,
              }}>
                <span style={{
                  width: 10, height: 10, borderRadius: '50%',
                  background: r.result_state === 'SUCCESS' ? '#3fb950'
                    : r.state === 'RUNNING' ? '#d29922'
                    : r.status === 'error' ? '#da3633' : '#8b949e',
                  display: 'inline-block',
                }} />
                <span style={{fontWeight: 500, minWidth: 160}}>{r.pipeline}</span>
                <span style={{color: '#8b949e'}}>
                  {r.result_state || r.state || r.status}
                  {r.run_id && ` (run: ${r.run_id})`}
                </span>
                {r.error && <span style={{color: '#da3633'}}>{r.error}</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Instructions */}
      <div className="card">
        <div className="card-title" style={{marginBottom: 12}}>Demo Steps</div>
        <div style={{fontSize: 13, color: '#8b949e', lineHeight: 2}}>
          <div>1️⃣ <strong>Generate events</strong> — Run the event generator locally to push new events via Zerobus</div>
          <div style={{fontSize: 12, color: '#6e7681', marginLeft: 28, fontFamily: 'monospace'}}>
            python3 tpl_event_generator.py --journeys 20 --users 200
          </div>
          <div>2️⃣ <strong>Check pending</strong> — Refresh this page to see new pending events</div>
          <div>3️⃣ <strong>Run Agent Pipeline</strong> — Click to process new events through the LLM agent</div>
          <div>4️⃣ <strong>Build Micro-Cohorts</strong> — Generate personalized nudges from the insights</div>
          <div>5️⃣ <strong>Compare</strong> — Go to "Before vs After" tab to see the difference</div>
        </div>
      </div>
    </div>
  )
}
