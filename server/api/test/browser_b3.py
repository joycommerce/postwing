"""3단계(b3) 화면 시험: 진짜 MySQL + API 서버(8788) + 화면(8790, 127.0.0.1 만)
 - 관리자 화면 개인정보 가림 · [개인정보 보기](대표) · 두 관리자 충돌 경고
 - 작업자 모바일(admin/m/) 서버 로그인 → 입고 스캔·랙 → 포장·청구 → 출고, 관리자 화면에 보임
 - 관리자 66화면 서버 모드 오류 0 · 주요 저장(설정·게시판·쿠폰·문자(모의)·랙·노데이터 매칭·재고) → 새 브라우저에서 서버 값 확인
 - 로그아웃 배송 조회(단계만) · 아이디/비밀번호 찾기(모의)
실행: PYTHONIOENCODING=utf-8 python -X utf8 server/api/test/browser_b3.py   캡처: tools/out/qa/r7/b3_server/  끝줄: '3단계 화면 시험: N/M 통과'"""
import os, sys, json, time, base64, secrets, subprocess, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
API_DIR = os.path.join(ROOT, 'server', 'api')
OUT = os.path.join(ROOT, 'tools', 'out', 'qa', 'r7', 'b3_server'); os.makedirs(OUT, exist_ok=True)
WEB = 'http://localhost:8790'; API = 'http://localhost:8788'
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('통과' if cond else '실패'), '|', name, '|', str(extra)[:220], flush=True)
def up(url):
    try: return urllib.request.urlopen(url, timeout=2).status == 200
    except Exception: return False

ADMIN_PW = 'T-' + secrets.token_urlsafe(12)
WK_PW = 'W-' + secrets.token_urlsafe(10)
key = lambda: base64.b64encode(secrets.token_bytes(32)).decode()
db = subprocess.Popen(['node', 'test/devdb.js'], cwd=API_DIR, env=dict(os.environ, TEST_ADMIN_PW=ADMIN_PW), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding='utf-8')
info = json.loads(db.stdout.readline())
print('MySQL 임시 서버 포트', info['port'], flush=True)
api_env = dict(os.environ, PORT='8788', DB_HOST='127.0.0.1', DB_PORT=str(info['port']), DB_USER=info['user'], DB_PASSWORD='', DB_NAME=info['db'],
               PW_ENC_KEY=key(), PW_HMAC_KEY=key(), PW_SESSION_KEY=key(), COOKIE_SECURE='0', CORS_LOCALHOST='1', CORS_ORIGINS='https://postwing.co.kr',
               FILES_DIR=os.path.join(OUT, '_files'), PW_PER_MIN='5000', FIND_PER_MIN='100')
api_log = open(os.path.join(OUT, 'api_server.log'), 'w', encoding='utf-8')
api = subprocess.Popen(['node', 'src/server.js'], cwd=API_DIR, env=api_env, stdout=api_log, stderr=subprocess.STDOUT)
for _ in range(100):
    if up(API + '/api/health'): break
    time.sleep(0.1)
