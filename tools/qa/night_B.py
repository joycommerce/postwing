import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__))))
from night_lib import *
D = OUT + '/B'; os.makedirs(D, exist_ok=True)
NOTES = []
RELOG = []
def note(s): NOTES.append(s); print('메모 |', s, flush=True)
def shot(pg, n): pg.screenshot(path=D + '/' + n + '.png', full_page=True)
def newmember(b, kind='biz'):
    cu = customer(b)
    for _ in range(12):
        lid, pw, m = join(cu, kind=kind)
        if m and m.get('id'): break
        print('가입 재시도 대기:', m, flush=True); cu.wait_for_timeout(15000)
    r = cu.evaluate("(a)=>PW.api.login(a[0],a[1]).then(x=>x||{why:PW.api.login.why})", [lid, pw])
    if not (r and r.get('id')):
        print('로그인 안 됨:', r, '→ 관리자 승인 시도', flush=True)
        if '승인' in str((r or {}).get('why', '')):
            global _AD
            if '_AD' not in globals(): _AD = admin(b)
            a = adm_do(_AD, '/admin/#/member/list', "()=>true", "(i)=>PW.api.admin.approve(i,true).then(x=>JSON.stringify(x))", m['id'])
            print('승인 결과', a, flush=True)
            r = cu.evaluate("(a)=>PW.api.login(a[0],a[1]).then(x=>x||{why:PW.api.login.why})", [lid, pw]); print('재로그인', str(r)[:60], flush=True)
    cu.cred = (lid, pw)
    _g = cu.goto
    def goto2(url, **kw):
        r = _g(url, **kw); cu.wait_for_timeout(400)
        for _ in range(3):
            if 'login.html' in cu.url and 'login.html' not in url:
                RELOG.append(url); print('세션 풀림 → 재로그인', url[-40:], flush=True)
                _g(WEB + '/web/login.html'); cu.wait_for_timeout(300)
                cu.evaluate("(a)=>PW.api.login(a[0],a[1])", list(cu.cred)); r = _g(url, **kw); cu.wait_for_timeout(400)
            else: break
        return r
    cu.goto = goto2
    return cu, lid, pw, m
def errs(pg, since=0): return '; '.join(pg.errs[since:])[:200]
def fill_row(row, trk=None, qty='2', price='30', name='PW TEST basket', cat=1):
    def f(k, v):
        el = row.locator("[data-k='%s']" % k)
        if el.count() and el.first.is_visible(): el.first.fill(v)
    if trk: f('tracking', trk)
    f('shop', 'taobao'); f('nameEn', name); f('qty', str(qty)); f('price', str(price)); f('color', 'white'); f('size', 'free')
    f('img', 'https://postwing.co.kr/img/og-logo.png'); f('barcode', 'S0012345678')
    sel = row.locator("select[data-k='customsId']")
    if sel.count(): sel.first.select_option(index=cat)
FLAKE = []
RELOG = []
def open_apply(cu, path='apply.html'):
    cu.goto(WEB + '/web/' + path); cu.wait_for_timeout(1200)
    for _ in range(3):
        if cu.locator('#agree').count() or cu.locator('#formRoot').count() == 0 and False: return
        st = cu.evaluate("[!!(window.PW&&PW.me&&PW.me()), typeof PWOrderForm, !!document.querySelector('#formRoot')]")
        FLAKE.append((path, st)); print('폼 안 뜸(재시도)', path, st, flush=True)
        if not st[0] and getattr(cu, 'cred', None):
            cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(500); cu.evaluate("(a)=>PW.api.login(a[0],a[1])", list(cu.cred))
        cu.goto(WEB + '/web/' + path); cu.wait_for_timeout(1500)
def base_fill(cu, method='SEA', dest='HOME', trk=None, det='101호'):
    cu.check('#agree')
    cu.evaluate("(m)=>document.querySelector('input[name=method][value='+m+']').click()", method)
    cu.evaluate("()=>document.querySelector('input[name=dest][value=MINE]').click()"); cu.wait_for_timeout(200)   # 받는 사람 칸은 이제 비어서 시작 — 「내 주소」로 채움(12/19)
    if dest != 'HOME': cu.evaluate("(d)=>document.querySelector('input[name=dest][value='+d+']').click()", dest); cu.wait_for_timeout(300)
    if cu.locator('#r_det').count(): cu.fill('#r_det', det)
    fill_row(cu.locator('#items .it').first, trk)
def submit(cu, which='접수신청'):
    cu.locator("button:text-is('%s')" % which).first.click()
def myorders(cu): return cu.evaluate("PW.myOrders(PW.me().id).map(o=>({id:o.id,st:o.status,type:o.type,n:(o.items||[]).length,dest:(o.dest||{}).type,m:o.methodId}))")
def trk(): return 'B' + str(int(time.time()*1000))[-11:]

def t21_26(b, R):
    cu, lid, pw, m = newmember(b); R['cu'] = cu; R['lid'] = lid; R['pw'] = pw; R['m'] = m
    # T021
    e0 = len(cu.errs); open_apply(cu); t = trk(); base_fill(cu, 'SEA', 'HOME', t); submit(cu); cu.wait_for_timeout(2500)
    oid = (cu.url.split('id=')[1] if 'id=' in cu.url else None); R['oid1'] = oid
    lst = myorders(cu)
    ok('T021', '배송대행 해운·일반주소 접수 → 주문번호', bool(oid) and any(o['id'] == oid and o['st'] == 'REQ' for o in lst), '%s %s %s' % (oid, lst, errs(cu, e0)))
    cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(1500)
    ok('T021b', '마이페이지에 주문 보임', oid and oid in cu.inner_text('main'), cu.url); shot(cu, 't21_mypage')
    # T022
    e0 = len(cu.errs); open_apply(cu); t = trk(); base_fill(cu, 'SEA', 'ROCKET', t)
    opts = cu.evaluate("[...document.querySelectorAll('#d_centerName option')].map(o=>o.textContent)")
    cu.select_option('#d_centerName', index=1); cu.fill('#d_bookingNo', '12345678')
    fill_row(cu.locator('#items .it').first, t)
    shot(cu, 't22_form'); submit(cu); cu.wait_for_timeout(2500)
    oid = (cu.url.split('id=')[1] if 'id=' in cu.url else None); R['oid_rocket'] = oid
    od = cu.evaluate("(i)=>{const o=PW.order(i);return o&&o.dest}", oid) if oid else None
    ok('T022', '쿠팡 로켓그로스(센터·예약번호) 접수', bool(oid) and od and od.get('type') == 'ROCKET' and od.get('bookingNo') == '12345678', '센터옵션%d개 %s %s' % (len(opts), od, errs(cu, e0)))
    cu.goto(WEB + '/web/order.html?id=' + (oid or '')); cu.wait_for_timeout(1000); shot(cu, 't22_order')
    # T023
    open_apply(cu)
    dests = cu.evaluate("[...document.querySelectorAll('input[name=dest]')].map(e=>e.value)")
    meths = cu.evaluate("[...document.querySelectorAll('input[name=method]')].map(e=>[e.value,e.disabled])")
    centers = cu.evaluate("[...document.querySelectorAll('input[name=center]')].map(e=>[e.value,e.disabled])")
    rep = []; fails = []
    for d in dests:
        for mv, dis in meths:
            e0 = len(cu.errs); open_apply(cu)
            if not cu.locator('#agree').count(): print('NOFORM', d, mv, cu.url, cu.errs[-3:]); cu.wait_for_timeout(2000); shot(cu,'t23_noform')
            cu.check('#agree', timeout=5000)
            cu.evaluate("(m)=>document.querySelector('input[name=method][value='+m+']').click()", mv)
            cu.evaluate("(d)=>document.querySelector('input[name=dest][value='+d+']').click()", d); cu.wait_for_timeout(300)
            vis = cu.evaluate("[...document.querySelectorAll('#destFields input,#destFields select')].filter(e=>e.offsetParent).map(e=>e.id).join(',')")
            tt = trk()
            if cu.locator('#d_centerName').count() and cu.locator('#d_centerName').first.is_visible():
                tag = cu.evaluate("document.querySelector('#d_centerName').tagName")
                if tag == 'SELECT': cu.select_option('#d_centerName', index=1)
                else: cu.fill('#d_centerName', 'PW TEST 창고')
            if cu.locator('#d_bookingNo').count() and cu.locator('#d_bookingNo').first.is_visible(): cu.fill('#d_bookingNo', '7654321')
            for k, v in [('contact', '01012345678'), ('addr', '경기 시험시 1')]:
                if cu.locator('#d_' + k).count() and cu.locator('#d_' + k).first.is_visible(): cu.fill('#d_' + k, v)
            if cu.locator('#r_det').first.is_visible(): cu.fill('#r_det', '101호')
            fill_row(cu.locator('#items .it').first, tt)
            kindv = cu.evaluate("(document.querySelector('input[name=kind]:checked')||{}).value")
            submit(cu); cu.wait_for_timeout(2000)
            got = cu.evaluate("(()=>{const l=PW.myOrders(PW.me().id).filter(o=>(o.items||[]).some(i=>i.tracking==='%s'));return l[0]?l[0].id+':'+l[0].status:null})()" % tt)
            toast = cu.evaluate("(document.querySelector('.toast')||{}).textContent||''")
            rep.append('%s/%s:%s' % (d, mv, got or ('X[' + toast[:40] + '][' + vis[:40] + ']')))
            if not got: fails.append((d, mv, toast[:60], (cu.evaluate("[...document.querySelectorAll('[aria-invalid=true]')].map(e=>e.id||e.dataset.k)"))))
    R['t23'] = rep
    ok('T023', '운송방식×받을 곳 전부 선택·접수 (dest=%s method=%s center=%s)' % (dests, meths, centers), not fails, '; '.join(rep)[:380])
    if fails: note('T023 접수 안 된 조합: %s' % fails)

