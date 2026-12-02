from datetime import datetime, timezone
from uuid import uuid4

from werkzeug.security import check_password_hash, generate_password_hash

from .extensions import db


def utc_now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def new_id():
    return uuid4().hex


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.String(36), primary_key=True, default=new_id)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    class_name = db.Column("className", db.String(120), nullable=False, default="")
    role = db.Column(db.String(16), nullable=False, default="user", index=True)
    phone = db.Column(db.String(32), nullable=False, default="")
    dormitory = db.Column(db.String(120), nullable=False, default="")
    is_active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)

    def set_password(self, raw_password: str):
        self.password_hash = generate_password_hash(raw_password, method="scrypt")

    def verify_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)

    def to_dict(self):
        return {
            "id": self.id,
            "username": self.username,
            "name": self.name,
            "className": self.class_name,
            "role": self.role,
            "phone": self.phone,
            "dormitory": self.dormitory,
        }


class Punch(db.Model):
    __tablename__ = "punches"
    __table_args__ = (db.UniqueConstraint("user_id", "date", name="uq_punch_user_date"),)

    id = db.Column(db.String(36), primary_key=True, default=new_id)
    user_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    punch_date = db.Column("date", db.Date, nullable=False, index=True)
    temp = db.Column(db.Float, nullable=False)
    status = db.Column(db.String(40), nullable=False)
    note = db.Column(db.String(500), nullable=False, default="")
    details = db.Column(db.JSON, nullable=False, default=dict)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)

    def to_dict(self):
        return {
            "id": self.id,
            **(self.details or {}),
            "userId": self.user_id,
            "date": self.punch_date.isoformat(),
            "temp": self.temp,
            "status": self.status,
            "note": self.note,
            "createdAt": self.created_at.replace(tzinfo=timezone.utc).isoformat(),
        }


class Notice(db.Model):
    __tablename__ = "notices"

    id = db.Column(db.String(36), primary_key=True, default=new_id)
    title = db.Column(db.String(160), nullable=False)
    body = db.Column(db.String(3000), nullable=False, default="")
    pinned = db.Column(db.Boolean, nullable=False, default=False)
    time = db.Column(db.String(40), nullable=False, default=lambda: utc_now().date().isoformat())
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)

    def to_dict(self):
        return {
            "id": self.id,
            "title": self.title,
            "body": self.body,
            "pinned": self.pinned,
            "time": self.time,
        }


class LegacyRecord(db.Model):
    """Stores the original app's extension collections without exposing SQL tables per feature."""
    __tablename__ = "legacy_records"
    __table_args__ = (
        db.UniqueConstraint("collection", "record_id", name="uq_legacy_collection_record"),
        db.Index("ix_legacy_collection_owner", "collection", "owner_id"),
    )

    pk = db.Column(db.Integer, primary_key=True, autoincrement=True)
    collection = db.Column(db.String(40), nullable=False)
    record_id = db.Column(db.String(120), nullable=False)
    owner_id = db.Column(db.String(36), db.ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    payload = db.Column(db.JSON, nullable=False)
    created_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    updated_at = db.Column(db.DateTime, nullable=False, default=utc_now, onupdate=utc_now)

    def to_dict(self):
        result = dict(self.payload or {})
        if self.collection == "resetRequests":
            for key in ("receiptHash", "tempPassword", "temporaryPassword"):
                result.pop(key, None)
        result["id"] = self.record_id
        if self.owner_id and not result.get("userId"):
            result["userId"] = self.owner_id
        return result


class LoginAttempt(db.Model):
    __tablename__ = "login_attempts"

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    username = db.Column(db.String(80), nullable=False, index=True)
    ip_address = db.Column(db.String(64), nullable=False, index=True)
    failures = db.Column(db.Integer, nullable=False, default=0)
    window_started_at = db.Column(db.DateTime, nullable=False, default=utc_now)
    locked_until = db.Column(db.DateTime, nullable=True)