web = None
if not up(WEB + '/admin/'):
    web = subprocess.Popen([sys.executable, '-m', 'http.server', '8790', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        if up(WEB + '/admin/'): break
        time.sleep(0.1)

INIT = "window.PW = window.PW || {}; window.PW.API_BASE = '%s';" % API
SFX = str(int(time.time()))[-6:]
TRK = 'B3' + SFX + '7788'
LOGIN = 'b3kim' + SFX[-4:]
PHONE = '010-73' + SFX[:2] + '-' + SFX[2:6]
FETCH = """async ([m, p, b]) => { const r = await fetch('%s' + p, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b === null ? undefined : JSON.stringify(b) }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, body: j }; }""" % API
def call(pg, m, p, b=None): return pg.evaluate(FETCH, [m, p, b])

try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        mk = lambda **kw: (lambda c: (c.add_init_script(INIT), c)[1])(b.new_context(**kw))
        cctx = mk(viewport={'width': 1280, 'height': 900}); actx = mk(viewport={'width': 1440, 'height': 900}); a2ctx = mk(viewport={'width': 1440, 'height': 900})
        mctx = mk(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); gctx = mk(viewport={'width': 1280, 'height': 900})
        errs = []
        def page(ctx, tag):
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(tag + ':' + str(e)[:200])); pg.on('dialog', lambda d: d.accept()); return pg
        shot = lambda pg, n, full=False: pg.screenshot(path=os.path.join(OUT, n), full_page=full)
        cu, ad, ad2, mo, gu = page(cctx, '고객'), page(actx, '관리자'), page(a2ctx, '관리자2'), page(mctx, '모바일'), page(gctx, '손님')

        # ── 0. 고객 가입·신청서
        cu.goto(WEB + '/web/join.html'); cu.wait_for_timeout(600)
        r = call(cu, 'POST', '/api/members/register', {'loginId': LOGIN, 'pw': 'B3flow#26', 'name': '김화면', 'nameEn': 'KIM HWAMYEON', 'phone': PHONE, 'email': LOGIN + '@example.com', 'kind': 'person',
                                                        'pccc': 'P' + SFX + '112233', 'zip': '04001', 'addr': '서울 마포구 월드컵북로 33, 901호', 'smsOk': True, 'agreeTerms': True, 'agreePrivacy': True})
        if not (r.get('body') or {}).get('member'): print('  가입 실패:', r)
        mid = r['body']['member']['id']; PCCC = 'P' + SFX + '112233'
        cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(800)
        oid = cu.evaluate("""(t) => PW.createOrder({ type: 'delivery', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '', receiver: Object.assign({ kind: 'person', memo: '' }, (function (m) { return { nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, zip: m.zip, addr: m.addr }; })(PW.me())),
            items: [{ shop: 'Taobao', tracking: t, carrier: '中通(ZTO)', name: '수납 바구니', nameEn: 'Storage basket', category: '생활용품', qty: 1, price: 20 }], addons: [] }, true)""", TRK)
        ok('0. 고객 가입 · 신청서 접수(서버)', mid and str(oid).startswith('PW'), oid)

        # ── 1. 관리자 로그인 · 개인정보 가림 · [개인정보 보기]
        ad.goto(WEB + '/admin/'); ad.wait_for_timeout(900)
        ad.fill('#loginId', 'admin'); ad.fill('#loginPw', ADMIN_PW); ad.locator('.login__go').click(); ad.wait_for_timeout(1000)
        m = ad.evaluate("(id) => PW.member(id)", mid)
        raw_tail = PHONE[-4:]
        ok('1. 관리자 화면 회원 자료: 휴대폰·통관부호·주소 가림', m and '****' in m['phone'] and m['pccc'] != PCCC and '901호' not in m['addr'], [m and m['phone'], m and m['pccc'], m and m['addr']])
        dump = ad.evaluate("JSON.stringify(PW.db.members)")
        ok('1. 관리자 브라우저 회원 자료 어디에도 원래 휴대폰·통관부호 없음', PHONE not in dump and PHONE.replace('-', '') not in dump and PCCC not in dump)
        ad.evaluate("(id) => ADM.pop.member(id)", mid); ad.wait_for_timeout(600)
        before = ad.evaluate("() => { const b = [...document.querySelectorAll('.modal__body')].pop(); const v = n => (b.querySelector('[name=' + n + ']') || {}).value; return { btn: !!b.querySelector('[data-pii-reveal]'), phone: v('phone'), pccc: v('pccc'), addr: v('addr') }; }")
        shot(ad, '1_member_masked.png')
        ad.click('[data-pii-reveal]'); ad.wait_for_timeout(500)
        after = ad.evaluate("() => { const b = [...document.querySelectorAll('.modal__body')].pop(); const v = n => (b.querySelector('[name=' + n + ']') || {}).value; return { phone: v('phone'), pccc: v('pccc'), addr: v('addr'), note: b.querySelector('[data-pii-note]').textContent }; }")
        shot(ad, '1_member_revealed.png')
        ok('1. 회원정보 팝업 [개인정보 보기] 버튼 · 처음엔 가린 값', before['btn'] and before['pccc'] != PCCC, before)
        ok('1. [개인정보 보기] → 원래 휴대폰·통관부호·주소 채움', (after['phone'] or '').endswith(raw_tail) and after['pccc'] == PCCC and '901호' in (after['addr'] or ''), after)
        ok('1. 보기 뒤에도 브라우저 자료(PW.db)는 가린 값 그대로', PCCC not in ad.evaluate("JSON.stringify(PW.db.members)"))
        ad.keyboard.press('Escape'); ad.evaluate("document.querySelectorAll('.modal [data-close]').forEach(b => b.click())"); ad.wait_for_timeout(200)
        ok('1. 관리자 화면 아래 글: 목업 안내 대신 서버 저장', '가짜 자료' not in ad.inner_text('body'), '')

        # ── 2. 관리자 계정(서버) · 작업자 · 2번 관리자
        r1 = call(ad, 'POST', '/api/admin/admins', {'loginId': 'wk' + SFX[-4:], 'name': '王芳', 'role': '작업자', 'centerIds': ['WH'], 'pw': WK_PW})
        r2 = call(ad, 'POST', '/api/admin/admins', {'loginId': 'ad2' + SFX[-4:], 'name': '김관리', 'role': '대표', 'centerIds': [], 'pw': WK_PW})
        ok('2. 대표가 작업자·관리자 계정 만듦(서버 admins 표)', r1['status'] == 201 and r2['status'] == 201, [r1['body'].get('why'), r2['body'].get('why')])
        ad.goto(WEB + '/admin/#/setup/admins'); ad.reload(); ad.wait_for_timeout(1000)
        ok('2. 관리자권한관리 화면 목록 = 서버 계정', ad.evaluate("PW.db.admins.map(a => a.loginId).join(',')").count(',') >= 2 and 'wk' + SFX[-4:] in ad.evaluate("PW.db.admins.map(a => a.loginId).join(',')"))

        # ── 3. 작업자 모바일: 서버 로그인 → 입고 스캔·랙
        mo.goto(WEB + '/admin/m/'); mo.wait_for_timeout(900)
        ok('3. 모바일: 로그인 전엔 그 자리 로그인 화면(관리자 화면으로 안 보냄)', mo.locator('#pwLogin').count() == 1 and '/admin/m/' in mo.url, mo.url)
        shot(mo, '3_m_login.png')
        mo.fill('#mLoginId', 'wk' + SFX[-4:]); mo.fill('#mLoginPw', 'wrong-pass-xx'); mo.click('#mLoginGo'); mo.wait_for_timeout(500)
        ok('3. 모바일 틀린 비밀번호 → 거절', mo.locator('#pwLogin').count() == 1 and len(mo.inner_text('#mLoginErr')) > 3, mo.inner_text('#mLoginErr'))
        mo.fill('#mLoginPw', WK_PW); mo.click('#mLoginGo'); mo.wait_for_timeout(1500)
        who = mo.evaluate("[PW.api.srv.who.role, PW.api.srv.who.name, localStorage.getItem('pw_m_worker'), localStorage.getItem('pw_m_center')]")
        ok('3. 모바일 작업자 로그인 · 작업자 이름·센터 = 서버 계정', who[0] == '작업자' and who[2] == '王芳' and who[3] == 'WH', who)
        shot(mo, '3_m_home.png')
        mo.goto(WEB + '/admin/m/#home'); mo.reload(); mo.wait_for_timeout(800); mo.evaluate("document.querySelector('[data-go=in]').click()"); mo.wait_for_timeout(500)
        if not mo.locator('#code').count(): print('  모바일 화면:', mo.url, mo.inner_text('body').replace(chr(10), ' | ')[:400]); shot(mo, '3_m_debug.png', True)
        mo.fill('#code', TRK); mo.keyboard.press('Enter'); mo.wait_for_timeout(500)
        pend = mo.inner_text('.res') if mo.locator('.res').count() else ''
        ok('3. 입고 스캔: 주문 찾음(회원 이름·주문번호)', oid in pend, pend.replace('\n', ' | ')[:120])
        if mo.locator('#fW').count(): mo.fill('#fW', '1.3'); mo.click('#fSave'); mo.wait_for_timeout(700)
        if not mo.locator('#rkSave').count() and mo.locator('[data-rk]').count(): mo.click('[data-rk]'); mo.wait_for_timeout(500)
        if mo.locator('#rkSave').count():
            opts = mo.evaluate("[...document.querySelectorAll('#rkCode option')].map(o => o.value).filter(Boolean)")
            if opts: mo.select_option('#rkCode', opts[0])
            shot(mo, '3_m_rack.png')
            mo.click('#rkSave'); mo.wait_for_timeout(700)
        fl = mo.inner_text('#flash') if mo.locator('#flash').count() else ''
        st = mo.evaluate("(id) => { const o = PW.order(id); return [o.status, o.items[0].state, o.rack || '']; }", oid)
        shot(mo, '3_m_in_done.png', True)
        ok('3. 모바일 입고 → 서버 저장(주문 입고·랙)', st[1] in ('ARRIVED', 'CENTER') and st[0] in ('IN_DONE', 'IN_PROG', 'REQ'), [st, fl])
        ph = mo.evaluate("""(t) => { const b = new Uint8Array(3000); crypto.getRandomValues(b); b.set([0xff, 0xd8, 0xff, 0xe0]); let x = ''; b.forEach(c => { x += String.fromCharCode(c); });
            const r = PW.addPhotos({ tracking: t }, ['data:image/jpeg;base64,' + btoa(x)], '王芳');
            return PW.api.srv.idle().then(() => { const pk = PW.db.packages.find(p => p.tracking === t); return [r && r.ok, (pk.photos || []).slice(-1)[0] || '']; }); }""", TRK)
        ok('3. 모바일 사진(data:) → 파일 길로 올리고 자료에는 주소만', ph[0] and ph[1].startswith(API + '/api/files/f'), [ph[0], ph[1][:70]])
        ad.goto(WEB + '/admin/#/order/all'); ad.reload(); ad.wait_for_timeout(1200)
        pf = ad.evaluate("""(t) => { const pk = PW.db.packages.find(p => p.tracking === t); const u = (pk.photos || []).slice(-1)[0] || ''; return fetch(u, { credentials: 'include' }).then(r => [u.slice(0, 60), r.status, r.headers.get('content-type')]); }""", TRK)
        ok('3. 관리자 화면에서 그 사진 주소 열림(로그인 필요 파일)', pf[1] == 200 and pf[2] == 'image/jpeg', pf)
        ast = ad.evaluate("(id) => { const o = PW.order(id); return [o.status, o.items[0].state, o.rack || '', PW.db.packages.filter(p => p.orderId === id).length]; }", oid)
        ok('3. 관리자 화면에 모바일 입고가 보임(같은 단계·입고 기록)', ast[:3] == st and ast[3] >= 1, ast)

        # ── 4. 모바일 포장·청구 → 고객 결제 → 모바일 출고
        if st[0] != 'IN_DONE':   # 랙 단계를 못 마친 경우 관리자가 랙을 줌(같은 서버 함수)
            ad.evaluate("(id) => { const c = PW.rackChoices({ orderId: id })[0]; return c && PW.setRack({ orderId: id }, c.code, '관리자'); }", oid); ad.wait_for_timeout(300)
        mo.goto(WEB + '/admin/m/#home'); mo.reload(); mo.wait_for_timeout(1000); mo.evaluate("document.querySelector('[data-go=pack]').click()"); mo.wait_for_timeout(500)
        listed = mo.evaluate("[...document.querySelectorAll('[data-o]')].map(e => e.dataset.o)")
        ok('4. 모바일 포장 목록에 입고완료 주문', oid in listed, listed)
        if oid in listed:
            mo.click(f'[data-o="{oid}"]'); mo.wait_for_timeout(300)
            if mo.locator('#start').count(): mo.click('#start'); mo.wait_for_timeout(500)
            for c in mo.query_selector_all('[data-i]'): c.check()
            for k, v in [('w', '1.4'), ('l', '30'), ('wd', '20'), ('h', '15')]: mo.fill(f'[data-b="0"][data-k="{k}"]', v)
            shot(mo, '4_m_pack.png', True)
            mo.click('#bill'); mo.wait_for_timeout(900)
        pst = ad.evaluate("(id) => new Promise(ok => setTimeout(() => { const o = PW.order(id); ok([o.status, (o.charges || []).reduce((s, c) => s + c.amount, 0), (o.boxes || []).length]); }, 3500))", oid)
        ok('4. 모바일 포장·청구 → 관리자 화면 결제대기·금액(3초 받기)', pst[0] == 'PAY_WAIT' and pst[1] > 0, pst)
        ad.evaluate("(id) => PW.adjustDeposit(id, 100000, '시험 충전', 'CHARGE')", mid)
        cu.reload(); cu.wait_for_timeout(800)
        pr = cu.evaluate("(id) => PW.pay(id, { method: 'deposit' })", oid)
        ok('4. 고객 예치금 결제', pr and pr.get('ok'), pr)
        mo.goto(WEB + '/admin/m/#home'); mo.reload(); mo.wait_for_timeout(1000); mo.evaluate("document.querySelector('[data-go=out]').click()"); mo.wait_for_timeout(500)
        mo.fill('#code', oid); mo.keyboard.press('Enter'); mo.wait_for_timeout(500)
        shot(mo, '4_m_out.png', True)
        kr = mo.evaluate("(id) => (PW.order(id) || {}).krTracking || ''", oid)   # 9차: 아름처럼 박스에 붙인 국내 운송장을 스캔해야 출고대기(주문번호는 카드만 엶)
        if kr: mo.fill('#code', kr); mo.keyboard.press('Enter')
        else: mo.fill('#kno', '6840' + SFX + '01'); mo.click('#kgo')
        mo.wait_for_timeout(800)
        ost = ad.evaluate("(id) => new Promise(ok => setTimeout(() => { const o = PW.order(id); ok([o.status, o.krTracking]); }, 3500))", oid)
        ok('4. 모바일 출고 스캔 → 관리자 화면 출고 단계·국내 운송장', ost[0] in ('OUT_READY', 'OUT_WAIT', 'OUT_DONE') and bool(ost[1]), ost)
        rq = mo.evaluate("(id) => { const r = PW.adjustDeposit(id, 999999, '작업자 충전', 'CHARGE'); return { r: r === undefined ? 'undefined' : r, why: PW.adjustDeposit.why || '', src: String(PW.adjustDeposit).slice(0, 80) }; }", mid)
        bal = call(ad, 'GET', '/api/pw/state?scope=admin')['body']['db']['members']
        bal = [x for x in bal if x['id'] == mid][0].get('balance')
        ok('4. 작업자 화면에서 예치금 지급 → 서버 거부 · 잔액 그대로', '작업자' in (rq.get('why') or '') and bal == 100000 - 6830, [rq, bal])

        # ── 5. 두 관리자 동시 수정
        ad2.goto(WEB + '/admin/'); ad2.wait_for_timeout(800)
        ad2.fill('#loginId', 'ad2' + SFX[-4:]); ad2.fill('#loginPw', WK_PW); ad2.locator('.login__go').click(); ad2.wait_for_timeout(1000)
        ad.reload(); ad.wait_for_timeout(1000); ad2.reload(); ad2.wait_for_timeout(1000)
        ad.evaluate("() => { window._si = setInterval; }")
        r_a2 = ad2.evaluate("(id) => PW.setAdminMemo(id, '2번 관리자가 먼저 적음', '김관리')", oid)
        # b4: 업무 함수는 화면에 먼저 보이고 서버 답(409)으로 되돌림 — 서버 답을 기다려 확인
        r_a1 = ad.evaluate("(id) => { const r = PW.setAdminMemo(id, '1번 관리자 옛 화면에서 적음', '관리자'); return PW.api.srv.idle().then(last => ({ r: last, toast: (document.querySelector('.toast') || {}).textContent || '', memo: PW.order(id).adminMemo })); }", oid)
        shot(ad, '5_conflict.png')
        final = call(gu if False else ad, 'GET', '/api/pw/state?scope=admin')['body']['db']['orders']
        fm = [o for o in final if o['id'] == oid][0]['adminMemo']
        ok('5. 두 관리자: 먼저 저장한 2번 것 남고 1번(옛 화면)은 덮어쓰지 않음', fm == '2번 관리자가 먼저 적음' and r_a1['memo'] == '2번 관리자가 먼저 적음', [fm, r_a1])
        ok('5. 1번 관리자 화면에 "먼저 바뀌었습니다" 경고', '먼저 바뀌었' in (r_a1['toast'] or ''), r_a1['toast'])

        # ── 6. 주요 저장 → 새 브라우저(서버에서 새로 받은 자료)에서 확인
        saves = ad.evaluate("""(mid) => {
          const out = {};
          PW.db.settings.siteName = '포스트윙 B3'; PW.save(); out.settings = true;
          out.board = PW.siteSave('posts', { board: 'notice', title: 'B3 공지 시험', body: '서버 저장 시험', writer: '관리자', at: PW.now() });
          out.coupon = PW.addCouponDef({ name: 'B3 쿠폰', src: 'ADMIN', kind: 'FIXED', value: 1000, qty: 1, days: 10, use: 'Y' });
          out.sms = PW.sendSms([mid], 'B3 시험 문자', { by: '관리자' });
          const c = PW.db.settings.centers[0].id;
          out.rack = PW.addRacks({ code1: 'BZ', code2: '', from: 1, to: 3, kind: '일반', size: '소', centerId: c });
          const s = PW.scanInbound({ tracking: 'ND3B' + Date.now(), weight: 0.4, worker: '관리자' }); out.nd = s && s.kind;
          out.assign = s && s.nodata ? PW.assignNodata(s.nodata.id, mid) : null; out.ndId = s && s.nodata && s.nodata.id;
          out.stock = PW.requestStock({ memberId: mid, centerId: c, items: [{ name: 'B3 재고', nameEn: 'B3 stock', category: '생활용품', qty: 5, price: 3, tracking: 'ST3B' + Date.now() }], actor: '관리자' });
          if (out.stock && out.stock.id) out.adj = PW.adjustStock(out.stock.id, 0, 4, '관리자', '실사');
          return PW.api.srv.idle().then(() => { out.ndId = out.ndId && PW.api.srv.realId(out.ndId); if (out.stock && out.stock.id) out.stock = { id: PW.api.srv.realId(out.stock.id) }; return out; }); }""", mid)
        ok('6. 저장 함수들 실행(설정·게시판·쿠폰·문자·랙·노데이터·재고)', all(saves.get(k) not in (None, False) for k in ['board', 'coupon', 'sms', 'rack', 'assign', 'stock']), json.dumps(saves, ensure_ascii=False)[:220])
        fresh = page(mk(viewport={'width': 1440, 'height': 900}), '새관리자')
        fresh.goto(WEB + '/admin/'); fresh.wait_for_timeout(800)
        fresh.fill('#loginId', 'admin'); fresh.fill('#loginPw', ADMIN_PW); fresh.locator('.login__go').click(); fresh.wait_for_timeout(1200)
        chk = fresh.evaluate("""([mid, sid, ndId]) => ({
          settings: PW.db.settings.siteName, board: PW.db.posts.some(p => p.title === 'B3 공지 시험'), coupon: PW.db.coupons.some(c => c.name === 'B3 쿠폰'),
          sms: (PW.db.notices || []).some(n => n.memberId === mid && /B3 시험 문자/.test(n.text || n.body || '')) || (PW.db.smsLog || []).length > 0,
          rack: PW.db.racks.filter(r => /^BZ-/.test(r.code)).length, nd: (PW.db.nodata.find(n => n.id === ndId) || {}).memberId === mid,
          stock: sid ? ((PW.order(sid) || { items: [{}] }).items[0].remain) : null })""", [mid, (saves.get('stock') or {}).get('id'), saves.get('ndId')])
        ok('6. 새 브라우저 관리자: 설정·게시판·쿠폰·랙·노데이터 매칭·재고 수량이 서버에 남음', chk['settings'] == '포스트윙 B3' and chk['board'] and chk['coupon'] and chk['rack'] == 3 and chk['nd'] and chk['stock'] == 4, chk)
        ok('6. 문자 보내기(운영 연결 전 → 모의 기록)', chk['sms'], chk['sms'])

        # ── 7. 관리자 66화면 서버 모드
        bad, cur, aerr = [], {'id': ''}, []
        fresh.on('pageerror', lambda e: aerr.append(cur['id'] + ' :: ' + str(e)[:160]))
        fresh.on('response', lambda r: aerr.append(cur['id'] + ' :: ' + str(r.status) + ' ' + r.url[-60:]) if r.status >= 400 else None)
        menus = fresh.evaluate("ADM.MENUS.map(m => ADM.subs(m).map(s => [s.id, s.sub])).flat()")
        for sid, name in menus:
            cur['id'] = sid
            fresh.goto(WEB + '/admin/#/' + sid); fresh.wait_for_timeout(350)
            t = fresh.inner_text('#view')
            if '오류가 났습니다' in t or len(t.strip()) < 5: bad.append(sid)
        shot(fresh, '7_admin_last_screen.png')
        ok('7. 관리자 화면 %d개 서버 모드로 열어 그리기 실패 0 · 오류 0' % len(menus), len(menus) >= 66 and not bad and not aerr, {'n': len(menus), 'bad': bad, 'err': aerr[:5]})

        # ── 8. 로그아웃 배송 조회 · 아이디/비밀번호 찾기
        gu.goto(WEB + '/web/track.html?q=' + TRK); gu.wait_for_timeout(1200)
        if '수납' not in gu.inner_text('main') and gu.locator('#q').count():
            gu.fill('#q', TRK); gu.keyboard.press('Enter'); gu.wait_for_timeout(1000)
        tt = gu.inner_text('main')
        shot(gu, '8_track_guest.png', True)
        ok('8. 로그아웃 배송 조회: 단계가 보임', gu.evaluate("PW.api.srv.who.kind") == 'guest' and ('출고' in tt or '입고' in tt), tt.replace('\n', ' ')[:160])
        ok('8. 로그아웃 배송 조회 화면에 이름·연락처·주소·상품명 없음', '김화면' not in tt and PHONE not in tt and '월드컵' not in tt and '수납 바구니' not in tt)
        gu.goto(WEB + '/web/find.html'); gu.wait_for_timeout(800)
        fid = gu.evaluate("(a) => PW.findId(a[0], a[1])", ['김화면', PHONE])
        fpw = gu.evaluate("(a) => PW.requestPwReset(a[0], a[1])", [LOGIN, PHONE])
        shot(gu, '8_find.png', True)
        ok('8. 아이디 찾기(서버) → 가린 아이디 · 모의', fid.get('ok') and fid.get('masked', '').startswith(LOGIN[:2]) and '*' in fid.get('masked', '') and fid.get('mock'), fid)
        ok('8. 비밀번호 찾기(서버) → 화면에 토큰 없음 · 모의', fpw.get('ok') and 'token' not in fpw and fpw.get('mock'), fpw)

        # ── 9. 모바일 로그아웃 → 서버 로그인도 끊김
        mo.goto(WEB + '/admin/m/#home'); mo.reload(); mo.wait_for_timeout(800)
        mo.evaluate("document.querySelector('[data-nav=\"_logout\"]').click()"); mo.wait_for_timeout(1500)
        mo.goto(WEB + '/admin/m/'); mo.wait_for_timeout(900)
        ok('9. 모바일 로그아웃 → 다시 열면 로그인 화면', mo.locator('#pwLogin').count() == 1, mo.url)

        ok('화면 오류 없음', not errs, errs[:5])
        b.close()
finally:
    api.terminate(); api.wait(10)
    try: db.stdin.close(); db.wait(30)
    except Exception: db.kill()
    if web: web.terminate()
    api_log.close()
    import shutil; shutil.rmtree(os.path.join(OUT, '_files'), ignore_errors=True)
print('3단계 화면 시험: %d/%d 통과' % (sum(res), len(res)))
