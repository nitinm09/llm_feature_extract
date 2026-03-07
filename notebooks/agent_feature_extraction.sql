-- Databricks notebook source
-- MAGIC %md
-- MAGIC # Agent Feature Extraction Pipeline
-- MAGIC Incremental pipeline that reads new events since last run, uses an LLM agent
-- MAGIC to extract behavioral insights, and stores them in `features.user_event_insights`.
-- MAGIC
-- MAGIC **Incremental**: Uses a watermark table to track last processed timestamp.
-- MAGIC Run this notebook repeatedly — it only processes new events each time.

-- COMMAND ----------

USE CATALOG tpl_feature_extract_catalog;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 1: Watermark table for tracking last run

-- COMMAND ----------

CREATE TABLE IF NOT EXISTS features.pipeline_watermark (
  pipeline_name STRING,
  last_processed_timestamp STRING,
  last_run_at TIMESTAMP,
  events_processed BIGINT
);

-- COMMAND ----------

MERGE INTO features.pipeline_watermark AS target
USING (SELECT 'agent_feature_extraction' AS pipeline_name) AS source
ON target.pipeline_name = source.pipeline_name
WHEN NOT MATCHED THEN
  INSERT (pipeline_name, last_processed_timestamp, last_run_at, events_processed)
  VALUES ('agent_feature_extraction', '1970-01-01 00:00:00', CURRENT_TIMESTAMP(), 0);

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 2: Views for new events and session summaries

-- COMMAND ----------

CREATE OR REPLACE VIEW features._v_new_events AS
SELECT *
FROM raw.user_events
WHERE event_timestamp > (
  SELECT last_processed_timestamp
  FROM features.pipeline_watermark
  WHERE pipeline_name = 'agent_feature_extraction'
)
AND user_id NOT LIKE 'user_abc%';

-- COMMAND ----------

SELECT COUNT(*) AS new_event_count, COUNT(DISTINCT user_id) AS users_affected FROM features._v_new_events;

-- COMMAND ----------

CREATE OR REPLACE VIEW features._v_session_summaries AS
WITH session_events AS (
  SELECT
    user_id, session_id,
    COLLECT_LIST(CONCAT(event_type, ': ', event_properties)) AS event_sequence,
    COUNT(*) AS event_count,
    MIN(event_timestamp) AS session_start,
    MAX(event_timestamp) AS session_end
  FROM features._v_new_events
  GROUP BY user_id, session_id
)
SELECT
  user_id, session_id, event_count, session_start, session_end,
  CONCAT('User session with ', event_count, ' events. Event sequence:\n',
    ARRAY_JOIN(SLICE(event_sequence, 1, 25), '\n')
  ) AS session_summary
FROM session_events;

-- COMMAND ----------

SELECT user_id, session_id, event_count FROM features._v_session_summaries LIMIT 5;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 3: Agent extracts behavioral insights from each session

-- COMMAND ----------

CREATE TABLE IF NOT EXISTS features.user_event_insights (
  user_id STRING,
  session_id STRING,
  event_count INT,
  session_start STRING,
  session_end STRING,
  travel_intent STRING,
  budget_segment STRING,
  destination_type STRING,
  booking_readiness_score DOUBLE,
  price_sensitivity STRING,
  preferred_travel_style STRING,
  key_decision_factors ARRAY<STRING>,
  recommended_nudge STRING,
  churn_risk STRING,
  upsell_opportunity STRING,
  extracted_at TIMESTAMP
);

-- COMMAND ----------

INSERT INTO features.user_event_insights
WITH raw_insights AS (
  SELECT
    user_id, session_id, event_count, session_start, session_end,
    ai_query(
      'databricks-claude-sonnet-4-6',
      CONCAT(
        'You are a travel behavior analyst for TravelPlan. Analyze this user session and extract behavioral insights.\n\n',
        session_summary,
        '\n\nReturn ONLY a valid JSON object with these fields (no markdown, no code fences, no explanation):\n',
        '{"travel_intent":"planning|exploring|ready_to_book|impulse|price_checking",',
        '"budget_segment":"budget|mid_range|premium|luxury",',
        '"destination_type":"domestic_hill|domestic_beach|domestic_heritage|international_asia|international_europe|international_other",',
        '"booking_readiness_score":0.0 to 1.0,',
        '"price_sensitivity":"high|medium|low",',
        '"preferred_travel_style":"adventure|leisure|business|family_vacation|romantic",',
        '"key_decision_factors":["factor1","factor2"],',
        '"recommended_nudge":"short recommendation",',
        '"churn_risk":"high|medium|low",',
        '"upsell_opportunity":"short suggestion or null"}'
      )
    ) AS raw_response
  FROM features._v_session_summaries
),
parsed AS (
  SELECT *,
    from_json(
      raw_response,
      'STRUCT<travel_intent STRING, budget_segment STRING, destination_type STRING, booking_readiness_score DOUBLE, price_sensitivity STRING, preferred_travel_style STRING, key_decision_factors ARRAY<STRING>, recommended_nudge STRING, churn_risk STRING, upsell_opportunity STRING>'
    ) AS insights
  FROM raw_insights
)
SELECT
  user_id, session_id, event_count, session_start, session_end,
  insights.travel_intent, insights.budget_segment, insights.destination_type,
  insights.booking_readiness_score, insights.price_sensitivity,
  insights.preferred_travel_style, insights.key_decision_factors,
  insights.recommended_nudge, insights.churn_risk, insights.upsell_opportunity,
  CURRENT_TIMESTAMP() AS extracted_at
FROM parsed;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 4: Update watermark

-- COMMAND ----------

UPDATE features.pipeline_watermark
SET
  last_processed_timestamp = (SELECT MAX(event_timestamp) FROM features._v_new_events),
  last_run_at = CURRENT_TIMESTAMP(),
  events_processed = events_processed + (SELECT COUNT(*) FROM features._v_new_events)
WHERE pipeline_name = 'agent_feature_extraction';

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Results

-- COMMAND ----------

SELECT * FROM features.pipeline_watermark WHERE pipeline_name = 'agent_feature_extraction';

-- COMMAND ----------

SELECT
  user_id, travel_intent, budget_segment, destination_type,
  booking_readiness_score, price_sensitivity, preferred_travel_style,
  churn_risk, recommended_nudge
FROM features.user_event_insights
ORDER BY extracted_at DESC
LIMIT 10;

-- COMMAND ----------

SELECT
  travel_intent, COUNT(*) AS sessions,
  ROUND(AVG(booking_readiness_score), 2) AS avg_readiness
FROM features.user_event_insights
GROUP BY travel_intent
ORDER BY sessions DESC;