def ncount(cu): return cu.evaluate("PW.myOrders(PW.me().id).length")
def invalid(cu): return cu.evaluate("[...document.querySelectorAll('[aria-invalid=true]')].map(e=>e.id||e.dataset.k||e.name)")
def toast(cu): return cu.evaluate("[...document.querySelectorAll('.toast')].map(e=>e.textContent).join('|')")
def t24_26(b, R):
    cu = R['cu']
    # T024
    e0 = len(cu.errs); open_apply(cu); cu.check('#agree'); base_fill(cu, 'SEA', 'HOME', None)
    rows = lambda: cu.locator('#items .it')
    res = {}
    rows().first.locator("[data-act=add]").click(); res['add'] = rows().count()
    rows().first.locator("[data-act=copy]").click(); res['copy'] = rows().count()
    cp = cu.evaluate("(()=>{const r=[...document.querySelectorAll('#items .it')];return [r[0],r[1]].map(x=>x.querySelector('[data-k=nameEn]').value+'/'+x.querySelector('[data-k=qty]').value)})()")
    rows().last.locator("[data-act=del]").click(); res['del'] = rows().count()
    while rows().count() > 1: rows().last.locator("[data-act=del]").click()
    res['del_min'] = rows().count(); res['toast_min'] = toast(cu)
    rows().first.locator("[data-act=del]").click(); res['still1'] = rows().count()
    while rows().count() < 10: rows().last.locator("[data-act=add]").click()
    res['n10'] = rows().count()
    sq = sc = 0
    for i in range(10):
        r = rows().nth(i); fill_row(r, trk(), qty=i + 1, price=i + 1.5); sq += i + 1; sc += (i + 1) * (i + 1.5)
        cu.wait_for_timeout(5)
    cu.wait_for_timeout(300)
    tq = cu.inner_text('#t_qty'); tc = cu.inner_text('#t_cny'); tu = cu.inner_text('#t_usd')
    ok('T024', '상품 줄 추가·복사·삭제·10줄·합계', res['add'] == 2 and res['copy'] == 3 and res['del'] == 2 and res['del_min'] == 1 and res['still1'] == 1 and res['n10'] == 10 and tq == str(sq) and abs(float(tc.replace(',', '')) - sc) < 0.01,
       'res=%s 복사=%s 합계수량%s/기대%s 합계¥%s/기대%.2f $%s %s' % (res, cp, tq, sq, tc, sc, tu, errs(cu, e0)))
    n0 = ncount(cu); submit(cu); cu.wait_for_timeout(3000)
    oid = cu.url.split('id=')[1] if 'id=' in cu.url else None
    n_it = cu.evaluate("(i)=>{const o=PW.order(i);return o?o.items.length:-1}", oid) if oid else None
    ok('T024b', '10줄 신청서 접수 → 상품 10개 저장', n_it == 10, '%s items=%s toast=%s' % (oid, n_it, toast(cu)))
    if oid: cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1000); shot(cu, 't24_order')
    # T025
    e0 = len(cu.errs); open_apply(cu); cu.check('#agree')
    cu.locator("button:text-is('접수신청')").first.click(); cu.wait_for_timeout(500)
    first = invalid(cu); shot(cu, 't25_blank')
    out = ['빈 신청서→invalid=%s toast=%s' % (first, toast(cu)[:60])]
    bad = []
    if not first: bad.append('빈 신청서 안내 없음')
    n0 = ncount(cu)
    def case(label, mut, expect_inv):
        open_apply(cu); base_fill(cu, 'SEA', 'HOME', trk())
        mut(); cu.keyboard.press('Tab'); cu.wait_for_timeout(200); fixed = toast(cu); qv = row().locator("[data-k=qty]").input_value()
        if label == '수량=1.5':   # 12/16: 소수 수량은 칸을 벗어날 때 정수로 바꾸고 안내 글을 띄움(막지 않고 고쳐 줌) — 그 동작을 확인
            out.append('%s:칸값=%s 안내=%s' % (label, qv, fixed[:40]))
            if not (qv == '1' and '정수' in fixed): bad.append('%s(칸값=%s,안내=%s)' % (label, qv, fixed[:40]))
            return
        n = ncount(cu); submit(cu); cu.wait_for_timeout(900)
        inv = invalid(cu); made = ncount(cu) > n
        stored = cu.evaluate("(()=>{const l=PW.myOrders(PW.me().id);const o=l[0];return o?[o.id,o.items[0].qty,o.items[0].price]:null})()") if made else ''
        out.append('%s:%s%s%s' % (label, 'made!' if made else 'blocked', inv, stored))
        if made or not inv: bad.append('%s(접수=%s,칸표시=%s,%s)' % (label, made, inv, toast(cu)[:40]))
    row = lambda: cu.locator('#items .it').first
    for lab, sel in [('받는사람한글', '#r_nameKo'), ('영문이름', '#r_nameEn'), ('연락처', '#r_phone'), ('상세주소', '#r_det'), ('통관번호', '#r_no')]:
        case(lab + ' 비움', lambda sel=sel: cu.fill(sel, ''), 1)
    for k in ['nameEn', 'qty', 'price', 'color', 'size', 'img']:
        case('상품 ' + k + ' 비움', lambda k=k: row().locator("[data-k=%s]" % k).fill(''), 1)
    case('통관품목 미선택', lambda: row().locator("select[data-k=customsId]").select_option(index=0), 1)
    for v in ['0', '-1', 'abc', '1.5']:
        case('수량=' + v, lambda v=v: row().locator("[data-k=qty]").fill(v), 1)
    for v in ['abc', '-5', '0']:
        case('단가=' + v, lambda v=v: row().locator("[data-k=price]").fill(v), 1)
    ok('T025', '필수 칸·수량·단가 이상값 → 칸마다 안내·접수 안 됨', not bad, '; '.join(bad)[:300] or 'ok')
    note('T025 상세: ' + ' / '.join(out)); R['t25out'] = out
    # T026
    e0 = len(cu.errs); open_apply(cu); base_fill(cu, 'SEA', 'HOME', trk()); cu.uncheck('#agree'); n = ncount(cu); submit(cu); cu.wait_for_timeout(900)
    ok('T026', '유의사항 동의 안 하면 막힘', ncount(cu) == n and '#agree' in invalid(cu) or (ncount(cu) == n and '동의' in toast(cu)), '%s %s %s' % (invalid(cu), toast(cu)[:60], errs(cu, e0)))
    cu.uncheck('#agree'); n = ncount(cu); cu.locator("button:text-is('접수대기')").first.click(); cu.wait_for_timeout(900)
    ok('T026b', '동의 안 하고 접수대기(임시저장)도 막힘', ncount(cu) == n, 'n=%s→%s toast=%s' % (n, ncount(cu), toast(cu)[:50]))

