"""Persistent, fixed-window limits for public account routes."""
import sqlite3
import time
from flask import request, jsonify

LIMITS = {"/api/auth/login": (30, 900), "/api/auth/register": (5, 3600),
          "/api/auth/reset-request": (5, 900), "/api/auth/reset-status": (30, 900)}


def consume(path, key, limit, seconds, now):
    window = now // seconds * seconds
    with sqlite3.connect(path, timeout=5) as conn:
        conn.execute("CREATE TABLE IF NOT EXISTS limits (key TEXT, window INTEGER, expires INTEGER, count INTEGER, PRIMARY KEY(key, window))")
        conn.commit()
        conn.execute("BEGIN IMMEDIATE")
        conn.execute("DELETE FROM limits WHERE expires <= ?", (now,))
        row = conn.execute("SELECT count FROM limits WHERE key=? AND window=?", (key, window)).fetchone()
        if row and row[0] >= limit:
            return False, window + seconds - now
        conn.execute("INSERT INTO limits VALUES (?, ?, ?, 1) ON CONFLICT(key,window) DO UPDATE SET count=count+1", (key, window, window+seconds))
        return True, 0


def install_public_limits(app):
    @app.before_request
    def limit_public_accounts():
        if not app.config['PUBLIC_RATE_LIMIT'] or request.method != 'POST' or request.path not in LIMITS:
            return None
        limit, seconds = LIMITS[request.path]
        # Do not trust arbitrary forwarded IP headers from clients.
        key = request.path + ':' + (request.remote_addr or 'unknown')
        try:
            allowed, retry = consume(app.config['RATE_LIMIT_DB'], key, limit, seconds, int(time.time()))
        except sqlite3.Error:
            app.logger.warning('Public rate limiter unavailable')
            return jsonify(message='服务暂时繁忙，请稍后重试'), 503
        if not allowed:
            return jsonify(message='请求次数过多，请稍后重试'), 429, {'Retry-After': str(retry)}

    @app.after_request
    def prevent_sensitive_caching(response):
        if request.path.startswith('/api/'):
            response.headers['Cache-Control'] = 'no-store'
            response.headers['X-Content-Type-Options'] = 'nosniff'
        return response
