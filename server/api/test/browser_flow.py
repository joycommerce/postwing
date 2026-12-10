"""2단계 화면 시험: 진짜 MySQL + API 서버(node src/server.js, 포트 8788) + 화면(python -m http.server 8790 --bind 127.0.0.1)
고객 브라우저와 관리자 브라우저를 서로 다른 context(쿠키·저장소 따로)로 열어 전 과정을 화면에서 이어 봄.
실행: PYTHONIOENCODING=utf-8 python -X utf8 server/api/test/browser_flow.py
   비밀 키·시험 관리자 비밀번호는 이 실행 동안 메모리에서만 무작위로 만들어 하위 프로세스 환경변수로만 넘김(파일·출력에 남기지 않음)
캡처: tools/out/qa/r7/b2_server/  · 끝줄: '화면 흐름 시험: N/M 통과'"""
import os, sys, json, time, base64, secrets, subprocess, urllib.request
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
API_DIR = os.path.join(ROOT, 'server', 'api')
OUT = os.path.join(ROOT, 'tools', 'out', 'qa', 'r7', 'b2_server'); os.makedirs(OUT, exist_ok=True)
WEB = 'http://localhost:8790'; API = 'http://localhost:8788'
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('통과' if cond else '실패'), '|', name, '|', str(extra)[:200], flush=True)
def up(url):
    try: return urllib.request.urlopen(url, timeout=2).status == 200
    except Exception: return False

ADMIN_PW = 'T-' + secrets.token_urlsafe(12)
key = lambda: base64.b64encode(secrets.token_bytes(32)).decode()
env0 = dict(os.environ, TEST_ADMIN_PW=ADMIN_PW)
procs = []
db = subprocess.Popen(['node', 'test/devdb.js'], cwd=API_DIR, env=env0, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding='utf-8')
info = json.loads(db.stdout.readline())
print('MySQL 임시 서버 포트', info['port'], flush=True)
api_env = dict(os.environ, PORT='8788', DB_HOST='127.0.0.1', DB_PORT=str(info['port']), DB_USER=info['user'], DB_PASSWORD='', DB_NAME=info['db'],
               PW_ENC_KEY=key(), PW_HMAC_KEY=key(), PW_SESSION_KEY=key(), COOKIE_SECURE='0', CORS_LOCALHOST='1', CORS_ORIGINS='https://postwing.co.kr')
api_env.pop('TEST_ADMIN_PW', None)
api_log = open(os.path.join(OUT, 'api_server.log'), 'w', encoding='utf-8')
def start_api():
    p = subprocess.Popen(['node', 'src/server.js'], cwd=API_DIR, env=api_env, stdout=api_log, stderr=subprocess.STDOUT)
    for _ in range(100):
        if up(API + '/api/health'): return p
        time.sleep(0.1)
    raise SystemExit('API 서버가 뜨지 않았습니다')
