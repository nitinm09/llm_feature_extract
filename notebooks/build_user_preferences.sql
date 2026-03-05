-- Databricks notebook source
-- MAGIC %md
-- MAGIC # Build User Preferences (Silver Layer)
-- MAGIC Extracts user preferences from raw MMT app events into `features.user_preferences`

-- COMMAND ----------

USE CATALOG mmt_feature_extract_catalog;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Create user_preferences table

-- COMMAND ----------

CREATE OR REPLACE TABLE features.user_preferences AS

WITH parsed_events AS (
  SELECT
    user_id,
    session_id,
    event_type,
    event_timestamp,
    platform,
    device_type,
    city,
    event_properties
  FROM raw.user_events
  WHERE event_type NOT IN ('app_open', 'app_close')
    AND user_id NOT LIKE 'user_abc%'  -- exclude test records
),

-- Destinations explored and searched
destination_interest AS (
  SELECT
    user_id,
    COLLECT_SET(event_properties:destination) AS explored_destinations,
    COUNT(*) AS destination_explore_count
  FROM parsed_events
  WHERE event_type IN ('destination_explore', 'flight_search', 'hotel_search')
    AND event_properties:destination IS NOT NULL
  GROUP BY user_id
),

-- Flight preferences from searches and views
flight_prefs AS (
  SELECT
    user_id,
    ROUND(AVG(CAST(event_properties:price_inr AS DOUBLE)), 0) AS avg_flight_price_viewed,
    MIN(CAST(event_properties:price_inr AS INT)) AS min_flight_price_viewed,
    MAX(CAST(event_properties:price_inr AS INT)) AS max_flight_price_viewed,
    COLLECT_SET(event_properties:airline) AS airlines_viewed,
    MODE(event_properties:cabin_class) AS preferred_cabin_class,
    ROUND(AVG(CAST(event_properties:stops AS DOUBLE)), 1) AS avg_stops_preference,
    COUNT(*) AS flights_viewed_count
  FROM parsed_events
  WHERE event_type = 'flight_view'
    AND event_properties:price_inr IS NOT NULL
  GROUP BY user_id
),

-- Hotel preferences from views
hotel_prefs AS (
  SELECT
    user_id,
    ROUND(AVG(CAST(event_properties:price_per_night_inr AS DOUBLE)), 0) AS avg_hotel_price_viewed,
    MIN(CAST(event_properties:price_per_night_inr AS INT)) AS min_hotel_price_viewed,
    MAX(CAST(event_properties:price_per_night_inr AS INT)) AS max_hotel_price_viewed,
    ROUND(AVG(CAST(event_properties:star_rating AS DOUBLE)), 1) AS avg_star_rating_preference,
    MODE(event_properties:room_type) AS preferred_room_type,
    MODE(event_properties:meal_plan) AS preferred_meal_plan,
    COLLECT_SET(event_properties:hotel_name) AS hotels_viewed,
    ROUND(AVG(CAST(event_properties:user_rating AS DOUBLE)), 1) AS min_acceptable_rating,
    COUNT(*) AS hotels_viewed_count
  FROM parsed_events
  WHERE event_type = 'hotel_view'
    AND event_properties:price_per_night_inr IS NOT NULL
  GROUP BY user_id
),

-- Booking history
booking_history AS (
  SELECT
    user_id,
    COUNT(*) AS total_bookings,
    COLLECT_SET(event_properties:destination) AS booked_destinations,
    COLLECT_SET(event_properties:flight_airline) AS booked_airlines,
    COLLECT_SET(event_properties:hotel_name) AS booked_hotels,
    ROUND(AVG(CAST(event_properties:total_amount_inr AS DOUBLE)), 0) AS avg_booking_amount,
    SUM(CAST(event_properties:total_amount_inr AS DOUBLE)) AS total_spend_inr
  FROM parsed_events
  WHERE event_type = 'booking_confirmed'
  GROUP BY user_id
),

-- Payment preferences
payment_prefs AS (
  SELECT
    user_id,
    MODE(event_properties:payment_method) AS preferred_payment_method,
    COUNT(CASE WHEN event_properties:payment_status = 'success' THEN 1 END) AS successful_payments,
    COUNT(CASE WHEN event_properties:payment_status = 'failed' THEN 1 END) AS failed_payments
  FROM parsed_events
  WHERE event_type = 'payment_attempt'
  GROUP BY user_id
),

-- Search preferences from flight_search
search_prefs AS (
  SELECT
    user_id,
    MODE(event_properties:trip_type) AS preferred_trip_type,
    MODE(event_properties:traveller_type) AS traveller_type,
    ROUND(AVG(CAST(event_properties:adults AS DOUBLE)), 0) AS avg_adults,
    ROUND(AVG(CAST(event_properties:children AS DOUBLE)), 0) AS avg_children
  FROM parsed_events
  WHERE event_type = 'flight_search'
  GROUP BY user_id
),

