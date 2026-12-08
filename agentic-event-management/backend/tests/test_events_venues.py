from datetime import timedelta

from tests.conftest import future


def payload(venue_id, **kw):
    start = future(5, 10)
    base = {"title": "Cloud Meetup", "description": "talks", "category": "Meetup",
            "start_time": start.isoformat(), "end_time": (start + timedelta(hours=2)).isoformat(),
            "venue_id": venue_id, "capacity": 20}
    return base | kw


def test_only_admin_creates_events(client, admin_h, user_h, venue):
    assert client.post("/api/events", json=payload(venue.id), headers=user_h).status_code == 403
    r = client.post("/api/events", json=payload(venue.id), headers=admin_h)
    assert r.status_code == 201 and r.json()["spots_left"] == 20


def test_capacity_cannot_exceed_venue(client, admin_h, venue):
    r = client.post("/api/events", json=payload(venue.id, capacity=venue.capacity + 1), headers=admin_h)
    assert r.status_code == 422 and "exceeds venue capacity" in r.json()["detail"]


def test_venue_conflict_is_rejected_but_back_to_back_is_fine(client, admin_h, venue):
    assert client.post("/api/events", json=payload(venue.id), headers=admin_h).status_code == 201
    start = future(5, 11)  # overlaps 10-12
    r = client.post("/api/events", json=payload(venue.id, title="Overlap", start_time=start.isoformat(),
                    end_time=(start + timedelta(hours=1)).isoformat()), headers=admin_h)
    assert r.status_code == 409
    start = future(5, 12)  # starts exactly when the first ends
    r = client.post("/api/events", json=payload(venue.id, title="Next", start_time=start.isoformat(),
                    end_time=(start + timedelta(hours=1)).isoformat()), headers=admin_h)
    assert r.status_code == 201


def test_end_before_start_is_422(client, admin_h, venue):
    s = future(5, 10)
    r = client.post("/api/events", json=payload(venue.id, end_time=(s - timedelta(hours=1)).isoformat()), headers=admin_h)
    assert r.status_code == 422


def test_search_and_filter(client, user_h, make_event):
    make_event("Generative AI Workshop", category="Workshop")
    make_event("Cloud Meetup", category="Meetup", days=4)
    r = client.get("/api/events", params={"q": "AI workshop"}, headers=user_h).json()
    assert [e["title"] for e in r["items"]] == ["Generative AI Workshop"]
    assert client.get("/api/events", params={"category": "Meetup"}, headers=user_h).json()["total"] == 1
    assert client.get("/api/events", params={"q": "maintain"}, headers=user_h).json()["total"] == 0  # "ai" must not match "maintain"


def test_update_and_cancel_event(client, admin_h, user_h, make_event):
    e = make_event(capacity=5)
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    r = client.put(f"/api/events/{e.id}", json={"capacity": 8}, headers=admin_h)
    assert r.status_code == 200 and r.json()["capacity"] == 8
    r = client.delete(f"/api/events/{e.id}", headers=admin_h)
    assert r.json()["status"] == "CANCELLED"
    regs = client.get("/api/registrations/me", headers=user_h).json()
    assert regs[0]["status"] == "CANCELLED"
    assert client.put(f"/api/events/{e.id}", json={"capacity": 9}, headers=admin_h).status_code == 409


def test_capacity_cannot_drop_below_registrations(client, admin_h, user_h, user2_h, make_event):
    e = make_event(capacity=5)
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    client.post(f"/api/events/{e.id}/register", headers=user2_h)
    assert client.put(f"/api/events/{e.id}", json={"capacity": 1}, headers=admin_h).status_code == 409


def test_venue_crud_and_availability(client, admin_h, user_h, make_event, venue):
    r = client.post("/api/venues", json={"name": "Lab 2", "location": "Block B", "capacity": 10}, headers=admin_h)
    assert r.status_code == 201
    assert client.post("/api/venues", json={"name": "Lab 2", "location": "Block B", "capacity": 10}, headers=admin_h).status_code == 409
    assert client.post("/api/venues", json={"name": "X1", "location": "Block B", "capacity": 10}, headers=user_h).status_code == 403
    e = make_event()
    r = client.get(f"/api/venues/{venue.id}/availability",
                   params={"start": e.start_time.isoformat(), "end": e.end_time.isoformat()}, headers=user_h).json()
    assert r["available"] is False and r["conflicts"][0]["event_id"] == e.id
    assert client.delete(f"/api/venues/{venue.id}", headers=admin_h).status_code == 409  # has events