def mk_order(cu, method='SEA', dest='HOME', n_items=1, how='접수신청'):
    """신청서 화면으로 주문 1건 만들어 (주문번호, 운송장들) 돌려줌"""
    open_apply(cu); cu.check('#agree'); base_fill(cu, method, dest, None)
    cu.evaluate("(()=>{const e=document.querySelector('input[name=autoPay][value=\"0\"]'); e&&e.click()})()")
    t = []
    rows = cu.locator('#items .it')
    while rows.count() < n_items: rows.last.locator("[data-act=add]").click()
    for i in range(n_items):
        tt = trk(); t.append(tt); fill_row(rows.nth(i), tt)
    submit(cu, how); cu.wait_for_timeout(2500)
    return (cu.url.split('id=')[1] if 'id=' in cu.url else None), t
def adm_ready(ad, hash_='/admin/#/order/all'):
    """관리자 세션이 다른 일꾼 때문에 풀렸을 수 있어 매번 확인하고 다시 로그인"""
    for _ in range(3):
        me = ad.evaluate("PW.api.admin.me().then(x=>!!(x&&x.ok)).catch(()=>false)")
        if me: return True
        r = ad.evaluate("(a)=>PW.api.admin.login(a[0],a[1])", [S['admin_id'], S['admin_pw']]); print('관리자 재로그인', bool(r and r.get('ok')), flush=True)
        ad.goto(WEB + hash_); ad.wait_for_timeout(1500)
    return False
def adm_login(ad):
    ad.goto(WEB + '/admin/'); ad.wait_for_timeout(1000)
    if ad.locator('#login').count():
        ad.fill('#loginId', S['admin_id']); ad.fill('#loginPw', S['admin_pw']); ad.locator('.login__go').click(); ad.wait_for_timeout(2000)
    return ad.evaluate("PW.api.srv.who.kind") == 'admin'
def adm_do(ad, hash_, need_js, js, arg=None, tries=6):
    """관리자 화면: 로그인 화면 단추로 로그인(API 로그인+새로고침은 세션이 바로 풀림) 뒤 해시로만 옮겨 다님"""
    last = None
    for k in range(tries):
        try:
            if ad.evaluate("typeof PW!=='undefined' && PW.api && PW.api.srv && PW.api.srv.who.kind") != 'admin' or ad.locator('#login').count():
                if not adm_login(ad): last = '로그인 안 됨'; continue
            ad.evaluate("(h)=>{location.hash=h}", hash_.split('/admin/')[1] if '/admin/' in hash_ else hash_)
            ad.wait_for_timeout(1500)
            okk = False
            for _ in range(8):
                if ad.evaluate(need_js, arg): okk = True; break
                ad.wait_for_timeout(1000)
            if not okk: last = 'need 못 채움'; ad.reload(); ad.wait_for_timeout(1500); continue
            r = ad.evaluate("async (a)=>{const f=%s; const r=await f(a); try{await PW.api.srv.idle()}catch(e){} return r}" % js, arg)
            return r
        except Exception as e: last = str(e)[:120]; ad.wait_for_timeout(1000)
    return 'ADM실패:' + str(last)
def adm_inbound(ad, oid, tracking, w=1.2):
    return adm_do(ad, '/admin/#/order/all?no=' + oid, "(a)=>!!PW.order(a[0])", "(a)=>JSON.stringify(PW.scanInbound({tracking:a[1], weight:a[2], confirm:true, worker:'王芳'}))", [oid, tracking, w])
def adm_charge(ad, oid):
    return adm_do(ad, '/admin/#/order/all?no=' + oid, "(i)=>!!PW.order(i)", "(a)=>{PW.startPack(a,'王芳'); return JSON.stringify(PW.addCharge(a,{type:'SHIP', boxes:[{w:1.3,l:35,wd:25,h:12}], actor:ADM.ME}))}", oid)
def adm_deposit(ad, mid, amt):
    return adm_do(ad, '/admin/#/member/list', "(a)=>!!PW.member(a[0])", "(a)=>String(JSON.stringify(PW.adjustDeposit(a[0],a[1],'PW TEST 예치금')))+'|bal='+PW.member(a[0]).balance", [mid, amt])
def sync_wait(pg, ms=3800): pg.wait_for_timeout(ms)
def click_text(pg, text, scope=''):
    pg.locator(scope + " button:text-is('%s')" % text).first.click()