-- Session engagement
engagement AS (
  SELECT
    user_id,
    COUNT(DISTINCT session_id) AS total_sessions,
    COUNT(*) AS total_events,
    COUNT(CASE WHEN event_type = 'flight_compare' THEN 1 END) AS flight_comparisons,
    COUNT(CASE WHEN event_type = 'hotel_compare' THEN 1 END) AS hotel_comparisons,
    COUNT(CASE WHEN event_type = 'add_to_wishlist' THEN 1 END) AS wishlist_additions,
    COUNT(CASE WHEN event_type = 'session_abandoned' THEN 1 END) AS abandoned_sessions,
    MODE(platform) AS preferred_platform,
    MODE(device_type) AS preferred_device
  FROM parsed_events
  GROUP BY user_id
),

-- User base info
user_base AS (
  SELECT DISTINCT
    user_id,
    FIRST_VALUE(city) OVER (PARTITION BY user_id ORDER BY event_timestamp DESC) AS home_city,
    MIN(event_timestamp) OVER (PARTITION BY user_id) AS first_seen,
    MAX(event_timestamp) OVER (PARTITION BY user_id) AS last_seen
  FROM parsed_events
)

SELECT
  ub.user_id,
  ub.home_city,
  ub.first_seen,
  ub.last_seen,

  -- Destination preferences
  di.explored_destinations,
  di.destination_explore_count,
  bh.booked_destinations,

  -- Flight preferences
  fp.avg_flight_price_viewed,
  fp.min_flight_price_viewed,
  fp.max_flight_price_viewed,
  fp.airlines_viewed,
  fp.preferred_cabin_class,
  fp.avg_stops_preference,
  fp.flights_viewed_count,
  bh.booked_airlines,

  -- Hotel preferences
  hp.avg_hotel_price_viewed,
  hp.min_hotel_price_viewed,
  hp.max_hotel_price_viewed,
  hp.avg_star_rating_preference,
  hp.preferred_room_type,
  hp.preferred_meal_plan,
  hp.hotels_viewed,
  hp.min_acceptable_rating,
  hp.hotels_viewed_count,
  bh.booked_hotels,

  -- Travel style
  sp.preferred_trip_type,
  sp.traveller_type,
  sp.avg_adults,
  sp.avg_children,

  -- Booking & payment
  COALESCE(bh.total_bookings, 0) AS total_bookings,
  COALESCE(bh.avg_booking_amount, 0) AS avg_booking_amount,
  COALESCE(bh.total_spend_inr, 0) AS total_spend_inr,
  pp.preferred_payment_method,
  COALESCE(pp.successful_payments, 0) AS successful_payments,
  COALESCE(pp.failed_payments, 0) AS failed_payments,

  -- Engagement
  eng.total_sessions,
  eng.total_events,
  eng.flight_comparisons,
  eng.hotel_comparisons,
  eng.wishlist_additions,
  eng.abandoned_sessions,
  eng.preferred_platform,
  eng.preferred_device,

  -- Derived metrics
  ROUND(COALESCE(bh.total_bookings, 0) * 100.0 / NULLIF(eng.total_sessions, 0), 1) AS conversion_rate_pct,
  CASE
    WHEN COALESCE(bh.total_spend_inr, 0) > 50000 THEN 'high'
    WHEN COALESCE(bh.total_spend_inr, 0) > 20000 THEN 'medium'
    WHEN COALESCE(bh.total_spend_inr, 0) > 0 THEN 'low'
    ELSE 'none'
  END AS spend_tier,
  CASE
    WHEN eng.hotel_comparisons + eng.flight_comparisons > 3 THEN 'high'
    WHEN eng.hotel_comparisons + eng.flight_comparisons > 1 THEN 'medium'
    ELSE 'low'
  END AS price_sensitivity,

  CURRENT_TIMESTAMP() AS computed_at

FROM user_base ub
LEFT JOIN destination_interest di ON ub.user_id = di.user_id
LEFT JOIN flight_prefs fp ON ub.user_id = fp.user_id
LEFT JOIN hotel_prefs hp ON ub.user_id = hp.user_id
LEFT JOIN booking_history bh ON ub.user_id = bh.user_id
LEFT JOIN payment_prefs pp ON ub.user_id = pp.user_id
LEFT JOIN search_prefs sp ON ub.user_id = sp.user_id
LEFT JOIN engagement eng ON ub.user_id = eng.user_id;

-- COMMAND ----------

-- MAGIC %md
-- MAGIC ## Verify results

-- COMMAND ----------

SELECT COUNT(*) AS total_users FROM features.user_preferences;

-- COMMAND ----------

SELECT spend_tier, COUNT(*) AS users, ROUND(AVG(total_bookings), 1) AS avg_bookings, ROUND(AVG(avg_booking_amount), 0) AS avg_amount
FROM features.user_preferences
GROUP BY spend_tier
ORDER BY avg_amount DESC;

-- COMMAND ----------

SELECT user_id, home_city, explored_destinations, preferred_cabin_class, avg_star_rating_preference, spend_tier, conversion_rate_pct, traveller_type
FROM features.user_preferences
WHERE total_bookings > 0
LIMIT 10;
