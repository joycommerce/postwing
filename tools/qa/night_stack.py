"""밤샘 시험용 로컬 묶음: 임시 MySQL + API(8788) + 화면(8790, 127.0.0.1 만). 운영 서버는 건드리지 않음.
실행: python -X utf8 tools/qa/night_stack.py  (켜 둔 채로 시험, 끝나면 이 프로세스를 끔)
접속 정보(시험 관리자 임시 비밀번호 포함)는 git 에 안 올라가는 tools/out/qa/night/stack.json 에만 둠 — 이 실행 동안만 쓰는 무작위 값."""
import os, sys, json, time, base64, secrets, subprocess, urllib.request
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
API_DIR = os.path.join(ROOT, 'server', 'api')
OUT = os.path.join(ROOT, 'tools', 'out', 'qa', 'night'); os.makedirs(OUT, exist_ok=True)
WEB = 'http://localhost:8790'; API = 'http://localhost:8788'
def up(url):
    try: return urllib.request.urlopen(url, timeout=2).status == 200
    except Exception: return False
pw = 'T-' + secrets.token_urlsafe(12)
key = lambda: base64.b64encode(secrets.token_bytes(32)).decode()
db = subprocess.Popen(['node', 'test/devdb.js'], cwd=API_DIR, env=dict(os.environ, TEST_ADMIN_PW=pw), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding='utf-8')
info = json.loads(db.stdout.readline())
env = dict(os.environ, PORT='8788', DB_HOST='127.0.0.1', DB_PORT=str(info['port']), DB_USER=info['user'], DB_PASSWORD='', DB_NAME=info['db'],
           PW_ENC_KEY=key(), PW_HMAC_KEY=key(), PW_SESSION_KEY=key(), COOKIE_SECURE='0', CORS_LOCALHOST='1', CORS_ORIGINS='https://postwing.co.kr',
           BOX_RESERVE='admin:0,postwing:1,joycommerce:888,joycorp:777')
log = open(os.path.join(OUT, 'api_server.log'), 'w', encoding='utf-8')
api = subprocess.Popen(['node', 'src/server.js'], cwd=API_DIR, env=env, stdout=log, stderr=subprocess.STDOUT)
web = subprocess.Popen([sys.executable, '-m', 'http.server', '8790', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(150):
    if up(API + '/api/health') and up(WEB + '/admin/'): break
    time.sleep(0.2)
else:
    raise SystemExit('묶음이 뜨지 않았습니다')
# 시험 계좌: 처음 들어 있는 자리표시 계좌(000-…)는 고객 화면이 계좌 없음으로 보므로, 입금 흐름 시험용 「PW TEST」 계좌를 넣어 둠
def _post(path, body, ck=''):
    rq = urllib.request.Request(API + path, data=json.dumps(body).encode(), method='POST', headers={'Content-Type': 'application/json', 'Origin': WEB, 'Cookie': ck})
    r = urllib.request.urlopen(rq, timeout=20); return r, json.loads(r.read().decode())
try:
    r, _ = _post('/api/admin/login', {'loginId': 'admin', 'pw': pw})
    ck = '; '.join(c.split(';')[0] for c in r.headers.get_all('Set-Cookie') or [])
    _, j = _post('/api/pw/call', {'scope': 'admin', 'fn': 'rowSave', 'args': ['banks', {'id': 'bk1', 'bank': 'PW TEST은행', 'no': '123-456789-01-234', 'holder': 'PW TEST', 'use': True}]}, ck)
    print('시험 계좌', j.get('ok'), flush=True)
except Exception as e:
    print('시험 계좌 넣기 실패', e, flush=True)
with open(os.path.join(OUT, 'stack.json'), 'w', encoding='utf-8') as f:
    json.dump({'web': WEB, 'api': API, 'admin_id': 'admin', 'admin_pw': pw}, f)
print('READY', WEB, API, flush=True)
try:
    while api.poll() is None and web.poll() is None: time.sleep(2)
    print('묶음 중 하나가 꺼짐: api', api.poll(), 'web', web.poll(), flush=True)
finally:
    for p in (api, web):
        try: p.terminate()
        except Exception: pass
    try: db.stdin.close()
    except Exception: pass
    try: os.remove(os.path.join(OUT, 'stack.json'))
    except Exception: pass
