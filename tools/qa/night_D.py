"""모둠 D (T061~T080): 관리자 회원·설정·부가 기능·작업자 모바일"""
import sys, os, json, time, re
sys.path.insert(0, os.path.dirname(__file__))
from night_lib import *
import night_lib
_ok0 = night_lib.ok
def ok(tid, name, cond, extra=''):
    _ok0(tid, name, cond, extra)
    night_lib.RES[-1]['extra'] = str(extra)[:1500]
    night_lib.RES[-1]['full'] = str(extra)
SHOT = os.path.join(OUT, 'D'); os.makedirs(SHOT, exist_ok=True)
RUN = str(int(time.time()))[-5:]
EXTRA = {}   # 목록 밖 발견
FETCH = """async ([m, p, b]) => { const r = await fetch('%s' + p, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b === null ? undefined : JSON.stringify(b) }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, body: j }; }""" % API
def call(pg, m, p, b=None): return pg.evaluate(FETCH, [m, p, b])
def shot(pg, n, full=False):
    try: pg.screenshot(path=os.path.join(SHOT, n), full_page=full)
    except Exception as e: print('캡처 실패', n, e)
_mark = {}
def errs(pg, tag):
    k = id(pg); i = _mark.get(k, 0); e = pg.errs[i:]; _mark[k] = len(pg.errs); return [x[:160] for x in e]
def toast(pg): return pg.evaluate("(document.querySelector('#toast')||{}).textContent||''")
def closeall(ad):
    ad.evaluate("document.querySelectorAll('.modal').forEach(m => m.remove())"); ad.wait_for_timeout(150)
def goto(ad, hash_):
    closeall(ad)
    ad.evaluate("(h) => { location.hash = h; }", hash_); ad.wait_for_timeout(700)
def mk_member(cu, i, kind='person', lid=None, pw='Night#2612x'):
    lid = lid or 'd%sm%02d' % (RUN, i)
    if 'login.html' not in cu.url:
        cu.goto(WEB + '/web/login.html')
    cu.wait_for_function("window.PW && PW.api && !!PW.api.register", timeout=20000, polling=250)
    t = str(int(time.time() * 1000)) + str(i)
    f = {'loginId': lid, 'pw': pw, 'pw2': pw, 'name': 'PW TEST ' + lid, 'email': lid + '@example.com', 'kind': kind,
         'phone': '010-7' + t[-7:-4] + '-' + t[-4:], 'agreeTerms': True, 'agreePrivacy': True}
    if kind != 'biz': f.update({'nameEn': 'PW TEST', 'zip': '04001', 'addr': '서울 마포구 시험로 1'})
    if kind == 'biz': f.update({'nameEn': 'PW TEST', 'bizNo': '123-45-' + t[-5:], 'manager': 'PW TEST', 'zip': '04001', 'addr': '서울 마포구 시험로 1'})
    for _ in range(8):
        m = cu.evaluate("(f) => PW.api.register(f).then(m => m || {why: PW.api.register.why})", f)
        if m and m.get('id'): break
        if '잦' in str((m or {}).get('why')): cu.wait_for_timeout(15000); continue
        break
    return lid, pw, m
def login_member(cu, lid, pw='Night#2612x'):
    return call(cu, 'POST', '/api/auth/login', {'loginId': lid, 'pw': pw})
def ensure(ad, path='/admin/'):
    """관리자 화면이 로그인 상태인지 확인하고 아니면 다시 로그인(다른 일꾼과 같은 계정이라 세션이 끊길 수 있음)"""
    for _ in range(4):
        try:
            who = ad.evaluate("(window.PW && PW.api && PW.api.srv && PW.api.srv.who && PW.api.srv.who.kind) || 'none'")
            full = ad.evaluate("!!(window.ADM && ADM.pop && typeof ADM.pop.member === 'function' && ADM.screens && ADM.screens['member/list'] && ADM.screens['setup/company'] && ADM.screens['dev/board'] && typeof PW.rateTable === 'function' && typeof PW.saveCenter === 'function')")
        except Exception: who = 'none'; full = False
        if who == 'admin' and full: return True
        if who == 'admin' and not full:
            ad.reload(); ad.wait_for_timeout(2500); continue
        ad.goto(WEB + path); ad.wait_for_timeout(1200)
        try:
            r = ad.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [S['admin_id'], S['admin_pw']])
        except Exception as e: r = {'ok': False, 'why': str(e)[:80]}
        try: ad.evaluate("localStorage.removeItem('pw_admin_out')")
        except Exception: pass
        ad.reload(); ad.wait_for_timeout(1500)
    return False


CTX = {}
def t61(b, ad, cu):
    # 회원 5명(개인 3 · 사업자 2) — 가입은 IP 당 분당 10건 제한이라 최소로
    made = []
    for i in range(5):
        lid, pw, m = mk_member(cu, i, 'biz' if i >= 3 else 'person')
        made.append((lid, m))
    CTX['made'] = made
    bad = [x for x in made if not (x[1] and x[1].get('id'))]
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    pre = 'd%sm' % RUN
    goto(ad, '#/member/list'); ad.wait_for_timeout(500)
    tot = ad.evaluate("PW.db.members.filter(m => !m.left).length")
    ad.click('.search [data-go]'); ad.wait_for_timeout(700)
    pg_txt = ad.inner_text('.pager__n') if ad.locator('.pager__n').count() else ''
    n1 = ad.locator('table.list tbody tr:has(input.ck)').count()
    n2 = -1; first1 = ad.evaluate("[...document.querySelectorAll('table.list tbody tr td:nth-child(3)')].map(e=>e.textContent.trim())")
    if ad.locator('.pager [data-page="2"]:not([disabled])').count():
        ad.click('.pager [data-page="2"]'); ad.wait_for_timeout(700)
        n2 = ad.locator('table.list tbody tr:has(input.ck)').count()
        ids2 = ad.evaluate("[...document.querySelectorAll('table.list tbody tr td:nth-child(3)')].map(e=>e.textContent.trim())")
        n2 = n2 if not set(ids2) & set(first1) else -2   # 겹치면 이상
    shot(ad, 'T061_list_p2.png')
    goto(ad, '#/member/list'); ad.wait_for_timeout(300); ad.fill('.search [name=id]', pre); ad.click('.search [data-go]'); ad.wait_for_timeout(700)
    nall = ad.locator('table.list tbody tr:has(input.ck)').count()
    # 필터: 구분 = 사업자
    goto(ad, '#/member/list'); ad.fill('.search [name=id]', pre); ad.select_option('.search [name=mkind]', 'biz'); ad.click('.search [data-go]'); ad.wait_for_timeout(800)
    nb = ad.locator('table.list tbody tr:has(input.ck)').count()
    # 이름 / 휴대폰 검색
    goto(ad, '#/member/list'); ad.fill('.search [name=name]', 'PW TEST ' + pre + '03' ); ad.click('.search [data-go]'); ad.wait_for_timeout(800)
    nn = ad.locator('table.list tbody tr:has(input.ck)').count()
    ph = ad.evaluate("PW.db.members.find(m => m.loginId === '%s03' ).phone" % pre.replace('m',''))  if False else ''
    # 상세 열기 + 개인정보 보기
    goto(ad, '#/member/list'); ad.fill('.search [name=id]', pre + '03'); ad.click('.search [data-go]'); ad.wait_for_timeout(800)
    ad.click('[data-mem]'); ad.wait_for_timeout(400)
    ad.click('[data-m=info]'); ad.wait_for_timeout(700)
    before = ad.evaluate("() => { const b = [...document.querySelectorAll('.modal__body')].pop(); const v = n => (b.querySelector('[name=' + n + ']') || {}).value; return { btn: !!b.querySelector('[data-pii-reveal]'), phone: v('phone'), addr: v('addr'), pccc: v('pccc') }; }")
    note0 = ad.evaluate("() => { const e = document.querySelector('[data-pii-note]'); return e ? e.textContent : ''; }")
    print('DBG pii', ad.evaluate("[...document.querySelectorAll('[data-pii-reveal]')].map(b=>b.disabled)"), flush=True)
    ad.click('[data-pii-reveal]', timeout=5000); ad.wait_for_timeout(700)
    after = ad.evaluate("() => { const b = [...document.querySelectorAll('.modal__body')].pop(); const v = n => (b.querySelector('[name=' + n + ']') || {}).value; return { phone: v('phone'), addr: v('addr') }; }")
    note1 = ad.evaluate("() => { const e = document.querySelector('[data-pii-note]'); return e ? e.textContent : ''; }")
    shot(ad, 'T061_revealed.png')
    ad.keyboard.press('Escape')
    mid = made[3][1]['id']
    srv = call(ad, 'GET', '/api/admin/members/%s?reveal=1' % mid)
    p_ok = (after['phone'] or '').replace('-', '').startswith('010') and '*' not in (after['phone'] or '')
    cond = (not bad) and n1 == 10 and n2 >= 1 and nall == 5 and nb == 2 and nn >= 1 and before['btn'] and (before['phone'] or '') != after['phone'] and p_ok
    ok('T061', '회원 목록 검색·필터·쪽 넘김·상세·개인정보 보기', cond,
       {'total': tot, 'p1': n1, 'p2': n2, 'filter_prefix': nall, 'biz': nb, 'name': nn, 'pager': pg_txt, 'before': before, 'after': after, 'note': note1, 'api_reveal': srv['status'], 'err': errs(ad, 61), 'bad_join': bad[:1]})
    EXTRA['T061_audit'] = '열람 기록(audit_log)은 DB 직접 조회 수단이 없어 화면 안내 문구만 확인: ' + note1[:60]


def ui_login(cu, lid, pw='Night#2612x'):
    """고객 로그인 화면에서 실제로 입력해 로그인. 돌려줌 (주소, 화면 안내 글)"""
    cu.goto(WEB + '/web/login.html'); cu.wait_for_selector('#id', timeout=15000); cu.wait_for_timeout(400)
    cu.fill('#id', lid); cu.fill('#pw', pw); cu.click('#f button[type=submit]'); cu.wait_for_timeout(1500)
    return cu.url, (cu.inner_text('#msg') if cu.locator('#msg:visible').count() else '')
def settle(ad):
    try: ad.evaluate("(window.PW && PW.api && PW.api.srv && PW.api.srv.idle) ? PW.api.srv.idle() : null")
    except Exception: pass
    ad.wait_for_timeout(500)
STALE = {'n': 0}
def retry(fn, n=6):
    """다른 일꾼이 같은 DB 를 쓰면 열린 팝업이 「다른 화면에서 자료가 바뀌었습니다」로 잠긴다 → 닫고 다시 열어 반복"""
    last = None
    for i in range(n):
        try:
            r = fn()
            return r
        except Exception as e:
            last = e; STALE['n'] += 1
    raise last
def member_pop(ad, mid):
    closeall(ad); ad.wait_for_function("window.ADM && ADM.pop && typeof ADM.pop.member === 'function' && !!PW.member", timeout=15000, polling=250)
    ad.evaluate("(id) => ADM.pop.member(id)", mid); ad.wait_for_timeout(900)