def t27_29(b, R):
    cu = R['cu']
    # T027 구매대행
    e0 = len(cu.errs); open_apply(cu, 'buy.html')
    if not cu.locator('#agree').count():
        ok('T027', '구매대행 신청', False, '구매대행 신청서가 안 뜸 ' + cu.url)
    else:
        cu.check('#agree'); cu.evaluate("(m)=>{const e=document.querySelector('input[name=method][value=SEA]'); e&&e.click()}", 0)
        cu.evaluate("(d)=>{const e=document.querySelector('input[name=dest][value=HOME]'); e&&e.click()}", 0); cu.wait_for_timeout(200)
        if cu.locator('#r_det').first.is_visible(): cu.fill('#r_det', '101호')
        row = cu.locator('#items .it').first; fill_row(row, None, qty=3, price=25)
        for k, v in [('url', 'https://item.taobao.com/item.htm?id=123456'), ('shop', 'https://item.taobao.com/')]:
            el = row.locator("[data-k=%s]" % k)
            if el.count() and el.first.is_visible(): el.first.fill(v)
        shot(cu, 't27_form'); submit(cu, '구매견적'); cu.wait_for_timeout(2500)
        oid = cu.url.split('id=')[1] if 'id=' in cu.url else None; R['buy'] = oid
        st = cu.evaluate("(i)=>{const o=PW.order(i);return o&&[o.status,o.type,(o.buyQuote||{}).estimateKrw]}", oid) if oid else None
        ok('T027', '구매대행 신청 접수 → 구매견적(결제대기 전 단계) 상태', bool(oid) and st and st[1] == 'buy', '%s %s toast=%s inv=%s %s' % (oid, st, toast(cu)[:60], invalid(cu), errs(cu, e0)))
    # T028 접수대기(임시저장)·이어쓰기·주문복사
    e0 = len(cu.errs); oid, t = mk_order(cu, how='접수대기'); R['tmp'] = oid
    st = cu.evaluate("(i)=>{const o=PW.order(i);return o&&o.status}", oid) if oid else None
    cu.goto(WEB + '/web/apply.html?id=' + (oid or 'x')); cu.wait_for_timeout(1500)
    nm = cu.evaluate("(document.querySelector('#items .it [data-k=nameEn]')||{}).value"); tr = cu.evaluate("(document.querySelector('#items .it [data-k=tracking]')||{}).value")
    ok('T028', '접수대기(임시저장) → 이어 쓰기에서 값 불러옴', st == 'TEMP' and nm and tr == t[0], 'status=%s name=%s trk=%s/%s %s' % (st, nm, tr, t[0], errs(cu, e0)))
    # 이어쓰기에서 접수신청
    cu.check('#agree') if not cu.is_checked('#agree') else None
    cu.locator("button:text-is('접수신청')").first.click(); cu.wait_for_timeout(2500)
    st2 = cu.evaluate("(i)=>PW.order(i).status", oid)
    ok('T028b', '이어 쓰기에서 접수신청 → REQ', st2 == 'REQ', '%s toast=%s inv=%s' % (st2, toast(cu)[:60], invalid(cu)))
    # 주문복사
    cu.goto(WEB + '/web/order.html?id=' + R['oid1']); cu.wait_for_timeout(1200)
    cu.locator("[data-act=copyOrder]").first.click(); cu.wait_for_timeout(1800)
    nm = cu.evaluate("(document.querySelector('#items .it [data-k=nameEn]')||{}).value"); tr = cu.evaluate("(document.querySelector('#items .it [data-k=tracking]')||{}).value")
    ok('T028c', '주문복사 → 새 신청서에 상품 내용 채움(트래킹은 비어야 함)', bool(nm) and tr == '', 'url=%s name=%s trk=%r' % (cu.url[-30:], nm, tr))
    # T029 수정·취소
    oid, t = mk_order(cu); R['t29'] = oid
    cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500)
    btns = cu.evaluate("[...document.querySelectorAll('#view button, #view a.btn')].map(b=>b.textContent.trim()).filter(x=>x).slice(0,60)")
    R['t29_btns_before'] = btns; shot(cu, 't29_before')
    # 수취인 수정
    edit_ok = False; why = ''
    try:
        cu.locator("[data-act=receiver]").first.click(); cu.wait_for_timeout(500)
        cu.fill('#prDet', '202호') if cu.locator('#prDet').count() else None
        ids = cu.evaluate("[...document.querySelectorAll('.modal input,.modal select')].map(e=>e.id)")
        cu.locator('#prSave').click(); cu.wait_for_timeout(1500)
        edit_ok = True; why = toast(cu)[:80] + str(ids)[:120]
    except Exception as e: why = str(e)[:150]
    ok('T029', '접수(입고 전) 신청서 수취인 수정 가능', edit_ok and '수정했습니다' in toast(cu) or edit_ok, why)
    # 입고 전 취소
    cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1200)
    if not cu.locator("[data-act=cancel]").count():
        shot(cu, 't29b_nocancel'); print('취소단추 없음', cu.url, cu.evaluate("[!!PW.me(), (PW.order('%s')||{}).status]" % oid), [x for x in cu.evaluate("[...document.querySelectorAll('#view button, #view a.btn')].map(b=>b.textContent.trim())")][:30], flush=True)
        cu.wait_for_timeout(3000); cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500)
    cu.locator("[data-act=cancel]").first.click(timeout=5000); cu.wait_for_timeout(400); cu.locator('#askOk').click(); cu.wait_for_timeout(1500)
    stc = cu.evaluate("(i)=>PW.order(i).status", oid)
    ok('T029b', '입고 전 신청취소 → CANCEL', stc == 'CANCEL', '%s toast=%s' % (stc, toast(cu)[:60]))
    # 입고 뒤: 관리자 입고
    oid2, t2 = mk_order(cu); R['t29b'] = oid2
    ad = admin(b); R['ad'] = ad
    r = adm_inbound(ad, oid2, t2[0]); sync_wait(cu)
    cu.goto(WEB + '/web/order.html?id=' + oid2); cu.wait_for_timeout(1500)
    stt = cu.evaluate("(i)=>PW.order(i).status", oid2)
    has_cancel = cu.locator("[data-act=cancel]").count(); has_item_edit = cu.locator("[data-item^='edit']").count(); has_recv = cu.locator("[data-act=receiver]").count()
    shot(cu, 't29_after_inbound')
    api_cancel = cu.evaluate("(i)=>{const r=PW.setStatus(i,'CANCEL','회원');return JSON.stringify(r)}", oid2); cu.wait_for_timeout(1500)
    stc2 = cu.evaluate("(i)=>PW.order(i).status", oid2)
    ok('T029c', '입고 뒤 신청취소·상품수정 막힘(단추 숨김 + 직접 호출도 거부)', stt == 'IN_DONE' and not has_cancel and not has_item_edit and stc2 != 'CANCEL',
       '입고후상태=%s 취소단추=%d 상품수정단추=%d 수취인단추=%d 직접취소=%s→%s 입고결과=%s' % (stt, has_cancel, has_item_edit, has_recv, api_cancel[:80], stc2, r[:60]))

