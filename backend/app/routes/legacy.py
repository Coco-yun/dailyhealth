from uuid import uuid4
import re

from flask import Blueprint, request
from sqlalchemy import and_
from sqlalchemy.exc import IntegrityError

from ..errors import APIError
from ..extensions import db
from ..models import LegacyRecord
from ..security import authenticated, current_user
from ..validation import json_body

bp = Blueprint("legacy", __name__, url_prefix="/api")

COLLECTIONS = {
    "meals", "workouts", "leaves", "bookmarks", "contacts",
    "resetRequests", "pets", "courses",
}
ADMIN_WRITE_ONLY = {"contacts", "courses"}
ADMIN_REVIEW_ONLY = {"resetRequests"}


def _record_owner(body, actor):
    requested = body.get("userId") or body.get("studentId")
    if requested and actor.role != "admin" and str(requested) != str(actor.id):
        raise APIError("不能操作其他用户的数据", 403)
    return str(requested) if requested and actor.role == "admin" else actor.id


def _visible_query(collection, actor):
    query = LegacyRecord.query.filter_by(collection=collection)
    if actor.role != "admin" and collection != "courses":
        query = query.filter_by(owner_id=actor.id)
    return query


def _matches(record, filters):
    data = record.to_dict()
    return all(str(data.get(key)) == str(value) for key, value in filters.items())


@bp.get("/<collection>")
@authenticated
def list_legacy(collection):
    if collection not in COLLECTIONS:
        raise APIError("未知数据集合", 404)
    actor = current_user()
    records = _visible_query(collection, actor).order_by(LegacyRecord.created_at.asc()).all()
    filters = {k: v for k, v in request.args.items() if k not in {"_sort", "_order", "_page", "_limit"}}
    return [r.to_dict() for r in records if _matches(r, filters)]


@bp.post("/<collection>")
@authenticated
def create_legacy(collection):
    if collection not in COLLECTIONS:
        raise APIError("未知数据集合", 404)
    actor = current_user()
    if collection in ADMIN_WRITE_ONLY and actor.role != "admin":
        raise APIError("没有权限新增此类记录", 403)
    if collection == "resetRequests":
        raise APIError("请使用专用密码重置接口", 403)
    body = json_body()
    owner_id = None if collection == "courses" and actor.role == "admin" else _record_owner(body, actor)
    record_id = str(body.get("id") or uuid4().hex)
    if not re.fullmatch(r"[A-Za-z0-9_:.\-]{1,120}", record_id):
        raise APIError("记录 ID 格式错误", 400)
    payload = dict(body)
    if collection in {"leaves", "resetRequests"} and actor.role != "admin":
        payload["status"] = "pending"
        for key in ("handledAt", "tempPassword", "reviewedAt", "reviewNote"):
            payload.pop(key, None)
    if owner_id:
        payload["userId"] = owner_id
        if "studentId" in payload:
            payload["studentId"] = owner_id
    payload["id"] = record_id
    if owner_id and not payload.get("userId"):
        payload["userId"] = owner_id
    row = LegacyRecord(collection=collection, record_id=record_id, owner_id=owner_id, payload=payload)
    db.session.add(row)
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise APIError("记录已存在", 409)
    return row.to_dict(), 201


@bp.get("/<collection>/<record_id>")
@authenticated
def get_legacy(collection, record_id):
    if collection not in COLLECTIONS:
        raise APIError("未知数据集合", 404)
    actor = current_user()
    row = _visible_query(collection, actor).filter_by(record_id=record_id).first()
    if not row:
        raise APIError("记录不存在", 404)
    return row.to_dict()


@bp.put("/<collection>/<record_id>")
@authenticated
def update_legacy(collection, record_id):
    if collection not in COLLECTIONS:
        raise APIError("未知数据集合", 404)
    actor = current_user()
    if collection == "resetRequests" or (collection in ADMIN_WRITE_ONLY and actor.role != "admin"):
        raise APIError("此类记录只能由管理员处理", 403)
    row = _visible_query(collection, actor).filter_by(record_id=record_id).first()
    if not row:
        raise APIError("记录不存在或无权访问", 404)
    body = json_body()
    if collection == "leaves" and actor.role != "admin" and "status" in body:
        raise APIError("请假审批状态只能由管理员修改", 403)
    merged = {**(row.payload or {}), **body, "id": row.record_id}
    if row.owner_id:
        merged["userId"] = row.owner_id
        if "studentId" in merged:
            merged["studentId"] = row.owner_id
    row.payload = merged
    db.session.commit()
    return row.to_dict()


@bp.delete("/<collection>/<record_id>")
@authenticated
def delete_legacy(collection, record_id):
    if collection not in COLLECTIONS:
        raise APIError("未知数据集合", 404)
    actor = current_user()
    if collection == "resetRequests" or (collection in ADMIN_WRITE_ONLY and actor.role != "admin"):
        raise APIError("此类记录只能由管理员处理", 403)
    row = _visible_query(collection, actor).filter_by(record_id=record_id).first()
    if not row:
        raise APIError("记录不存在或无权访问", 404)
    db.session.delete(row)
    db.session.commit()
    return {"deleted": True}
