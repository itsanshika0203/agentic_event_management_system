def test_register_login_me(client):
    r = client.post("/api/auth/register", json={"name": "Zed", "email": "zed@test.com", "password": "Password@1"})
    assert r.status_code == 201 and r.json()["user"]["role"] == "USER"
    r = client.post("/api/auth/login", json={"email": "zed@test.com", "password": "Password@1"})
    token = r.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200 and me.json()["email"] == "zed@test.com"
    assert "password" not in me.text


def test_duplicate_email_and_bad_password(client, user):
    r = client.post("/api/auth/register", json={"name": "Alice2", "email": "ALICE@test.com", "password": "Password@1"})
    assert r.status_code == 409
    r = client.post("/api/auth/login", json={"email": "alice@test.com", "password": "wrong-password"})
    assert r.status_code == 401


def test_password_is_hashed(db, user):
    assert user.password_hash.startswith("$argon2")


def test_protected_routes_need_token(client):
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"}).status_code == 401


def test_public_signup_cannot_choose_admin_role(client):
    r = client.post("/api/auth/register", json={"name": "Eve", "email": "eve@test.com", "password": "Password@1", "role": "ADMIN"})
    assert r.json()["user"]["role"] == "USER"


def test_admin_user_management(client, admin_h, user_h, user):
    assert client.get("/api/users", headers=user_h).status_code == 403
    r = client.patch(f"/api/users/{user.id}", json={"is_active": False}, headers=admin_h)
    assert r.status_code == 200 and r.json()["is_active"] is False
    assert client.post("/api/auth/login", json={"email": "alice@test.com", "password": "Alice@12345"}).status_code == 403
