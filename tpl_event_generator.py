"""
TravelPlan App Event Generator
Simulates realistic user journeys on the TPL app and pushes events via Zerobus SDK.
"""

import os
import uuid
import json
import random
import time
from datetime import datetime, timezone
from dotenv import load_dotenv

from zerobus.sdk.sync import ZerobusSdk
from zerobus.sdk.shared import RecordType, StreamConfigurationOptions, TableProperties

load_dotenv()

# --- Configuration ---
SERVER_ENDPOINT = os.environ["ZEROBUS_SERVER_ENDPOINT"]
WORKSPACE_URL = os.environ["DATABRICKS_WORKSPACE_URL"]
CLIENT_ID = os.environ["ZEROBUS_CLIENT_ID"]
CLIENT_SECRET = os.environ["ZEROBUS_CLIENT_SECRET"]
TARGET_TABLE = os.environ["TARGET_TABLE"]

# --- Realistic TPL Data ---
CITIES = [
    "Mumbai", "Delhi", "Bangalore", "Chennai", "Kolkata", "Hyderabad",
    "Pune", "Ahmedabad", "Jaipur", "Lucknow", "Goa", "Kochi",
    "Chandigarh", "Indore", "Coimbatore", "Varanasi", "Amritsar",
]

DESTINATIONS = [
    "Goa", "Manali", "Shimla", "Rishikesh", "Udaipur", "Jaisalmer",
    "Munnar", "Ooty", "Darjeeling", "Leh", "Andaman", "Maldives",
    "Dubai", "Bangkok", "Singapore", "Bali", "Paris", "London",
    "Sri Lanka", "Nepal", "Bhutan", "Kashmir", "Meghalaya", "Coorg",
]

HOTEL_NAMES = [
    "Taj Lakefront", "Marriott Suites", "OYO Rooms", "Radisson Blu",
    "ITC Grand", "Lemon Tree", "FabHotel Prime", "Treebo Trend",
    "The Leela", "Hyatt Regency", "Holiday Inn", "Novotel",
    "Zostel Hostel", "mStays", "GoStays Premium",
]

AIRLINES = ["IndiGo", "Air India", "SpiceJet", "Vistara", "GoFirst", "AirAsia India", "Akasa Air"]

PLATFORMS = ["android", "ios", "web", "mweb"]
DEVICE_TYPES = ["mobile", "tablet", "desktop"]
APP_VERSIONS = ["8.9.1", "8.9.2", "8.10.0", "9.0.0-beta", "8.8.5"]

HOTEL_STAR_RATINGS = [2, 3, 4, 5]
ROOM_TYPES = ["Standard", "Deluxe", "Suite", "Premium", "Economy"]
MEAL_PLANS = ["Room Only", "Breakfast Included", "Half Board", "Full Board", "All Inclusive"]
CABIN_CLASSES = ["economy", "premium_economy", "business", "first"]
SORT_OPTIONS = ["price_low", "price_high", "rating", "popularity", "distance"]
FILTER_AMENITIES = ["wifi", "pool", "gym", "spa", "parking", "restaurant", "bar", "airport_shuttle"]

TRAVELLER_TYPES = ["solo", "couple", "family", "group", "business"]
PAYMENT_METHODS = ["credit_card", "debit_card", "upi", "net_banking", "wallet", "emi", "pay_later"]


def generate_user_pool(n=200):
    """Pre-generate a pool of users with consistent attributes."""
    users = []
    for _ in range(n):
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        home_city = random.choice(CITIES)
        platform = random.choice(PLATFORMS)
        device_type = "desktop" if platform == "web" else random.choice(["mobile", "tablet"])
        app_version = random.choice(APP_VERSIONS)
        preferred_destinations = random.sample(DESTINATIONS, k=random.randint(2, 5))
        traveller_type = random.choice(TRAVELLER_TYPES)
        users.append({
            "user_id": user_id,
            "home_city": home_city,
            "platform": platform,
            "device_type": device_type,
            "app_version": app_version,
            "preferred_destinations": preferred_destinations,
            "traveller_type": traveller_type,
        })
    return users


def make_event(event_type, user, session_id, properties):
    return {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "event_timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
        "user_id": user["user_id"],
        "session_id": session_id,
        "platform": user["platform"],
        "device_type": user["device_type"],
        "app_version": user["app_version"],
        "city": user["home_city"],
        "event_properties": json.dumps(properties),
    }