def pop_save(ad, sel_vals, btn='#mgSave'):
    for name, v in sel_vals.items():
        loc = ad.locator('.modal__body:last-of-type [name=%s]' % name).last
        if loc.evaluate("e => e.tagName") == 'SELECT': loc.select_option(str(v), timeout=4000)
        else: loc.fill(str(v), timeout=4000)
    ad.locator('.modal__body').last.locator(btn).click(timeout=4000); ad.wait_for_timeout(900); settle(ad)
def edit_member(ad, mid, vals):
    def go():
        member_pop(ad, mid); pop_save(ad, vals); return toast(ad)
    return retry(go)
def set_company(ad, vals, join=None):
    goto(ad, '#/setup/company'); ad.wait_for_selector('[data-f]', timeout=10000)
    for k, v in vals.items(): ad.fill('[data-f=%s]' % k, v)
    if join is not None:
        if ad.locator('#joinAp').is_checked() != join: ad.locator('#joinAp').click()
    ad.click('#save'); ad.wait_for_timeout(900); settle(ad)

def t62(b, ad, cu):
    ok_on = None
    set_company(ad, {}, join=True)
    srv_on = call(ad, 'GET', '/api/admin/settings/join-approve')['body']
    lid, pw, m = mk_member(cu, 90, 'person', lid='d%sja' % RUN)
    mid = (m or {}).get('id')
    r_login = login_member(cu, lid)
    url1, msg1 = ui_login(cu, lid)
    shot(cu, 'T062_unapproved_login.png')
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    approved_flag = ad.evaluate("(id) => (PW.member(id)||{}).approved", mid) if mid else None
    t_ok = edit_member(ad, mid, {'approved': 'Y'})
    r_login2 = login_member(cu, lid)
    me2 = call(cu, 'GET', '/api/me')
    # 승인 취소 → 들어와 있던 로그인도 끊김 + 다시 로그인 막힘
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    edit_member(ad, mid, {'approved': 'N'})
    me3 = call(cu, 'GET', '/api/me'); r_login3 = login_member(cu, lid)
    # 가입 승인제 끄기 → 새 가입이 바로 로그인됨
    set_company(ad, {}, join=False)
    srv_off = call(ad, 'GET', '/api/admin/settings/join-approve')['body']
    lid2, pw2, m2 = mk_member(cu, 91, 'person', lid='d%sjb' % RUN)
    r_login4 = login_member(cu, lid2)
    CTX['ja_mid'] = mid
    cond = (srv_on.get('on') is True and (m or {}).get('id') and r_login['status'] == 403 and (r_login['body'] or {}).get('code') == 'NOT_APPROVED'
            and '승인' in msg1 and r_login2['status'] == 200 and me2['status'] == 200 and me3['status'] == 401 and r_login3['status'] == 403
            and srv_off.get('on') is False and r_login4['status'] == 200)
    ok('T062', '가입 승인제 켜기 → 미승인 로그인 막힘 → 승인/승인취소 → 끄기', cond,
       {'srv_on': srv_on, 'unapproved_login': [r_login['status'], (r_login['body'] or {}).get('why'), msg1, url1[-30:]], 'after_approve': [t_ok, r_login2['status'], me2['status']],
        'after_unapprove': [me3['status'], r_login3['status']], 'srv_off': srv_off, 'new_join_login': r_login4['status'], 'flag': approved_flag, 'err': errs(ad, 62) + errs(cu, 62)})

def t63(b, ad, cu):
    lid, m = CTX['made'][0]; mid = m['id']
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    member_pop(ad, mid)
    grades = ad.evaluate("[...document.querySelectorAll('.modal__body:last-of-type [name=grade] option')].map(o => o.value).filter(Boolean)")
    g2 = [g for g in grades if g != str(ad.evaluate("(id) => PW.member(id).grade", mid))][0]
    t1 = edit_member(ad, mid, {'name': 'PW TEST 수정%s' % RUN, 'memo': '밤샘시험 메모 D', 'grade': g2})
    c1 = call(cu, 'POST', '/api/auth/login', {'loginId': lid, 'pw': 'Night#2612x'})
    me = call(cu, 'GET', '/api/me')['body']['member']
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    am = ad.evaluate("(id) => { const m = PW.member(id); return {name: m.name, grade: m.grade, memo: m.memo}; }", mid)
    # 예치금 넣기 5000 → 빼기 2000 → 모자란 만큼 빼기(거절)
    def dep(sign, amt, memo):
        def go():
            member_pop(ad, mid)
            ad.locator('.modal__body').last.locator('[data-a=dep]').click(timeout=4000); ad.wait_for_timeout(600)
            bd = ad.locator('.modal__body').last
            bd.locator('#dpSign').select_option('1' if sign > 0 else '-1', timeout=4000); bd.locator('#dpMemo').fill(memo, timeout=4000); bd.locator('#dpAmt').fill(str(amt), timeout=4000)
            bd.locator('#dpSave').click(timeout=4000); ad.wait_for_timeout(900); settle(ad); return toast(ad)
        return retry(go)
    ad.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    d1 = dep(1, 5000, '밤샘 시험 충전'); d2 = dep(-1, 2000, '밤샘 시험 차감'); d3 = dep(-1, 9999999, '과다 차감')
    me2 = call(cu, 'GET', '/api/me')['body']['member']
    cu.goto(WEB + '/web/deposit.html'); cu.wait_for_timeout(1500)
    txt = cu.inner_text('main'); shot(cu, 'T063_customer_deposit.png')
    cond = (g2 and me['name'] == 'PW TEST 수정%s' % RUN and str(me['grade']) == g2 and am['memo'] == '밤샘시험 메모 D' and me2['balance'] == 3000 and '3,000' in txt and '모자랍' in d3)
    # 원래대로: 등급
    ok('T063', '회원 정보(이름·등급·메모) 수정 + 예치금 넣기/빼기 → 고객 화면', cond,
       {'toast_save': t1, 'login_status': c1['status'], 'login_why': (c1['body'] or {}).get('why'), 'cust_name': me['name'], 'cust_grade': me['grade'], 'to_grade': g2, 'admin_view': am, 'dep': [d1, d2, d3], 'balance': me2['balance'], 'page_has_3000': '3,000' in txt, 'err': errs(ad, 63) + errs(cu, 63)})

def t64(b, ad, cu):
    lid, m = CTX['made'][1]; mid = m['id']
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    r0 = login_member(cu, lid)
    goto(ad, '#/member/list'); ad.fill('.search [name=id]', lid); ad.click('.search [data-go]'); ad.wait_for_timeout(800)
    ad.locator('[data-act=leave]').first.click(); ad.wait_for_timeout(900); settle(ad); t1 = toast(ad)
    me_after = call(cu, 'GET', '/api/me'); r1 = login_member(cu, lid)
    url, msg = ui_login(cu, lid)
    shot(cu, 'T064_left_login.png')
    goto(ad, '#/member/left'); ad.fill('.search [name=id]', lid); ad.click('.search [data-go]'); ad.wait_for_timeout(800)
    in_left = ad.locator('table.list tbody tr:has(input.ck)').count()
    ad.locator('input.ck').first.check(); ad.click('#reGo'); ad.wait_for_timeout(900); settle(ad); t2 = toast(ad)
    r2 = login_member(cu, lid)
    # 승인 해제(정지) 도 확인은 T062 에서 함
    cond = (r0['status'] == 200 and me_after['status'] == 401 and r1['status'] == 403 and (r1['body'] or {}).get('code') == 'LEFT' and '탈퇴' in msg and in_left == 1 and r2['status'] == 200)
    ok('T064', '회원 탈퇴 처리 → 고객 로그인 막힘, 탈퇴취소 → 다시 로그인', cond,
       {'toast': t1, 'me_after_leave': me_after['status'], 'login_after_leave': [r1['status'], (r1['body'] or {}).get('why')], 'ui_msg': msg, 'in_left_list': in_left, 'toast_restore': t2, 'login_after_restore': r2['status'], 'err': errs(ad, 64) + errs(cu, 64)})

ADM_PW = 'Night#Adm2612x'
def admin_login_page(b, lid, pw):
    pg = admin(b, login=False)
    pg.goto(WEB + '/admin/'); pg.wait_for_function("window.PW && PW.api && !!PW.api.admin", timeout=20000, polling=250)
    r = pg.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [lid, pw])
    pg.evaluate("localStorage.removeItem('pw_admin_out')"); pg.reload(); pg.wait_for_timeout(2500)
    return pg, r

