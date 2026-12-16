"""밤샘 시험 F: 보안 점검에서 나온 길을 실제 요청으로 눌러 봄(로컬 묶음에서만).
실행: PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/night_F.py"""
import sys, os, json, time, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(__file__))
from night_lib import *

JS_CALL = """(a) => fetch(PW.API_BASE + a[0], {method: a[1], credentials: 'include', headers: a[2] ? {'Content-Type': 'application/json'} : {}, body: a[2] ? JSON.stringify(a[2]) : undefined})
  .then(async r => ({s: r.status, j: await r.json().catch(() => null)})).catch(e => ({s: 0, j: String(e)}))"""
def req(pg, path, method='GET', body=None): return pg.evaluate(JS_CALL, [path, method, body])
def call(pg, scope, fn, args): return req(pg, '/api/pw/call', 'POST', {'scope': scope, 'fn': fn, 'args': args})
def state(pg, scope='member', full=False): return req(pg, '/api/pw/state?scope=%s%s' % (scope, '&full=1' if full else ''))['j']
def T(tid, name, fn):
    try: fn()
    except Exception as e: ok(tid, name, False, '시험 중 오류: ' + str(e)[:300])
def trk(): return 'PWT' + str(int(time.time() * 1000))[-10:]
def item(**k):
    d = {'name': 'PW TEST 상품', 'nameEn': 'PW TEST', 'qty': 1, 'price': 10, 'tracking': trk()}; d.update(k); return d

