from conftest import token_for
from datetime import date

def auth(client):
    return {"Authorization": "Bearer " + token_for(client, "student01", "student-pass-123")}

def test_extended_punch_roundtrip(client):
    headers = auth(client)
    fields = {"sleep":"8小时", "exercise":30, "water":5, "mood":"良好", "symptoms":["咳嗽"]}
    response = client.post('/api/punches', headers=headers, json={"date":date.today().isoformat(), "temp":36.5, "status":"健康", **fields})
    assert response.status_code == 201
    row = client.get('/api/punches', headers=headers).get_json()[0]
    assert all(row[k] == v for k,v in fields.items())

def test_profile_fields_roundtrip(client):
    headers = auth(client)
    uid = client.get('/api/auth/me', headers=headers).get_json()['user']['id']
    response = client.put('/api/users/'+uid, headers=headers, json={'phone':'13000000000','dormitory':'测试宿舍'})
    assert response.status_code == 200
    assert client.get('/api/auth/me', headers=headers).get_json()['user']['dormitory'] == '测试宿舍'

def test_student_cannot_self_approve_leave(client):
    response = client.post('/api/leaves', headers=auth(client), json={'status':'approved','reason':'test'})
    assert response.status_code == 201
    assert response.get_json()['status'] == 'pending'