def t65(b, ad, cu):
    ensure(ad)
    lid = 'dcs%s' % RUN
    ad.evaluate("window.prompt = () => '%s'" % ADM_PW)
    goto(ad, '#/setup/admin'); ad.wait_for_selector('#add', timeout=10000)
    def add_ui():
        ad.click('#add'); ad.wait_for_timeout(500)
        bd = ad.locator('.modal__body').last
        bd.locator('[name=loginId]').fill(lid, timeout=4000); bd.locator('[name=name]').fill('PW TEST CS ' + RUN, timeout=4000); bd.locator('[name=role]').select_option('CS', timeout=4000)
        bd.locator('[data-save]').click(timeout=4000); ad.wait_for_timeout(1200); settle(ad); return toast(ad)
    t_add = retry(add_ui)
    lst = call(ad, 'GET', '/api/admin/admins')['body']
    row = [a for a in (lst.get('admins') or []) if a['loginId'] == lid]
    pg2, r = admin_login_page(b, lid, ADM_PW)
    ok_login = bool(r and r.get('ok'))
    menus = pg2.evaluate("[...document.querySelectorAll('#gnb a, #gnb button')].map(e => e.textContent.trim()).filter(Boolean)") if ok_login else []
    pg2.evaluate("location.hash = '#/setup/company'"); pg2.wait_for_timeout(1000)
    view_setup = pg2.inner_text('#view')[:80]
    pg2.evaluate("location.hash = '#/member/list'"); pg2.wait_for_timeout(1200)
    view_member = pg2.inner_text('#view')[:40]
    shot(pg2, 'T065_cs_admin.png')
    api = {}
    if ok_login:
        api['members(회원관리 있음)'] = call(pg2, 'GET', '/api/admin/members')['status']
        api['join-approve PUT(환경설정 없음)'] = call(pg2, 'PUT', '/api/admin/settings/join-approve', {'on': False})['status']
        api['visits(통계관리 없음)'] = call(pg2, 'GET', '/api/admin/visits/summary')['status']
        api['admins 목록(대표만)'] = call(pg2, 'GET', '/api/admin/admins')['status']
        api['admins 만들기(대표만)'] = call(pg2, 'POST', '/api/admin/admins', {'loginId': 'dx%s' % RUN, 'name': 'x', 'role': '작업자', 'pw': ADM_PW})['status']
        pg2.evaluate("() => { try { PW.db.settings.company.name = 'CS가 바꾼 상호'; PW.save(); return PW.api.srv.idle().then(() => 'done'); } catch (e) { return 'err ' + e; } }")
        api['설정 직접저장 뒤 서버 상호'] = call(ad, 'GET', '/api/pw/state?scope=admin')['body']['db']['settings']['company']['name']
    matrix = {}
    if ok_login:
        goto(ad, '#/setup/admin'); ad.wait_for_selector('input[data-r=CS]', timeout=10000)
        was = ad.locator('input[data-r="CS"][data-m="통계관리"]').is_checked()
        def flip():
            ad.locator('input[data-r="CS"][data-m="통계관리"]').click(timeout=4000); ad.wait_for_timeout(700); settle(ad)
        flip(); matrix['통계관리 줌 → visits'] = call(pg2, 'GET', '/api/admin/visits/summary')['status']
        flip(); matrix['통계관리 뺌 → visits'] = call(pg2, 'GET', '/api/admin/visits/summary')['status']
        if was: flip()
    goto(ad, '#/setup/admin'); ad.wait_for_timeout(600)
    def dele():
        ad.locator('tr:has-text("%s") [data-del]' % lid).first.click(timeout=4000); ad.wait_for_timeout(900); settle(ad); return toast(ad)
    t_del = retry(dele)
    after_login = call(pg2, 'GET', '/api/admin/me')['status'] if ok_login else None
    pg3 = customer(b); pg3.goto(WEB + '/admin/'); pg3.wait_for_function("window.PW && PW.api && !!PW.api.admin", timeout=20000, polling=250)
    r_relogin = pg3.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [lid, ADM_PW])
    cond = (len(row) == 1 and ok_login and '환경설정' not in ' '.join(menus) and '통계관리' not in ' '.join(menus) and '권한' in view_setup
            and api.get('members(회원관리 있음)') == 200 and api.get('join-approve PUT(환경설정 없음)') == 403 and api.get('visits(통계관리 없음)') == 403
            and api.get('admins 목록(대표만)') == 403 and api.get('admins 만들기(대표만)') == 403 and api.get('설정 직접저장 뒤 서버 상호') != 'CS가 바꾼 상호'
            and matrix.get('통계관리 줌 → visits') == 200 and matrix.get('통계관리 뺌 → visits') == 403
            and after_login == 401 and not (r_relogin or {}).get('ok'))
    ok('T065', '관리자(직원) 계정 추가·권한 → 메뉴 숨김·API 막힘·권한 표 변경 반영·끝에 사용중지', cond,
       {'toast_add': t_add, 'in_server_list': len(row), 'login': ok_login, 'menus': menus[:14], 'setup_view': view_setup, 'member_view': view_member, 'api': api, 'matrix': matrix, 'toast_del': t_del, 'old_session_after_disable': after_login, 'relogin_after_disable': (r_relogin or {}).get('ok'), 'err': errs(ad, 65) + errs(pg2, 65)})
    ad.evaluate("delete window.prompt")

FOOTERR = {}
def t66(b, ad, cu):
    ensure(ad)
    orig = ad.evaluate("JSON.parse(JSON.stringify(PW.db.settings.company))")
    keys = ['name', 'ceo', 'bizNo', 'ecomNo', 'addr', 'tel', 'email', 'csTel', 'csHours', 'csKakao', 'shipperEn']
    def foot(page):
        cu.goto(WEB + page)
        try: cu.wait_for_selector('.biz dt, #homeBiz dt', timeout=10000)
        except Exception: pass
        cu.wait_for_timeout(2500)
        FOOTERR[page] = errs(cu, 66)
        return cu.evaluate("(document.querySelector('.biz') || document.querySelector('#homeBiz') || {}).innerText || ''")
    try:
        set_company(ad, {'ecomNo': ''})
        f_home0, f_about0 = foot('/web/index.html'), foot('/web/about.html')
        new = {'name': '주식회사 포스트윙 PW TEST', 'ceo': '시험대표D', 'addr': '경기도 김포시 시험로 %s' % RUN, 'csTel': '1588-%s' % RUN[-4:], 'email': 'd%s@example.com' % RUN,
               'ecomNo': '2026-서울마포-D%s' % RUN, 'shipperEn': 'PW TEST SHIPPER %s' % RUN, 'csHours': '평일 10:00-17:00 D'}
        set_company(ad, new)
        f_home1, f_about1 = foot('/web/index.html'), foot('/web/about.html')
        srv = call(ad, 'GET', '/api/pw/state?scope=admin')['body']['db']['settings']['company']
        set_company(ad, {'ecomNo': ''})
        f_home2, f_about2 = foot('/web/index.html'), foot('/web/about.html')
        shot(cu, 'T066_footer_no_ecom.png')
        c0 = ('통신판매업' not in f_home0) and ('통신판매업' not in f_about0)
        c1 = all(new[k] in f_home1 for k in ['name', 'ceo', 'ecomNo']) and all(new[k] in f_about1 for k in ['name', 'ceo', 'ecomNo', 'addr']) and new['csTel'] in f_about1
        c2 = ('통신판매업' not in f_home2) and ('통신판매업' not in f_about2)
        c3 = srv.get('shipperEn') == new['shipperEn']
        ok('T066', '기본정보 저장 → 고객 바닥글 반영 · 통신판매업 번호 비면 줄 숨김', c0 and c1 and c2 and c3,
           {'blank_ok': c0, 'filled_home': f_home1.replace('\n', ' / ')[:200], 'filled_about': f_about1.replace('\n', ' / ')[:260], 'blank_again': c2, 'server_shipper': srv.get('shipperEn'), 'err': errs(ad, 66), 'page_err': {k: v for k, v in FOOTERR.items() if v}})
    finally:
        ensure(ad); set_company(ad, {k: orig.get(k, '') for k in keys})
        back = call(ad, 'GET', '/api/pw/state?scope=admin')['body']['db']['settings']['company']
        EXTRA['T066_restore'] = 'restored' if all(back.get(k, '') == orig.get(k, '') for k in keys) else 'RESTORE_DIFF ' + str({k: (back.get(k), orig.get(k)) for k in keys if back.get(k, '') != orig.get(k, '')})

def pop_fill_save(ad, vals, btn='[data-save]'):
    bd = ad.locator('.modal__body').last
    for n, v in vals.items():
        loc = bd.locator('[name="%s"]' % n).first
        if loc.evaluate("e => e.tagName") == 'SELECT': loc.select_option(str(v), timeout=4000)
        else: loc.fill(str(v), timeout=4000)
    bd.locator(btn).first.click(timeout=4000); ad.wait_for_timeout(900); settle(ad); return toast(ad)

def t67(b, ad, cu):
    ensure(ad)
    res = {}
    ROWS = "(a) => PW.rateTable(a[0], a[1], a[2]).rows.map(r => r.w + ':' + r.amount).join(',')"
    # 고객 로그인(주소 화면용)
    lid = CTX['made'][0][0]; login_member(cu, lid)
    # (1) 센터 주소
    cid = 'GZ'
    addr0 = ad.evaluate("(id) => PW.center(id).addr", cid); new_addr = '广东省广州市 PW TEST D%s' % RUN
    try:
        goto(ad, '#/setup/center'); ad.wait_for_selector('[data-edit="%s"]' % cid, timeout=10000)
        def go():
            ad.locator('[data-edit="%s"]' % cid).first.click(timeout=4000); ad.wait_for_timeout(500)
            return pop_fill_save(ad, {'addr': new_addr})
        res['center_toast'] = retry(go)
        cu.goto(WEB + '/web/address.html'); cu.wait_for_selector('input[name=ct]', timeout=15000); cu.wait_for_timeout(800)
        cu.evaluate("(id) => { const r = document.querySelector('input[name=ct][value=' + id + ']'); r.checked = true; r.dispatchEvent(new Event('change', {bubbles: true})); }", cid)
        cu.wait_for_timeout(500)
        res['center_on_cust_page'] = 'PW TEST D' + RUN in ' '.join(cu.evaluate("[...document.querySelectorAll('#addrPanel input')].map(i => i.value)"))
        res['center_cust_pw'] = cu.evaluate("(id) => (PW.center(id) || {}).addr", cid) == new_addr
    finally:
        goto(ad, '#/setup/center'); ad.wait_for_selector('[data-edit="%s"]' % cid, timeout=10000)
        def back():
            ad.locator('[data-edit="%s"]' % cid).first.click(timeout=4000); ad.wait_for_timeout(500); return pop_fill_save(ad, {'addr': addr0})
        retry(back); res['center_restored'] = ad.evaluate("(id) => PW.center(id).addr", cid) == addr0
    # (2) 요금표 YW|SEA 1레벨(구간 없음) — 공통 요율만 있을 때만
    c2, m2 = 'YW', 'SEA'
    own1 = ad.evaluate("(a) => !!PW.rateTable(a[0], a[1], 1).own", [c2, m2])
    rows0 = ad.evaluate(ROWS, [c2, m2, 1])
    first0 = ad.evaluate("(a) => PW.rateTable(a[0], a[1], 1).rows[0].amount", [c2, m2])
    res['rate_own_grade1_before'] = own1
    if rows0:
        goto(ad, '#/setup/rate?tab=%s' % (c2 + '%7C' + m2)); ad.wait_for_selector('#add', timeout=10000)
        def rate_change(delta):
            ad.click('#add'); ad.wait_for_timeout(500); bd = ad.locator('.modal__body').last
            bd.locator('[name=combo]').select_option(c2 + '|' + m2, timeout=4000); ad.wait_for_timeout(300)
            bd.locator('[name=grade]').select_option('1', timeout=4000); ad.wait_for_timeout(500)
            sa = float(bd.locator('[name=startAmt]').input_value())
            bd.locator('[name=startAmt]').fill(str(int(sa + delta)), timeout=4000); bd.locator('[data-save]').click(timeout=4000); ad.wait_for_timeout(900); settle(ad)
            return sa
        try:
            sa0 = retry(lambda: rate_change(1000)); res['rate_toast'] = toast(ad)
            first1 = ad.evaluate("(a) => PW.rateTable(a[0], a[1], 1).rows[0].amount", [c2, m2])
            cu.goto(WEB + '/web/rates.html'); cu.wait_for_timeout(2500)
            cf = cu.evaluate("(a) => PW.rateTable(a[0], a[1], 1).rows[0].amount", [c2, m2])
            res['rate_first'] = [first0, first1, cf]
        finally:
            retry(lambda: rate_change(-1000))
            res['rate_restored_amounts'] = ad.evaluate(ROWS, [c2, m2, 1]) == rows0
            if not own1:   # 원래 공통 요율이었다면 1레벨 따로 만든 줄을 지워 되돌림
                goto(ad, '#/setup/rate?tab=%s' % (c2 + '%7C' + m2)); ad.wait_for_selector('#del', timeout=10000)
                ad.select_option('#dc', c2 + '|' + m2); ad.select_option('#dg', '1'); ad.click('#del'); ad.wait_for_timeout(900); settle(ad)
            res['rate_restored'] = ad.evaluate(ROWS, [c2, m2, 1]) == rows0 and ad.evaluate("(a) => !!PW.rateTable(a[0], a[1], 1).own", [c2, m2]) == own1
    else:
        res['rate'] = '미시험(YW|SEA 요율 없음)'
    # (3) 적용환율 추가 → 삭제
    cur0 = ad.evaluate("PW.fxLatest('fxHist', 'from', 'CNY').rate")
    n0 = ad.evaluate("PW.db.settings.fxHist.length")
    today = ad.evaluate("PW.today()")
    try:
        goto(ad, '#/setup/fx'); ad.wait_for_selector('#add', timeout=10000)
        def addfx():
            ad.click('#add'); ad.wait_for_timeout(500)
            return pop_fill_save(ad, {'d': today, 'rate': '199.5'})
        res['fx_toast'] = retry(addfx)
        res['fx_big'] = ad.inner_text('.fxbig')
        cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(2500)
        res['fx_cust'] = cu.evaluate("PW.fxLatest('fxHist', 'from', 'CNY').rate")
    finally:
        goto(ad, '#/setup/fx'); ad.wait_for_selector('#add', timeout=10000)
        def delfx():
            row = ad.locator('tr:has-text("199.5") [data-del]').first; row.click(timeout=4000); ad.wait_for_timeout(900); settle(ad)
        try: retry(delfx)
        except Exception as e: res['fx_del_err'] = str(e)[:80]
        res['fx_restored'] = ad.evaluate("[PW.fxLatest('fxHist', 'from', 'CNY').rate, PW.db.settings.fxHist.length]") == [cur0, n0]
    cond = (res.get('center_on_cust_page') and res.get('center_restored') and res.get('rate_first', [0, 0, 0])[1] == (res.get('rate_first', [0, 0, 0])[0] + 1000) and res.get('rate_first', [0,0,0])[2] == res.get('rate_first', [0,0,0])[1]
            and res.get('rate_restored') and res.get('fx_cust') == 199.5 and res.get('fx_restored'))
    ok('T067', '센터 주소·요금표·적용환율 저장 → 고객 화면 반영 · 끝에 원래대로', cond, dict(res, err=errs(ad, 67) + errs(cu, 67)))