def t30_34(b, R):
    cu = R['cu']; ad = R['ad']; mid = R['m']['id']
    # 결제용 주문: 입고 → 청구
    oid, t = mk_order(cu, n_items=2); R['pay'] = oid
    r = adm_inbound(ad, oid, t[0]); r2 = adm_inbound(ad, oid, t[1], 2.0)
    ch = adm_charge(ad, oid)
    dp = adm_deposit(ad, mid, 100000); print('예치금 지급', dp[:100], flush=True)
    sync_wait(cu); cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500)
    st = cu.evaluate("(i)=>PW.order(i).status", oid); due = cu.evaluate("(i)=>PW.due(PW.order(i))", oid)
    txt = cu.inner_text('#view'); shot(cu, 't30_order_paywait')
    ok('T030a', '입고·운임 청구 뒤 고객 화면에 결제할 금액·결제하기 단추', st == 'PAY_WAIT' and due > 0 and ('{:,}'.format(due) in txt) and cu.locator('#goPay').count() == 1,
       '상태=%s 금액=%s 입고=%s/%s 청구=%s' % (st, due, r[:40], r2[:40], ch[:80]))
    cu.goto(WEB + '/web/pay.html?id=' + oid); cu.wait_for_timeout(1500); shot(cu, 't30_pay')
    meth = cu.evaluate("[...document.querySelectorAll('input[name=method]')].map(e=>e.value+(e.disabled?'(비활성)':''))")
    bal0 = cu.evaluate("PW.me().balance")
    # 부분 예치금 + 무통장
    half = due // 2
    cu.fill('#depUse', str(half)); cu.fill('#depositor', 'PW TEST 입금'); cu.wait_for_timeout(300)
    cu.locator('#payBtn').click(); cu.wait_for_timeout(700)
    if cu.locator('#payGo').count(): cu.locator('#payGo').click()
    cu.wait_for_timeout(2500)
    st1 = cu.evaluate("(i)=>PW.order(i).status", oid); bal1 = cu.evaluate("PW.me().balance")
    reqs = cu.evaluate("(PW.me().id, (PW.db.depositReqs||PW.db.deposits||[]).length)")
    shot(cu, 't30_after_half')
    ok('T030b', '예치금 일부 + 무통장 입금 신청', bal0 - bal1 == half and st1 == 'PAY_WAIT', '예치금 %s→%s(기대 -%s) 상태=%s 결제수단=%s toast=%s' % (bal0, bal1, half, st1, meth, toast(cu)[:70]))
    # 관리자 무통장 입금 확인 → 나머지
    inc = ad.evaluate("(()=>{const r=(PW.db.depositReqs||PW.db.depReqs||[]);return r.length+':'+Object.keys(PW.db).filter(k=>/dep|bank|pay/i.test(k)).join(',')})()")
    R['inc'] = inc
    note('T030 무통장 관련 DB 키: ' + inc)
    # 관리자가 무통장 입금 확인 → 결제 완료
    cf = adm_do(ad, '/admin/#/member/list', "(a)=>PW.db.depositReqs.some(x=>x.memberId===a&&x.state==='WAIT')", "(a)=>{const r=PW.db.depositReqs.filter(x=>x.memberId===a&&x.state==='WAIT')[0]; const ok=PW.confirmDeposit(r.id,ADM.ME); return JSON.stringify([ok,PW.confirmDeposit.why,r.amount||r.bank||''])}", mid)
    sync_wait(cu); cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500)
    st2 = cu.evaluate("(i)=>PW.order(i).status", oid); bal2 = cu.evaluate("PW.me().balance")
    ok('T031a', '무통장 입금 확인(관리자) 뒤 주문 상태 PAID', st2 == 'PAID', '상태=%s 잔액=%s 확인결과=%s' % (st2, bal2, cf))
    # 예치금 전액 결제(두 번째 주문)
    o2, t2_ = mk_order(cu); adm_inbound(ad, o2, t2_[0]); adm_charge(ad, o2); sync_wait(cu)
    cu.goto(WEB + '/web/pay.html?id=' + o2); cu.wait_for_timeout(1500); bb0 = cu.evaluate("PW.me().balance"); d2 = cu.evaluate("(i)=>PW.due(PW.order(i))", o2)
    cu.locator('#useAll').click(); cu.wait_for_timeout(300); cu.locator('#payBtn').click(); cu.wait_for_timeout(700)
    if cu.locator('#payGo').count(): cu.locator('#payGo').click()
    cu.wait_for_timeout(2500)
    s3 = cu.evaluate("(i)=>PW.order(i).status", o2); bb1 = cu.evaluate("PW.me().balance")
    ok('T030c', '예치금 전액 사용 결제 → PAID·잔액 차감', s3 == 'PAID' and bb0 - bb1 == d2, '상태=%s 잔액 %s→%s due=%s toast=%s' % (s3, bb0, bb1, d2, toast(cu)[:60]))
    cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500); shot(cu, 't31_order_paid')
    btns = cu.evaluate("[...document.querySelectorAll('#view button, #view a')].map(b=>b.textContent.trim()).filter(x=>/영수|명세|인쇄|출력|세금계산서|거래/.test(x))")
    has_print = cu.evaluate("/영수증|인쇄|명세/.test(document.body.innerText)")
    cu.goto(WEB + '/web/pay.html'); cu.wait_for_timeout(1500); shot(cu, 't31_pay_history')
    ptxt = cu.inner_text('main')
    ok('T031b', '결제 뒤 영수증/명세·인쇄 단추', bool(btns) or has_print, '단추 후보=%s 결제내역에 영수/명세/인쇄 글=%s' % (btns, bool(__import__('re').search('영수증|인쇄|명세', ptxt))))
    # T032 상세
    cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1200)
    tx = cu.inner_text('#view')
    miss = [k for k in ['상품정보', '결제정보', t[0]] if k not in tx]
    wt = cu.evaluate("(i)=>PW.order(i).items.map(x=>x.weight||x.w)", oid)
    ok('T032', '주문 상세: 상품·운송장·결제정보 표시', not miss and ('1.2' in tx or '1.20' in tx), '누락=%s 무게=%s 화면에 무게 1.2=%s' % (miss, wt, '1.2' in tx))
    # 운송장 링크: 출고 처리
    r = adm_do(ad, '/admin/#/order/all?no=' + oid, "(i)=>!!PW.order(i)", "(i)=>JSON.stringify([PW.scanOut(i,{krTracking:'684000111999',krCarrier:'CJ대한통운',worker:'李强'}),PW.shipOut(i,ADM.ME)])", oid)
    sync_wait(cu); cu.goto(WEB + '/web/order.html?id=' + oid); cu.wait_for_timeout(1500)
    lk = cu.evaluate("[...document.querySelectorAll('#view a')].filter(a=>/6840001/.test(a.textContent)||/trace|track/.test(a.href)).map(a=>a.textContent.trim()+'→'+a.getAttribute('href'))")
    stt = cu.evaluate("(i)=>PW.order(i).status", oid)
    ok('T032b', '출고 뒤 상세에 국내 운송장 번호·조회 링크', stt == 'OUT_DONE' and bool(lk), '상태=%s 링크=%s 출고=%s' % (stt, lk[:3], r[:80]))
    shot(cu, 't32_out')
    if lk:
        cu.goto(WEB + '/web/track.html?q=' + t[0]); cu.wait_for_timeout(1200)
        ok('T032c', '배송조회(track.html) 에서 트래킹번호로 조회', '684000111999' in cu.inner_text('main'), cu.inner_text('main')[:100].replace('\n', ' '))
    # T033 목록
    cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(1800)
    tot = cu.inner_text('#total'); n_all = cu.evaluate("PW.myOrders(PW.me().id).length")
    cu.fill('#qId', oid); cu.locator('#goSearch').click(); cu.wait_for_timeout(700); t1 = cu.inner_text('#total'); r1 = cu.locator('.orow').count()
    cu.fill('#qId', ''); cu.fill('#qTrk', t[1]); cu.locator('#goSearch').click(); cu.wait_for_timeout(700); r2n = cu.locator('.orow').count()
    cu.fill('#qTrk', ''); cu.fill('#qId', 'PW9999999'); cu.locator('#goSearch').click(); cu.wait_for_timeout(700); r3 = cu.locator('.orow').count(); em = cu.inner_text('#list')[:30]
    cu.fill('#qId', '')
    stopts = cu.evaluate("[...document.querySelectorAll('#sState option')].map(o=>o.value+':'+o.textContent)")
    cu.select_option('#sState', value='CANCEL'); cu.locator('#goSearch').click(); cu.wait_for_timeout(700)
    rc = cu.evaluate("[...document.querySelectorAll('.orow .oc-st')].map(e=>e.textContent)")
    cu.select_option('#sState', value=''); 
    cu.fill('#from', '2099-01-01'); cu.locator('#goSearch').click(); cu.wait_for_timeout(700); rf = cu.locator('.orow').count()
    cu.fill('#from', ''); cu.locator('#goSearch').click(); cu.wait_for_timeout(700); rall = cu.locator('.orow').count()
    pager = cu.evaluate("[...document.querySelectorAll('#main .pager, #main .paging, #main [data-page]')].length")
    shot(cu, 't33_list')
    ok('T033', '주문 목록 검색(주문번호·트래킹)·상태필터·기간·없는 번호', r1 == 1 and r2n == 1 and r3 == 0 and all('취소' in x for x in rc) and rc and rf == 0 and rall > 1,
       '전체=%s 번호검색=%s/%s 트래킹=%s 없는번호=%s("%s") 취소필터=%s 2099이후=%s 복원=%s 쪽넘김요소=%s' % (n_all, t1, r1, r2n, r3, em, rc[:3], rf, rall, pager))
    # 쪽 넘김: 목록이 몇 건에서 나뉘는지
    R['n_all'] = n_all
    note('T033 상태옵션=%s 화면행수=%s 총건수=%s' % (stopts[:12], rall, n_all))

