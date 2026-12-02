import pytest

from app import create_app
from app.extensions import db
from app.models import User


@pytest.fixture()
def app(tmp_path):
    app = create_app({
        "TESTING": True,
        "SQLALCHEMY_DATABASE_URI": f"sqlite:///{tmp_path / 'test.db'}",
        "JWT_SECRET_KEY": "test-secret-key-that-is-long-enough-for-tests",
        "JWT_ACCESS_TOKEN_EXPIRES": 3600,
    })
    with app.app_context():
        db.create_all()
        student = User(username="student01", name="测试学生", class_name="测试班", role="user")
        student.set_password("student-pass-123")
        admin = User(username="admin01", name="测试管理员", class_name="测试班", role="admin")
        admin.set_password("admin-pass-123")
        db.session.add_all([student, admin])
        db.session.commit()
    yield app
    with app.app_context():
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()


def token_for(client, username, password):
    response = client.post("/api/auth/login", json={"username": username, "password": password})
    assert response.status_code == 200
    return response.get_json()["accessToken"]