def t68(b, ad, cu):
    ensure(ad)
    res = {}
    tt = 'PW TEST 공지 D%s' % RUN; tf = 'PW TEST FAQ D%s' % RUN; tp = 'PW TEST 팝업 D%s' % RUN; tb = 'PW TEST 배너 D%s' % RUN
    def write_post(code, title, body):
        goto(ad, '#/board/write?code=%s' % code); ad.wait_for_selector('[data-act=save]', timeout=10000)
        ad.fill('[name=title]', title)
        if ad.locator('[name=cls]').count(): 
            opts = ad.evaluate("[...document.querySelectorAll('[name=cls] option')].map(o=>o.value).filter(Boolean)")
            if opts: ad.select_option('[name=cls]', opts[0])
        ar = ad.locator('[data-edarea]').first; ar.click(); ad.keyboard.type(body)
        ad.click('[data-act=save]'); ad.wait_for_timeout(1000); settle(ad); return toast(ad)
    created = {}
    try:
        res['notice_toast'] = retry(lambda: write_post('notice', tt, '시험 공지 본문 D' + RUN))
        res['faq_toast'] = retry(lambda: write_post('faq', tf, '시험 FAQ 답변 D' + RUN))
        # 팝업
        goto(ad, '#/home/popup'); ad.wait_for_selector('[data-act=new]', timeout=10000)
        def pp():
            ad.click('[data-act=new]'); ad.wait_for_timeout(500)
            bd = ad.locator('.modal__body').last; bd.locator('[name=title]').fill(tp, timeout=4000)
            bd.locator('[data-edarea]').first.click(); ad.keyboard.type('시험 팝업 본문 D' + RUN)
            bd.locator('[data-save]').click(timeout=4000); ad.wait_for_timeout(900); settle(ad); return toast(ad)
        res['popup_toast'] = retry(pp)
        goto(ad, '#/home/banner'); ad.wait_for_selector('[data-act=new]', timeout=10000)
        def bb():
            ad.click('[data-act=new]'); ad.wait_for_timeout(500)
            bd = ad.locator('.modal__body').last; bd.locator('[name=title]').fill(tb, timeout=4000)
            bd.locator('[data-save]').click(timeout=4000); ad.wait_for_timeout(900); settle(ad); return toast(ad)
        res['banner_toast'] = retry(bb)
        # 고객 화면
        cu.goto(WEB + '/web/help.html'); cu.wait_for_timeout(3000)
        cu.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)")
        res['cust_help_has_faq'] = tf in cu.inner_text('main')
        cu.click('#t-notice'); cu.wait_for_timeout(800)
        res['cust_help_has_notice'] = tt in cu.inner_text('#p-notice')
        cu.goto(WEB + '/web/index.html'); cu.wait_for_timeout(3500)
        idx = cu.inner_text('body')
        res['cust_index_popup'] = tp in idx
        res['cust_index_banner'] = tb in idx or cu.evaluate("(t) => PW.activeBanners().some(b => b.title === t)", tb)
        shot(cu, 'T068_index.png')
        # 고치기
        goto(ad, '#/board/l-notice'); ad.wait_for_timeout(700)
        def edit():
            ad.locator('a:has-text("%s")' % tt).first.click(timeout=4000); ad.wait_for_timeout(700)
            ad.locator('[data-act=edit]').first.click(timeout=4000); ad.wait_for_selector('[name=title]', timeout=8000)
            ad.fill('[name=title]', tt + ' 수정'); ad.click('[data-act=save]'); ad.wait_for_timeout(900); settle(ad); return toast(ad)
        res['notice_edit_toast'] = retry(edit)
        cu.goto(WEB + '/web/help.html'); cu.wait_for_timeout(2500); cu.click('#t-notice'); cu.wait_for_timeout(800)
        res['cust_help_edited'] = (tt + ' 수정') in cu.inner_text('#p-notice')
    finally:
        # 지우기(시험이 끝나도 지우기 자체가 시험): 공지·FAQ·팝업·배너
        def delpost(code, title):
            goto(ad, '#/board/l-%s' % code); ad.wait_for_timeout(700)
            ad.locator('a:has-text("%s")' % title).first.click(timeout=4000); ad.wait_for_timeout(700)
            ad.locator('[data-act=del]').first.click(timeout=4000); ad.wait_for_timeout(900); settle(ad)
        for code, title in [('notice', tt + ' 수정'), ('notice', tt), ('faq', tf)]:
            try:
                if ad.evaluate("(t) => PW.db.posts.some(p => p.title === t)", title): retry(lambda: delpost(code, title))
            except Exception as e: res['del_err_' + code] = str(e)[:60]
        for coll, label, t in [('popups', 'popup', tp), ('banners', 'banner', tb)]:
            try:
                goto(ad, '#/home/%s' % label); ad.wait_for_timeout(700)
                def dl():
                    ad.locator('tr:has-text("%s") [data-act=del]' % t).first.click(timeout=4000); ad.wait_for_timeout(900); settle(ad)
                if ad.evaluate("(a) => PW.db[a[0]].some(p => p.title === a[1])", [coll, t]): retry(dl)
            except Exception as e: res['del_err_' + label] = str(e)[:60]
        res['left_over'] = ad.evaluate("(ts) => ts.filter(t => PW.db.posts.some(p => p.title === t) || PW.db.popups.some(p => p.title === t) || PW.db.banners.some(p => p.title === t))", [tt, tt + ' 수정', tf, tp, tb])
    cond = all(res.get(k) for k in ['cust_help_has_notice', 'cust_help_has_faq', 'cust_index_popup', 'cust_index_banner', 'cust_help_edited']) and not res['left_over']
    ok('T068', '사이트 관리(공지·FAQ·팝업·배너) 쓰기·고치기·지우기 → 고객 화면', cond, dict(res, err=errs(ad, 68) + errs(cu, 68)))

def screen_open(ad, hash_, sel=None, timeout=12000):
    goto(ad, hash_)
    if sel: ad.wait_for_selector(sel, timeout=timeout)
    ad.wait_for_timeout(400)
def view_err(ad):
    t = ad.inner_text('#view')
    return '오류가 났습니다' in t or len(t.strip()) < 5

def t69(b, ad, cu):
    ensure(ad); res = {}
    tt = 'PW TEST 문구 D%s' % RUN
    base_blocked = len(ad.blocked)
    screen_open(ad, '#/sms/text', '[data-new]')
    def mk():
        ad.click('[data-new]'); ad.wait_for_timeout(400)
        ad.fill('#stTitle', tt); ad.fill('#stText', '시험 문구 #{이름} 님 안녕하세요 D' + RUN)
        res['bytes_shown'] = ad.inner_text('#stBytes')
        ad.click('[data-ok]'); ad.wait_for_timeout(800); settle(ad); return toast(ad)
    res['create_toast'] = retry(mk)
    res['in_list'] = tt in ad.inner_text('#view')
    def ed():
        ad.locator('tr:has-text("%s") [data-edit]' % tt).first.click(timeout=4000); ad.wait_for_timeout(400)
        ad.fill('#stText', '수정된 문구 D' + RUN); ad.click('[data-ok]'); ad.wait_for_timeout(800); settle(ad); return toast(ad)
    res['edit_toast'] = retry(ed)
    res['edited'] = ('수정된 문구 D' + RUN) in ad.inner_text('#view')
    # 서버에 남았는지
    res['server_has'] = tt in json.dumps(call(ad, 'GET', '/api/pw/state?scope=admin')['body']['db'].get('smsTexts', []), ensure_ascii=False)
    # 연동 설정: 연동 전인지
    screen_open(ad, '#/sms/api', '.smshead')
    head = ad.inner_text('.smshead'); res['api_head'] = head[:80]
    # 서버 확인(주소 비움) → 안내
    ad.fill('#aE', ''); ad.click('[data-act=health]'); ad.wait_for_timeout(500); res['health_empty_toast'] = toast(ad)
    # 시험 발송: 연동 전이면 모의로만 남아야 함
    ad.fill('#tTo', '010-0000-0000'); ad.select_option('#tWhat', 'SMS'); ad.fill('#tMsg', 'PW TEST 시험 문자 D' + RUN)
    ad.click('[data-act=test]'); ad.wait_for_timeout(700); res['test_send_toast'] = toast(ad)
    # 단체/개인 발송 화면에서 전송
    screen_open(ad, '#/sms/send', '#smsTo, #smsText')
    if ad.locator('#smsTo').count() == 0: ad.click('[data-mode=P]'); ad.wait_for_timeout(300)
    ad.fill('#smsTo', '010-0000-0001'); ad.fill('#smsText', 'PW TEST 발송 D' + RUN)
    ad.click('[data-act=send]'); ad.wait_for_timeout(800); res['send_toast'] = toast(ad)
    sent_log = ad.evaluate("(t) => PW.db.notices.filter(n => /PW TEST (발송|시험 문자) D/.test(n.text || n.body || '')).map(n => [n.state, n.channel || n.kind, n.to])")
    res['log'] = sent_log[:4]
    # 지우기
    screen_open(ad, '#/sms/text', '[data-new]')
    def dl():
        ad.locator('tr:has-text("%s") [data-del]' % tt).first.click(timeout=4000); ad.wait_for_timeout(800); settle(ad)
    retry(dl); res['deleted'] = tt not in ad.inner_text('#view')
    res['blocked_new'] = [u for u in ad.blocked[base_blocked:] if 'jsdelivr' not in u and 'unpkg' not in u and 'fonts' not in u][:3]
    notReal = ('연동 전' in head) and all((x[0] in ('모의', '보내지 않음', '발송안함', '모의 발송') or '모의' in str(x[0])) for x in sent_log) if sent_log else ('연동 전' in head)
    cond = res['in_list'] and res['edited'] and res['server_has'] and notReal and res['deleted'] and not res['blocked_new']
    ok('T069', 'SMS 문구 틀 등록·수정·삭제 + 연동 전(실제 발송 안 나감) 확인', cond, dict(res, notReal=notReal, err=errs(ad, 69)))

