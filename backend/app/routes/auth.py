from datetime import timedelta
import re, secrets, hashlib, hmac
from sqlalchemy.exc import IntegrityError
from ..security import authenticated, admin_only, current_user
from ..models import LegacyRecord, new_id

from flask import Blueprint, current_app, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from sqlalchemy import and_

from ..errors import APIError
from ..extensions import db
from ..models import LoginAttempt, User, utc_now
from ..validation import json_body, required_text

bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@bp.post("/login")
def login():
    body = json_body()
    username = required_text(body.get("username"), "账号", 80)
    password = body.get("password")
    if not isinstance(password, str) or not password or len(password) > 256:
        raise APIError("账号或密码错误", 401)

    ip = request.remote_addr or "unknown"
    now = utc_now()
    attempt = LoginAttempt.query.filter_by(username=username, ip_address=ip).first()
    if attempt and attempt.locked_until and attempt.locked_until > now:
        raise APIError("登录尝试次数过多，请稍后再试", 429)

    user = User.query.filter_by(username=username).first()
    if not user or not user.is_active or not user.verify_password(password):
        if not attempt:
            attempt = LoginAttempt(username=username, ip_address=ip, failures=0, window_started_at=now)
            db.session.add(attempt)
        if (now - attempt.window_started_at).total_seconds() > 900:
            attempt.failures = 0
            attempt.window_started_at = now
        attempt.failures += 1
        if attempt.failures >= 5:
            attempt.locked_until = now + timedelta(minutes=15)
        db.session.commit()
        raise APIError("账号或密码错误", 401)

    if attempt:
        db.session.delete(attempt)
        db.session.commit()

    token = create_access_token(
        identity=user.id,
        additional_claims={"role": user.role, "credentialVersion": credential_version(user)},
        expires_delta=timedelta(hours=current_app.config["JWT_HOURS"]),
    )
    return {"accessToken": token, "tokenType": "Bearer", "expiresIn": current_app.config["JWT_HOURS"] * 3600, "user": user.to_dict()}


@bp.get("/me")
@jwt_required()
def me():
    user = db.session.get(User, get_jwt_identity())
    if not user or not user.is_active:
        raise APIError("登录状态无效，请重新登录", 401)
    return {"user": user.to_dict()}


def credential_version(user):
    return hashlib.sha256(user.password_hash.encode()).hexdigest()


def new_password(value):
    if not isinstance(value, str) or not 8 <= len(value) <= 128 or not re.search(r"[A-Za-z]", value) or not re.search(r"[0-9]", value) or re.search(r"\s", value):
        raise APIError("新密码须为8–128位，含字母和数字且无空格", 400)
    return value


@bp.post("/register")
def register():
    body = json_body()
    username = required_text(body.get("username"), "学号", 80)
    if not re.fullmatch(r"202[34][0-9]{4}", username):
        raise APIError("学号格式错误", 400)
    phone = required_text(body.get("phone"), "手机号", 32)
    if not re.fullmatch(r"1[0-9]{10}", phone):
        raise APIError("手机号格式错误", 400)
    user = User(username=username, name=required_text(body.get("name"), "姓名", 100), class_name=required_text(body.get("className"), "班级", 120), phone=phone, dormitory=str(body.get("dormitory", ""))[:120], role="user")
    user.set_password(new_password(body.get("password")))
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("账号已存在", 409)
    return {"user": user.to_dict()}, 201


@bp.post("/change-password")
@authenticated
def change_password():
    body = json_body()
    user = current_user()
    old = body.get("oldPassword")
    if not isinstance(old, str) or len(old)>256 or not user.verify_password(old):
        raise APIError("原密码错误", 400)
    password = new_password(body.get("newPassword"))
    if old == password:
        raise APIError("新密码不能与原密码相同", 400)
    user.set_password(password)
    db.session.commit()
    return {"ok": True}


@bp.post("/reset-request")
def reset_request():
    body = json_body()
    username = required_text(body.get("username"), "账号", 80)
    phone = str(body.get("phone", ""))[:32]
    receipt = secrets.token_urlsafe(24)
    digest = hashlib.sha256(receipt.encode()).hexdigest()
    user = User.query.filter_by(username=username, role="user", is_active=True).first()
    if user and user.phone and hmac.compare_digest(user.phone, phone):
        existing = LegacyRecord.query.filter_by(collection="resetRequests", owner_id=user.id).all()
        if not any(r.payload.get("status")=="pending" for r in existing):
            rid = new_id()
            db.session.add(LegacyRecord(collection="resetRequests", record_id=rid, owner_id=user.id, payload={"id":rid,"studentId":user.id,"sno":user.username,"name":user.name,"className":user.class_name,"phoneMatched":True,"reason":str(body.get("reason", ""))[:500],"status":"pending","createdAt":utc_now().isoformat(),"receiptHash":digest}))
            db.session.commit()
    return {"receipt":receipt,"message":"如资料匹配且没有待处理申请，申请将提交。请保存查询码或联系辅导员。"}, 202


@bp.post("/reset-status")
def reset_status():
    body = json_body()
    receipt = required_text(body.get("receipt"), "查询码", 100)
    digest = hashlib.sha256(receipt.encode()).hexdigest()
    for row in LegacyRecord.query.filter_by(collection="resetRequests").all():
        if hmac.compare_digest(row.payload.get("receiptHash", ""), digest):
            return {"status":row.payload.get("status", "pending")}
    return {"status":"unknown"}


@bp.post("/reset-review/<rid>")
@admin_only
def reset_review(rid):
    body = json_body()
    row = LegacyRecord.query.filter_by(collection="resetRequests", record_id=rid).first()
    if not row or row.payload.get("status") != "pending":
        raise APIError("申请不存在或已处理", 409)
    if body.get("decision") not in {"approved","rejected"}:
        raise APIError("处理状态错误", 400)
    user = db.session.get(User, row.owner_id)
    if not user or user.role != "user":
        raise APIError("学生不存在", 404)
    result = {"status":body["decision"]}
    if body["decision"] == "approved":
        # Only disclose once, to the authenticated administrator after manual identity verification.
        if body.get("verified") is not True:
            raise APIError("请先人工核实学生身份", 400)
        password = secrets.token_urlsafe(18) + "A1"
        user.set_password(password)
        result["temporaryPassword"] = password
    row.payload = {**row.payload, "status":body["decision"], "handledAt":utc_now().isoformat()}
    db.session.commit()
    return result
