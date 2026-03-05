-- Databricks notebook source
-- MAGIC %md
-- MAGIC # Micro-Cohort Builder & Nudge Queue
-- MAGIC Combines agent-extracted insights with user preferences to create micro-cohorts
-- MAGIC and a prioritized nudge queue. Run after the agent feature extraction pipeline.

-- COMMAND ----------

USE CATALOG mmt_feature_extract_catalog;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 1: Traditional Segments (the "before" — for comparison)

-- COMMAND ----------

CREATE OR REPLACE TABLE features.traditional_segments AS
WITH user_events_parsed AS (
  SELECT
    user_id,
    event_type,
    event_properties,
    event_properties:destination AS destination,
    CAST(event_properties:price_inr AS DOUBLE) AS flight_price,
    CAST(event_properties:price_per_night_inr AS DOUBLE) AS hotel_price,
    CAST(event_properties:star_rating AS INT) AS star_rating
  FROM raw.user_events
  WHERE user_id NOT LIKE 'user_abc%'
),
user_agg AS (
  SELECT
    user_id,
    COLLECT_SET(destination) AS searched_destinations,
    AVG(flight_price) AS avg_flight_price,
    AVG(hotel_price) AS avg_hotel_price,
    AVG(star_rating) AS avg_star_rating,
    COUNT(CASE WHEN event_type = 'booking_confirmed' THEN 1 END) AS bookings,
    COUNT(CASE WHEN event_type = 'flight_search' THEN 1 END) AS searches
  FROM user_events_parsed
  GROUP BY user_id
)
SELECT
  user_id,
  searched_destinations,
  CASE
    WHEN ARRAY_CONTAINS(searched_destinations, 'Goa') THEN 'Goa Searchers'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Manali') OR ARRAY_CONTAINS(searched_destinations, 'Shimla') THEN 'Hill Station Seekers'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Dubai') OR ARRAY_CONTAINS(searched_destinations, 'Bangkok') OR ARRAY_CONTAINS(searched_destinations, 'Singapore') THEN 'International Travellers'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Maldives') OR ARRAY_CONTAINS(searched_destinations, 'Bali') THEN 'Beach Lovers'
    ELSE 'General Travellers'
  END AS segment_name,
  CASE
    WHEN ARRAY_CONTAINS(searched_destinations, 'Goa') THEN 'Goa flights starting at Rs 2,999! Book now on MakeMyTrip.'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Manali') OR ARRAY_CONTAINS(searched_destinations, 'Shimla') THEN 'Escape to the hills! Manali & Shimla packages from Rs 7,999.'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Dubai') OR ARRAY_CONTAINS(searched_destinations, 'Bangkok') OR ARRAY_CONTAINS(searched_destinations, 'Singapore') THEN 'International getaways from Rs 14,999. Fly with top airlines!'
    WHEN ARRAY_CONTAINS(searched_destinations, 'Maldives') OR ARRAY_CONTAINS(searched_destinations, 'Bali') THEN 'Beach paradise awaits! Maldives & Bali deals this season.'
    ELSE 'Plan your next trip with MakeMyTrip. Exclusive deals inside!'
  END AS generic_campaign_message,
  'email' AS campaign_channel,
  'batch_weekly' AS send_frequency,
  bookings, searches,
  ROUND(avg_flight_price, 0) AS avg_flight_price,
  ROUND(avg_hotel_price, 0) AS avg_hotel_price,
  CURRENT_TIMESTAMP() AS segmented_at
FROM user_agg;

-- COMMAND ----------

SELECT segment_name, COUNT(*) AS users, FIRST(generic_campaign_message) AS message
FROM features.traditional_segments GROUP BY segment_name ORDER BY users DESC;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 2: Micro-Cohorts (agent-powered)

-- COMMAND ----------

