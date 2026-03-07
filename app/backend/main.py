import os
import json
import time
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from databricks.sdk import WorkspaceClient
from pydantic import BaseModel

app = FastAPI(title="TPL Personalization Engine")

WAREHOUSE_ID = os.environ.get("DATABRICKS_WAREHOUSE_ID", "b8677014f84029c2")
CATALOG = os.environ.get("CATALOG", "tpl_feature_extract_catalog")
NOTEBOOK_PATH = "/Users/nitin.mehta@databricks.com/tpl-feature-extract"

w = WorkspaceClient()


def execute_sql(sql: str, max_wait=120):
    """Execute SQL and return results as list of dicts."""
    resp = w.statement_execution.execute_statement(
        warehouse_id=WAREHOUSE_ID,
        statement=sql,
        wait_timeout="50s",
    )
    # Poll if needed
    elapsed = 0
    while resp.status.state.value in ("PENDING", "RUNNING") and elapsed < max_wait:
        time.sleep(3)
        elapsed += 3
        resp = w.statement_execution.get_statement(resp.statement_id)

    if resp.status.state.value != "SUCCEEDED":
        error_msg = ""
        if resp.status.error:
            error_msg = resp.status.error.message
        raise HTTPException(status_code=500, detail=f"SQL failed: {error_msg}")

    if not resp.result or not resp.result.data_array:
        return []

    columns = [col.name for col in resp.manifest.schema.columns]
    return [dict(zip(columns, row)) for row in resp.result.data_array]


# ---- Event Stream & Stats ----

@app.get("/api/events/recent")
def get_recent_events(limit: int = 50):
    rows = execute_sql(f"""
        SELECT event_id, event_type, event_timestamp, user_id, session_id,
               platform, city, event_properties
        FROM {CATALOG}.raw.user_events
        WHERE user_id NOT LIKE 'user_abc%'
        ORDER BY event_timestamp DESC
        LIMIT {limit}
    """)
    return rows


@app.get("/api/events/stats")
def get_event_stats():
    rows = execute_sql(f"""
        SELECT
            COUNT(*) AS total_events,
            COUNT(DISTINCT user_id) AS total_users,
            COUNT(DISTINCT session_id) AS total_sessions,
            MIN(event_timestamp) AS first_event,
            MAX(event_timestamp) AS last_event
        FROM {CATALOG}.raw.user_events
        WHERE user_id NOT LIKE 'user_abc%'
    """)
    return rows[0] if rows else {}


@app.get("/api/events/by-type")
def get_events_by_type():
    return execute_sql(f"""
        SELECT event_type, COUNT(*) AS count
        FROM {CATALOG}.raw.user_events
        WHERE user_id NOT LIKE 'user_abc%'
        GROUP BY event_type
        ORDER BY count DESC
    """)


# ---- Traditional Segments (Before) ----

@app.get("/api/segments/traditional")
def get_traditional_segments():
    return execute_sql(f"""
        SELECT segment_name, COUNT(*) AS user_count,
            FIRST(generic_campaign_message) AS campaign_message,
            FIRST(campaign_channel) AS channel,
            FIRST(send_frequency) AS frequency
        FROM {CATALOG}.features.traditional_segments
        GROUP BY segment_name
        ORDER BY user_count DESC
    """)


@app.get("/api/segments/traditional/users")
def get_traditional_segment_users(segment: str = None):
    where = f"WHERE segment_name = '{segment}'" if segment else ""
    return execute_sql(f"""
        SELECT user_id, segment_name, generic_campaign_message,
            campaign_channel, bookings, searches, avg_flight_price, avg_hotel_price
        FROM {CATALOG}.features.traditional_segments
        {where}
        ORDER BY bookings DESC
        LIMIT 50
    """)


# ---- Micro-Cohorts (After) ----

@app.get("/api/cohorts/micro")
def get_micro_cohorts():
    return execute_sql(f"""
        SELECT micro_cohort, urgency, COUNT(*) AS user_count,
            ROUND(AVG(booking_readiness_score), 2) AS avg_readiness,
            FIRST(recommended_channel) AS primary_channel,
            FIRST(send_timing) AS timing
        FROM {CATALOG}.features.micro_cohorts
        GROUP BY micro_cohort, urgency
        ORDER BY CASE urgency
            WHEN 'critical' THEN 1 WHEN 'high' THEN 2
            WHEN 'medium' THEN 3 ELSE 4 END,
            user_count DESC
    """)


@app.get("/api/cohorts/micro/users")
def get_micro_cohort_users(cohort: str = None):
    where = f"WHERE micro_cohort = '{cohort}'" if cohort else ""
    return execute_sql(f"""
        SELECT user_id, home_city, micro_cohort, urgency,
            travel_intent, budget_segment, destination_type,
            booking_readiness_score, price_sensitivity, churn_risk,
            recommended_channel, send_timing,
            SUBSTRING(agent_nudge, 1, 200) AS agent_nudge,
            traditional_segment,
            SUBSTRING(traditional_message, 1, 100) AS traditional_message
        FROM {CATALOG}.features.micro_cohorts
        {where}
        ORDER BY booking_readiness_score DESC
        LIMIT 50
    """)


# ---- Nudge Queue ----

@app.get("/api/nudges/queue")
def get_nudge_queue(limit: int = 30):
    return execute_sql(f"""
        SELECT nudge_id, user_id, micro_cohort, urgency,
            SUBSTRING(personalized_message, 1, 200) AS personalized_message,
            SUBSTRING(upsell_opportunity, 1, 150) AS upsell_opportunity,
            channel, send_timing, priority_score, send_by, status,
            traditional_segment,
            SUBSTRING(traditional_message, 1, 100) AS traditional_message,
            home_city, travel_intent, budget_segment, booking_readiness_score,
            churn_risk
        FROM {CATALOG}.features.nudge_queue
        ORDER BY priority_score DESC
        LIMIT {limit}
    """)