api = start_api()
web = None
if not up(WEB + '/admin/'):
    web = subprocess.Popen([sys.executable, '-m', 'http.server', '8790', '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(50):
        if up(WEB + '/admin/'): break
        time.sleep(0.1)

INIT = "window.PW = window.PW || {}; window.PW.API_BASE = '%s';" % API   # 운영에서는 <meta name=\"pw-api\" content=\"https://api.postwing.co.kr\">
TRK = 'B2' + str(int(time.time()))[-10:]
LOGIN = 'b2kim' + str(int(time.time()))[-5:]
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        cctx = b.new_context(viewport={'width': 1280, 'height': 900}); actx = b.new_context(viewport={'width': 1440, 'height': 900})
        cctx.add_init_script(INIT); actx.add_init_script(INIT)
        errs = []
        cu = cctx.new_page(); cu.on('pageerror', lambda e: errs.append('고객:' + str(e))); cu.on('dialog', lambda d: d.accept())
        ad = actx.new_page(); ad.on('pageerror', lambda e: errs.append('관리자:' + str(e))); ad.on('dialog', lambda d: d.accept())
        shot = lambda pg, n: pg.screenshot(path=os.path.join(OUT, n), full_page=False)

        # 1. 고객 가입(화면)
        cu.goto(WEB + '/web/join.html'); cu.wait_for_timeout(800)
        ok('고객 화면이 서버 모드로 켜짐', cu.evaluate("PW.api.mode()==='server' && !!PW.api.srv && PW.api.srv.who.kind==='guest'"), cu.evaluate("PW.api.srv && PW.api.srv.who.kind"))
        # 사업자 셀러로 가입(쿠팡 로켓그로스 납품) — 개인은 신청서에서 통관부호 바깥 검증(관세청)을 눌러야 해 시험에서 바깥으로 나가지 않게 사업자로
        cu.evaluate("document.querySelector('input[name=kind][value=biz]').click()"); cu.wait_for_timeout(200)
        for k, v in [('loginId', LOGIN), ('pw', 'B2flow#26'), ('pw2', 'B2flow#26'), ('name', '(주)서버무역'), ('nameEn', 'SERVER TRADE'), ('bizNo', '123-45-' + str(int(time.time()))[-5:]), ('manager', '김서버'),
                     ('phone', '010-7' + str(int(time.time()))[-3:] + '-' + str(int(time.time()))[-4:]), ('email', LOGIN + '@example.com'), ('zip', '04001'), ('addr', '서울 마포구 월드컵북로 12, 302호')]:
            cu.fill('#' + k, v)
        cu.check('#t1'); cu.check('#t2')
        cu.locator('button[type=submit]').click(); cu.wait_for_timeout(1500)
        box = cu.evaluate("(PW.me()||{}).box"); mid = cu.evaluate("(PW.me()||{}).id")
        ok('1. 가입 → 로그인됨 · 사서함 번호(서버 발급)', bool(box) and 'PW' in box and box in cu.inner_text('main'), box)
        shot(cu, '1_join_done.png')

        # 2. 관리자 로그인(서버 계정) → 회원목록에 그 회원
        ad.goto(WEB + '/admin/'); ad.wait_for_timeout(1000)
        ok('관리자 화면: 서버 모드는 로그인 화면부터', ad.locator('#login').count() == 1)
        ad.fill('#loginId', 'admin'); ad.fill('#loginPw', 'wrong-password'); ad.locator('.login__go').click(); ad.wait_for_timeout(500)
        ok('틀린 비밀번호 → 거절', ad.locator('#login').count() == 1 and '맞지 않습니다' in ad.inner_text('#loginErr'), ad.inner_text('#loginErr'))
        ad.fill('#loginPw', ADMIN_PW); ad.locator('.login__go').click(); ad.wait_for_timeout(1000)
        ok('관리자 로그인 → 화면 들어감', ad.locator('#login').count() == 0 and ad.evaluate("PW.api.srv.who.kind") == 'admin')
        ad.goto(WEB + '/admin/#/member/list'); ad.wait_for_timeout(1200)
        t = ad.inner_text('#view'); ok('2. 관리자 회원목록에 가입한 회원', LOGIN in t and box in t, LOGIN)
        shot(ad, '2_admin_members.png')

        # 3. 관리자 예치금 지급(화면 팝업: 예치금 등록) → 고객 예치금
        ad.evaluate(f"ADM.pop.deposit('{mid}')"); ad.wait_for_timeout(500)
        ad.fill('#dpMemo', '예치금 지급(시험)'); ad.fill('#dpAmt', '100000')
        if ad.locator('#dpSign').count(): ad.select_option('#dpSign', '1')
        shot(ad, '3a_admin_deposit_pop.png')
        ad.locator('#dpSave').click(); ad.wait_for_timeout(800)
        ok('3. 관리자 예치금 등록 → 서버 잔액 100,000', ad.evaluate(f"PW.member('{mid}').balance") == 100000)
        cu.goto(WEB + '/web/deposit.html'); cu.wait_for_timeout(1000)
        ok('3. 고객 예치금 화면에 100,000', cu.evaluate("PW.me().balance") == 100000 and '100,000' in cu.inner_text('main'), cu.evaluate("PW.me().balance"))
        shot(cu, '3b_customer_deposit.png')

        # 4. 고객 배송대행 신청서(화면)
        cu.goto(WEB + '/web/apply.html'); cu.wait_for_timeout(1200)
        made = None
        try:
            cu.check('#agree'); cu.evaluate("document.querySelector('input[name=method][value=SEA]').click()")
            cu.evaluate("document.querySelector('input[name=dest][value=ROCKET]').click()"); cu.wait_for_timeout(300)   # tools/e2e.py 와 같은 받을 곳(로켓그로스)
            cu.select_option('#d_centerName', index=1); cu.fill('#d_bookingNo', '12345678')
            cu.fill('#r_phone', '01062031188')
            row = cu.locator('#items .it').first
            def fill_ph(ph, val):
                el = row.locator(f"input[placeholder='{ph}'], input[aria-label='{ph}']")
                if el.count(): el.first.fill(val)
            fill_ph('트래킹번호(Tracking No)', TRK)
            row.locator("select[data-k='customsId']").select_option(label='[목록통관] 생활용품> 수납 바구니')
            fill_ph('상품명 영문', 'Storage basket'); fill_ph('수량', '2'); fill_ph('단가(¥)', '30'); fill_ph('색상', 'white'); fill_ph('사이즈', 'free')
            fill_ph('이미지URL', 'https://postwing.co.kr/img/og-logo.png'); fill_ph('쿠팡 상품 바코드', 'S0012345678')
            shot(cu, '4a_apply_form.png')
            cu.locator("button:text-is('접수신청')").first.click(); cu.wait_for_timeout(1800)
            made = cu.evaluate("(()=>{const l=PW.myOrders(PW.me().id); return l.length?l[0].id:null})()")
        except Exception as e:
            print('신청서 화면 입력 중 예외:', e)
        ok('4. 신청서 화면 접수 → 서버에 주문 생김', bool(made), made)
        if not made:   # 화면 양식이 바뀌어 못 채운 경우만: 같은 함수(PW.createOrder)를 고객 화면에서 불러 다음 단계를 이어 봄(보고서에 따로 적음)
            made = cu.evaluate("""(t)=>{const m=PW.me(); return PW.createOrder({type:'delivery',memberId:m.id,centerId:'WH',methodId:'SEA',autoPay:false,centerMemo:'',
              receiver:{kind:'person',nameKo:m.name,nameEn:m.nameEn,phone:m.phone,pccc:m.pccc,zip:m.zip,addr:m.addr,memo:''},
              items:[{shop:'Taobao',tracking:t,carrier:'中通(ZTO)',name:'수납 바구니',nameEn:'Storage basket',category:'생활용품',qty:2,price:30}],addons:[]},true)}""", TRK)
            print('대체: PW.createOrder →', made)
        oid = made
        st = cu.evaluate(f"(PW.order('{oid}')||{{}}).status")
        ok('4. 고객 쪽 주문 상태 접수신청', st == 'REQ', st)
        shot(cu, '4b_customer_order.png')

        # 5. 관리자 주문전체에 그 신청서(다른 브라우저 — 3초마다 받는 자료로) → 입고
        ad.goto(WEB + '/admin/#/order/all?no=' + oid); ad.wait_for_timeout(1500)
        ok('5. 관리자 주문전체에 고객 신청서', oid in ad.inner_text('#view'), oid)
        shot(ad, '5a_admin_order_all.png')
        trk = cu.evaluate(f"PW.order('{oid}').items[0].tracking")
        r = ad.evaluate(f"JSON.stringify(PW.scanInbound({{tracking:'{trk}', weight:1.2, rack:'A-001', worker:'王芳'}}))")
        st = ad.evaluate(f"PW.order('{oid}').status")
        ok('5. 관리자 입고 처리(PW.scanInbound → 서버) → 입고완료', st == 'IN_DONE', st + ' ' + r[:80])

        # 6. 관리자 배송비용(견적) 청구
        ad.evaluate(f"PW.startPack('{oid}','王芳')")
        r = ad.evaluate(f"JSON.stringify(PW.addCharge('{oid}',{{type:'SHIP', boxes:[{{w:1.3,l:35,wd:25,h:12}}], actor:ADM.ME}}))")
        due = ad.evaluate(f"PW.due(PW.order('{oid}'))"); st = ad.evaluate(f"PW.order('{oid}').status")
        ok('6. 배송비용 청구 → 결제대기 · 금액', st == 'PAY_WAIT' and due > 0, f'{st} {due}')
        ad.goto(WEB + '/admin/#/order/view?id=' + oid); ad.wait_for_timeout(1200); shot(ad, '6_admin_order_charged.png')

        # 7. 고객: 결제대기·금액 → 예치금 결제(화면)
        cu.wait_for_timeout(3500)   # 3초마다 받는 자료로 고객 화면도 바뀜
        cu.goto(WEB + f'/web/order.html?id={oid}'); cu.wait_for_timeout(1000)
        st = cu.evaluate(f"PW.order('{oid}').status"); cdue = cu.evaluate(f"PW.due(PW.order('{oid}'))")
        ok('7. 고객 화면 결제대기 · 같은 금액', st == 'PAY_WAIT' and cdue == due and '결제대기' in cu.inner_text('main'), f'{st} {cdue}')
        shot(cu, '7a_customer_pay_wait.png')
        cu.goto(WEB + f'/web/pay.html?id={oid}'); cu.wait_for_timeout(1000); bal0 = cu.evaluate("PW.me().balance")
        full = cu.locator("button:has-text('예치금 전액 사용'), label:has-text('예치금 전액 사용')")
        if full.count(): full.first.click(); cu.wait_for_timeout(300)
        if cu.locator('#useAll').count(): cu.locator('#useAll').click(); cu.wait_for_timeout(300)
        shot(cu, '7b_customer_pay.png')
        cu.locator('#payBtn').click(); cu.wait_for_timeout(600)
        if cu.locator('#payGo').count(): cu.locator('#payGo').click()
        cu.wait_for_timeout(1500)
        st = cu.evaluate(f"PW.order('{oid}').status"); bal1 = cu.evaluate("PW.me().balance")
        ok('7. 예치금 결제(화면) → 결제완료 · 잔액 차감', st == 'PAID' and bal0 - bal1 == due, f'{st} {bal0}->{bal1}')

        # 8. 관리자: 결제완료 보임 → 출고
        ad.wait_for_timeout(3500); ad.goto(WEB + '/admin/#/order/all?no=' + oid); ad.wait_for_timeout(1200)
        st = ad.evaluate(f"PW.order('{oid}').status")
        ok('8. 관리자 화면 결제완료', st == 'PAID' and '결제완료' in ad.inner_text('#view'), st)
        shot(ad, '8a_admin_paid.png')
        r = ad.evaluate(f"JSON.stringify([PW.scanOut('{oid}',{{krTracking:'684000111222',krCarrier:'CJ대한통운',worker:'李强'}}), PW.shipOut('{oid}',ADM.ME)])")
        st = ad.evaluate(f"PW.order('{oid}').status"); ok('8. 출고 처리 → 출고완료', st == 'OUT_DONE', r)

        # 9. 고객 배송 조회
        cu.wait_for_timeout(3500)
        cu.goto(WEB + f'/web/track.html?q={trk}'); cu.wait_for_timeout(1200); t = cu.inner_text('main')
        ok('9. 고객 배송 조회에 출고완료 · 국내 운송장', '684000111222' in t and ('출고완료' in t or '출고' in t), t[:120].replace('\n', ' '))
        shot(cu, '9_customer_track.png')

        # 10. 거부: 고객 화면에서 관리자 일·돈 칸
        r = cu.evaluate(f"""(()=>{{ const m=PW.me(), b=m.balance; const x=new XMLHttpRequest(); x.open('POST','{API}/api/pw/call',false); x.withCredentials=true; x.setRequestHeader('Content-Type','application/json');
            x.send(JSON.stringify({{scope:'member',fn:'adjustDeposit',args:[m.id,999999,'셀프']}})); return [x.status, JSON.parse(x.responseText).why, b] }})()""")
        ok('10. 고객이 서버에 예치금 지급 함수 → 403', r[0] == 403, r[1])
        r = cu.evaluate("(()=>{ const m=PW.me(), b=m.balance; m.balance = b + 500000; PW.save(); return PW.api.srv.idle().then(() => [b, PW.me().balance]) })()")   # b4: 저장은 비동기 — 서버 답(거부·되돌림)을 기다림
        ok('10. 고객 화면이 잔액을 직접 고쳐 저장 → 서버 거부 · 되돌림', r[0] == r[1], r)
        n = cu.evaluate("PW.db.members.length + '/' + PW.db.orders.filter(o=>o.memberId!==PW.me().id).length")
        ok('10. 고객 브라우저 자료: 회원 1명 · 남의 주문 0', n == '1/0', n)

        # 11. API 서버를 껐다 켬 → 자료 그대로
        api.terminate(); api.wait(10); time.sleep(0.5)
        api = start_api()
        cu.goto(WEB + f'/web/order.html?id={oid}'); cu.wait_for_timeout(1200)
        ad.goto(WEB + '/admin/#/order/all?no=' + oid); ad.wait_for_timeout(1500)
        st = cu.evaluate(f"(PW.order('{oid}')||{{}}).status"); bal = cu.evaluate("PW.me() && PW.me().balance")
        ok('11. 서버 다시 켠 뒤 고객: 출고완료 · 잔액', st == 'OUT_DONE' and bal == 100000 - due, f'{st} {bal}')
        ok('11. 서버 다시 켠 뒤 관리자: 로그인 유지 · 주문 보임', ad.evaluate("PW.api.srv.who.kind") == 'admin' and oid in ad.inner_text('#view'))
        shot(cu, '11a_after_restart_customer.png'); shot(ad, '11b_after_restart_admin.png')
        # 12. 고객 화면 전체(로그인 상태 · 로그아웃 상태)를 서버 모드로 열어 오류 세기
        pages = sorted(f for f in os.listdir(os.path.join(ROOT, 'web')) if f.endswith('.html'))
        e0 = len(errs); bad = []
        for who in ('회원', '손님'):
            if who == '손님': cu.evaluate("PW.logout()")
            for f in pages:
                n0 = len(errs); cu.goto(WEB + '/web/' + f); cu.wait_for_timeout(350)
                if len(errs) > n0: bad.append(who + ':' + f)
        ok('12. 고객 화면 %d쪽 × (회원·손님) 서버 모드로 열어 오류 0' % len(pages), len(errs) == e0, ', '.join(bad)[:300])
        ok('12. 로그아웃 뒤 브라우저 자료에 회원·주문 없음', cu.evaluate("PW.db.members.length + PW.db.orders.length") == 0)
        ok('화면 오류 없음', not errs, '; '.join(errs)[:400])
        b.close()
finally:
    try: api.terminate(); api.wait(10)
    except Exception: pass
    if web: web.terminate()
    try: db.stdin.close(); db.wait(60)
    except Exception: db.kill()
    api_log.close()
print(f'화면 흐름 시험: {sum(res)}/{len(res)} 통과', flush=True)
