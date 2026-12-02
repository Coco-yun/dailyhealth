from datetime import date
from flask import request

from .errors import APIError


def json_body() -> dict:
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        raise APIError("请求内容必须是 JSON 对象", 400)
    return body


def required_text(value, label: str, max_length: int) -> str:
    if not isinstance(value, str) or not value.strip():
        raise APIError(f"{label}不能为空", 400)
    value = value.strip()
    if len(value) > max_length:
        raise APIError(f"{label}长度不能超过 {max_length} 个字符", 400)
    return value


def validate_punch(body: dict):
    raw_date = body.get("date")
    try:
        punch_date = date.fromisoformat(str(raw_date))
        if punch_date.isoformat() != raw_date:
            raise ValueError
    except (TypeError, ValueError):
        raise APIError("打卡日期必须使用 YYYY-MM-DD 格式", 400)

    try:
        temp = float(body.get("temp"))
    except (TypeError, ValueError):
        raise APIError("体温必须是数字", 400)
    if not 35 <= temp <= 42:
        raise APIError("体温必须在 35–42℃ 范围内", 400)

    status = required_text(body.get("status"), "健康状态", 40)
    note = body.get("note", "")
    if note is None:
        note = ""
    if not isinstance(note, str) or len(note) > 500:
        raise APIError("备注最多 500 个字符", 400)
    return punch_date, temp, status, note


def profile_fields(body):
    result = {}
    for key, limit in (("phone", 32), ("dormitory", 120)):
        if key in body:
            value = body[key]
            if not isinstance(value, str) or len(value) > limit:
                raise APIError("个人资料格式错误", 400)
            result[key] = value
    return result


def punch_details(body):
    import math
    result = {}
    for key in ("sleep", "mood"):
        if key in body:
            value = body[key]
            if not isinstance(value, str) or len(value) > 100:
                raise APIError("健康扩展字段格式错误", 400)
            result[key] = value
    for key in ("exercise", "water"):
        if key in body:
            value = body[key]
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not 0 <= value <= 100000:
                raise APIError("运动或饮水数值格式错误", 400)
            result[key] = value
    if "symptoms" in body:
        value = body["symptoms"]
        if not isinstance(value, list) or len(value) > 30 or any(not isinstance(x, str) or len(x) > 100 for x in value):
            raise APIError("症状字段格式错误", 400)
        result["symptoms"] = value
    return result