with browser() as b:
    A = customer(b); B = customer(b); G = customer(b); AD = admin(b, login=True)
    aid, apw, am = join(A, 'person'); time.sleep(0.3)
    bid, bpw, bm = join(B, 'person')
    G.goto(WEB + '/web/login.html'); G.wait_for_timeout(500)
    A_ID = (am or {}).get('id'); B_ID = (bm or {}).get('id')
    print('가입', aid, A_ID, bid, B_ID, flush=True)

    # 주문 하나(A)
    r = call(A, 'member', 'createOrder', [{'type': 'delivery', 'items': [item()]}, False])
    OID = r['j'].get('result') if r['j'] else None
    if isinstance(OID, dict): OID = OID.get('id')
    print('A 주문', r['s'], OID, flush=True)

    def s01():
        NEW = 'Newpw#' + str(int(time.time()))[-6:]
        r1 = req(A, '/api/me/password', 'POST', {'oldPw': apw, 'newPw': NEW})
        r2 = req(G, '/api/auth/login', 'POST', {'loginId': aid, 'pw': apw})
        r3 = req(G, '/api/auth/login', 'POST', {'loginId': aid, 'pw': NEW})
        req(G, '/api/auth/logout', 'POST', {})
        r4 = req(A, '/api/me')   # 바꾼 브라우저의 옛 세션
        if r4['s'] != 200: req(A, '/api/auth/login', 'POST', {'loginId': aid, 'pw': NEW})
        ok('S01', '비밀번호 변경 뒤 옛 비밀번호 로그인 거절·새 비밀번호 성공', r1['s'] == 200 and r2['s'] == 401 and r3['s'] == 200, '변경=%s 옛=%s 새=%s 옛세션=%s' % (r1['s'], r2['s'], r3['s'], r4['s']))
    T('S01', '비밀번호', s01)

    def s02():
        out = {}
        for lab, it in [('음수', item(qty=-1)), ('소수', item(qty=1.5)), ('글자단가', item(price='abc')), ('배열수량', item(qty=[1]))]:
            out[lab] = call(A, 'member', 'createOrder', [{'type': 'delivery', 'items': [it]}, False])['s']
        raw = '{"scope":"member","fn":"createOrder","args":[{"type":"delivery","items":[{"name":"PW TEST","qty":1,"price":1,"__proto__":{"qty":-5}}]},false]}'
        out['proto'] = A.evaluate("(b) => fetch(PW.API_BASE + '/api/pw/call', {method: 'POST', credentials: 'include', headers: {'Content-Type': 'application/json'}, body: b}).then(r => r.status)", raw)
        ok('S02', '신청 값 위조(음수·소수·글자·__proto__) 전부 거절', all(v == 403 for v in out.values()), out)
    T('S02', '신청 값', s02)

    def s03():
        x = '<img src=x onerror=alert(1)>'
        r1 = call(A, 'member', 'updateOrder', [OID, {'items': [item(proNo=x)]}])
        r2 = call(A, 'member', 'updateOrder', [OID, {'items': [item(cod=-1000, adminMemo='위조', inWeight=99, tracking=trk())]}])
        st = state(AD, 'admin', True); o = [o for o in st['db']['orders'] if o['id'] == OID][0]
        bad = [k for it in o['items'] for k in ('cod', 'inWeight') if it.get(k)] + [it.get('adminMemo') for it in o['items'] if it.get('adminMemo') == '위조'] + [it['proNo'] for it in o['items'] if not str(it.get('proNo', '')).isdigit()]
        r3 = call(A, 'member', 'addItem', [OID, item(cod=-5, proNo=x)])
        r4 = call(A, 'member', 'setItemField', [OID, 0, 'proNo', x])
        st = state(AD, 'admin', True); o = [o for o in st['db']['orders'] if o['id'] == OID][0]
        bad += [it['proNo'] for it in o['items'] if not str(it.get('proNo', '')).isdigit()] + [1 for it in o['items'] if it.get('cod')]
        ok('S03', '주문 고치기로 상품번호에 스크립트·서버 전용 칸(착불비·관리자 메모) 넣기 막힘', r1['s'] == 403 and r4['s'] == 403 and not bad, 'proNo글자=%s 잠긴칸 요청=%s 남은 위조값=%s addItem=%s setItemField=%s' % (r1['s'], r2['s'], bad, r3['s'], r4['s']))
    T('S03', '상품 줄', s03)

    def s04():
        r1 = call(A, 'member', 'setDestDoc', [OID, 'docsInside', {'name': 'a.pdf', 'data': 'javascript:alert(1)'}])
        r2 = call(A, 'member', 'setItemBarcode', [OID, 0, {'file': {'name': 'a.png', 'data': 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='}}])
        r3 = call(A, 'member', 'setBizDoc', [A_ID, {'name': 'a.png', 'type': 'image/png', 'data': 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='}])
        r4 = req(A, '/api/files', 'POST', {'data': 'data:image/png;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='})
        ok('S04', '파일 자리에 javascript:·HTML 넣기 거절(문서·바코드·등록증·파일 올리기)', r1['s'] == 403 and r2['s'] == 403 and r3['s'] == 403 and r4['s'] == 415, '문서=%s 바코드=%s 등록증=%s 파일=%s' % (r1['s'], r2['s'], r3['s'], r4['s']))
    T('S04', '파일', s04)

    def s05():
        r1 = call(A, 'member', 'requestDeposit', [A_ID, 77000, '김민수이준호이서연박지훈최유진정하늘강바다', []])
        r2 = call(A, 'member', 'requestDeposit', [B_ID, 1000, 'PW TEST', []])
        r3 = call(A, 'member', 'requestDeposit', [A_ID, -5, 'PW TEST', []])
        ok('S05', '입금 신청: 긴 입금자명·남의 회원·음수 금액 거절', r1['s'] == 403 and r2['s'] == 403 and r3['s'] == 403, '긴이름=%s 남의회원=%s 음수=%s' % (r1['s'], r2['s'], r3['s']))
    T('S05', '입금 신청', s05)

    def s06():
        r1 = call(A, 'member', 'updateMember', [A_ID, {'favHs': {'length': '<img src=x onerror=alert(1)>'}}])
        r2 = call(A, 'member', 'updateMember', [A_ID, {'deposit': 9999999}])
        r3 = call(A, 'member', 'updateMember', [A_ID, {'grade': 'VIP', 'approved': True}])
        r4 = call(A, 'member', 'updateMember', [B_ID, {'name': 'PW TEST 위조'}])
        ok('S06', '회원정보: 배열 칸 위조·예치금·등급·남의 회원 고치기 거절', all(r['s'] == 403 for r in (r1, r2, r3, r4)), '%s %s %s %s' % (r1['s'], r2['s'], r3['s'], r4['s']))
    T('S06', '회원정보', s06)

    def s07():
        for fn, args in [('adjustDeposit', [A_ID, 100000, '위조', 'IN']), ('confirmDeposit', ['d1']), ('linkBankIn', ['b1', 'd1']), ('addCharge', [OID, {'type': 'SHIP', 'amount': -100}]), ('setStatus', [OID, 'PAID']), ('issueCoupon', [A_ID, 'c1'])]:
            r = call(A, 'member', fn, args)
            if r['s'] != 403: return ok('S07', '고객이 돈 만드는 관리자 기능 부르기 거절', False, '%s → %s' % (fn, r['s']))
        r = call(A, 'admin', 'adjustDeposit', [A_ID, 100000, '위조', 'IN'])
        r2 = call(A, 'member', 'pay', [OID, {'method': 'bank', 'actor': '관리자'}])
        ok('S07', '고객이 돈 만드는 관리자 기능 부르기 거절(예치금 지급·입금 확인·청구·상태·쿠폰 발급·관리자 scope)', r['s'] in (401, 403) and r2['s'] == 403, 'scope admin=%s 무통장 결제 위조=%s' % (r['s'], r2['s']))
    T('S07', '권한', s07)

    def s08():
        r1 = call(B, 'member', 'updateOrder', [OID, {'memo': '남의 주문'}])
        r2 = call(B, 'member', 'setStatus', [OID, 'CANCEL'])
        sb = state(B); seen = [o['id'] for o in sb['db'].get('orders', [])]
        r3 = req(B, '/api/pw/save', 'POST', {'scope': 'member', 'items': [{'coll': 'orders', 'id': OID, 'row': {'id': OID, 'memberId': B_ID}}]})
        r4 = req(B, '/api/pw/rows?coll=orders')
        ok('S08', '남의 주문 고치기·취소·가로채기·관리자 조회 거절, 내 자료에 남의 주문 없음', r1['s'] == 403 and r2['s'] == 403 and OID not in seen and r3['s'] in (403, 409) and r4['s'] == 401, '고침=%s 취소=%s 보임=%s 저장=%s rows=%s' % (r1['s'], r2['s'], OID in seen, r3['s'], r4['s']))
    T('S08', '남의 자료', s08)

    def s09():
        r1 = req(A, '/api/pw/save', 'POST', {'scope': 'member', 'items': [{'coll': 'zz', 'id': '1', 'row': {'id': '1'}}]})
        r2 = req(AD, '/api/pw/save', 'POST', {'scope': 'admin', 'items': [{'coll': 'settings', 'id': 'x', 'row': {'id': 'x'}}]})
        st = state(AD, 'admin'); okset = isinstance(st['db'].get('settings'), dict)
        ok('S09', '저장 길: 없는 자료 이름·설정 묶음 덮어쓰기 거절, 설정 그대로', r1['s'] == 403 and r2['s'] == 403 and okset, '고객=%s 관리자=%s 설정 온전=%s' % (r1['s'], r2['s'], okset))
    T('S09', '저장 길', s09)

    def s10():
        g = state(G); db = g['db']
        codes = [c for c in db.get('coupons', []) if 'code' in c]
        rev = req(G, '/api/pw/rev')['j']['rev']
        call(A, 'member', 'createOrder', [{'type': 'delivery', 'items': [item()]}, False])
        ch = req(G, '/api/pw/changes?since=%s' % rev)['j']
        leak = [c for c in (ch.get('changes') or []) if c.get('coll') in ('orders', 'members', 'notices', 'ledger', 'payments', 'depositReqs')]
        ok('S10', '손님(로그인 없음) 자료: 주문·회원 0건, 쿠폰 등록 번호 없음, 변경 내역에 남의 건 번호 없음', not db.get('orders') and not db.get('members') and not codes and not leak and g['who']['kind'] == 'guest',
           '주문=%s 회원=%s 쿠폰=%s 번호 있는 쿠폰=%s 변경 흘림=%s full=%s' % (len(db.get('orders', [])), len(db.get('members', [])), len(db.get('coupons', [])), len(codes), leak[:3], ch.get('full')))
    T('S10', '손님 자료', s10)

    def s11():
        r0 = call(AD, 'admin', 'adjustDeposit', [A_ID, 50000, 'PW TEST 시험 충전', 'IN'])
        r1 = call(AD, 'admin', 'addCharge', [OID, {'type': 'ETC', 'name': 'PW TEST 청구', 'amount': 30000}])
        o = [o for o in state(AD, 'admin', True)['db']['orders'] if o['id'] == OID][0]
        cid = [c['id'] for c in o.get('charges', []) if c.get('state') == 'WAIT']
        if not cid: return ok('S11', '같은 결제 동시 2번 → 한 번만 빠짐', False, '청구를 만들지 못함: 충전=%s 청구=%s %s' % (r0['s'], r1['s'], json.dumps(r1['j'], ensure_ascii=False)[:200]))
        dep0 = state(A)['db']['members'][0].get('balance')
        two = A.evaluate("""(a) => Promise.all([0, 1, 2].map(() => fetch(PW.API_BASE + '/api/pw/call', {method: 'POST', credentials: 'include', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({scope: 'member', fn: 'pay', args: [a[0], {chargeIds: a[1], method: 'deposit'}]})}).then(r => r.json()).then(j => j && j.result && j.result.ok !== false && j.ok ? 1 : 0)))""", [OID, cid])
        dep1 = state(A)['db']['members'][0].get('balance')
        pays = [p for p in state(AD, 'admin', True)['db'].get('payments', []) if p.get('orderId') == OID]
        r2 = call(A, 'member', 'pay', [OID, {'chargeIds': cid, 'method': 'deposit', 'amount': 1}])
        dep2 = state(A)['db']['members'][0].get('balance')
        ok('S11', '같은 결제 동시 3번·다시 1번 → 예치금 한 번만 빠짐(금액은 서버 청구액)', dep0 - dep1 == 30000 and dep2 == dep1, '예치금 %s → %s → %s · 성공 응답 %s · 결제 기록 %s건' % (dep0, dep1, dep2, two, len(pays)))
    T('S11', '중복 결제', s11)

    def s12():
        dep0 = state(A)['db']['members'][0].get('balance')
        rs = A.evaluate("""(a) => Promise.all([0, 1, 2].map(() => fetch(PW.API_BASE + '/api/pw/call', {method: 'POST', credentials: 'include', headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({scope: 'member', fn: 'requestRefund', args: [a[0], a[1], {bank: 'PW TEST', account: '0', holder: 'PW TEST'}]})}).then(r => r.json()).then(j => JSON.stringify(j.result || j.why || '').slice(0, 80))))""", [A_ID, dep0])
        r2 = call(A, 'member', 'requestRefund', [A_ID, dep0 + 1000000, {'bank': 'PW TEST', 'account': '0', 'holder': 'PW TEST'}])
        ad = state(AD, 'admin', True)['db']; reqs = [x for x in ad.get('refundReqs', []) if x.get('memberId') == A_ID and x.get('state') in ('WAIT', 'REQ', None)]
        tot = sum(int(x.get('amount') or 0) for x in reqs)
        ok('S12', '환불 신청 동시 3번·잔액보다 큰 금액 → 잔액을 넘겨 신청되지 않음', tot <= dep0, '잔액 %s · 걸린 환불 신청 합계 %s(%s건) · 큰 금액=%s %s · 응답 %s' % (dep0, tot, len(reqs), r2['s'], json.dumps(r2['j'], ensure_ascii=False)[:100], rs))
    T('S12', '중복 환불', s12)

    def s13():
        call(AD, 'admin', 'updateOrder', [OID, {'adminMemo': 'PW TEST 관리자만 보는 메모'}, '관리자'])
        o = [o for o in state(A)['db']['orders'] if o['id'] == OID][0]
        txt = json.dumps(o, ensure_ascii=False)
        ok('S13', '고객 자료에 관리자 메모 없음', '관리자만 보는 메모' not in txt and 'adminMemo' not in [k for k in o.keys()], 'adminMemo 칸=%s 기록 %s줄' % ('adminMemo' in o, len(o.get('log') or [])))
    T('S13', '관리자 메모', s13)

    def s14():
        def post(origin, ctype='application/json'):
            rq = urllib.request.Request(API + '/api/auth/logout', data=b'{}', method='POST', headers={'Content-Type': ctype, 'Origin': origin})
            try: return urllib.request.urlopen(rq, timeout=5).status
            except urllib.error.HTTPError as e: return e.code
        a, c = post('https://evil.example'), post(WEB, 'text/plain')
        ck = A.context.cookies(API); flags = [(x['name'][:6], x['httpOnly'], x['sameSite']) for x in ck]
        ok('S14', '다른 사이트에서 온 요청(CSRF) 거절 · 쿠키 HttpOnly·SameSite', a == 403 and c == 415 and ck and all(x['httpOnly'] and x['sameSite'] in ('Lax', 'Strict') for x in ck), '다른 출처=%s 글자 형식=%s 쿠키=%s' % (a, c, flags))
    T('S14', 'CSRF', s14)

    def s15():
        ph = '0107' + str(int(time.time() * 1000))[-7:]
        r1 = req(G, '/api/auth/code', 'POST', {'phone': ph}); r2 = req(G, '/api/auth/code', 'POST', {'phone': ph})
        ok('S15', '같은 번호로 확인 문자 연달아 요청 → 두 번째 거절(시험 환경은 문자 안 나감)', r1['s'] == 200 and r2['s'] == 429, '%s %s mock=%s' % (r1['s'], r2['s'], (r1['j'] or {}).get('mock')))
    T('S15', '문자 반복', s15)

    def s16():
        x = '<img src=x onerror="window.__xss=1">'
        call(A, 'member', 'updateMember', [A_ID, {'addr': x, 'nameEn': x}])
        call(A, 'member', 'updateOrder', [OID, {'memo': x, 'receiver': {'nameKo': x, 'addr': x, 'memo': x}}])
        call(A, 'member', 'addChat', [OID, 'member', x])
        hits = []
        for h in ['#/order/all', '#/member/list', '#/todo']:
            AD.goto(WEB + '/admin/' + h); AD.wait_for_timeout(1500); AD.reload(); AD.wait_for_timeout(2500)
            if AD.evaluate('() => window.__xss === 1'): hits.append(h)
        AD.goto(WEB + '/admin/#/order/all?no=' + OID); AD.wait_for_timeout(2000)
        try:
            AD.locator('a:has-text("%s"), [data-id="%s"]' % (OID, OID)).first.click(timeout=3000); AD.wait_for_timeout(1500)
        except Exception: pass
        if AD.evaluate('() => window.__xss === 1'): hits.append('주문 팝업')
        ok('S16', '고객이 적은 글(주소·메모·받는 사람·문의)에 넣은 스크립트가 관리자 화면에서 실행되지 않음', not hits, '실행된 화면=%s 화면오류=%s' % (hits, AD.errs[-2:]))
    T('S16', '저장형 XSS', s16)

done('F')
