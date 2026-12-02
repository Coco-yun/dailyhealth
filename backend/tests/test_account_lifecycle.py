from conftest import token_for


def auth(token):
    return {'Authorization': 'Bearer ' + token}


def register(client):
    return client.post('/api/auth/register', json={'username':'20240099','name':'虚构学生','className':'测试班','phone':'13800009999','password':'TestPass123','role':'admin'})


def test_registration_and_role(client):
    r = register(client)
    assert r.status_code == 201
    assert r.get_json()['user']['role'] == 'user'
    assert 'password' not in r.get_json()['user']
    assert register(client).status_code == 409
    token_for(client,'20240099','TestPass123')


def test_password_change_revokes_old_token(client):
    t = token_for(client,'student01','student-pass-123')
    assert client.post('/api/auth/change-password',json={'oldPassword':'wrong','newPassword':'NewPass123'},headers=auth(t)).status_code == 400
    assert client.post('/api/auth/change-password',json={'oldPassword':'student-pass-123','newPassword':'NewPass123'},headers=auth(t)).status_code == 200
    assert client.get('/api/auth/me',headers=auth(t)).status_code == 401
    token_for(client,'student01','NewPass123')


def test_reset_review_receipt_and_no_secret_storage(client):
    assert register(client).status_code == 201
    old = token_for(client,'20240099','TestPass123')
    admin = token_for(client,'admin01','admin-pass-123')
    r = client.post('/api/auth/reset-request',json={'username':'20240099','phone':'13800009999'})
    assert r.status_code == 202
    receipt = r.get_json()['receipt']
    assert client.post('/api/auth/reset-status',json={'receipt':receipt}).get_json()['status'] == 'pending'
    rows = client.get('/api/resetRequests',headers=auth(admin)).get_json()
    row = rows[0]
    assert 'receiptHash' not in row
    path = '/api/auth/reset-review/'+row['id']
    assert client.post(path,json={'decision':'approved','verified':True},headers=auth(old)).status_code == 403
    assert client.post(path,json={'decision':'approved'},headers=auth(admin)).status_code == 400
    result = client.post(path,json={'decision':'approved','verified':True},headers=auth(admin))
    assert result.status_code == 200
    password = result.get_json()['temporaryPassword']
    assert client.get('/api/auth/me',headers=auth(old)).status_code == 401
    token_for(client,'20240099',password)
    assert client.post('/api/auth/reset-status',json={'receipt':receipt}).get_json() == {'status':'approved'}
    assert password not in client.get('/api/resetRequests',headers=auth(admin)).get_data(as_text=True)
    assert client.post(path,json={'decision':'approved','verified':True},headers=auth(admin)).status_code == 409


def test_wrong_phone_does_not_create_request(client):
    assert register(client).status_code == 201
    r = client.post('/api/auth/reset-request',json={'username':'20240099','phone':'13800000000'})
    assert r.status_code == 202
    assert client.post('/api/auth/reset-status',json={'receipt':r.get_json()['receipt']}).get_json()['status'] == 'unknown'