def t70(b, ad, cu):
    ensure(ad); res = {}
    screen_open(ad, '#/member/taxsettle', '[data-go]')
    res['view_err'] = view_err(ad)
    res['heads'] = ad.evaluate("[...document.querySelectorAll('.tax-list thead th')].map(t => t.textContent.trim()).filter(Boolean).slice(0, 14)")
    n0 = ad.locator('.tax-list tbody tr[data-pay]').count(); res['rows'] = n0
    # 검색: 회원구분 사업자 / 증빙 / 결제일
    ad.select_option('.search [name=mkind]', 'biz'); ad.click('[data-go]'); ad.wait_for_timeout(800)
    res['biz_rows'] = ad.locator('.tax-list tbody tr[data-pay]').count()
    ad.evaluate("location.hash = '#/member/taxsettle?q=zzzz없는회원'"); ad.wait_for_timeout(800)
    res['none_text'] = ad.inner_text('.tax-list tbody')[:40]
    screen_open(ad, '#/member/taxsettle', '#taxXls')
    # 엑셀(.xlsx) 내려받기
    if ad.locator('.tax-list tbody tr[data-pay]').count():
        with ad.expect_download(timeout=10000) as dl:
            ad.click('#taxXls')
        d = dl.value; path = os.path.join(SHOT, 'T070_tax.xlsx'); d.save_as(path)
        import zipfile
        z = zipfile.ZipFile(path); names = z.namelist(); sheet = z.read('xl/worksheets/sheet1.xml').decode('utf-8', 'ignore')
        res['xlsx'] = [d.suggested_filename, os.path.getsize(path), 'xl/worksheets/sheet1.xml' in names, sheet.count('<row ')]
        ok_x = res['xlsx'][2] and res['xlsx'][3] >= 2
        ad.click('#taxHt'); ad.wait_for_timeout(600); res['ht_toast'] = toast(ad)
    else:
        ad.click('#taxXls'); ad.wait_for_timeout(500); res['empty_toast'] = toast(ad); ok_x = '내려받을' in res['empty_toast']
    cond = (not res['view_err']) and len(res['heads']) >= 10 and ok_x and ('조건에 맞는' in res['none_text'])
    ok('T070', '세무정산 화면 조회·검색·엑셀', cond, dict(res, err=errs(ad, 70)))

def t71(b, ad, cu):
    ensure(ad); res = {}
    # 방문 만들기: 고객 화면 몇 쪽(회원 로그인 상태)
    lid = CTX['made'][0][0]; login_member(cu, lid)
    # 로컬에서는 PW.VISIT_URL 을 정해야 방문이 기록됨(화면 코드 규칙) · 헤드리스 표시는 기록 제외 대상이라 일반 브라우저 UA 로
    cu.context.add_init_script("window.PW = window.PW || {}; window.PW.VISIT_URL = '%s/api/visit';" % API)
    cu.context.set_extra_http_headers({'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'})
    for pth in ['/web/mypage.html', '/web/rates.html', '/web/guide.html']:
        cu.goto(WEB + pth); cu.wait_for_timeout(1500)
    cu.context.set_extra_http_headers({})
    screen_open(ad, '#/stat/visit', '.vs-cards', timeout=20000)
    ad.wait_for_timeout(1500)
    res['cards'] = ad.inner_text('.vs-cards').replace('\n', ' ')[:120]
    res['rows'] = ad.locator('.vs-list tbody tr').count()
    res['sum'] = ad.inner_text('.vs-sum')[:80]
    # 회원만 + 검색어(쪽)
    ad.check('[data-s=mem]'); ad.fill('[data-s=q]', lid); ad.locator('.js-search').last.click(); ad.wait_for_timeout(1500)
    res['member_rows'] = ad.locator('.vs-list tbody tr').count()
    res['member_cell'] = (ad.inner_text('.vs-list tbody tr') if res['member_rows'] else '')[:100].replace('\n', ' ')
    # 기간 단추 7일
    ad.evaluate("location.hash = '#/stat/visit'"); ad.wait_for_selector('[data-rng="6"]', timeout=10000); ad.click('[data-rng="6"]'); ad.wait_for_timeout(1500)
    res['week_sum'] = ad.inner_text('.vs-sum')[:60]
    with ad.expect_download(timeout=15000) as dl:
        ad.click('[data-act=xls]')
    res['xls'] = dl.value.suggested_filename
    cond = res['rows'] >= 1 and '자료가 없' not in ad.inner_text('.vs-list') and res['member_rows'] >= 1 and lid in res['member_cell'] and res['xls'].endswith('.xlsx')
    ok('T071', '접속 통계(방문) 조회·회원만·기간·엑셀 — 등록/처리 화면은 없음(통계 전용)', cond, dict(res, err=errs(ad, 71) + errs(cu, 71)))

def t72(b, ad, cu):
    ensure(ad); res = {}
    base_blocked = len(ad.blocked) + len(cu.blocked)
    screen_open(ad, '#/member/market', '#mkOpenAll')
    res['admin_view_err'] = view_err(ad); res['admin_text'] = ad.inner_text('#view')[:120].replace('\n', ' ')
    # 고객 쪽: 수강생으로 켜기 → 마켓 화면 → 키 없이 불러오기
    lid, m = CTX['made'][1]; mid = m['id']
    def stu(on):
        def go():
            member_pop(ad, mid); c = ad.locator('.modal__body').last.locator('#mgStudent'); 
            if c.is_checked() != on: c.click(timeout=4000); ad.wait_for_timeout(800); settle(ad)
            return toast(ad)
        return retry(go)
    try:
        res['student_on_toast'] = stu(True)
        login_member(cu, lid)
        cu.goto(WEB + '/web/market.html'); cu.wait_for_timeout(3000)
        res['tabs'] = cu.evaluate("[...document.querySelectorAll('#tabs button')].map(b => b.dataset.t + ':' + b.textContent.trim())")
        tabs = cu.evaluate("[...document.querySelectorAll('#tabs button')].map(b => b.dataset.t)")
        # 수집 주문 칸: 지금 가져오기(연동한 마켓이 없을 때)
        for t in tabs:
            cu.evaluate("(t) => document.querySelector('#tabs button[data-t=' + t + ']').click()", t); cu.wait_for_timeout(600)
            if cu.locator('#syncNow').count():
                res['sync_tab'] = t; cu.click('#syncNow'); cu.wait_for_timeout(2000)
                res['sync_toast'] = cu.evaluate("(document.querySelector('#toast')||{}).textContent||''"); res['sync_note'] = cu.evaluate("(document.querySelector('.note--warn')||{}).textContent||''")[:100]
                break
        res['has_sync'] = 1 if res.get('sync_tab') else 0
        # 마켓 연동 칸: 키 비운 채 연동하기, 가짜 키 저장 후 끊기
        lt = [t for t in tabs if 'link' in t or 'conn' in t or '연동' in t]
        res['link_tab_ids'] = lt
        if lt:
            cu.evaluate("(t) => document.querySelector('#tabs button[data-t=' + t + ']').click()", lt[0]); cu.wait_for_timeout(800)
            res['link_btn'] = cu.locator('form[data-mk=naver] button[type=submit]').count()
            cu.click('form[data-mk=naver] button[type=submit]'); cu.wait_for_timeout(1200)
            res['empty_key_toast'] = cu.evaluate("(document.querySelector('#toast')||{}).textContent||''")
            res['empty_key_invalid'] = cu.evaluate("[...document.querySelectorAll('form[data-mk=naver] input:invalid')].length")
            res['has_fake_state_before'] = cu.locator('form[data-mk=naver] [data-a=unlink]').count()
            cu.fill('form[data-mk=naver] [name=clientId]', 'PWTESTID%s' % RUN); cu.fill('form[data-mk=naver] [name=clientSecret]', 'PWTESTSECRET%s' % RUN)
            cu.click('form[data-mk=naver] button[type=submit]'); cu.wait_for_timeout(2000)
            res['fake_key_toast'] = cu.evaluate("(document.querySelector('#toast')||{}).textContent||''")
            res['fake_key_tail_shown'] = ('%s' % RUN[-4:]) in cu.inner_text('form[data-mk=naver]')
            if cu.locator('form[data-mk=naver] [data-a=unlink]').count():
                cu.click('form[data-mk=naver] [data-a=unlink]'); cu.wait_for_timeout(1500)
            res['unlinked'] = cu.locator('form[data-mk=naver] [data-a=unlink]').count() == 0
        shot(cu, 'T072_market.png')
    finally:
        try: stu(False)
        except Exception as e: res['student_off_err'] = str(e)[:60]
    res['blocked'] = [u for u in (ad.blocked + cu.blocked)[base_blocked:] if not re.search('jsdelivr|unpkg|fonts', u)][:3]
    cond = (not res['admin_view_err']) and res['has_sync'] and not res['blocked'] and bool(res.get('sync_toast')) and bool(res.get('empty_key_toast') or res.get('empty_key_invalid')) and res.get('unlinked')
    ok('T072', '마켓(주문 자동처리) 화면 · 키 없이 불러오기 안내 · 바깥 요청 없음', cond, dict(res, err=errs(ad, 72) + errs(cu, 72)))

