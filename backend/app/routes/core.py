from datetime import datetime
from uuid import uuid4

from flask import Blueprint, request
from sqlalchemy.exc import IntegrityError

from ..errors import APIError
from ..extensions import db
from ..models import Notice, Punch, User, utc_now
from ..security import admin_only, authenticated, current_user, require_owner_or_admin
from ..validation import json_body, required_text, validate_punch, punch_details, profile_fields

bp = Blueprint("core", __name__, url_prefix="/api")


def _user_id(value):
    return str(value) if value is not None else ""


@bp.get("/users")
@admin_only
def list_users():
    return [u.to_dict() for u in User.query.order_by(User.created_at.asc()).all()]


@bp.post("/users")
@admin_only
def create_user():
    body = json_body()
    username = required_text(body.get("username"), "账号", 80)
    password = body.get("password")
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        raise APIError("初始密码长度必须为 8–128 位", 400)
    role = body.get("role", "user")
    if role != "user":
        raise APIError("此接口只能创建学生账号", 400)
    user = User(
        username=username,
        name=required_text(body.get("name"), "姓名", 100),
        class_name=str(body.get("className", ""))[:120],
        role="user",
    )
    for field, value in profile_fields(body).items():
        setattr(user, field, value)
    user.set_password(password)
    db.session.add(user)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("账号已存在", 409)
    return user.to_dict(), 201


@bp.get("/users/<user_id>")
@authenticated
def get_user(user_id):
    actor = current_user()
    user = db.session.get(User, user_id)
    if not user:
        raise APIError("用户不存在", 404)
    require_owner_or_admin(user.id, actor)
    return user.to_dict()


@bp.put("/users/<user_id>")
@authenticated
def update_user(user_id):
    actor = current_user()
    user = db.session.get(User, user_id)
    if not user:
        raise APIError("用户不存在", 404)
    require_owner_or_admin(user.id, actor)
    body = json_body()
    if "password" in body or "password_hash" in body:
        raise APIError("密码修改需使用独立认证接口", 400)
    for field, value in profile_fields(body).items():
        setattr(user, field, value)
    if actor.role == "admin" and user.role == "user" and "username" in body:
        user.username = required_text(body["username"], "账号", 80)
    allowed = {"name"}
    if actor.role == "admin":
        allowed.add("className")
    if "name" in body:
        user.name = required_text(body["name"], "姓名", 100)
    if "className" in body and "className" in allowed:
        user.class_name = str(body["className"])[:120]
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("账号已存在", 409)
    return user.to_dict()


@bp.delete("/users/<user_id>")
@admin_only
def delete_user(user_id):
    actor = current_user()
    user = db.session.get(User, user_id)
    if not user:
        raise APIError("用户不存在", 404)
    if user.role == "admin" or user.id == actor.id:
        raise APIError("不能删除管理员账号或当前账号", 403)
    db.session.delete(user)
    db.session.commit()
    return {"deleted": True}


@bp.get("/punches")
@authenticated
def list_punches():
    actor = current_user()
    requested_user = request.args.get("userId")
    if actor.role != "admin":
        if requested_user and requested_user != actor.id:
            raise APIError("只能查看自己的打卡记录", 403)
        requested_user = actor.id
    query = Punch.query
    if requested_user:
        query = query.filter_by(user_id=requested_user)
    if request.args.get("date"):
        try:
            target = datetime.strptime(request.args["date"], "%Y-%m-%d").date()
        except ValueError:
            raise APIError("日期必须使用 YYYY-MM-DD 格式", 400)
        query = query.filter_by(punch_date=target)
    return [p.to_dict() for p in query.order_by(Punch.punch_date.desc(), Punch.created_at.desc()).all()]


@bp.post("/punches")
@authenticated
def create_punch():
    actor = current_user()
    body = json_body()
    if body.get("userId") not in (None, "", actor.id) and actor.role != "admin":
        raise APIError("不能代替其他用户打卡", 403)
    owner_id = _user_id(body.get("userId")) if actor.role == "admin" and body.get("userId") else actor.id
    if not db.session.get(User, owner_id):
        raise APIError("用户不存在", 404)
    punch_date, temp, status, note = validate_punch(body)
    punch = Punch(user_id=owner_id, punch_date=punch_date, temp=temp, status=status, note=note, details=punch_details(body))
    db.session.add(punch)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("当天已完成打卡，不能重复提交", 409)
    return punch.to_dict(), 201


@bp.get("/punches/<punch_id>")
@authenticated
def get_punch(punch_id):
    actor = current_user()
    punch = db.session.get(Punch, punch_id)
    if not punch:
        raise APIError("打卡记录不存在", 404)
    require_owner_or_admin(punch.user_id, actor)
    return punch.to_dict()


@bp.put("/punches/<punch_id>")
@authenticated
def update_punch(punch_id):
    actor = current_user()
    punch = db.session.get(Punch, punch_id)
    if not punch:
        raise APIError("打卡记录不存在", 404)
    require_owner_or_admin(punch.user_id, actor)
    body = json_body()
    if body.get("userId") not in (None, "", punch.user_id):
        raise APIError("不能修改记录所属用户", 403)
    merged = {"date": punch.punch_date.isoformat(), "temp": punch.temp, "status": punch.status, "note": punch.note, **body}
    punch_date, temp, status, note = validate_punch(merged)
    punch.punch_date, punch.temp, punch.status, punch.note = punch_date, temp, status, note
    punch.details = {**(punch.details or {}), **punch_details(body)}
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("该日期已有打卡记录", 409)
    return punch.to_dict()


@bp.delete("/punches/<punch_id>")
@admin_only
def delete_punch(punch_id):
    punch = db.session.get(Punch, punch_id)
    if not punch:
        raise APIError("打卡记录不存在", 404)
    db.session.delete(punch)
    db.session.commit()
    return {"deleted": True}


@bp.get("/notices")
@authenticated
def list_notices():
    return [n.to_dict() for n in Notice.query.order_by(Notice.pinned.desc(), Notice.created_at.desc()).all()]


@bp.post("/notices")
@admin_only
def create_notice():
    body = json_body()
    notice = Notice(
        title=required_text(body.get("title"), "公告标题", 160),
        body=str(body.get("body", ""))[:3000],
        pinned=bool(body.get("pinned", False)),
        time=str(body.get("time") or utc_now().date().isoformat())[:40],
    )
    db.session.add(notice)
    db.session.commit()
    return notice.to_dict(), 201


@bp.get("/notices/<notice_id>")
@authenticated
def get_notice(notice_id):
    notice = db.session.get(Notice, notice_id)
    if not notice:
        raise APIError("公告不存在", 404)
    return notice.to_dict()


@bp.put("/notices/<notice_id>")
@admin_only
def update_notice(notice_id):
    notice = db.session.get(Notice, notice_id)
    if not notice:
        raise APIError("公告不存在", 404)
    body = json_body()
    if "title" in body:
        notice.title = required_text(body["title"], "公告标题", 160)
    if "body" in body:
        notice.body = str(body["body"])[:3000]
    if "pinned" in body:
        notice.pinned = bool(body["pinned"])
    if "time" in body:
        notice.time = str(body["time"])[:40]
    db.session.commit()
    return notice.to_dict()


@bp.delete("/notices/<notice_id>")
@admin_only
def delete_notice(notice_id):
    notice = db.session.get(Notice, notice_id)
    if not notice:
        raise APIError("公告不存在", 404)
    db.session.delete(notice)
    db.session.commit()
    return {"deleted": True}
