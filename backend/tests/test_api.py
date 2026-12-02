from datetime import date

from app.extensions import db
from app.models import Punch, User
from conftest import token_for


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def test_health_is_public(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_login_returns_token_and_never_returns_password(client):
    response = client.post("/api/auth/login", json={"username": "student01", "password": "student-pass-123"})
    assert response.status_code == 200
    payload = response.get_json()
    assert payload["accessToken"]
    assert payload["user"]["role"] == "user"
    assert "password" not in payload["user"]
    assert "password_hash" not in payload["user"]


def test_invalid_login_is_rejected(client):
    response = client.post("/api/auth/login", json={"username": "student01", "password": "wrong"})
    assert response.status_code == 401


def test_student_cannot_read_all_users_or_other_users_punches(client):
    student = token_for(client, "student01", "student-pass-123")
    assert client.get("/api/users", headers=auth(student)).status_code == 403
    assert client.get("/api/punches?userId=someone-else", headers=auth(student)).status_code == 403


def test_admin_can_read_users(client):
    admin = token_for(client, "admin01", "admin-pass-123")
    response = client.get("/api/users", headers=auth(admin))
    assert response.status_code == 200
    assert len(response.get_json()) == 2


def test_student_can_create_only_own_punch_and_duplicate_day_is_blocked(client, app):
    student = token_for(client, "student01", "student-pass-123")
    body = {"date": date.today().isoformat(), "temp": 36.5, "status": "健康", "note": ""}
    first = client.post("/api/punches", json=body, headers=auth(student))
    assert first.status_code == 201
    duplicate = client.post("/api/punches", json=body, headers=auth(student))
    assert duplicate.status_code == 409
    forbidden = client.post("/api/punches", json={**body, "userId": "other-user"}, headers=auth(student))
    assert forbidden.status_code == 403
    with app.app_context():
        assert Punch.query.count() == 1


def test_invalid_temperature_is_rejected(client):
    student = token_for(client, "student01", "student-pass-123")
    response = client.post("/api/punches", json={"date": date.today().isoformat(), "temp": 44, "status": "健康"}, headers=auth(student))
    assert response.status_code == 400


def test_only_admin_can_manage_notices(client):
    student = token_for(client, "student01", "student-pass-123")
    admin = token_for(client, "admin01", "admin-pass-123")
    assert client.post("/api/notices", json={"title": "公告"}, headers=auth(student)).status_code == 403
    created = client.post("/api/notices", json={"title": "公告", "body": "测试", "pinned": True}, headers=auth(admin))
    assert created.status_code == 201
    assert client.get("/api/notices", headers=auth(student)).status_code == 200


def test_legacy_collections_are_owner_scoped(client):
    student = token_for(client, "student01", "student-pass-123")
    admin = token_for(client, "admin01", "admin-pass-123")
    created = client.post("/api/meals", json={"date": "2026-12-02", "breakfast": "燕麦"}, headers=auth(student))
    assert created.status_code == 201
    assert client.get("/api/meals", headers=auth(student)).get_json()[0]["breakfast"] == "燕麦"
    assert client.get("/api/meals", headers=auth(admin)).status_code == 200


def test_student_cannot_approve_leave_or_update_reset_request(client):
    student = token_for(client, "student01", "student-pass-123")
    leave = client.post("/api/leaves", json={"date": "2026-12-02", "reason": "测试"}, headers=auth(student))
    assert leave.status_code == 201
    leave_id = leave.get_json()["id"]
    assert client.put(f"/api/leaves/{leave_id}", json={"status": "approved"}, headers=auth(student)).status_code == 403

    reset = client.post("/api/resetRequests", json={"reason": "忘记密码"}, headers=auth(student))
    assert reset.status_code == 403
    assert client.put("/api/resetRequests/fake", json={"status": "approved"}, headers=auth(student)).status_code == 403
