"""모둠 A (T001~T020): 고객 가입·로그인·내 정보. 실행: PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/night_A.py"""
import sys, os, time, traceback
sys.path.insert(0, os.path.dirname(__file__))
from night_lib import *

SHOT = os.path.join(OUT, 'A'); os.makedirs(SHOT, exist_ok=True)
PW0 = 'Night#2612x'
EXTRA = []   # 목록 밖 발견
SUS = set()  # 의심 번호
def shot(pg, n):
    try: pg.screenshot(path=os.path.join(SHOT, n + '.png'))
    except Exception: pass
def note(t, s): EXTRA.append(t + ': ' + s); print('발견 |', t, '|', s, flush=True)
def phone():
    t = str(int(time.time() * 1000)); time.sleep(0.01)
    return '010-6' + t[-7:-4] + '-' + t[-4:]
def bizno():
    return '321-54-' + str(int(time.time() * 1000))[-5:]
def errs(pg):
    e = [x for x in pg.errs]; pg.errs.clear(); return e
def kind_click(pg, k): pg.evaluate("(k)=>document.querySelector('input[name=kind][value='+k+']').click()", k); pg.wait_for_timeout(150)
def fill_join(pg, kind, lid, **ov):
    """가입 화면을 채움(제출 안 함). ov 로 칸 값 덮어쓰기(빈 문자열이면 비움)"""
    kind_click(pg, kind)
    v = {'loginId': lid, 'pw': PW0, 'pw2': PW0, 'name': 'PW TEST ' + lid, 'nameEn': 'PW TEST', 'phone': phone(), 'email': lid + '@example.com'}
    if kind == 'biz': v['ceo'] = 'PW TEST CEO'
    v.update(ov)
    for k, x in v.items():
        if pg.locator('#' + k).count() and pg.locator('#' + k).is_visible(): pg.fill('#' + k, x)
    if kind == 'biz' and not ov.get('_nodoc'): pg.evaluate("()=>{var c=document.getElementById('docLater'); if(!c.checked) c.click();}")
def agree(pg, t1=True, t2=True, t3=True):
    for i, on in (('t1', t1), ('t2', t2), ('t3', t3)):
        pg.evaluate("(a)=>{var c=document.getElementById(a[0]); if(c.checked!==a[1]) c.click();}", [i, on])
def submit(pg, wait=1500):
    pg.locator('form#f button[type=submit]').click(); pg.wait_for_timeout(wait)
def open_join(pg): pg.goto(WEB + '/web/join.html'); pg.wait_for_timeout(900)
def login_ui(pg, lid, pw, wait=1300):
    pg.goto(WEB + '/web/login.html'); pg.wait_for_timeout(700)
    pg.fill('#id', lid); pg.fill('#pw', pw); pg.locator('form#f button[type=submit]').click(); pg.wait_for_timeout(wait)
def me(pg): return pg.evaluate("()=>{try{return PW.me()}catch(e){return null}}")
def invalid_ids(pg): return pg.evaluate("()=>[...document.querySelectorAll('[aria-invalid=true]')].map(e=>e.id)")
def err_texts(pg): return pg.evaluate("()=>[...document.querySelectorAll('.err,.qj__err,#top,#msg')].filter(e=>!e.hidden&&e.textContent.trim()).map(e=>e.textContent.trim())")
def T(tid, name, fn, pg=None):
    try: fn()
    except Exception as e:
        ok(tid, name + ' [스크립트 예외]', False, repr(e)[:300]); traceback.print_exc(limit=2)
    if pg is not None:
        e = errs(pg)
        if e: print('   화면오류 |', tid, '|', e[:3], flush=True); RES[-1]['extra'] += ' || 화면오류: ' + ' ; '.join(e)[:200]