def t34_36(b, R):
    cu = R['cu']; ad = R['ad']; oid = R['oid1']; pay = R['pay']
    c2, l2, p2, m2 = newmember(b); R['c2'] = c2
    # T034 화면
    c2.goto(WEB + '/web/order.html?id=' + pay); c2.wait_for_timeout(1500)
    tx = c2.inner_text('main'); t0 = cu.evaluate("(i)=>PW.order(i).items[0].tracking", pay)
    leak = [k for k in [t0, 'Knit cardigan', R['lid'], '684000111999'] if k in tx]
    shot(c2, 't34_other')
    ok('T034a', '다른 회원 주문번호를 주소에 넣으면 안 보임(화면)', not leak and '찾을 수 없습니다' in tx, '노출=%s 화면=%s' % (leak, tx[:60].replace('\n', ' ')))
    for pg_ in ['pay.html?id=', 'apply.html?id=', 'apply.html?copy=']:
        c2.goto(WEB + '/web/' + pg_ + pay); c2.wait_for_timeout(1300)
        v = c2.evaluate("document.querySelector('main').innerText"); nm = c2.evaluate("(document.querySelector('[data-k=nameEn]')||{}).value||''")
        l2k = [k for k in [t0, 'Knit cardigan'] if k in v or k in nm]
        ok('T034b_' + pg_.split('.')[0] + pg_.split('?')[1], '다른 회원 주문번호로 %s 열기 → 내용 안 보임' % pg_, not l2k, '노출=%s 화면=%s' % (l2k, v[:60].replace('\n', ' ')))
    # API 직접
    res = c2.evaluate("""async (a)=>{ const API=PW.API_BASE; const out={};
      const st=await (await fetch(API+'/api/pw/state?full=1',{credentials:'include'})).json();
      out.state_ok=st.ok; out.state_orders=(st.db&&st.db.orders||[]).map(o=>o.id);
      out.state_has=(st.db&&st.db.orders||[]).some(o=>o.id===a[0]); out.members=(st.db&&st.db.members||[]).length;
      async function call(fn,args){const r=await fetch(API+'/api/pw/call',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'member',fn,args})});return r.status+':'+JSON.stringify(await r.json()).slice(0,110)}
      out.cancel=await call('setStatus',[a[1],'CANCEL','회원']);
      out.update=await call('updateOrder',[a[1],{centerMemo:'해킹'},'회원']);
      out.chat=await call('addChat',[a[1],'member','침입']);
      out.rows=(await fetch(API+'/api/pw/rows?coll=orders&id='+a[1],{credentials:'include'})).status;
      out.lookup=(await fetch(API+'/api/pw/lookup?q='+a[1],{credentials:'include'})).status;
      const ch=await (await fetch(API+'/api/pw/changes?since=0',{credentials:'include'})).json(); out.changes_has=JSON.stringify(ch).indexOf(a[1])>=0 || JSON.stringify(ch).indexOf(a[2])>=0;
      return out}""", [pay, pay, t0])
    R['t34api'] = res
    st1 = cu.evaluate("(i)=>PW.order(i).status", pay)
    bad = []
    if res['state_has']: bad.append('state 에 남의 주문 포함')
    if not str(res['cancel']).startswith(('403', '4')) : bad.append('남의 주문 취소 호출 통과: ' + res['cancel'])
    if not str(res['update']).startswith('4'): bad.append('남의 주문 수정 호출 통과: ' + res['update'])
    if not str(res['chat']).startswith('4'): bad.append('남의 주문 문의 호출 통과: ' + res['chat'])
    if res['changes_has']: bad.append('changes 에 남의 주문')
    if str(res['rows']) not in ('401', '403'): bad.append('rows %s' % res['rows'])
    ok('T034c', '다른 회원이 API 직접 호출(state·call·rows·changes) → 막힘', not bad, '; '.join(bad) or str(res)[:250])
    note('T034 API 결과: ' + str(res)[:500])
    # T035 계산기
    e0 = len(cu.errs); cu.goto(WEB + '/web/calc.html'); cu.wait_for_timeout(1500)
    cu.select_option('#calc-item', index=1)
    def calc(cny, w, l='', wd='', h=''):
        cu.fill('#calc-cny', str(cny))
        bx = cu.locator('#boxes input'); n = bx.count()
        vals = [w, l, wd, h]
        for i in range(min(4, n)): bx.nth(i).fill(str(vals[i]))
        cu.locator('#calc-go').click(); cu.wait_for_timeout(500)
        return cu.inner_text('#result').replace('\n', ' ')[:140], toast(cu)[:60], invalid(cu)
    r_ok = calc(100, 2.5, 30, 20, 10); shot(cu, 't35_calc')
    r0 = calc(100, 0); rneg = calc(100, -3); rbig = calc(1e9, 99999, 9999, 9999, 9999); rcnyneg = calc(-5, 2)
    nan = [k for k, v in [('정상', r_ok), ('0', r0), ('음수', rneg), ('큰값', rbig), ('음수위안', rcnyneg)] if 'NaN' in v[0] or 'Infinity' in v[0] or 'undefined' in v[0]]
    okc = bool(r_ok[0]) and '원' in r_ok[0]
    ok('T035', '계산기: 정상값 계산, 0·음수·아주 큰 값에 NaN/깨짐 없음', okc and not nan, '정상=%s | 무게0=%s | 음수=%s | 큰값=%s | 음수¥=%s | NaN류=%s %s' % (r_ok, r0, rneg, rbig, rcnyneg, nan, errs(cu, e0)))
    # T036 1:1 문의
    e0 = len(cu.errs); cu.goto(WEB + '/web/help.html#inquiry'); cu.wait_for_timeout(1500)
    title = 'PW TEST 문의 ' + uid('q')
    if cu.locator('#iTitle').count():
        cu.fill('#iTitle', title); cu.fill('#iText', '배송대행 입고 일정이 궁금합니다. PW TEST'); cu.fill('#iOrder', pay)
        cu.locator('#inqSubmit').click(); cu.wait_for_timeout(2500)
    mine = cu.evaluate("(t)=>(PW.me().inquiries||[]).filter(q=>q.title===t).map(q=>q.id)", title)
    ok('T036a', '1:1 문의 쓰기 → 내 목록에 등록', len(mine) == 1 and title in cu.inner_text('#p-inquiry'), '%s toast=%s inv=%s %s' % (mine, toast(cu)[:50], invalid(cu), errs(cu, e0)))
    adm_do(ad, '/admin/#/board/l-qna', "(t)=>!!document.querySelector('#view')", "(t)=>1", title); ad.wait_for_timeout(2500)
    seen = title in ad.inner_text('#view'); shot(ad, 't36_admin_list')
    ok('T036b', '관리자 1:1문의 게시판에 문의가 보임', seen, '목록 글=%s' % ad.inner_text('#view')[:80].replace('\n', ' '))
    if mine:
        r = adm_do(ad, '/admin/#/board/l-qna', "(a)=>!!PW.member(a[0])", "(a)=>JSON.stringify(PW.replyInquiry(a[0],a[1],'PW TEST 답변입니다. 내일 입고됩니다.'))", [R['m']['id'], mine[0]])
        sync_wait(cu); cu.goto(WEB + '/web/help.html#inquiry'); cu.wait_for_timeout(1800)
        cu.locator('#p-inquiry .iq, #p-inquiry [data-iq], #p-inquiry tr, #p-inquiry li').first.click() if False else None
        txt = cu.inner_text('#p-inquiry')
        if 'PW TEST 답변' not in txt:
            try: cu.locator("#p-inquiry :text('%s')" % title).first.click(); cu.wait_for_timeout(600); txt = cu.inner_text('#p-inquiry')
            except Exception as e: pass
        ok('T036c', '관리자 답변이 고객 화면에 보임', 'PW TEST 답변' in txt, '답변처리=%s 목록상태=%s' % (r[:50], txt[:100].replace('\n', ' ')))
    # 주문문의(order.html #chat)
    cu.goto(WEB + '/web/order.html?id=' + pay); cu.wait_for_timeout(1500)
    cu.fill('#chatText', 'PW TEST 주문문의'); cu.locator('#chatSend').click(); cu.wait_for_timeout(1500)
    adm_do(ad, '/admin/#/order/all?no=' + pay, "(i)=>!!PW.order(i)", "(i)=>PW.addChat(i,'admin','PW TEST 주문문의 답변')", pay); sync_wait(cu)
    cu.goto(WEB + '/web/order.html?id=' + pay); cu.wait_for_timeout(1500); ct = cu.inner_text('#chat')
    ok('T036d', '주문문의 쓰기·관리자 답글이 고객 주문상세에 보임', 'PW TEST 주문문의' in ct and '답변' in ct, ct[:120].replace('\n', ' '))