def t73(b, ad, cu):
    ensure(ad); res = {}
    screen_open(ad, '#/order/buyauto', '#baGo')
    res['view_err'] = view_err(ad)
    res['chips'] = ad.evaluate("[...document.querySelectorAll('.ba-chips a, .ba-chips button, .wk-chips a')].length")
    ad.evaluate("window.confirm = () => false")   # 확인창은 모두 「아니오」 — 실제 처리 막음
    res['rows'] = ad.locator('table.list tbody tr:has([data-act])').count()
    ad.fill('#baQ', 'zzzz없는검색'); ad.click('#baGo'); ad.wait_for_timeout(700)
    res['search_none'] = ad.inner_text('table.list tbody')[:30]
    screen_open(ad, '#/order/buyauto', '#baGo')
    sel_n = ad.locator('#baPf option').count(); res['platforms'] = sel_n
    if sel_n > 1:
        ad.select_option('#baPf', index=1); ad.click('#baGo'); ad.wait_for_timeout(700); res['filter_url'] = ad.url[-40:]
    screen_open(ad, '#/order/buyauto', '#baSet')
    ad.evaluate("window.confirm = () => false")
    ad.click('#baSet'); ad.wait_for_timeout(500); res['set_modal'] = ad.locator('.modal__body #bsTol').count()
    closeall(ad)
    btns = ad.evaluate("[...new Set([...document.querySelectorAll('table.list [data-act]')].map(b => b.dataset.act))]")
    res['row_actions'] = btns
    before = ad.evaluate("JSON.stringify((PW.db.buyJobs||[]).map(j => [j.id, j.state]))")
    for act in btns:
        if act in ('log',): 
            ad.locator('[data-act=log]').first.click(); ad.wait_for_timeout(400); res['log_modal'] = ad.locator('.modal__body').count(); closeall(ad)
        elif act in ('cancel', 'retry', 'clear'):
            ad.locator('[data-act=%s]' % act).first.click(); ad.wait_for_timeout(300)
        elif act == 'done':
            ad.locator('[data-act=done]').first.click(); ad.wait_for_timeout(400); res['manual_modal'] = ad.locator('.modal__body #bmNo').count(); closeall(ad)
    after = ad.evaluate("JSON.stringify((PW.db.buyJobs||[]).map(j => [j.id, j.state]))")
    res['unchanged_after_no'] = before == after
    cond = (not res['view_err']) and res['set_modal'] == 1 and res['unchanged_after_no'] and ('작업이 없' in res['search_none'] or res['search_none'])
    ok('T073', '자동구매 화면 목록·검색·설정 창·단추(확인창 아니오) 안 죽음', cond, dict(res, note='실제 주문/불러오기 단추는 누르지 않음', err=errs(ad, 73)))

def t74(b, ad, cu):
    ensure(ad); res = {}
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)   # 앞 시험(T072 무렵)이 확인창을 모두 「아니오」로 바꿔 둔 것을 되돌림
    screen_open(ad, '#/dev/board', '#dAdd')
    res['board_err'] = view_err(ad)
    def add():
        ad.click('#dAdd'); ad.wait_for_timeout(400); bd = ad.locator('.modal__body').last
        bd.locator('[name=title]').fill('PW TEST 카드 D%s' % RUN); bd.locator('[name=memo]').fill('시험 메모')
        bd.locator('form button.fill, form .btn.fill').last.click(timeout=4000); ad.wait_for_timeout(600); return toast(ad)
    res['add_toast'] = retry(add)
    res['card_shown'] = ('PW TEST 카드 D%s' % RUN) in ad.inner_text('#view')
    ad.locator('.dcard:has-text("PW TEST 카드 D%s") .dmove:not([disabled])' % RUN).last.click(); ad.wait_for_timeout(500)
    res['moved_toast'] = toast(ad)
    def rm():
        ad.locator('.dcard:has-text("PW TEST 카드 D%s") .dedit' % RUN).first.click(); ad.wait_for_timeout(400); ad.click('#dDel', timeout=5000); ad.wait_for_timeout(600)
    retry(rm); res['card_gone'] = ('PW TEST 카드 D%s' % RUN) not in ad.inner_text('#view')
    screen_open(ad, '#/dev/system', '#dbOut')
    res['sys_err'] = view_err(ad); res['sys_text'] = ad.inner_text('#view')[:100].replace('\n', ' ')
    with ad.expect_download(timeout=10000) as dl: ad.click('#dbOut')
    res['dl'] = dl.value.suggested_filename
    screen_open(ad, '#/order/errlog')
    res['errlog_err'] = view_err(ad); res['errlog_text'] = ad.inner_text('#view')[:100].replace('\n', ' ')
    cond = not (res['board_err'] or res['sys_err'] or res['errlog_err']) and res['card_shown'] and res['card_gone'] and res['dl'].endswith('.json')
    ok('T074', '개발보드·시스템 현황·실사 오류 기록 화면', cond, dict(res, err=errs(ad, 74)))

def mobile_ctx(b):
    return customer(b, 390, 844)
def mo_login(mo, wlid, pw=ADM_PW):
    mo.goto(WEB + '/admin/m/'); mo.wait_for_selector('#mLoginId', timeout=15000); mo.wait_for_timeout(500)
    mo.fill('#mLoginId', wlid); mo.fill('#mLoginPw', pw); mo.click('#mLoginGo'); mo.wait_for_timeout(2500)
def mo_nav(mo, to):
    mo.click('#menu'); mo.wait_for_timeout(400)
    mo.evaluate("(t) => document.querySelector('[data-nav=' + t + ']').click()", to); mo.wait_for_timeout(1200)
def mo_text(mo, n=300): return mo.inner_text('body')[:n].replace('\n', ' | ')
def mo_overflow(mo, tag):
    """가로 넘침·화면 밖 단추: 보이는 칸·단추 중 오른쪽/왼쪽이 화면 밖으로 나간 것"""
    r = mo.evaluate("""() => { const W = innerWidth, out = [];
      document.querySelectorAll('button, input, select, a, textarea, .card, table').forEach(e => { if (!e.offsetParent) return; const r = e.getBoundingClientRect(); if (r.width === 0) return;
        if (r.right > W + 1 || r.left < -1) out.push((e.id || e.dataset.go || e.dataset.nav || e.className || e.tagName).toString().slice(0, 20) + ':' + Math.round(r.left) + '~' + Math.round(r.right) + ' ' + (e.textContent || '').trim().slice(0, 12)); });
      return { sw: document.documentElement.scrollWidth, W, out: out.slice(0, 8) }; }""")
    return r

def mo_setup(b, ad, cu):
    """작업자 계정 + 시험 회원 + 배송대행 신청 1건(운송장 TRK). 돌려줌 dict"""
    wlid = 'dwk%s' % RUN
    r = call(ad, 'POST', '/api/admin/admins', {'loginId': wlid, 'name': 'PW TEST 작업 D', 'role': '작업자', 'centerIds': ['WH'], 'pw': ADM_PW})
    lid, pw, m = mk_member(cu, 81, 'person', lid='d%smo' % RUN)
    login_member(cu, lid)
    cu.goto(WEB + '/web/mypage.html'); cu.wait_for_function("window.PW && PW.createOrder && PW.me && !!PW.me()", timeout=20000, polling=250)
    def order(trk, nm):
        return cu.evaluate("""(a) => PW.createOrder({ type: 'delivery', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '', receiver: Object.assign({ kind: 'person', memo: '' }, (function (m) { return { nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: 'P123456789012', zip: m.zip, addr: m.addr }; })(PW.me())),
            items: [{ shop: 'Taobao', tracking: a[0], carrier: '中通(ZTO)', name: a[1], nameEn: 'Storage basket', category: '생활용품', qty: 1, price: 20 }], addons: [] }, true)""", [trk, nm])
    TRK = 'DT%s7788' % RUN; TRK2 = 'DU%s7799' % RUN
    oid = order(TRK, '수납 바구니'); oid2 = order(TRK2, '수납 상자')
    cu.evaluate("PW.api.srv.idle()")
    return {'wlid': wlid, 'status_admin': r['status'], 'lid': lid, 'mid': (m or {}).get('id'), 'oid': oid, 'oid2': oid2, 'TRK': TRK, 'TRK2': TRK2}