with browser() as b:
    cu = customer(b)
    # ---------- T001 개인 가입
    P1 = uid('pwa')
    def t001():
        open_join(cu); fill_join(cu, 'person', P1); agree(cu); shot(cu, 'T001_filled'); submit(cu, 2200)
        m = me(cu); txt = cu.inner_text('main')
        shot(cu, 'T001_done')
        ok('T001', '개인 가입 → 가입됨·사서함 번호 표시', bool(m) and m.get('box') and m['box'] in txt and '회원가입 완료' in txt, 'box=%s kind=%s' % (m and m.get('box'), m and m.get('kind')))
    T('T001', '개인 가입', t001, cu)
    # ---------- T002 사업자 가입
    B1 = uid('pwb')
    def t002():
        cu.context.clear_cookies(); cu.evaluate("()=>{localStorage.clear();sessionStorage.clear()}")
        open_join(cu); fill_join(cu, 'biz', B1); agree(cu); shot(cu, 'T002_filled'); submit(cu, 2200)
        m = me(cu); txt = cu.inner_text('main'); shot(cu, 'T002_done')
        ok('T002', '사업자 가입 → 사서함 번호', bool(m) and m.get('box') and m['box'] in txt and m.get('kind') == 'biz', 'box=%s kind=%s' % (m and m.get('box'), m and m.get('kind')))
    T('T002', '사업자 가입', t002, cu)
    # ---------- T003 필수 칸 하나씩 비움
    def t003():
        bad = []; rows = []
        cases = [('person', 'loginId'), ('person', 'pw'), ('person', 'pw2'), ('person', 'name'), ('person', 'nameEn'), ('person', 'phone'), ('person', 'email'),
                 ('biz', 'ceo'), ('biz', '_doc')]
        cu.context.clear_cookies()
        for kind, fld in cases:
            lid = uid('pwc'); open_join(cu)
            if fld == '_doc': fill_join(cu, kind, lid, _nodoc=1); cu.evaluate("()=>{var c=document.getElementById('docLater'); if(c.checked) c.click();}")
            else:
                fill_join(cu, kind, lid, **{fld: ''})
                if fld in ('name', 'ceo'): cu.fill('#nameEn', 'PW TEST')   # 이름 비우면 영문이름도 자동으로 비므로 영문은 채워 둠
            agree(cu); submit(cu, 700)
            inv = invalid_ids(cu); m = me(cu); et = err_texts(cu)
            want = 'doc' if fld == '_doc' else fld
            good = (not m) and want in inv and bool(et)
            rows.append('%s/%s:%s' % (kind, fld, 'OK' if good else 'NG inv=%s m=%s' % (inv, bool(m))))
            if not good: bad.append(rows[-1])
            if m: cu.context.clear_cookies()
        # 이름 칸 비움은 영문이름 자동 비움 때문에 name 도 시험
        ok('T003', '필수 칸 비우고 제출 → 칸별 안내·가입 안 됨', not bad, '; '.join(rows)[:380])
        if bad: print('   ', bad)
    T('T003', '필수 칸 비움', t003, cu)
    # ---------- T004 아이디 중복확인
    def t004():
        open_join(cu)
        cu.fill('#loginId', P1); cu.click('#dup'); cu.wait_for_timeout(500)
        used = (err_texts(cu), cu.inner_text('#idhint'))
        cu.fill('#loginId', uid('pwd')); cu.click('#dup'); cu.wait_for_timeout(500)
        free = (err_texts(cu), cu.inner_text('#idhint'))
        cu.fill('#loginId', ''); cu.click('#dup'); cu.wait_for_timeout(300); empty = err_texts(cu)
        cu.fill('#loginId', 'ab'); cu.click('#dup'); cu.wait_for_timeout(300); short = err_texts(cu)
        cu.fill('#loginId', 'ABC가나'); cu.click('#dup'); cu.wait_for_timeout(300); odd = err_texts(cu)
        c = any('이미' in t for t in used[0]) and '사용할 수 있' in free[1] and not free[0] and empty and short
        ok('T004', '중복확인: 쓴/안 쓴/빈/짧은 아이디', c, 'used=%s free=%s empty=%s short=%s odd=%s' % (used, free[1], empty, short, odd))
        shot(cu, 'T004')
    T('T004', '중복확인', t004, cu)
    # ---------- T005 비밀번호 규칙
    def t005():
        res = {}
        for tag, p1, p2 in (('short', 'ab1', 'ab1'), ('diff', PW0, PW0 + 'x'), ('long', 'a1' * 15, 'a1' * 15), ('digitsonly', '123456', '123456'), ('space', 'ab 12345', 'ab 12345')):
            open_join(cu); fill_join(cu, 'person', uid('pwe'), pw=p1, pw2=p2); agree(cu); submit(cu, 600)
            res[tag] = (bool(me(cu)), [t for t in err_texts(cu)][:2], invalid_ids(cu))
            if me(cu): cu.context.clear_cookies()
        c = (not res['short'][0] and 'pw' in res['short'][2] and not res['diff'][0] and 'pw2' in res['diff'][2] and not res['long'][0])
        ok('T005', '비밀번호 규칙(짧음·두 칸 다름·너무 김) 안내', c, str({k: (v[0], v[1][:1]) for k, v in res.items()}))
        if res['digitsonly'][0] or res['space'][0]: note('T005', '숫자만/공백 포함 비밀번호가 가입됨(정책에 따라 의도일 수 있음): ' + str({k: v[0] for k, v in res.items()}))
    T('T005', '비밀번호 규칙', t005, cu)
    # ---------- T006 약관 동의 없이
    def t006():
        open_join(cu); fill_join(cu, 'person', uid('pwf')); agree(cu, False, False, False); submit(cu, 600)
        m1 = me(cu); e1 = err_texts(cu)
        agree(cu, True, True, False); submit(cu, 600); m2 = me(cu); e2 = err_texts(cu)
        # 약관 보기
        cu.locator('[data-more="0"]').click(); cu.wait_for_timeout(300); t_terms = cu.evaluate("()=>document.querySelectorAll('.terms')[0].innerText.trim()"); h0 = cu.evaluate("()=>document.querySelectorAll('.terms')[0].hidden")
        cu.locator('[data-more="1"]').click(); cu.wait_for_timeout(300); t_priv = cu.evaluate("()=>document.querySelectorAll('.terms')[1].innerText.trim()")
        shot(cu, 'T006_terms')
        has_pages = {}
        for pth in ('terms.html', 'privacy.html'):
            r = cu.request.get(WEB + '/web/' + pth); has_pages[pth] = r.status
        c = (not m1) and e1 and (not m2) and e2 and not h0 and len(t_terms) > 20 and len(t_priv) > 20
        ok('T006', '동의 없이 제출 막힘 + 약관 보기 열림', c, 'm1=%s e1=%s | m2(수신동의만 빠짐)=%s | 약관글자수=%d/%d | terms.html=%s' % (bool(m1), e1[:1], bool(m2), len(t_terms), len(t_priv), has_pages))
        if '(시안용 요약문)' in t_terms + t_priv: note('T006', '가입 화면 약관 본문이 "(시안용 요약문)" 그대로 보임(관리자 페이지관리 약관 글이 없으면 대체문). 오픈 전 실제 약관 필요 — 약관 내용: ' + t_terms[:60])
        if 'terms' in has_pages and not any(v == 200 for v in has_pages.values()): note('T006', '독립 terms/privacy 화면 없음(가입 화면 안 「보기」로만 열람). 푸터의 이용약관 링크 확인 별도')
    T('T006', '약관 동의', t006, cu)
    # ---------- T007 중복 가입
    def t007():
        cu.context.clear_cookies()
        lid = uid('pwg'); ph = phone(); em = lid + '@example.com'; bn = bizno()
        r1 = cu.evaluate("(f)=>PW.api.register(f).then(m=>m||{why:PW.api.register.why})", {'loginId': lid, 'pw': PW0, 'pw2': PW0, 'name': 'PW TEST ' + lid, 'nameEn': 'PW TEST', 'phone': ph, 'email': em, 'kind': 'biz', 'bizNo': bn, 'ceo': 'PW TEST', 'manager': 'PW TEST', 'agreeTerms': True, 'agreePrivacy': True})
        cu.context.clear_cookies()
        out = {}
        for tag, ov in (('phone', {'phone': ph}), ('email', {'email': em}), ('id', {'loginId': lid}), ('bizNo', {'bizNo': bn})):
            open_join(cu); nl = uid('pwh')
            fill_join(cu, 'biz', nl, **{k: v for k, v in ov.items() if k in ('phone', 'email', 'loginId')}); agree(cu); submit(cu, 1500)
            m = me(cu); out[tag] = ('가입됨' if m else '막힘', err_texts(cu)[:1], invalid_ids(cu))
            if m: cu.context.clear_cookies()
        # 사업자번호는 가입 화면에 칸이 없음 → API 로
        cu.context.clear_cookies(); open_join(cu)
        r2 = cu.evaluate("(f)=>PW.api.register(f).then(m=>m||{why:PW.api.register.why})", {'loginId': uid('pwi'), 'pw': PW0, 'pw2': PW0, 'name': 'PW TEST2', 'nameEn': 'PW TEST', 'phone': phone(), 'email': uid('pwi') + '@example.com', 'kind': 'biz', 'bizNo': bn, 'ceo': 'PW TEST', 'manager': 'PW TEST', 'agreeTerms': True, 'agreePrivacy': True})
        biz_dup = 'blocked' if (r2 and r2.get('why')) else 'joined'
        c = out['phone'][0] == '막힘' and out['email'][0] == '막힘' and out['id'][0] == '막힘'
        ok('T007', '같은 휴대폰·이메일·아이디 재가입 막힘+안내', c, 'phone=%s email=%s id=%s | 같은 사업자번호(API)=%s %s' % (out['phone'][:2], out['email'][:2], out['id'][:2], biz_dup, (r2 or {}).get('why', '')))
        if biz_dup == 'joined': note('T007', '같은 사업자등록번호로 두 번 가입됨(가입 화면에는 사업자번호 칸이 없어 화면에서는 발생 안 함; 회원정보 수정에서 같은 번호 입력은 별도 확인 필요)')
    T('T007', '중복 가입', t007, cu)

    # ---------- 로그인용 계정 하나
    LID = uid('pwl'); lid2, pw2_, mm = join(cu, 'person', LID, PW0)
    print('로그인용 계정', LID, bool(mm and not mm.get('why')), flush=True)
    cu.context.clear_cookies(); cu.evaluate("()=>{localStorage.clear()}")
    # ---------- T008 로그인 성공
    def t008():
        login_ui(cu, LID, PW0, 1800)
        url = cu.url; m = me(cu); hdr = cu.inner_text('.util') if cu.locator('.util').count() else ''
        shot(cu, 'T008')
        ok('T008', '로그인 성공 → 마이페이지, 머리 줄에 이름·사서함', 'mypage' in url and m and m['name'] in hdr and m['box'] in hdr, 'url=%s hdr=%s' % (url[-40:], hdr[:90].replace('\n', ' ')))
    T('T008', '로그인', t008, cu)
    # ---------- T010 로그아웃 (T009 전에 해야 로그인 상태 필요)
    def t010():
        cu.evaluate("()=>{var a=document.querySelector('[data-logout]'); a.click();}"); cu.wait_for_timeout(1200)
        m = me(cu); url = cu.url
        cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(800); hdr = cu.inner_text('.util')
        cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(1000)
        ok('T010', '로그아웃 → 머리 줄 바뀜, mypage 직접 주소는 로그인으로', (not m) and '로그인' in hdr and '로그아웃' not in hdr and 'login.html' in cu.url, 'after=%s hdr=%s url2=%s' % (url[-25:], hdr[:70].replace('\n', ' '), cu.url[-45:]))
    T('T010', '로그아웃', t010, cu)
    # ---------- T009 틀린 비밀번호
    def t009():
        LID9 = uid('pwm'); join(cu, 'person', LID9, PW0); cu.context.clear_cookies()
        login_ui(cu, LID9, 'Wrong#pass1', 1000); first = err_texts(cu); m1 = me(cu)
        msgs = [first]
        for i in range(4):
            cu.fill('#pw', 'Wrong#pass%d' % (i + 2)); cu.locator('form#f button[type=submit]').click(); cu.wait_for_timeout(800); msgs.append(err_texts(cu))
        # 6번째(잠금 후): 맞는 비밀번호도 막히는지
        cu.fill('#pw', PW0); cu.locator('form#f button[type=submit]').click(); cu.wait_for_timeout(1000); after = err_texts(cu); m2 = me(cu)
        shot(cu, 'T009')
        lock_seen = any('분' in t or '잠' in t or '막' in t for ms in msgs for t in ms) or any('분' in t or '막' in t for t in after)
        ok('T009', '틀린 비밀번호 안내 + 5회 잠금 문구·풀림 조건', (not m1) and first and lock_seen and not m2, '1회=%s 5회=%s 잠금뒤 맞는 비번=%s 로그인=%s' % (first[:1], msgs[-1][:1], after[:1], bool(m2)))
        cu.context.clear_cookies()
    T('T009', '틀린 비밀번호', t009, cu)
    # ---------- T011 회원 전용 화면 직접 접근
    def t011():
        cu.context.clear_cookies(); cu.evaluate("()=>{localStorage.clear()}")
        rows = []; bad = []
        for pth in ('apply.html', 'mypage.html', 'member.html', 'pay.html', 'deposit.html', 'address.html', 'inbox.html', 'addrbook.html'):
            cu.goto(WEB + '/web/' + pth); cu.wait_for_timeout(900); u = cu.url
            to_login = 'login.html' in u; rows.append('%s→%s' % (pth, 'login' if to_login else u.split('/')[-1]))
            if not to_login: bad.append(pth)
        # 로그인 뒤 원래 화면
        LU = uid('pwu'); open_join(cu); fill_join(cu, 'person', LU); agree(cu); submit(cu, 2000); cu.context.clear_cookies(); cu.evaluate("()=>{sessionStorage.clear()}")
        cu.goto(WEB + '/web/apply.html'); cu.wait_for_timeout(800); nxt_url = cu.url
        cu.fill('#id', LU); cu.fill('#pw', PW0); cu.locator('form#f button[type=submit]').click(); cu.wait_for_timeout(3000)
        back = cu.url
        ok('T011', '비로그인 회원 전용 화면 → 로그인, 로그인 뒤 원래 화면 복귀', not bad and 'next=apply.html' in nxt_url and 'apply.html' in back and 'login' not in back, '%s | 복귀=%s | 로그인 안 보내진 곳=%s' % (' '.join(rows)[:200], back[-30:], bad))
        for pth in bad: note('T011', pth + ' 는 비로그인으로 열림(로그인으로 안 보냄) — 의도된 공개 화면인지 확인')
    T('T011', '회원 전용 접근', t011, cu)
    # ---------- T012 내 정보 수정
    def t012():
        cu.goto(WEB + '/web/member.html'); cu.wait_for_timeout(1200)
        ph0 = cu.input_value('#phone'); masked0 = '*' in ph0
        old_phone_srv = cu.evaluate("()=>PW.me().phone")
        newname = 'PW TEST 수정' + LID[-3:]; newph = phone(); newzip = '04524'; newaddr = '서울 중구 시험로 12 PW TEST'
        cu.fill('#name', newname); cu.fill('#zip', newzip); cu.fill('#addr', newaddr); cu.fill('#nameEn', 'PW EDIT'); cu.fill('#phone', newph)
        cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(1500)
        toast = cu.evaluate("()=>(document.querySelector('.toast')||{}).textContent||''")
        cu.reload(); cu.wait_for_timeout(1500)
        got = {k: cu.input_value('#' + k) for k in ('name', 'zip', 'addr', 'nameEn', 'phone')}
        srv = cu.evaluate("()=>fetch(PW.API_BASE+'/api/me/private',{credentials:'include'}).then(r=>r.json())")
        sm = (srv or {}).get('member', {})
        saved = got['name'] == newname and got['zip'] == newzip and got['addr'].strip().startswith('서울 중구') and sm.get('phone', '').replace('-', '') == newph.replace('-', '')
        shot(cu, 'T012a')
        # 가린 값 그대로 재저장
        ph_shown = got['phone']; addr_shown = got['addr']
        cu.fill('#name', newname + '2'); cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(1500)
        cu.reload(); cu.wait_for_timeout(1500)
        srv2 = cu.evaluate("()=>fetch(PW.API_BASE+'/api/me/private',{credentials:'include'}).then(r=>r.json())"); sm2 = (srv2 or {}).get('member', {})
        intact = sm2.get('phone', '').replace('-', '') == newph.replace('-', '') and sm2.get('addr', '').startswith('서울 중구')
        ok('T012', '내 정보 수정 저장·새로고침 뒤 유지·가린 값 재저장해도 안 망가짐', saved and intact, 'toast=%s 폼=%s 서버phone=%s 재저장뒤 phone=%s addr=%s 화면 phone 가림=%s' % (toast[:30], got, sm.get('phone'), sm2.get('phone'), (sm2.get('addr') or '')[:15], '*' in ph_shown))
    T('T012', '내 정보 수정', t012, cu)
    # ---------- T013 비밀번호 바꾸기
    def t013():
        NEWPW = 'Newpw#9876'
        # 12/16: 앞 시험(T011)이 다른 계정으로 로그인해 둔 상태라, 이 시험의 계정(LID)으로 다시 로그인한 뒤 바꿈
        cu.context.clear_cookies(); cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(400); cu.evaluate('() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} }')
        login_ui(cu, LID, PW0, 1800)
        cu.goto(WEB + '/web/member.html'); cu.wait_for_timeout(1000)
        cu.click('#pwBtn'); cu.wait_for_timeout(300)
        cu.fill('#pwOld', 'Wrong#old1'); cu.fill('#pwNew', NEWPW); cu.fill('#pwNew2', NEWPW); cu.click('#pwGo'); cu.wait_for_timeout(800)
        e_wrong = cu.evaluate("()=>[...document.querySelectorAll('.modal .err')].map(e=>e.textContent)")
        cu.fill('#pwOld', PW0); cu.click('#pwGo'); cu.wait_for_timeout(1500)
        toast = cu.evaluate("()=>(document.querySelector('.toast')||{}).textContent||''")
        cu.context.clear_cookies()
        cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(600)
        old_st = cu.evaluate("(a) => fetch(PW.API_BASE + '/api/auth/login', {method: 'POST', credentials: 'include', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({loginId: a[0], pw: a[1]})}).then(r => r.status)", [LID, PW0])   # 화면에 남은 로그인 표시가 아니라 서버 답으로 판정
        old_ok = old_st == 200; e_old = ['서버 답 %s' % old_st]
        cu.evaluate('() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} }')
        login_ui(cu, LID, NEWPW, 1800); new_ok = bool(me(cu))
        ok('T013', '비밀번호 변경 → 옛 비번 실패·새 비번 성공', (not old_ok) and new_ok and bool(e_wrong), '틀린 현재비번=%s toast=%s 옛비번로그인=%s %s 새비번로그인=%s' % (e_wrong[:1], toast[:30], old_ok, e_old[:1], new_ok))
        globals()['PWNOW'] = NEWPW
    T('T013', '비번 변경', t013, cu)
    # ---------- T014 아이디/비번 찾기
    def t014():
        cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(500)
        href = cu.get_attribute('a[href="find.html"]', 'href')
        cu.click('a[href="find.html"]'); cu.wait_for_timeout(900)
        m = cu.evaluate("(a)=>fetch(PW.API_BASE+'/api/me/private',{credentials:'include'}).then(r=>r.json())", 1)
        cu.fill('#a', 'PW TEST 수정' + LID[-3:] + '2'); cu.fill('#p', 'x'); cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(700)
        s1 = cu.inner_text('#res')
        cu.fill('#a', 'PW 없는사람'); cu.fill('#p', '010-0000-0000'); cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(900)
        s2 = cu.inner_text('#res')
        cu.click('#tabs button[data-t=pw]'); cu.wait_for_timeout(300)
        cu.fill('#a', LID); cu.fill('#p', '010-0000-0000'); cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(900)
        s3 = cu.inner_text('#res'); shot(cu, 'T014')
        ok('T014', '찾기 화면 열림·빈/없는 회원 안내(문자 발송 안 함)', 'find.html' in cu.url and ('일치하는 회원이 없습니다' in s2) and bool(s3), 'url=%s 빈전화=%s | 없는회원=%s | 비번찾기(틀린 전화)=%s' % (cu.url[-20:], cu.evaluate("()=>[...document.querySelectorAll('.err')].map(e=>e.textContent)")[:1], s2[:40], s3[:60]))
    T('T014', '찾기', t014, cu)
    # ---------- T015 사서함 주소
    def t015():
        cu.context.grant_permissions(['clipboard-read', 'clipboard-write'], origin=WEB)
        cu.goto(WEB + '/web/address.html'); cu.wait_for_timeout(1200)
        box = me(cu)['box']; txt = cu.inner_text('main'); shot(cu, 'T015')
        nbtn = cu.locator('[data-copy]').count()
        copied = ''
        if nbtn:
            cu.locator('[data-copy]').first.click(); cu.wait_for_timeout(500)
            try: copied = cu.evaluate("()=>navigator.clipboard.readText()")
            except Exception as e: copied = 'ERR ' + str(e)[:40]
        cu.click('#copyAll'); cu.wait_for_timeout(500)
        try: allc = cu.evaluate("()=>navigator.clipboard.readText()")
        except Exception as e: allc = 'ERR ' + str(e)[:40]
        ok('T015', '내 사서함 주소 표시·복사 단추', box in txt and nbtn > 0 and copied.strip() != '' and box in allc, 'box=%s 표시=%s 복사단추=%d 첫복사=%r 전체복사 사서함포함=%s' % (box, box in txt, nbtn, copied[:30], box in allc))
        if box not in allc: note('T015', '전체 복사 글에 사서함 번호가 없음: ' + allc[:80])
    T('T015', '사서함 주소', t015, cu)
    # ---------- T017 새 탭/새 context
    def t017():
        p2 = cu.context.new_page(); p2.goto(WEB + '/web/mypage.html'); p2.wait_for_timeout(1200)
        same = 'mypage' in p2.url and bool(p2.evaluate("()=>{try{return !!PW.me()}catch(e){return false}}"))
        p2.close()
        c2 = customer(b); c2.goto(WEB + '/web/mypage.html'); c2.wait_for_timeout(1000)
        fresh_out = 'login.html' in c2.url and not me(c2)
        c2.context.close()
        ok('T017', '새 탭 로그인 유지 · 새 context 로그아웃', same and fresh_out, '새탭 유지=%s 새 브라우저 로그아웃=%s url=%s' % (same, fresh_out, c2.url[-30:]))
    T('T017', '탭/세션', t017, cu)
    # ---------- T018 특수문자
    def t018():
        XSS = '<script>alert(1)</script>'; ex = ["'\"", '😀🎉', 'A' * 500]
        cu.context.clear_cookies(); cu.evaluate("()=>{localStorage.clear()}")
        dialogs = []; cu.on('dialog', lambda d: dialogs.append(d.message))
        lid = uid('pwx'); open_join(cu)
        fill_join(cu, 'person', lid, name=XSS + "'\"😀", nameEn='PW X', email=lid + '@example.com'); agree(cu); submit(cu, 2200)
        m = me(cu); body = cu.inner_text('body'); html_has_script = cu.evaluate("()=>!!document.querySelector('main script, .util script, .wc script')")
        nm = (m or {}).get('name', '')
        # 헤더·웰컴에 글자 그대로 보이는지
        shows = XSS in body
        # 수정 화면: 긴 글
        cu.goto(WEB + '/web/member.html'); cu.wait_for_timeout(1000)
        long = 'A' * 500
        cu.fill('#addr', XSS + "'\"😀" + long); cu.fill('#name', "'\"😀 " + XSS)
        cu.locator('#f button[type=submit]').click(); cu.wait_for_timeout(1500)
        toast = cu.evaluate("()=>(document.querySelector('.toast')||{}).textContent||''")
        cu.reload(); cu.wait_for_timeout(1300)
        nm2 = cu.input_value('#name'); ad2 = cu.input_value('#addr'); sw = cu.evaluate("()=>document.documentElement.scrollWidth<=window.innerWidth+1")
        hdr = cu.inner_text('.util')
        shot(cu, 'T018')
        ran = any('1' == d for d in dialogs)
        # 관리자 화면에서 쓰는 곳은 이 모둠 범위 밖
        ok('T018', '특수문자·이모지·500자 → 깨지지 않음·스크립트 미실행', (not ran) and (not html_has_script) and sw, '스크립트 실행(alert)=%s 가입=%s 이름저장=%r 주소길이=%d toast=%s 가로넘침없음=%s 머리줄=%s' % (ran, bool(m), nm2[:30], len(ad2), toast[:40], sw, hdr[:60].replace('\n', ' ')))
        if len(ad2) >= 500 and 'A' * 500 in ad2: note('T018', '주소 칸에 500자가 그대로 저장됨(길이 제한 없음 또는 큼)')
        elif ad2 and len(ad2) < 500: note('T018', '주소 길이 제한 적용됨: %d자' % len(ad2))
    T('T018', '특수문자', t018, cu)
    # ---------- T019 가입 두 번 누름
    def t019():
        cu.context.clear_cookies(); cu.evaluate("()=>{localStorage.clear()}")
        lid = uid('pwy'); open_join(cu); fill_join(cu, 'person', lid); agree(cu)
        n_before = None
        cu.evaluate("()=>{var f=document.getElementById('f'); window.__sub=0; f.addEventListener('submit',()=>window.__sub++,true);}")
        btn = cu.locator('form#f button[type=submit]'); btn.dblclick(); cu.wait_for_timeout(2500)
        subs = cu.evaluate("()=>window.__sub")
        mine = me(cu); cnt = 1 if mine and mine.get('loginId') == lid else 0; r = ''
        # 두 번째 제출이 서버에서 어떻게 처리되는지: 직접 동시 호출
        res = cu.evaluate("""(f)=>Promise.all([PW.api.register(f), PW.api.register(f)]).then(a=>a.map(m=>m?'ok':'no'))""", {'loginId': uid('pwz'), 'pw': PW0, 'pw2': PW0, 'name': 'PW TEST Z', 'nameEn': 'PW TEST', 'phone': phone(), 'email': uid('pwz') + '@example.com', 'kind': 'person', 'agreeTerms': True, 'agreePrivacy': True})
        ok('T019', '가입 단추 더블클릭 → 회원 1명만', cnt == 1 and res.count('ok') == 1, '제출 이벤트 %s번 / 로그인된 회원=%s (시험 관리자에 회원관리 권한이 없어 관리자 목록 대조 불가) / %s / 같은 값 동시 가입 API=%s' % (subs, cnt, '', res))
    T('T019', '더블클릭 가입', t019, cu)
    # ---------- T016 탈퇴 (로그인 상태 필요)
    def t016():
        LV = uid('pwv'); join(cu, 'person', LV, PW0); cu.context.clear_cookies(); login_ui(cu, LV, PW0, 1500)
        cu.goto(WEB + '/web/member.html'); cu.wait_for_timeout(1000)
        has = cu.locator('#leave').count()
        if not has: ok('T016', '회원 탈퇴', False, '탈퇴 단추 없음'); return
        cu.click('#leave'); cu.wait_for_timeout(300); cu.fill('#lvWhy', 'PW TEST 시험'); cu.click('#lvGo'); cu.wait_for_timeout(2500)
        url = cu.url
        cu.context.clear_cookies(); login_ui(cu, LV, PW0, 1200)
        m = me(cu); et = err_texts(cu); shot(cu, 'T016')
        ok('T016', '탈퇴 → 다시 로그인 안 됨', (not m) and bool(et), '탈퇴후 이동=%s 로그인=%s 안내=%s' % (url[-20:], bool(m), et[:1]))
    T('T016', '탈퇴', t016, cu)
    # ---------- T020 모바일
    def t020():
        mb = customer(b, 390, 844); rows = []; bad = []
        for pth, nm in (('join.html', 'join'), ('login.html', 'login')):
            mb.goto(WEB + '/web/' + pth); mb.wait_for_timeout(1000)
            sw = mb.evaluate("()=>[document.documentElement.scrollWidth, window.innerWidth]"); rows.append('%s %s' % (nm, sw))
            if sw[0] > sw[1] + 1: bad.append(nm)
            shot(mb, 'T020_' + nm)
        # 눌림: 로그인 단추
        mb.fill('#id', LID); mb.fill('#pw', globals().get('PWNOW', PW0)); mb.locator('form#f button[type=submit]').click(); mb.wait_for_timeout(1800)
        logged = bool(me(mb)); rows.append('로그인눌림=%s url=%s' % (logged, mb.url[-20:]))
        for pth, nm in (('mypage.html', 'mypage'), ('member.html', 'member')):
            mb.goto(WEB + '/web/' + pth); mb.wait_for_timeout(1300)
            sw = mb.evaluate("()=>[document.documentElement.scrollWidth, window.innerWidth]"); rows.append('%s %s' % (nm, sw))
            if sw[0] > sw[1] + 1: bad.append(nm)
            shot(mb, 'T020_' + nm)
        # 가입 단추 눌림(빈 칸 제출 → 안내)
        mb.context.clear_cookies(); mb.goto(WEB + '/web/join.html'); mb.wait_for_timeout(700); mb.locator('form#f button[type=submit]').click(); mb.wait_for_timeout(500)
        jp = bool(invalid_ids(mb)); rows.append('가입단추 눌림(안내 뜸)=%s' % jp)
        # 단추가 화면 밖으로 안 나가는지
        ok('T020', '모바일 390 폭 가로 넘침 없음·단추 눌림', not bad and logged and jp, '; '.join(rows)[:380] + (' | 넘침=%s' % bad if bad else ''))
        e = errs(mb)
        if e: RES[-1]['extra'] += ' || 화면오류: ' + ' ; '.join(e)[:150]
        mb.context.close()
    T('T020', '모바일', t020)
    ex = errs(cu)
    if ex: print('남은 화면 오류:', ex[:5])
    print('차단된 바깥 주소(참고):', sorted(set(u.split('/')[2] for u in cu.blocked))[:6])

done('A')
print('\n목록 밖 발견:'); [print(' -', x) for x in EXTRA]
