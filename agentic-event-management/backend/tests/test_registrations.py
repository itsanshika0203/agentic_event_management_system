from concurrent.futures import ThreadPoolExecutor

from app.models import Registration


def test_register_and_status(client, user_h, make_event):
    e = make_event()
    r = client.post(f"/api/events/{e.id}/register", headers=user_h)
    assert r.status_code == 201 and r.json()["status"] == "CONFIRMED" and "Confirmation" in r.json()["message"]
    ev = client.get(f"/api/events/{e.id}", headers=user_h).json()
    assert ev["is_registered"] is True and ev["registered_count"] == 1 and ev["spots_left"] == 1


def test_duplicate_registration_blocked(client, user_h, make_event):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    r = client.post(f"/api/events/{e.id}/register", headers=user_h)
    assert r.status_code == 409 and "already registered" in r.json()["detail"]


def test_capacity_enforced(client, user_h, user2_h, make_event, db):
    e = make_event(capacity=1)
    assert client.post(f"/api/events/{e.id}/register", headers=user_h).status_code == 201
    r = client.post(f"/api/events/{e.id}/register", headers=user2_h)
    assert r.status_code == 409 and r.json()["code"] == "capacity_full"


def test_cancel_then_reregister_reuses_row(client, user_h, make_event, db):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    assert client.delete(f"/api/events/{e.id}/register", headers=user_h).json()["status"] == "CANCELLED"
    assert client.delete(f"/api/events/{e.id}/register", headers=user_h).status_code == 404
    assert client.post(f"/api/events/{e.id}/register", headers=user_h).status_code == 201
    assert db.query(Registration).count() == 1


def test_cannot_register_for_cancelled_or_past_event(client, admin_h, user_h, make_event):
    e = make_event()
    client.delete(f"/api/events/{e.id}", headers=admin_h)
    assert client.post(f"/api/events/{e.id}/register", headers=user_h).status_code == 409
    past = make_event("Old", days=-2)
    assert client.post(f"/api/events/{past.id}/register", headers=user_h).status_code == 409


def test_only_admin_sees_participants(client, admin_h, user_h, make_event):
    e = make_event()
    client.post(f"/api/events/{e.id}/register", headers=user_h)
    assert client.get(f"/api/events/{e.id}/registrations", headers=user_h).status_code == 403
    rows = client.get(f"/api/events/{e.id}/registrations", headers=admin_h).json()
    assert rows[0]["user_email"] == "alice@test.com"


def test_concurrent_registrations_never_oversell(client, make_event, db):
    from app.core.security import create_access_token
    from app.services import user_service
    from app.models.user import ROLE_USER
    e = make_event(capacity=3)
    users = [user_service.ensure_user(db, f"U{i}", f"u{i}@t.com", "Password@1", ROLE_USER) for i in range(8)]
    heads = [{"Authorization": f"Bearer {create_access_token(u.id, u.role)}"} for u in users]
    with ThreadPoolExecutor(8) as ex:
        codes = list(ex.map(lambda h: client.post(f"/api/events/{e.id}/register", headers=h).status_code, heads))
    assert codes.count(201) == 3 and codes.count(409) == 5