def t77(b, ad, cu):
    ensure(ad); res = {}
    MO = CTX['mo'] = mo_setup(b, ad, cu); res['setup'] = {k: MO[k] for k in ('wlid', 'oid', 'oid2')}
    mo = CTX['mo_page'] = mobile_ctx(b)
    mo.goto(WEB + '/admin/m/'); mo.wait_for_selector('#mLoginId', timeout=15000); mo.wait_for_timeout(800)
    shot(mo, 'T077_login.png', True)
    res['login_screen'] = mo.locator('#pwLogin').count()
    mo.fill('#mLoginId', MO['wlid']); mo.fill('#mLoginPw', 'wrong-pass-zz'); mo.click('#mLoginGo'); mo.wait_for_timeout(1200)
    res['wrong_pw_msg'] = mo.inner_text('#mLoginErr') if mo.locator('#mLoginErr').count() else ''
    res['ov_login'] = mo_overflow(mo, 'login')
    mo.fill('#mLoginPw', ADM_PW); mo.click('#mLoginGo'); mo.wait_for_timeout(2500)
    res['after_login'] = mo_text(mo, 80); res['login_gone'] = mo.locator('#pwLogin').count() == 0
    shot(mo, 'T077_home.png', True)
    # 입고 스캔
    mo.fill('#code', MO['TRK']); mo.keyboard.press('Enter'); mo.wait_for_timeout(1500)
    res['in_scan_text'] = mo_text(mo, 260)
    st = mo.evaluate("(id) => { const o = PW.order(id) || {}; return [o.status, (o.items || [{}])[0].state, o.rack || '']; }", MO['oid'])
    res['after_scan'] = st
    shot(mo, 'T077_in_scanned.png', True)
    # 랙 지정
    mo.locator('li:has-text("%s") button:has-text("랙지정"), .card:has-text("%s") button:has-text("랙지정")' % (MO['oid'], MO['oid'])).first.click(); mo.wait_for_timeout(800)
    opts = mo.evaluate("[...document.querySelectorAll('#rkCode option')].map(o => o.value).filter(Boolean)")
    if opts: mo.select_option('#rkCode', opts[0])
    shot(mo, 'T077_rack.png', True)
    mo.click('#rkSave'); mo.wait_for_timeout(1500)
    st = mo.evaluate("(id) => { const o = PW.order(id) || {}; return [o.status, (o.items || [{}])[0].state, o.rack || '']; }", MO['oid'])
    res['after_rack'] = st
    # 포장·실측
    mo_nav(mo, 'pack'); res['pack_list'] = mo.evaluate("[...document.querySelectorAll('[data-o]')].map(e => e.dataset.o).includes('%s')" % MO['oid'])
    shot(mo, 'T077_pack_list.png', True)
    mo.click('[data-o="%s"]' % MO['oid']); mo.wait_for_timeout(1200)
    shot(mo, 'T077_pack_detail.png', True)
    res['detail_ids'] = mo.evaluate("[...document.querySelectorAll('[data-b=\"0\"][data-k], #ap, #bill, #smsSel, #amSave, #toBox')].map(e => e.id || e.dataset.k)")
    def fillbox():
        for k, v in [('w', '1.4'), ('l', '30'), ('wd', '20'), ('h', '15')]: mo.fill('[data-b="0"][data-k="%s"]' % k, v)
    fillbox()
    # 실무게 칸이 비어 있으면 청구가 막히는지(검증 메시지)
    mo.fill('[data-b="0"][data-k="w"]', ''); mo.click('#bill'); mo.wait_for_timeout(700); res['bill_no_weight_msg'] = mo.evaluate("(document.querySelector('#flash')||{}).textContent||''")
    fillbox()
    aopts = mo.evaluate("[...document.querySelectorAll('#ap option')].map(o => o.value).filter(Boolean)")
    if aopts: mo.select_option('#ap', aopts[0])
    mo.click('#bill'); mo.wait_for_timeout(2000)
    res['bill_flash'] = mo.evaluate("(document.querySelector('#flash')||{}).textContent||''"); res['after_bill_text'] = mo_text(mo, 120)
    pst = mo.evaluate("(id) => new Promise(ok => setTimeout(() => { const o = PW.order(id); ok([o.status, (o.charges || []).reduce((s, c) => s + c.amount, 0), (o.boxes || []).length]); }, 1500))", MO['oid'])
    res['after_bill'] = pst
    shot(mo, 'T077_after_bill.png', True)
    # 고객 결제(예치금) → 출고
    mid = MO['mid']
    ad.reload(); ad.wait_for_timeout(2000); ensure(ad)
    ad.evaluate("(id) => PW.adjustDeposit(id, 100000, 'PW TEST 충전 D', 'CHARGE')", mid); settle(ad)
    cu.reload(); cu.wait_for_timeout(2500)
    pr = cu.evaluate("(id) => PW.pay(id, { method: 'deposit' })", MO['oid']); res['pay'] = (pr or {}).get('ok') if isinstance(pr, dict) else pr
    cu.evaluate("PW.api.srv.idle()")
    mo_nav(mo, 'out'); shot(mo, 'T077_out.png', True)
    res['out_text'] = mo_text(mo, 220)
    mo.wait_for_timeout(4000)
    mo.fill('#code', MO['oid']); mo.keyboard.press('Enter'); mo.wait_for_timeout(1500)
    res['out_after_scan'] = mo_text(mo, 700)[-260:]; shot(mo, 'T077_out_scanned.png', True)
    kr = mo.evaluate("(id) => (PW.order(id) || {}).krTracking || ''", MO['oid']); res['kr'] = kr
    if kr:
        mo.fill('#code', kr); mo.keyboard.press('Enter'); mo.wait_for_timeout(2500)
    ost = ad.evaluate("(id) => new Promise(ok => setTimeout(() => { const o = PW.order(id); ok([o.status, o.krTracking]); }, 3500))", MO['oid'])
    res['out_status'] = ost; res['out_flash'] = mo.evaluate("(document.querySelector('#flash')||{}).textContent||''")
    shot(mo, 'T077_out_done.png', True)
    cond = (res['login_screen'] == 1 and res['wrong_pw_msg'] and res['login_gone'] and res['after_rack'][0] == 'IN_DONE' and res['pack_list'] and res['after_bill'][0] == 'PAY_WAIT' and res['out_status'][0] in ('OUT_READY', 'OUT_WAIT', 'OUT_DONE'))
    ok('T077', '작업자 모바일: 로그인 → 입고 스캔 → 랙 → 포장·실측 → 청구 → 출고 화면', cond, dict(res, err=errs(mo, 77)))

def t78(b, ad, cu):
    ensure(ad); res = {}
    MO = CTX.get('mo'); mo = CTX.get('mo_page')
    if not MO:
        MO = CTX['mo'] = mo_setup(b, ad, cu); mo = CTX['mo_page'] = mobile_ctx(b); mo_login(mo, MO['wlid'])
    if mo.locator('#pwLogin').count(): mo_login(mo, MO['wlid'])
    mo_nav(mo, 'in')
    ovs = {}
    ovs['in'] = mo_overflow(mo, 'in')
    # 틀린 바코드들
    def scan(v):
        mo.fill('#code', v); mo.keyboard.press('Enter'); mo.wait_for_timeout(1200); return mo_text(mo, 240)
    res['wrong_code'] = scan('ZZNOTEXIST%s' % RUN)
    res['wrong_code_ov'] = mo_overflow(mo, 'wrong')
    shot(mo, 'T078_wrong_code.png', True)
    res['empty_scan'] = scan('')
    res['order_no_in_in'] = scan(MO['oid2'])
    res['special_chars'] = scan("<img src=x onerror=alert(1)>")
    # 같은 것 두 번
    first = scan(MO['TRK2']); second = scan(MO['TRK2']); res['scan1'] = first[:150]; res['scan2_dup'] = second[:200]
    res['scan2_dup_marked'] = ('이미' in second) or ('중복' in second) or ('dup' in second.lower())
    shot(mo, 'T078_dup.png', True)
    ovs['in_after'] = mo_overflow(mo, 'in2')
    for nav in ['pack', 'out', 'rack', 'nodata']:
        mo_nav(mo, nav); ovs[nav] = mo_overflow(mo, nav); shot(mo, 'T078_%s.png' % nav, True)
    mo_nav(mo, 'pack')
    oo = mo.evaluate("[...document.querySelectorAll('[data-o]')].map(e => e.dataset.o)")
    if oo:
        mo.click('[data-o="%s"]' % oo[0]); mo.wait_for_timeout(1200); ovs['pack_detail'] = mo_overflow(mo, 'pd'); shot(mo, 'T078_pack_detail.png', True)
    # 출고 화면 틀린 바코드·두 번
    mo_nav(mo, 'out'); 
    mo.fill('#code', 'ZZNOOUT%s' % RUN); mo.keyboard.press('Enter'); mo.wait_for_timeout(700); res['out_wrong'] = mo.evaluate("(document.querySelector('#flash')||{}).textContent||''") or '(안내 글 없음)'
    mo.fill('#code', MO['oid2']); mo.keyboard.press('Enter'); mo.wait_for_timeout(700); res['out_unpaid'] = mo.evaluate("(document.querySelector('#flash')||{}).textContent||''") or '(안내 글 없음)'
    res['overflow'] = {k: v for k, v in ovs.items() if v['sw'] > v['W'] + 1 or v['out']}
    res['overflow_all'] = {k: [v['sw'], len(v['out'])] for k, v in ovs.items()}
    cond = not res['overflow'] and res['scan2_dup_marked'] and bool(res['wrong_code'])
    ok('T078', '작업자 모바일: 가로 넘침·잘린 단추 · 틀린 바코드 · 같은 것 두 번 스캔', cond, dict(res, err=errs(mo, 78)))

def t75(b, ad, cu):
    ensure(ad); res = {}
    me0 = call(ad, 'GET', '/api/admin/me')['body']['admin']; name0 = me0['name']; res['name_before'] = name0
    def openinfo():
        closeall(ad); ad.click('#myinfo'); ad.wait_for_selector('#myNm', timeout=6000); ad.wait_for_timeout(300)
    def attempt(nm, old, new):
        def go():
            openinfo(); ad.fill('#myNm', nm, timeout=4000); ad.fill('#myOld', old, timeout=4000); ad.fill('#myPw', new, timeout=4000)
            ad.click('.modal [data-save]', timeout=4000); ad.wait_for_timeout(1200); return toast(ad)
        return retry(go)
    res['info_fields'] = (lambda: (openinfo(), ad.evaluate("[...document.querySelectorAll('.modal__body input')].map(i => i.id + ':' + i.type)"))[1])()
    shot(ad, 'T075_myinfo.png')
    res['empty_name'] = attempt('', '', '')
    res['wrong_old'] = attempt(name0, 'wrong-old-pass-12345', 'NewPass#12345xyz')
    res['wrong_old_no_new'] = attempt(name0 + ' ', '', '')   # 이름만(공백 포함 → 서버가 정리) 저장되는지 아래서 확인
    EXTRA['T075_note'] = '비밀번호는 바꾸지 않음(틀린 현재 비밀번호 · 짧은 새 비밀번호 안내까지만)'
    res['short_new'] = attempt(name0, S['admin_pw'], 'short')           # 현재 비번 맞고 새 비번이 너무 짧음
    res['space_new'] = attempt(name0, S['admin_pw'], 'has space inside 12345')
    res['name_change'] = attempt(name0 + ' D시험', '', ''); settle(ad)
    res['who_after'] = ad.inner_text('#who')
    res['api_name'] = call(ad, 'GET', '/api/admin/me')['body']['admin']['name']
    # 원래 이름으로
    attempt(name0, '', ''); settle(ad)
    res['restored'] = call(ad, 'GET', '/api/admin/me')['body']['admin']['name']
    still = call(ad, 'GET', '/api/admin/me')['status']
    cond = ('이름' in res['empty_name'] and '현재 비밀번호' in res['wrong_old'] and ('10' in res['short_new'] or '비밀번호' in res['short_new']) and ('10' in res['space_new'] or '비밀번호' in res['space_new'])
            and res['api_name'] == name0 + ' D시험' and res['restored'].strip() == name0 and still == 200)
    ok('T075', '관리자 정보수정(⚙): 이름 변경·검증 안내(틀린 현재 비밀번호·짧은 새 비밀번호), 비밀번호는 안 바꿈', cond, dict(res, err=errs(ad, 75)))

HAN = re.compile('[가-힣]')
def han_labels(pg):
    return pg.evaluate("""() => { const out = new Set(); const sel = 'button, th, label, h1, h2, h3, h4, summary, option, .tabs a, .btn, .crumb, #gnb a, #snb a, .top a, .search i, legend, .note, .muted';
      document.querySelectorAll(sel).forEach(e => { if (!e.offsetParent && e.tagName !== 'OPTION') return; if (e.closest('[data-noi18n]')) return;
        const t = (e.childElementCount ? [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('') : e.textContent).trim();
        if (/[가-힣]/.test(t) && t.length < 60) out.add(t); }); return [...out]; }""")
