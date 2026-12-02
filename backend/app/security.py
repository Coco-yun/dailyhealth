from functools import wraps

from flask_jwt_extended import get_jwt_identity, jwt_required

from .errors import APIError
from .extensions import db
from .models import User


def current_user() -> User:
    identity = get_jwt_identity()
    user = db.session.get(User, identity) if identity else None
    if not user or not user.is_active:
        raise APIError("登录状态无效，请重新登录", 401)
    return user


def authenticated(fn):
    @wraps(fn)
    @jwt_required()
    def wrapper(*args, **kwargs):
        current_user()
        return fn(*args, **kwargs)
    return wrapper


def admin_only(fn):
    @wraps(fn)
    @jwt_required()
    def wrapper(*args, **kwargs):
        actor = current_user()
        if actor.role != "admin":
            raise APIError("没有管理员权限", 403)
        return fn(*args, **kwargs)
    return wrapper


def require_owner_or_admin(owner_id: str, actor: User | None = None):
    actor = actor or current_user()
    if actor.role != "admin" and str(owner_id) != str(actor.id):
        raise APIError("只能访问自己的记录", 403)
    return actor