@app.get("/api/nudges/stats")
def get_nudge_stats():
    return execute_sql(f"""
        SELECT
            channel, urgency,
            COUNT(*) AS nudge_count,
            ROUND(AVG(priority_score), 0) AS avg_priority,
            ROUND(AVG(booking_readiness_score), 2) AS avg_readiness
        FROM {CATALOG}.features.nudge_queue
        GROUP BY channel, urgency
        ORDER BY avg_priority DESC
    """)


# ---- User Deep-Dive ----

@app.get("/api/users/{user_id}")
def get_user_detail(user_id: str):
    prefs = execute_sql(f"""
        SELECT * FROM {CATALOG}.features.user_preferences
        WHERE user_id = '{user_id}'
    """)
    insights = execute_sql(f"""
        SELECT * FROM {CATALOG}.features.user_event_insights
        WHERE user_id = '{user_id}'
        ORDER BY extracted_at DESC
    """)
    cohort = execute_sql(f"""
        SELECT * FROM {CATALOG}.features.micro_cohorts
        WHERE user_id = '{user_id}'
    """)
    nudge = execute_sql(f"""
        SELECT * FROM {CATALOG}.features.nudge_queue
        WHERE user_id = '{user_id}'
    """)
    events = execute_sql(f"""
        SELECT event_type, event_timestamp, event_properties
        FROM {CATALOG}.raw.user_events
        WHERE user_id = '{user_id}'
        ORDER BY event_timestamp
    """)
    traditional = execute_sql(f"""
        SELECT * FROM {CATALOG}.features.traditional_segments
        WHERE user_id = '{user_id}'
    """)
    return {
        "preferences": prefs[0] if prefs else None,
        "insights": insights,
        "cohort": cohort[0] if cohort else None,
        "nudge": nudge[0] if nudge else None,
        "events": events,
        "traditional": traditional[0] if traditional else None,
    }


# ---- Pipeline ----

@app.get("/api/pipeline/watermark")
def get_pipeline_watermark():
    return execute_sql(f"""
        SELECT * FROM {CATALOG}.features.pipeline_watermark
    """)


@app.get("/api/pipeline/pending")
def get_pending_events():
    rows = execute_sql(f"""
        SELECT COUNT(*) AS pending_events, COUNT(DISTINCT user_id) AS pending_users
        FROM {CATALOG}.features._v_new_events
    """)
    return rows[0] if rows else {"pending_events": "0", "pending_users": "0"}


class RunPipelineRequest(BaseModel):
    pipeline: str  # "agent_extraction" or "micro_cohorts" or "all"


@app.post("/api/pipeline/run")
def run_pipeline(req: RunPipelineRequest):
    """Trigger notebook runs for the pipelines."""
    notebooks = {
        "agent_extraction": f"{NOTEBOOK_PATH}/agent_feature_extraction",
        "micro_cohorts": f"{NOTEBOOK_PATH}/build_micro_cohorts",
        "user_preferences": f"{NOTEBOOK_PATH}/build_user_preferences",
    }

    if req.pipeline == "all":
        to_run = ["user_preferences", "agent_extraction", "micro_cohorts"]
    elif req.pipeline in notebooks:
        to_run = [req.pipeline]
    else:
        raise HTTPException(status_code=400, detail=f"Unknown pipeline: {req.pipeline}")

    results = []
    for name in to_run:
        try:
            run = w.jobs.submit(
                run_name=f"tpl-{name}",
                tasks=[{
                    "task_key": name,
                    "sql_task": {
                        "warehouse_id": WAREHOUSE_ID,
                        "file": {"path": notebooks[name] + ".sql"},
                    },
                }],
            )
            results.append({"pipeline": name, "run_id": run.run_id, "status": "submitted"})
        except Exception as e:
            results.append({"pipeline": name, "status": "error", "error": str(e)})

    return results


@app.get("/api/pipeline/run/{run_id}")
def get_run_status(run_id: int):
    run = w.jobs.get_run(run_id)
    return {
        "run_id": run_id,
        "state": run.state.life_cycle_state.value if run.state else "UNKNOWN",
        "result_state": run.state.result_state.value if run.state and run.state.result_state else None,
    }


# ---- Comparison ----

@app.get("/api/comparison/side-by-side")
def get_side_by_side(limit: int = 20):
    return execute_sql(f"""
        SELECT
            n.user_id, n.home_city,
            n.traditional_segment AS old_segment,
            n.traditional_message AS old_message,
            'email' AS old_channel,
            'batch_weekly' AS old_timing,
            n.micro_cohort AS new_cohort,
            n.urgency AS new_urgency,
            n.personalized_message AS new_message,
            n.channel AS new_channel,
            n.send_timing AS new_timing,
            n.priority_score,
            n.booking_readiness_score,
            n.churn_risk,
            n.travel_intent
        FROM {CATALOG}.features.nudge_queue n
        ORDER BY n.priority_score DESC
        LIMIT {limit}
    """)


# ---- Serve React Frontend ----

frontend_dir = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.exists(frontend_dir):
    app.mount("/assets", StaticFiles(directory=os.path.join(frontend_dir, "assets")), name="assets")

    @app.get("/{path:path}")
    def serve_frontend(path: str = ""):
        file_path = os.path.join(frontend_dir, path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(frontend_dir, "index.html"))