def t76(b, ad, cu):
    ensure(ad); res = {}
    screens = ['#/member/list', '#/order/all', '#/order/pay', '#/setup/company', '#/setup/rate', '#/sms/text', '#/board/set', '#/home/popup', '#/stat/visit', '#/member/taxsettle', '#/order/buyauto', '#/setup/admin', '#/dev/system', '#/member/depuse', '#/setup/center', '#/rack/list']
    ko_menu = ad.evaluate("[...document.querySelectorAll('#gnb a, #gnb button')].map(e => e.textContent.trim())")
    ko_top = ad.inner_text('.top')[:120]
    try:
        ad.select_option('#lang', 'zh'); ad.wait_for_timeout(1000)
        zh_menu = ad.evaluate("[...document.querySelectorAll('#gnb a, #gnb button')].map(e => e.textContent.trim())")
        zh_top = ad.inner_text('.top')[:120]
        res['menu_ko'] = ko_menu[:6]; res['menu_zh'] = zh_menu[:6]; res['top_zh'] = zh_top.replace('\n', ' ')
        missing = {}
        for sc in screens:
            goto(ad, sc); ad.wait_for_timeout(1100)
            if view_err(ad): missing[sc] = ['(화면 오류)']; continue
            missing[sc] = han_labels(ad)
        # 팝업 하나(회원 정보)
        ad.evaluate("() => { const m = PW.db.members.find(x => !x.left); ADM.pop.member(m.id); }"); ad.wait_for_timeout(900)
        missing['회원정보 팝업'] = han_labels(ad); shot(ad, 'T076_zh_popup.png'); closeall(ad)
        goto(ad, '#/member/list'); ad.wait_for_timeout(800); shot(ad, 'T076_zh_list.png')
        res['missing_counts'] = {k: len(v) for k, v in missing.items()}
        allm = {}
        for k, v in missing.items():
            for t in v: allm.setdefault(t, []).append(k)
        res['missing_distinct'] = len(allm)
        res['missing_top'] = sorted(allm.items(), key=lambda kv: -len(kv[1]))[:40]
        EXTRA['T076_missing_all'] = {k: v for k, v in list(missing.items())}
        changed = ko_menu != zh_menu and any(re.search('[\u4e00-\u9fff]', t) for t in zh_menu)
    finally:
        ad.select_option('#lang', 'ko'); ad.wait_for_timeout(800)
    res['restored_ko'] = ad.evaluate("ADM.lang")
    ok('T076', '언어 Korean/Chinese 전환: 메뉴·단추 번역, 안 바뀐 글 목록', changed and res['restored_ko'] == 'ko', dict(res, err=errs(ad, 76)))

CLIP_JS = """() => { const W = innerWidth, out = [];
  const scrollable = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if ((o === 'auto' || o === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  document.querySelectorAll('#view button, #view input, #view select, #view a.btn, header button, header a, .gnb a, .snb a').forEach(e => { if (!e.offsetParent) return; const r = e.getBoundingClientRect(); if (!r.width) return;
    if (r.right > W + 1) out.push([(e.id || e.dataset.act || e.className || e.tagName).toString().slice(0, 18), Math.round(r.right), scrollable(e) ? 'inner-scroll' : (e.closest('.tablewrap') ? 'tablewrap' : 'PAGE')]); });
  const tb = [...document.querySelectorAll('#view .tablewrap')].filter(w => w.scrollWidth > w.clientWidth + 1).length;
  return { docOver: document.documentElement.scrollWidth - W, out: out.filter(x => x[2] === 'PAGE').slice(0, 6), outTotal: out.length, wideTables: tb }; }"""
def t79(b, ad, cu):
    res = {}
    screens = ['#/order/all', '#/order/pay', '#/member/list', '#/member/depuse', '#/setup/rate', '#/setup/company', '#/setup/admin', '#/sms/log', '#/board/l-notice', '#/home/banner', '#/stat/visit', '#/member/taxsettle', '#/order/buyauto', '#/setup/center']
    bad = {}
    for w in (1280, 1024):
        pg = admin(b, login=False, w=w, h=800); ensure(pg)
        for sc in screens:
            goto(pg, sc); pg.wait_for_timeout(1300)
            r = pg.evaluate(CLIP_JS); r['err'] = view_err(pg)
            if r['err']:   # 화면 파일이 덜 읽힌 경우(로컬 서버 한 줄 처리) → 다시 읽고 한 번 더
                pg.reload(); pg.wait_for_timeout(2500); ensure(pg); goto(pg, sc); pg.wait_for_timeout(1300)
                r = pg.evaluate(CLIP_JS); r['err'] = view_err(pg); r['retried'] = True
            if r['docOver'] > 1 or r['out'] or r['err']: bad['%d %s' % (w, sc)] = r
        # 상단 줄(로고·메뉴·계정)이 겹치거나 두 줄로 넘치는지
        res['top_h_%d' % w] = pg.evaluate("document.querySelector('header.top').getBoundingClientRect().height")
        res['gnb_h_%d' % w] = pg.evaluate("document.querySelector('#gnb').getBoundingClientRect().height")
        pg.evaluate("location.hash='#/member/list'"); pg.wait_for_timeout(900)
        shot(pg, 'T079_%d.png' % w)
        res['top_overlap_%d' % w] = pg.evaluate("""() => { const els = [...document.querySelectorAll('header.top > *')].filter(e => e.offsetParent); let o = []; for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i].getBoundingClientRect(), c = els[j].getBoundingClientRect(); if (a.width && c.width && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) o.push((els[i].className || els[i].id) + '×' + (els[j].className || els[j].id)); } return o; }""")
        ad_errs = errs(pg, 79)
        res['err_%d' % w] = ad_errs[:3]
    res['problems'] = bad
    cond = not bad and not res['top_overlap_1280'] and not res['top_overlap_1024']
    ok('T079', '관리자 화면 1280·1024 폭: 가로 넘침·가려진 단추·상단 겹침', cond, res)

def t80(b, ad, cu):
    res = {}
    pg = admin(b, login=False)
    pg.goto(WEB + '/admin/'); pg.wait_for_selector('#loginId', timeout=20000); pg.wait_for_timeout(400)
    pg.fill('#loginId', S['admin_id']); pg.fill('#loginPw', S['admin_pw']); pg.click('.login__go'); pg.wait_for_timeout(2500)
    ck = [c for c in pg.context.cookies() if c['name'].startswith('pw_')]
    res['cookies'] = [{k: c[k] for k in ('name', 'httpOnly', 'secure', 'sameSite', 'path')} for c in ck]
    res['js_cookie'] = pg.evaluate("document.cookie")
    res['js_storage_has_token'] = pg.evaluate("Object.keys(localStorage).concat(Object.keys(sessionStorage)).join(',')")
    tok = [c['value'] for c in ck if c['name'] == 'pw_asid']
    res['me_before'] = call(pg, 'GET', '/api/admin/me')['status']
    res['members_before'] = call(pg, 'GET', '/api/admin/members?size=1')['status']
    pg.evaluate("location.hash='#/member/list'"); pg.wait_for_timeout(1500)
    res['members_in_memory_before'] = pg.evaluate("PW.db.members.length")
    pg.click('#logout'); pg.wait_for_timeout(1800)
    res['login_shown'] = pg.locator('#login').count()
    res['me_after'] = call(pg, 'GET', '/api/admin/me')['status']
    res['members_after'] = call(pg, 'GET', '/api/admin/members?size=1')['status']
    res['state_who_after'] = call(pg, 'GET', '/api/pw/state?scope=admin')['body']['who']['kind']
    res['call_after'] = call(pg, 'POST', '/api/pw/call', {'fn': 'adjustDeposit', 'args': ['x', 1, 'x', 'CHARGE']})['status']
    # 뒤로 가기
    pg.go_back(); pg.wait_for_timeout(1500)
    res['back_url'] = pg.url[-30:]; res['back_login_shown'] = pg.locator('#login').count()
    res['back_view_text'] = pg.inner_text('#view')[:80].replace('\n', ' ')
    res['back_members_in_memory'] = pg.evaluate("(PW.db.members || []).length")
    res['back_masked_data_leak'] = pg.evaluate("document.querySelectorAll('#view table.list tbody tr').length")
    shot(pg, 'T080_after_back.png')
    pg.goto(WEB + '/admin/#/member/list'); pg.wait_for_timeout(2000)
    res['direct_url_login_shown'] = pg.locator('#login').count(); res['direct_url_rows'] = pg.evaluate("document.querySelectorAll('#view table.list tbody tr').length")
    # 옛 쿠키값을 다시 넣어도 서버가 거절
    if tok:
        pg.context.add_cookies([{'name': 'pw_asid', 'value': tok[0], 'domain': 'localhost', 'path': '/'}])
        res['old_token_me'] = call(pg, 'GET', '/api/admin/me')['status']; res['old_token_members'] = call(pg, 'GET', '/api/admin/members?size=1')['status']
        res['old_token_state'] = call(pg, 'GET', '/api/pw/state?scope=admin')['body']['who']['kind']
    # 고객 쿠키
    lid = CTX.get('made', [(None, None)])[0][0]
    c_ck = [c for c in cu.context.cookies() if c['name'].startswith('pw_')]
    res['customer_cookies'] = [{k: c[k] for k in ('name', 'httpOnly', 'secure', 'sameSite')} for c in c_ck]
    ok_cookie = ck and all(c['httpOnly'] for c in ck) and 'pw_' not in res['js_cookie']
    cond = (ok_cookie and res['me_before'] == 200 and res['me_after'] == 401 and res['members_after'] == 401 and res['state_who_after'] == 'guest' and res['login_shown'] == 1
            and res['call_after'] in (401, 403) and res['back_masked_data_leak'] == 0 and res.get('old_token_me') == 401 and res.get('old_token_members') == 401 and res['direct_url_rows'] == 0)
    ok('T080', '관리자 세션: 쿠키 httpOnly · 로그아웃 뒤 뒤로 가기·API 직접 호출 막힘', cond, dict(res, secure_note='로컬은 COOKIE_SECURE=0 이라 Secure 속성은 운영에서만 확인 가능', err=errs(pg, 80)))
TESTS = [('t61', t61), ('t62', t62), ('t63', t63), ('t64', t64), ('t65', t65), ('t66', t66), ('t67', t67), ('t68', t68), ('t69', t69), ('t70', t70), ('t71', t71), ('t72', t72), ('t73', t73), ('t74', t74), ('t75', t75), ('t76', t76), ('t77', t77), ('t78', t78), ('t79', t79), ('t80', t80)]

if __name__ == '__main__':
    only = sys.argv[1:]
    with browser() as b:
        ad = admin(b, login=False); ensure(ad); cu = customer(b); cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(500)
        for name, fn in TESTS:
            if only and name not in only and 'all' not in only: continue
            if name in ('t63', 't64', 't67', 't71', 't72') and 'made' not in CTX:
                CTX['made'] = [(lambda r: (r[0], r[2]))(mk_member(cu, i, 'person')) for i in range(2)]
            try: fn(b, ad, cu)
            except Exception as e:
                import traceback; traceback.print_exc(); ok('T0' + name[1:], '스크립트 예외', False, repr(e)[:300])
        # 뒷정리: 시험용 작업자 계정 사용 중지(삭제 = 사용중지)
        try:
            ensure(ad)
            for a in call(ad, 'GET', '/api/admin/admins')['body'].get('admins', []):
                if a['loginId'] == 'dwk%s' % RUN and a.get('use', True): EXTRA['cleanup_worker'] = call(ad, 'DELETE', '/api/admin/admins/' + a['id'])['status']
        except Exception as e: EXTRA['cleanup_err'] = str(e)[:80]
    print('EXTRA', json.dumps(EXTRA, ensure_ascii=False))
    json.dump(EXTRA, open(os.path.join(SHOT, 'extra.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    done('D')