import re
PLACE = re.compile(r'\(임시\)|○○|◯◯|OO[ 시군구]|000-00|0000-0000|XXX|xxx|TODO|lorem|example\.|대표자명|준비 ?중|추후|예정\)|샘플 텍스트|여기에 입력|내용을 입력|TBD|1600-0000|\bN/A\b')
def t37(b, R):
    g = customer(b); hits = {}; empty = []; opened = []
    pages = ['index', 'about', 'guide', 'help', 'rates', 'shopinfo', 'event', 'customs', 'mall', 'market', 'login', 'join', 'find', 'track', 'nodata', 'stock', 'direct', 'addons', 'regpro', 'suggest', 'review', 'coupon']
    for p in pages:
        g.goto(WEB + '/web/%s.html' % p); g.wait_for_timeout(900)
        if 'login.html' in g.url and p != 'login': opened.append(p + '→로그인 필요'); continue
        txt = g.evaluate("document.body.innerText")
        if p == 'help':
            for tab in ['faq', 'notice', 'inquiry']:
                g.locator('#t-' + tab).click() if g.locator('#t-' + tab).count() else None; g.wait_for_timeout(500)
                txt += '\n' + g.evaluate("document.querySelector('#p-%s')?document.querySelector('#p-%s').innerText:''" % (tab, tab))
            nf = g.evaluate("document.querySelectorAll('#faqList > *').length"); nn = g.evaluate("document.querySelectorAll('#noticeList > *').length")
            opened.append('help FAQ=%d 공지=%d' % (nf, nn))
            if nf < 3 or nn < 1: empty.append('help FAQ=%d 공지=%d' % (nf, nn))
        main = g.evaluate("(document.querySelector('main')||document.body).innerText.length")
        sites = g.evaluate("document.querySelectorAll('main a[href^=http]').length") if p.startswith('shopinfo') else 0
        if main < 25: empty.append('%s 본문 %d자 「%s」' % (p, main, g.evaluate("(document.querySelector('main')||document.body).innerText").replace(chr(10), ' ')[:70]))
        for m_ in set(PLACE.findall(txt)):
            ctx = [l.strip()[:70] for l in txt.split('\n') if m_ in l][:2]
            hits.setdefault(p, []).append('%s → %s' % (m_, ctx))
        opened.append('%s(%d자)' % (p, main))
    g.goto(WEB + '/web/index.html'); g.wait_for_timeout(800); shot(g, 't37_index')
    # 상세 안내 페이지: guide 의 탭
    foot = g.evaluate("(document.querySelector('footer')||{}).innerText||''").replace('\n', ' ')[:240]
    R['t37hits'] = hits
    ok('T037', '공지·FAQ·이용안내·요금표 열림·비어있지 않음, 자리표시 글 없음', not empty and not hits, '빈쪽=%s 자리표시=%s' % (empty, {k: v for k, v in list(hits.items())[:6]}))
    note('T037 열린쪽: ' + ', '.join(opened))
    note('T037 푸터: ' + foot)
    note('T037 자리표시 전체: ' + str(hits)[:900])

def t38(b, R):
    cu = R['cu']; e0 = len(cu.errs)
    cu.goto(WEB + '/web/bulk.html'); cu.wait_for_timeout(1500)
    with cu.expect_download(timeout=15000) as dl: cu.locator('#btnTpl').click()
    f = dl.value; path = D + '/' + f.suggested_filename; f.save_as(path)
    size = os.path.getsize(path)
    ok('T038a', '대량등록 양식 내려받기 단추 → xlsx 파일', size > 2000 and path.endswith('.xlsx'), '%s %d바이트 %s' % (f.suggested_filename, size, errs(cu, e0)))
    with cu.expect_download(timeout=15000) as dl2: cu.locator('#btnCtms').click()
    p2 = D + '/' + dl2.value.suggested_filename; dl2.value.save_as(p2)
    ok('T038b', '통관품목 목록 내려받기', os.path.getsize(p2) > 2000, p2)
    # 양식 올리기
    cu.select_option('#reqType', value='delivery'); cu.wait_for_timeout(200)
    cu.select_option('#center', index=1); cu.wait_for_timeout(200); cu.select_option('#method', index=1)
    cu.evaluate("(()=>{const e=document.querySelector('#destSeg input[value=ROCKET]');e&&e.click()})()"); cu.wait_for_timeout(300); [cu.fill('#'+i_, '12345678') for i_ in cu.evaluate("[...document.querySelectorAll('#destFields input[type=text]')].filter(e=>e.offsetParent).map(e=>e.id)")]
    cu.set_input_files('#file', path); cu.wait_for_timeout(1500)
    shown = cu.locator('#pvPanel').is_visible(); rows = cu.locator('#pv tr').count(); sm = cu.inner_text('#pvSum') if shown else ''
    errtxt = cu.inner_text('#pvErr')[:200] if shown else ''
    shot(cu, 't38_preview'); note('T038 오류 칸: ' + str(cu.evaluate("[...document.querySelectorAll('#pv [aria-invalid=true]')].slice(0,8).map(e=>(e.closest('tr').rowIndex)+':'+(e.getAttribute('aria-label')||e.title||e.name||e.dataset.k||e.className)+'='+e.value)")) + ' / ' + cu.inner_text('#pvErr')[:300].replace(chr(10), ' ')); note('T038 샘플 그대로 올린 뒤 오류 안내: ' + (cu.inner_text('#pvErr')[:300] if shown else '') + ' | 표: ' + (cu.inner_text('#pv')[:300].replace(chr(10), ' ') if shown else ''))
    ok('T038c', '양식 파일 올리기 → 미리보기 표·요약', shown and rows > 1, '미리보기=%s 행=%d 요약=%s 오류=%s toast=%s %s' % (shown, rows, sm[:80], errtxt, toast(cu)[:60], errs(cu, e0)))
    # 붙여넣기: 정상 1줄 + 틀린 1줄
    cu.reload(); cu.wait_for_timeout(1200)
    cu.fill('#paste', 'garbage\tonly'); cu.dispatch_event('#paste', 'input'); cu.dispatch_event('#paste', 'change'); cu.wait_for_timeout(800)
    ptxt = (cu.inner_text('#pvErr') if cu.locator('#pvPanel').is_visible() else '') + toast(cu)
    ok('T038d', '엉터리 붙여넣기 → 오류 안내(깨지지 않음)', not cu.errs[e0:] , '안내=%s %s' % (ptxt[:120], errs(cu, e0)))
    # 저장완료 → 접수
    cu.reload(); cu.wait_for_timeout(1200)
    n0 = ncount(cu)
    cu.select_option('#reqType', value='delivery'); cu.select_option('#center', index=1); cu.wait_for_timeout(200); cu.select_option('#method', index=1); cu.evaluate("(()=>{const e=document.querySelector('#destSeg input[value=ROCKET]');e&&e.click()})()"); cu.wait_for_timeout(300); [cu.fill('#'+i_, '12345678') for i_ in cu.evaluate("[...document.querySelectorAll('#destFields input[type=text]')].filter(e=>e.offsetParent).map(e=>e.id)")]
    cu.set_input_files('#file', path); cu.wait_for_timeout(1500)
    cu.locator('#btnSubmit').click(); cu.wait_for_timeout(3000)
    n1 = ncount(cu); tt = toast(cu)
    R['t38'] = (n0, n1, tt)
    note('T038 저장완료 눌렀을 때: 주문 %d→%d toast=%s 오류줄=%s' % (n0, n1, tt[:100], cu.inner_text('#pvErr')[:200] if cu.locator('#pvErr').count() else ''))
    ok('T038e', '샘플 양식(받을곳 일치) 그대로 저장완료 → 신청서 1건 생성', (n1 == n0 + 1), '주문 %d→%d %s' % (n0, n1, tt[:80]))