CREATE OR REPLACE TABLE features.micro_cohorts AS
WITH latest_insights AS (
  SELECT *,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY extracted_at DESC) AS rn
  FROM features.user_event_insights
  WHERE travel_intent IS NOT NULL
),
enriched AS (
  SELECT
    li.user_id, li.session_id,
    li.travel_intent, li.budget_segment, li.destination_type,
    li.booking_readiness_score, li.price_sensitivity,
    li.preferred_travel_style, li.churn_risk,
    li.recommended_nudge, li.upsell_opportunity,
    li.key_decision_factors, li.session_start, li.session_end, li.extracted_at,
    up.home_city, up.total_bookings AS historical_bookings,
    up.total_spend_inr AS historical_spend,
    up.preferred_cabin_class, up.avg_star_rating_preference,
    up.preferred_platform, up.conversion_rate_pct,
    up.abandoned_sessions, up.explored_destinations,
    ts.segment_name AS traditional_segment,
    ts.generic_campaign_message AS traditional_message
  FROM latest_insights li
  LEFT JOIN features.user_preferences up ON li.user_id = up.user_id
  LEFT JOIN features.traditional_segments ts ON li.user_id = ts.user_id
  WHERE li.rn = 1
)
SELECT
  user_id, session_id, home_city,
  travel_intent, budget_segment, destination_type,
  booking_readiness_score, price_sensitivity,
  preferred_travel_style, churn_risk, key_decision_factors,

  CASE
    WHEN booking_readiness_score >= 0.8 AND churn_risk = 'low' THEN 'hot_lead_confident'
    WHEN booking_readiness_score >= 0.8 AND churn_risk IN ('medium', 'high') THEN 'hot_lead_at_risk'
    WHEN booking_readiness_score >= 0.5 AND travel_intent = 'planning' THEN 'active_planner'
    WHEN booking_readiness_score >= 0.5 AND travel_intent = 'price_checking' THEN 'price_watcher'
    WHEN travel_intent = 'exploring' AND churn_risk = 'high' THEN 'window_shopper_churning'
    WHEN travel_intent = 'exploring' THEN 'early_explorer'
    WHEN booking_readiness_score < 0.3 THEN 'casual_browser'
    ELSE 'engaged_undecided'
  END AS micro_cohort,

  CASE
    WHEN booking_readiness_score >= 0.8 AND churn_risk IN ('medium', 'high') THEN 'critical'
    WHEN booking_readiness_score >= 0.8 THEN 'high'
    WHEN travel_intent = 'price_checking' THEN 'high'
    WHEN travel_intent = 'planning' THEN 'medium'
    WHEN travel_intent = 'exploring' AND churn_risk = 'high' THEN 'medium'
    ELSE 'low'
  END AS urgency,

  CASE
    WHEN booking_readiness_score >= 0.8 AND preferred_platform IN ('android', 'ios') THEN 'push_notification'
    WHEN booking_readiness_score >= 0.8 THEN 'whatsapp'
    WHEN churn_risk = 'high' THEN 'push_notification'
    WHEN travel_intent = 'price_checking' THEN 'in_app_banner'
    WHEN travel_intent = 'planning' THEN 'email'
    ELSE 'email'
  END AS recommended_channel,

  CASE
    WHEN booking_readiness_score >= 0.8 AND churn_risk IN ('medium', 'high') THEN 'within_30_min'
    WHEN booking_readiness_score >= 0.8 THEN 'within_1_hour'
    WHEN travel_intent = 'price_checking' THEN 'on_price_drop'
    WHEN churn_risk = 'high' THEN 'within_2_hours'
    ELSE 'next_morning'
  END AS send_timing,

  recommended_nudge AS agent_nudge,
  upsell_opportunity,
  traditional_segment, traditional_message,
  historical_bookings, historical_spend,
  preferred_platform, conversion_rate_pct, explored_destinations,
  extracted_at,
  CURRENT_TIMESTAMP() AS cohort_assigned_at
FROM enriched;

-- COMMAND ----------

SELECT micro_cohort, urgency, COUNT(*) AS users,
  ROUND(AVG(booking_readiness_score), 2) AS avg_readiness
FROM features.micro_cohorts
GROUP BY micro_cohort, urgency
ORDER BY CASE urgency WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Step 3: Nudge Queue

-- COMMAND ----------

CREATE OR REPLACE TABLE features.nudge_queue AS
SELECT
  UUID() AS nudge_id,
  user_id, micro_cohort, urgency,
  agent_nudge AS personalized_message,
  upsell_opportunity,
  recommended_channel AS channel,
  send_timing,
  ROUND(
    booking_readiness_score * 40 +
    CASE churn_risk WHEN 'high' THEN 30 WHEN 'medium' THEN 15 ELSE 0 END +
    CASE urgency WHEN 'critical' THEN 30 WHEN 'high' THEN 20 WHEN 'medium' THEN 10 ELSE 0 END
  , 0) AS priority_score,
  CASE send_timing
    WHEN 'within_30_min' THEN TIMESTAMPADD(MINUTE, 30, CURRENT_TIMESTAMP())
    WHEN 'within_1_hour' THEN TIMESTAMPADD(HOUR, 1, CURRENT_TIMESTAMP())
    WHEN 'within_2_hours' THEN TIMESTAMPADD(HOUR, 2, CURRENT_TIMESTAMP())
    WHEN 'on_price_drop' THEN NULL
    ELSE TIMESTAMPADD(HOUR, 12, CURRENT_TIMESTAMP())
  END AS send_by,
  'pending' AS status,
  traditional_segment, traditional_message,
  home_city, travel_intent, budget_segment, destination_type,
  booking_readiness_score, price_sensitivity, churn_risk,
  preferred_travel_style, key_decision_factors,
  CURRENT_TIMESTAMP() AS queued_at
FROM features.micro_cohorts
WHERE agent_nudge IS NOT NULL
ORDER BY priority_score DESC;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Results: Before vs After Comparison

-- COMMAND ----------

SELECT
  user_id, home_city,
  traditional_segment AS old_segment,
  SUBSTRING(traditional_message, 1, 60) AS old_message,
  micro_cohort AS new_cohort,
  urgency,
  channel,
  SUBSTRING(personalized_message, 1, 80) AS new_message,
  priority_score
FROM features.nudge_queue
ORDER BY priority_score DESC
LIMIT 15;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Summary Stats

-- COMMAND ----------

SELECT
  channel, urgency, COUNT(*) AS nudges,
  ROUND(AVG(priority_score), 0) AS avg_priority
FROM features.nudge_queue
GROUP BY channel, urgency
ORDER BY avg_priority DESC;
