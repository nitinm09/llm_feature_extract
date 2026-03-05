# MakeMyTrip — Agent-Powered Feature Extraction Demo

A Databricks demo showcasing real-time, LLM-powered user feature extraction for personalized travel engagement. Contrasts traditional batch segmentation ("before") with agent-powered micro-cohorts and nudges ("after").

**[Customer Demo Deck](https://docs.google.com/presentation/d/1KQ5iocFgUIbDHCb2NO7eVkeo05e013DD21tCFuGHBmA/edit)**
**[Live App](https://mmt-personalization-7474657883769980.aws.databricksapps.com)**
**Workspace:** `fevm-mmt-feature-extract.cloud.databricks.com`

---

## Architecture

```
mmt_event_generator.py
        |
        | Zerobus SDK (real-time streaming)
        ↓
raw.user_events  (Bronze — Delta table)
        |
        | notebooks/build_user_preferences.sql
        ↓
features.user_preferences  (Silver — aggregated preferences)
        |
        | notebooks/agent_feature_extraction.sql
        | ai_query('databricks-claude-sonnet-4-6')
        ↓
features.user_event_insights  (Gold — LLM-extracted features)
        |
        | notebooks/build_micro_cohorts.sql
        ↓
features.micro_cohorts + features.nudge_queue  (Activation)
        |
        | Databricks Apps (FastAPI + React)
        ↓
Before vs After Dashboard
```

**Catalog:** `mmt_feature_extract_catalog`
**Warehouse:** `b8677014f84029c2`

---

## Components

### 1. Event Generator (`mmt_event_generator.py`)

Simulates realistic MakeMyTrip user journeys and pushes events via the Zerobus SDK.

**User Journey:**
```
app_open → destination_explore → flight_search → flight_view →
flight_compare → hotel_search → hotel_view → hotel_compare →
booking_confirmed / booking_abandoned → app_close
```

**Usage:**
```bash
pip install -r requirements.txt

# Generate 20 journeys across 200 users (default)
python3 mmt_event_generator.py

# Custom run
python3 mmt_event_generator.py --journeys 20 --users 200 --delay 0.1

# Dry run (no Zerobus write)
python3 mmt_event_generator.py --dry-run
```

**Zerobus config** (`.env`):
```
DATABRICKS_WORKSPACE_URL=https://fevm-mmt-feature-extract.cloud.databricks.com
ZEROBUS_CLIENT_ID=<service-principal-client-id>
ZEROBUS_CLIENT_SECRET=<service-principal-secret>
TARGET_TABLE=mmt_feature_extract_catalog.raw.user_events
ZEROBUS_SERVER_ENDPOINT=https://7474657883769980.zerobus.us-east-1.cloud.databricks.com
```

---

### 2. Silver Layer (`notebooks/build_user_preferences.sql`)

Aggregates raw events into per-user preference profiles.

**Output table:** `features.user_preferences`

Key derived fields:
- `explored_destinations` — comma-separated destinations explored
- `preferred_cabin_class`, `avg_flight_price_viewed`, `avg_star_rating_preference`
- `total_bookings`, `total_spend_inr`, `spend_tier` (high / medium / low / none)
- `conversion_rate_pct`, `price_sensitivity`, `traveller_type`

---

### 3. Agent Pipeline (`notebooks/agent_feature_extraction.sql`)

Incremental LLM-based feature extraction using `ai_query()`. Uses a watermark table to process only new events since the last run.

**Output table:** `features.user_event_insights`

**Per-session features extracted by Claude Sonnet:**

| Feature | Description |
|---------|-------------|
| `travel_intent` | beach_vacation, business_trip, honeymoon, adventure, pilgrimage, etc. |
| `budget_segment` | budget, mid_range, premium, luxury |
| `booking_readiness_score` | 0.0 – 1.0 float |
| `price_sensitivity` | low, medium, high |
| `preferred_travel_style` | solo, couple, family, group |
| `churn_risk` | low, medium, high |
| `key_decision_factors` | free-text summary |
| `recommended_nudge` | personalized message from agent |
| `upsell_opportunity` | hotel upgrade, insurance, etc. |

**Watermark table:** `features.pipeline_watermark`

---

### 4. Micro-Cohorts & Nudge Queue (`notebooks/build_micro_cohorts.sql`)

Combines agent insights with user preferences to create dynamic micro-cohorts and a prioritized nudge queue.

**Traditional segments** (`features.traditional_segments`) — the "before":

| Segment | Rule |
|---------|------|
| Frequent Flyers | 3+ flight searches |
| Hotel Loyalists | 3+ hotel searches, no flights |
| Budget Travelers | avg price < ₹5,000 |
| Business Travelers | business travel intent |
| New Users | fewer than 3 events |

**Micro-cohorts** (`features.micro_cohorts`) — the "after":

| Cohort | Criteria |
|--------|----------|
| hot_lead_confident | readiness ≥ 0.8, churn = low |
| hot_lead_at_risk | readiness ≥ 0.7, churn = high |
| active_planner | readiness 0.5–0.7 |
| price_watcher | price sensitivity = high |
| window_shopper_churning | readiness < 0.4, churn = high |
| early_explorer | readiness < 0.3, churn = low |
| engaged_undecided | readiness 0.4–0.5 |
| casual_browser | everything else |

**Nudge queue** (`features.nudge_queue`):
- **Priority score** = `booking_readiness_score × 40 + churn_risk_score + urgency_score`
- **Channel selection**: push (high urgency + mobile) → WhatsApp (medium) → email (low)
- **Send timing**: immediate → evening → morning

---

### 5. Databricks App (`app/`)

Full-stack React + FastAPI app deployed as a Databricks App.

**Stack:**
- Backend: FastAPI (`app/backend/main.py`) using `WorkspaceClient` + SQL Statements API
- Frontend: React + Vite (`app/frontend/`) with dark GitHub-inspired theme
- Deployment: `databricks apps deploy --source-code-path /Workspace/Users/...`

**App tabs:**

| Tab | Description |
|-----|-------------|
| Event Stream | Live events table, stats, events-by-type chart |
| Traditional (Before) | 5 broad segments, generic messages, warning banner |
| Micro-Cohorts (After) | Cohort cards, user table, nudge queue |
| Before vs After | Side-by-side comparison — click any user |
| Run Pipeline | Pipeline visualization, trigger notebooks, poll status |

**User Detail page** (`/user/:userId`): before/after comparison panel, agent insights (latest session), historical preferences, full event timeline.

**API endpoints:**
```
GET  /api/events/recent
GET  /api/events/stats
GET  /api/events/by-type
GET  /api/segments/traditional
GET  /api/cohorts/micro
GET  /api/cohorts/micro/users
GET  /api/nudges/queue
GET  /api/nudges/stats
GET  /api/users/{user_id}
GET  /api/pipeline/watermark
GET  /api/pipeline/pending
POST /api/pipeline/run          { "pipeline": "user_preferences" | "agent_extraction" | "micro_cohorts" | "all" }
GET  /api/pipeline/run/{run_id}
GET  /api/comparison/side-by-side
```

---

## Running the Demo

```bash
# Step 1: Generate events (run locally)
python3 mmt_event_generator.py --journeys 20 --users 200

# Step 2: In the app — "Run Pipeline" tab
# Click: Build User Preferences → Run Agent Extraction → Build Micro-Cohorts
# Or: Run All Pipelines

# Step 3: Explore results
# Traditional tab: see the 5 generic segments
# Micro-Cohorts tab: see 8+ dynamic cohorts with personalized nudges
# Before vs After tab: click any user for side-by-side comparison
```

---

## Deployment

**Deploy app to Databricks:**
```bash
cd app

# Build frontend
cd frontend && npm run build && cd ..

# Upload to workspace
databricks workspace import-dir . /Workspace/Users/nitin.mehta@databricks.com/mmt-app \
  --profile fevm-mmt-feature-extract --overwrite

# Deploy
databricks apps deploy mmt-personalization \
  --source-code-path /Workspace/Users/nitin.mehta@databricks.com/mmt-app \
  --profile fevm-mmt-feature-extract
```

---

## Key Technical Notes

- **Zerobus package**: `databricks-zerobus-ingest-sdk` (not `databricks-zerobus`)
- **Timestamp format**: Use `%Y-%m-%d %H:%M:%S` (not microseconds — Rust parser limitation)
- **ai_query response**: Returns STRING, not STRUCT. Use `from_json(response, 'STRUCT<...>')` to parse
- **Incremental processing**: Views (`features._v_new_events`, `features._v_session_summaries`) are regular views, not TEMP, since each SQL API call is a separate session
- **SQL execution**: Databricks CLI v0.270+ doesn't have `databricks sql` — use `/api/2.0/sql/statements` directly; max `wait_timeout` is `50s`
