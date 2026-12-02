import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

from .errors import register_error_handlers
from .extensions import db, jwt


def create_app(test_config=None):
    project_root = Path(__file__).resolve().parents[1]
    load_dotenv(project_root / ".env")

    app = Flask(__name__, instance_relative_config=True)
    Path(app.instance_path).mkdir(parents=True, exist_ok=True)

    app_env = os.getenv("APP_ENV", "development").lower()
    database_url = f"sqlite:///{Path(app.instance_path) / 'dailyhealth.db'}"
    secret = os.getenv("JWT_SECRET_KEY")
    if app_env == "production" and (not secret or len(secret) < 32 or secret.startswith("replace-")):
        raise RuntimeError("生产环境必须配置随机 JWT_SECRET_KEY（至少32字符）")

    app.config.from_mapping(
        APP_ENV=app_env,
        SQLALCHEMY_DATABASE_URI=database_url,
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        SQLALCHEMY_ENGINE_OPTIONS={"connect_args": {"timeout": 15}},
        JWT_SECRET_KEY=secret or "local-development-only-change-before-deploy-123456",
        JWT_ACCESS_TOKEN_EXPIRES=60 * 60 * 8,
        JWT_HOURS=8,
        MAX_CONTENT_LENGTH=1024 * 1024,
        PUBLIC_RATE_LIMIT=app_env == "production",
        RATE_LIMIT_DB=str(Path(app.instance_path) / "rate_limits.db"),
    )
    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    jwt.init_app(app)
    from .models import User
    from .routes.auth import credential_version

    @jwt.token_in_blocklist_loader
    def credential_revoked(_header, payload):
        user = db.session.get(User, payload.get("sub"))
        return not user or not user.is_active or payload.get("credentialVersion") != credential_version(user)

    from sqlalchemy import event
    with app.app_context():
        @event.listens_for(db.engine, "connect")
        def sqlite_setup(connection, _):
            cursor = connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.execute("PRAGMA busy_timeout=15000")
            cursor.close()

    origins = [x.strip() for x in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,https://coco-yun.github.io",
    ).split(",") if x.strip()]
    CORS(app, resources={r"/api/*": {"origins": origins}}, allow_headers=["Content-Type", "Authorization"], methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])

    from .routes.auth import bp as auth_bp
    from .routes.core import bp as core_bp
    from .routes.legacy import bp as legacy_bp
    app.register_blueprint(auth_bp)
    app.register_blueprint(core_bp)
    app.register_blueprint(legacy_bp)

    @app.get("/api/health")
    def health():
        return jsonify({"status": "ok", "service": "dailyhealth-api"})

    from .public_limits import install_public_limits
    install_public_limits(app)
    register_error_handlers(app)
    return app
