from app.public_limits import consume


def test_persistent_limit_and_expiry(tmp_path):
    path = tmp_path / 'limits.db'
    assert consume(path, 'a', 2, 60, 120) == (True, 0)
    assert consume(path, 'a', 2, 60, 121) == (True, 0)
    assert consume(path, 'a', 2, 60, 122) == (False, 58)
    assert consume(path, 'b', 2, 60, 122) == (True, 0)
    assert consume(path, 'a', 2, 60, 180) == (True, 0)


def test_public_route_limit(app, client, tmp_path):
    app.config.update(PUBLIC_RATE_LIMIT=True, RATE_LIMIT_DB=str(tmp_path / 'limits.db'))
    for _ in range(5):
        assert client.post('/api/auth/reset-request', json={'username':'unknown'}).status_code == 202
    response = client.post('/api/auth/reset-request', json={'username':'unknown'})
    assert response.status_code == 429
    assert int(response.headers['Retry-After']) > 0
    assert response.headers['Cache-Control'] == 'no-store'
    assert client.get('/api/health').status_code == 200