def generate_journey(user):
    """Generate a realistic user journey as a sequence of events."""
    session_id = f"sess_{uuid.uuid4().hex[:16]}"
    events = []
    dest = random.choice(user["preferred_destinations"])
    checkin_offset = random.randint(3, 60)
    stay_nights = random.randint(1, 7)
    num_adults = random.randint(1, 4)
    num_children = random.randint(0, 2)

    # 1. App Open
    events.append(make_event("app_open", user, session_id, {
        "entry_point": random.choice(["direct", "push_notification", "deeplink", "search_ad", "organic"]),
        "is_logged_in": True,
    }))

    # 2. Explore / Browse destinations
    num_explores = random.randint(1, 4)
    for _ in range(num_explores):
        browse_dest = random.choice(DESTINATIONS)
        events.append(make_event("destination_explore", user, session_id, {
            "destination": browse_dest,
            "section": random.choice(["trending", "top_picks", "deals", "weekend_getaway", "international"]),
            "scroll_depth_pct": random.randint(10, 100),
        }))

    # 3. Flight search
    events.append(make_event("flight_search", user, session_id, {
        "origin": user["home_city"],
        "destination": dest,
        "departure_date": f"2026-{random.randint(3,8):02d}-{random.randint(1,28):02d}",
        "return_date": f"2026-{random.randint(3,8):02d}-{random.randint(1,28):02d}" if random.random() > 0.3 else None,
        "trip_type": random.choice(["one_way", "round_trip"]),
        "adults": num_adults,
        "children": num_children,
        "cabin_class": random.choice(CABIN_CLASSES),
        "traveller_type": user["traveller_type"],
    }))

    # 4. Flight results viewed + compare
    num_results_viewed = random.randint(2, 8)
    flight_prices = []
    for _ in range(num_results_viewed):
        airline = random.choice(AIRLINES)
        price = random.randint(2500, 25000)
        flight_prices.append(price)
        events.append(make_event("flight_view", user, session_id, {
            "origin": user["home_city"],
            "destination": dest,
            "airline": airline,
            "flight_number": f"{airline[:2].upper()}{random.randint(100,999)}",
            "price_inr": price,
            "duration_mins": random.randint(60, 420),
            "stops": random.choice([0, 0, 0, 1, 1, 2]),
            "departure_time": f"{random.randint(0,23):02d}:{random.choice(['00','15','30','45'])}",
            "cabin_class": random.choice(CABIN_CLASSES),
            "sort_applied": random.choice(SORT_OPTIONS),
        }))

    # Sometimes compare flights
    if random.random() > 0.5:
        events.append(make_event("flight_compare", user, session_id, {
            "destination": dest,
            "compared_airlines": random.sample(AIRLINES, k=min(3, len(AIRLINES))),
            "price_range_inr": [min(flight_prices), max(flight_prices)],
            "comparison_criteria": random.sample(["price", "duration", "stops", "departure_time", "airline_rating"], k=3),
        }))

    # 5. Hotel search
    events.append(make_event("hotel_search", user, session_id, {
        "destination": dest,
        "checkin_date": f"2026-{random.randint(3,8):02d}-{checkin_offset:02d}" if checkin_offset <= 28 else "2026-04-15",
        "checkout_date": f"2026-{random.randint(3,8):02d}-{min(checkin_offset+stay_nights, 28):02d}",
        "rooms": random.randint(1, 3),
        "adults": num_adults,
        "children": num_children,
        "star_filter": random.sample(HOTEL_STAR_RATINGS, k=random.randint(1, 3)),
        "price_range_inr": [random.randint(500, 2000), random.randint(5000, 30000)],
        "amenity_filters": random.sample(FILTER_AMENITIES, k=random.randint(0, 4)),
        "sort_by": random.choice(SORT_OPTIONS),
    }))

    # 6. Hotel views
    num_hotels_viewed = random.randint(2, 6)
    hotel_prices = []
    for _ in range(num_hotels_viewed):
        hotel = random.choice(HOTEL_NAMES)
        price = random.randint(800, 25000)
        hotel_prices.append(price)
        events.append(make_event("hotel_view", user, session_id, {
            "destination": dest,
            "hotel_name": hotel,
            "star_rating": random.choice(HOTEL_STAR_RATINGS),
            "price_per_night_inr": price,
            "room_type": random.choice(ROOM_TYPES),
            "meal_plan": random.choice(MEAL_PLANS),
            "user_rating": round(random.uniform(3.0, 5.0), 1),
            "total_reviews": random.randint(50, 5000),
            "distance_from_center_km": round(random.uniform(0.5, 15.0), 1),
            "photos_viewed": random.randint(0, 20),
            "reviews_read": random.randint(0, 10),
        }))

    # Sometimes compare hotels
    if random.random() > 0.4:
        events.append(make_event("hotel_compare", user, session_id, {
            "destination": dest,
            "compared_hotels": random.sample(HOTEL_NAMES, k=min(3, len(HOTEL_NAMES))),
            "price_range_inr": [min(hotel_prices), max(hotel_prices)],
            "comparison_criteria": random.sample(["price", "rating", "location", "amenities", "reviews"], k=3),
        }))

    # 7. Possibly add to wishlist
    if random.random() > 0.6:
        events.append(make_event("add_to_wishlist", user, session_id, {
            "item_type": random.choice(["hotel", "flight", "package"]),
            "destination": dest,
            "item_name": random.choice(HOTEL_NAMES) if random.random() > 0.5 else f"{random.choice(AIRLINES)} flight",
        }))

    # 8. Booking decision (70% proceed, 30% abandon)
    if random.random() > 0.3:
        # Flight booking
        chosen_airline = random.choice(AIRLINES)
        flight_price = random.choice(flight_prices) if flight_prices else random.randint(3000, 15000)
        events.append(make_event("flight_booking_initiated", user, session_id, {
            "origin": user["home_city"],
            "destination": dest,
            "airline": chosen_airline,
            "price_inr": flight_price,
            "cabin_class": random.choice(CABIN_CLASSES),
            "travellers": num_adults + num_children,
            "coupon_applied": random.choice([None, "TPLFIRST", "FLYSALE", "NEWUSER500", None, None]),
        }))

        # Hotel booking
        chosen_hotel = random.choice(HOTEL_NAMES)
        hotel_price = random.choice(hotel_prices) if hotel_prices else random.randint(2000, 15000)
        events.append(make_event("hotel_booking_initiated", user, session_id, {
            "destination": dest,
            "hotel_name": chosen_hotel,
            "price_per_night_inr": hotel_price,
            "nights": stay_nights,
            "total_price_inr": hotel_price * stay_nights,
            "room_type": random.choice(ROOM_TYPES),
            "meal_plan": random.choice(MEAL_PLANS),
        }))

        # Payment (85% success, 15% fail)
        payment_method = random.choice(PAYMENT_METHODS)
        payment_success = random.random() > 0.15
        total_amount = flight_price + (hotel_price * stay_nights)

        events.append(make_event("payment_attempt", user, session_id, {
            "payment_method": payment_method,
            "total_amount_inr": total_amount,
            "currency": "INR",
            "payment_status": "success" if payment_success else "failed",
            "failure_reason": None if payment_success else random.choice(["insufficient_funds", "bank_timeout", "card_declined", "otp_expired"]),
        }))

        if payment_success:
            booking_id = f"TPL{uuid.uuid4().hex[:10].upper()}"
            events.append(make_event("booking_confirmed", user, session_id, {
                "booking_id": booking_id,
                "destination": dest,
                "total_amount_inr": total_amount,
                "flight_airline": chosen_airline,
                "hotel_name": chosen_hotel,
                "travellers": num_adults + num_children,
                "payment_method": payment_method,
            }))
    else:
        # Session abandoned
        events.append(make_event("session_abandoned", user, session_id, {
            "last_action": random.choice(["flight_view", "hotel_view", "hotel_compare", "flight_compare"]),
            "destination": dest,
            "time_spent_secs": random.randint(30, 600),
            "pages_viewed": random.randint(3, 15),
        }))

    # App close
    events.append(make_event("app_close", user, session_id, {
        "session_duration_secs": random.randint(60, 1800),
        "pages_viewed": len(events),
    }))

    return events


