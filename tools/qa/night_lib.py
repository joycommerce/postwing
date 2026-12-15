"""밤샘 시험 공용 도구. 쓰는 법:
    from night_lib import *          # sys.path 에 tools/qa 를 넣고
    with browser() as b:
        cu = customer(b)             # 고객 화면용 page (쿠키·저장소 따로)
        ad = admin(b, login=True)    # 관리자 화면용 page (시험 관리자로 로그인까지)
        ok('T001', '가입 화면 열림', 'join' in cu.url, cu.url)
    done('A')                        # 결과를 tools/out/qa/night/result_A.json 에 저장하고 요약 한 줄 출력
모든 page 는 ① 화면이 로컬 API(8788)를 쓰게 바꾸고 ② localhost 가 아닌 주소로 나가는 요청을 전부 막음(운영 서버·바깥 서비스 보호).
page.errs 에 화면 오류(pageerror·console error)가 쌓이고, page.blocked 에 막힌 바깥 주소가 쌓임."""
import os, sys, json, time, contextlib
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'out', 'qa', 'night'); os.makedirs(OUT, exist_ok=True)
S = json.load(open(os.path.join(OUT, 'stack.json'), encoding='utf-8'))
WEB, API = S['web'], S['api']
INIT = "window.PW = window.PW || {}; window.PW.API_BASE = '%s';" % API
RES = []
def ok(tid, name, cond, extra=''):
    RES.append({'id': tid, 'name': name, 'pass': bool(cond), 'extra': str(extra)[:400]})
    print(('통과' if cond else '실패'), '|', tid, '|', name, '|', str(extra)[:200], flush=True)
def uid(prefix='pwt'):
    return prefix + str(int(time.time() * 1000))[-8:]
@contextlib.contextmanager
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        try: yield b
        finally: b.close()
def _page(b, w, h):
    ctx = b.new_context(viewport={'width': w, 'height': h}, accept_downloads=True)
    ctx.add_init_script(INIT)
    pg = ctx.new_page(); pg.errs = []; pg.blocked = []
    def guard(route):
        u = route.request.url
        if u.startswith(('http://localhost', 'http://127.0.0.1', 'data:', 'blob:', 'about:')): route.continue_()
        else: pg.blocked.append(u); route.abort()
    ctx.route('**/*', guard)
    pg.on('pageerror', lambda e: pg.errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: pg.errs.append('console: ' + m.text) if m.type == 'error' and 'ERR_FAILED' not in m.text and 'net::' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    return pg
def customer(b, w=1280, h=900): return _page(b, w, h)
def admin(b, login=False, w=1440, h=900, path='/admin/'):
    pg = _page(b, w, h)
    if login:
        pg.goto(WEB + path); pg.wait_for_timeout(800)
        r = pg.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [S['admin_id'], S['admin_pw']])
        if not (r and r.get('ok')): raise RuntimeError('시험 관리자 로그인 실패: ' + str(r))
        pg.evaluate("localStorage.removeItem('pw_admin_out')")   # 이 표시가 남아 있으면 새로고침 때 화면이 스스로 로그아웃함
        pg.reload(); pg.wait_for_timeout(1500)
    return pg
def join(pg, kind='biz', login_id=None, pw='Night#2612x'):
    """API 로 바로 가입(화면 가입 자체를 시험하는 경우가 아니면 이것으로 빨리). 돌려줌: (loginId, pw, 회원)"""
    login_id = login_id or uid()
    pg.goto(WEB + '/web/login.html'); pg.wait_for_timeout(500)
    t = str(int(time.time() * 1000))
    f = {'loginId': login_id, 'pw': pw, 'pw2': pw, 'name': 'PW TEST ' + login_id, 'email': login_id + '@example.com', 'kind': kind,
         'phone': '010-7' + t[-7:-4] + '-' + t[-4:], 'agreeTerms': True, 'agreePrivacy': True}
    if kind == 'biz': f.update({'nameEn': 'PW TEST', 'bizNo': '123-45-' + t[-5:], 'manager': 'PW TEST', 'zip': '04001', 'addr': '서울 마포구 시험로 1'})
    m = pg.evaluate("(f) => PW.api.register(f).then(m => m || {why: PW.api.register.why})", f)
    return login_id, pw, m
def done(group):
    p = os.path.join(OUT, 'result_%s.json' % group)
    json.dump(RES, open(p, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('시험 %s: %d/%d 통과 → %s' % (group, sum(r['pass'] for r in RES), len(RES), p), flush=True)