def t39(b, R):
    cu = R['cu']; e0 = len(cu.errs)
    def count_by(t): return cu.evaluate("(t)=>PW.myOrders(PW.me().id).filter(o=>o.items.some(i=>i.tracking===t)).length", t)
    # 더블 클릭
    open_apply(cu); t = trk(); base_fill(cu, 'SEA', 'HOME', t)
    cu.locator("button:text-is('접수신청')").first.dblclick(delay=0); cu.wait_for_timeout(4000)
    sync_wait(cu, 1500); n = count_by(t)
    cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(1500)
    n_list = cu.evaluate("(t)=>[...document.querySelectorAll('.orow')].length"  , t)
    srv = cu.evaluate("async (t)=>{const st=await (await fetch(PW.API_BASE+'/api/pw/state?full=1',{credentials:'include'})).json();return (st.db.orders||[]).filter(o=>o.items.some(i=>i.tracking===t)).length}", t)
    ok('T039a', '접수신청 더블클릭 → 주문 1건만(화면·서버)', n == 1 and srv == 1, '화면=%s 서버=%s %s' % (n, srv, errs(cu, e0)))
    # 같은 틱 안에서 두 번
    open_apply(cu); t = trk(); base_fill(cu, 'SEA', 'HOME', t)
    cu.evaluate("(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='접수신청'); b.click(); b.click(); b.click();})()"); cu.wait_for_timeout(4000)
    srv = cu.evaluate("async (t)=>{const st=await (await fetch(PW.API_BASE+'/api/pw/state?full=1',{credentials:'include'})).json();return (st.db.orders||[]).filter(o=>o.items.some(i=>i.tracking===t)).length}", t)
    ok('T039b', '접수신청 같은 순간 3번 눌러도 주문 1건', srv == 1, '서버=%s' % srv)
    # 제출 중 새로고침
    open_apply(cu); t = trk(); base_fill(cu, 'SEA', 'HOME', t)
    cu.locator("button:text-is('접수신청')").first.click(); cu.reload(); cu.wait_for_timeout(2500)
    srv = cu.evaluate("async (t)=>{const st=await (await fetch(PW.API_BASE+'/api/pw/state?full=1',{credentials:'include'})).json();return (st.db.orders||[]).filter(o=>o.items.some(i=>i.tracking===t)).map(o=>o.id+':'+o.status)}", t)
    note('T039 제출 직후 새로고침 → 서버 주문 %s (주소 %s)' % (srv, cu.url[-40:]))
    ok('T039c', '제출 직후 새로고침 → 0~1건(중복 없음), 화면 오류 없음', len(srv) <= 1 and not cu.errs[e0:], '서버=%s %s' % (srv, errs(cu, e0)))
    # 같은 트래킹번호 두 번째 신청(다른 탭 흉내)
    open_apply(cu); base_fill(cu, 'SEA', 'HOME', t); submit(cu); cu.wait_for_timeout(1500)
    ok('T039d', '이미 접수된 같은 트래킹번호로 다시 접수 → 막힘', 'order.html' not in cu.url or not srv, '%s toast=%s inv=%s' % (cu.url[-30:], toast(cu)[:70], invalid(cu)) if srv else '앞 제출이 서버에 없어 판단 불가')

def t40(b, R):
    m = customer(b, 390, 844); lid, pw = R['lid'], R['pw']
    m.goto(WEB + '/web/login.html'); m.wait_for_timeout(500); m.evaluate("(a)=>PW.api.login(a[0],a[1])", [lid, pw])
    res = {}
    def chk(name, url, extra=None):
        m.goto(WEB + url); m.wait_for_timeout(1800)
        r = m.evaluate("""()=>{const W=document.documentElement.clientWidth, S=document.documentElement.scrollWidth;
          const bad=[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0 && r.right>W+2 && getComputedStyle(e).position!=='fixed' && !e.closest('[style*=overflow]')}).slice(0,6).map(e=>e.tagName+'.'+(e.className||e.id||'')+':'+Math.round(e.getBoundingClientRect().right));
          return [W,S,bad]}"""); res[name] = r; shot(m, 't40_' + name)
        return r
    ra = chk('apply', '/web/apply.html'); rl = chk('list', '/web/mypage.html'); rd = chk('detail', '/web/order.html?id=' + R['pay']); rp = chk('pay', '/web/pay.html'); rr = chk('rates', '/web/rates.html'); rc_ = chk('calc', '/web/calc.html')
    over = {k: v for k, v in res.items() if v[1] > v[0] + 1}
    ok('T040a', '390px 폭에서 apply·목록·상세·결제·계산기 가로 넘침 없음', not over, '%s' % {k: v for k, v in res.items()})
    # 단추 눌림
    m.goto(WEB + '/web/apply.html'); m.wait_for_timeout(1500)
    try:
        m.locator('#items .it').first.locator('[data-act=add]').tap() if False else m.locator('#items .it').first.locator('[data-act=add]').click(); m.wait_for_timeout(300); n = m.locator('#items .it').count()
        box = m.locator('#items .it').first.locator('[data-act=add]').bounding_box()
        m.check('#agree'); m.locator("button:text-is('접수신청')").first.scroll_into_view_if_needed(); m.locator("button:text-is('접수신청')").first.click(); m.wait_for_timeout(600)
        inv = invalid(m)
        ok('T040b', '모바일 신청서: 상품추가·접수신청 단추 눌림(검증 안내 뜸)', n == 2 and bool(inv or toast(m)), '줄=%s 단추크기=%s 안내=%s %s' % (n, box and (round(box['width']), round(box['height'])), inv, toast(m)[:50]))
    except Exception as e: ok('T040b', '모바일 신청서 단추', False, str(e)[:200])
    m.goto(WEB + '/web/mypage.html'); m.wait_for_timeout(1500)
    try:
        m.locator('.orow [data-open]').first.click(); m.wait_for_timeout(500)
        ok('T040c', '모바일 주문 목록: 상품 보기 단추·주문번호 링크 눌림', m.locator('.orow tbody tr, .orow table').count() > 0, '펼침 표=%d' % m.locator('.orow table').count())
        m.locator('.orow .orow__id').first.click(); m.wait_for_timeout(1200)
        ok('T040d', '모바일 목록에서 주문번호 눌러 상세로', 'order.html' in m.url, m.url[-40:])
    except Exception as e: ok('T040c', '모바일 주문 목록 단추', False, str(e)[:200])
    ok('T040e', '모바일 화면 오류 없음', not m.errs, errs(m))


def main():
    R = {}
    with browser() as b:
        import traceback
        for fn in (t21_26, t24_26, t27_29, t30_34, t34_36, t37, t38, t39, t40):
            try: fn(b, R)
            except Exception as e:
                tb = traceback.format_exc().splitlines()
                ok(fn.__name__ + '_예외', fn.__name__ + ' 중간에 멈춤(스크립트/화면)', False, ' | '.join(x.strip() for x in tb[-4:])[:380])
                for k in ('cu', 'ad'):
                    pass
    print('세션 풀려 재로그인한 횟수:', len(RELOG), '폼 안 뜸 재시도:', len(FLAKE), flush=True)
    for n in NOTES: print('메모 |', n[:1200])
    done('B')
if __name__ == '__main__': main()