def main():
    import argparse
    parser = argparse.ArgumentParser(description="TravelPlan Event Generator with Zerobus")
    parser.add_argument("--users", type=int, default=200, help="Number of users in pool")
    parser.add_argument("--journeys", type=int, default=50, help="Number of user journeys to generate")
    parser.add_argument("--delay", type=float, default=0.01, help="Delay between events in seconds")
    parser.add_argument("--dry-run", action="store_true", help="Print events without sending to Zerobus")
    args = parser.parse_args()

    print(f"Generating user pool of {args.users} users...")
    user_pool = generate_user_pool(args.users)

    if args.dry_run:
        print(f"\n[DRY RUN] Generating {args.journeys} journeys...\n")
        total_events = 0
        for i in range(args.journeys):
            user = random.choice(user_pool)
            events = generate_journey(user)
            total_events += len(events)
            for e in events:
                print(f"  [{e['event_type']:30s}] user={e['user_id'][:16]}... dest={json.loads(e['event_properties']).get('destination', 'N/A')}")
            print()
        print(f"Total events: {total_events}")
        return

    print(f"Connecting to Zerobus at {SERVER_ENDPOINT}...")
    sdk = ZerobusSdk(SERVER_ENDPOINT, WORKSPACE_URL)
    table_props = TableProperties(TARGET_TABLE)
    options = StreamConfigurationOptions(record_type=RecordType.JSON)
    stream = sdk.create_stream(CLIENT_ID, CLIENT_SECRET, table_props, options)

    try:
        total_events = 0
        for i in range(args.journeys):
            user = random.choice(user_pool)
            events = generate_journey(user)

            for event in events:
                stream.ingest_record_offset(event)
                total_events += 1
                if args.delay > 0:
                    time.sleep(args.delay)

            if (i + 1) % 10 == 0:
                stream.flush()
                print(f"  Progress: {i+1}/{args.journeys} journeys, {total_events} events sent")

        stream.flush()
        print(f"\nDone! Sent {total_events} events across {args.journeys} journeys to {TARGET_TABLE}")

    finally:
        stream.close()


if __name__ == "__main__":
    main()
