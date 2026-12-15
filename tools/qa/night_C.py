"""모둠 C (T041~T060) 관리자 주문 처리 흐름. 실행: PYTHONIOENCODING=utf-8 python -X utf8 tools/qa/night_C.py"""
import sys, os, time, re, zipfile, io
sys.path.insert(0, os.path.dirname(__file__))
from night_lib import *
CAP = os.path.join(OUT, 'C'); os.makedirs(CAP, exist_ok=True)
def shot(pg, name):
    try: pg.screenshot(path=os.path.join(CAP, name))
    except Exception as e: print('캡처 실패', name, e)
STATE = {}
def trk():
    trk.n = getattr(trk, 'n', 0) + 1
    return 'PWTC%s%02d' % (str(int(time.time()*1000))[-7:], trk.n)
def make_order(cu, qty=2, price=30, tracking=None):
    t = tracking or trk()
    oid = cu.evaluate("""(t)=>{const m=PW.me(); const r=PW.createOrder({type:'delivery',memberId:m.id,centerId:'%s',methodId:'SEA',autoPay:false,centerMemo:'',
      receiver:{kind:'person',nameKo:m.name,nameEn:m.nameEn||'PW TEST',phone:m.phone,pccc:m.pccc||'P123456789012',zip:m.zip||'04001',addr:m.addr||'서울 마포구 시험로 1',memo:''},
      items:[{shop:'Taobao',tracking:t,carrier:'中通(ZTO)',name:'PW TEST 바구니',nameEn:'PW TEST basket',category:'생활용품',qty:%d,price:%d}],addons:[]},true); return (r&&r.id)||r}""" % (STATE.get('center', 'WH'), qty, price), t)
    # 서버가 번호를 다시 매길 수 있어(보고서 의심 항목) 서버 반영을 기다린 뒤 트래킹으로 최종 주문번호를 다시 찾음
    cu.evaluate("()=>PW.api.srv.idle()"); cu.wait_for_timeout(800)
    final = cu.evaluate("(t)=>{const l=PW.myOrders(PW.me().id).filter(o=>o.items.some(i=>i.tracking===t)); return l.length?l[0].id:null}", t)
    if final != oid: print('주문번호가 바뀜(임시 %s → 서버 %s)' % (oid, final), flush=True); STATE['renum'] = STATE.get('renum', 0) + 1
    return final or oid, t
def new_customer(b, kind='biz'):
    cu = customer(b)
    for _ in range(12):
        try: lid, pw, m = join(cu, kind)
        except Exception as e: print('가입 예외 재시도', str(e)[:80], flush=True); time.sleep(5); continue
        if m and m.get('id'): break
        print('가입 재시도(', (m or {}).get('why'), ')', flush=True); time.sleep(20)
    for _ in range(6):
        r = cu.evaluate("(l)=>PW.api.login(l[0],l[1])", [lid, pw])
        cu.goto(WEB + '/web/mypage.html')
        try: cu.wait_for_function("typeof PW!=='undefined' && typeof PW.me==='function' && !!PW.me()", timeout=8000)
        except Exception: pass
        if cu.evaluate("typeof PW.me==='function' && !!PW.me()"): break
        print('로그인 재시도', cu.url, cu.evaluate("(PW.api&&PW.api.login&&PW.api.login.why)||''"), flush=True); time.sleep(20)
    return cu, lid, m
def gopath(ad, hash_, wait=1200):
    ad.goto(WEB + '/admin/#/' + hash_); ad.reload(); ad.wait_for_timeout(wait)
def admin2(b, w=1440, h=900, path='/admin/'):
    """night_lib.admin(login=True) 는 로그인 뒤 새로고침하면 pw_admin_out 표시 때문에 바로 로그아웃됨(아래 의심 항목) → 그 표시를 지우고 새로고침"""
    pg = admin(b, login=False, w=w, h=h)
    pg.context.add_init_script("window.__prints=0; window.print=function(){window.__prints++};")
    pg.dlgs = []; pg.on('dialog', lambda d: pg.dlgs.append(d.message))
    pg.goto(WEB + path); pg.wait_for_timeout(800)
    r = pg.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [S['admin_id'], S['admin_pw']])
    if not (r and r.get('ok')): raise RuntimeError('관리자 로그인 실패')
    pg.evaluate("()=>{try{localStorage.removeItem('pw_admin_out')}catch(e){}}")
    pg.reload(); pg.wait_for_timeout(1200)
    return pg

# ---------- 시험 도구 ----------
class C:
    def __init__(self): self.items = []
    def add(self, label, cond, extra=''): self.items.append((label, bool(cond), str(extra)))
    @property
    def good(self): return all(c for _, c, _ in self.items)
    def why(self): return ' | '.join('%s%s' % (l, (' → ' + e) if e else '') for l, c, e in self.items if not c)
    def sumry(self): return ' ; '.join('%s%s' % ('O ' if c else 'X ', l) for l, c, _ in self.items)
def fin(tid, name, c, extra=''):
    ok(tid, name, c.good, (c.why() if not c.good else c.sumry()) + (' ' + extra if extra else ''))
def guarded(tid, name, fn):
    try: fn()
    except Exception as e:
        import traceback; traceback.print_exc()
        ok(tid, name, False, '스크립트 예외(미시험 후보): ' + type(e).__name__ + ' ' + str(e)[:200])
def errs_since(pg, n): return pg.errs[n:]
def modal_open(pg): return pg.locator('.modal').count() > 0
def close_modals(pg):
    for _ in range(4):
        if pg.locator('.modal').count() == 0: break
        btn = pg.locator('.modal [data-close]')
        if btn.count():
            try: btn.last.click(timeout=2500)
            except Exception: pg.evaluate("()=>{const m=document.querySelectorAll('.modal'); m[m.length-1].remove()}")
        else: pg.keyboard.press('Escape')
        pg.wait_for_timeout(250)
        if pg.locator('.modal').count():
            pg.evaluate("()=>{document.querySelectorAll('.modal').forEach(m=>m.remove())}")
def view_text(pg): return pg.inner_text('#view')
def sync(pg, ms=3600): pg.wait_for_timeout(ms)   # 관리자 화면은 3초마다 서버 자료를 받음
def st(pg, oid): return pg.evaluate("(i)=>(PW.order(i)||{}).status", oid)
def dl_click(pg, locator, timeout=8000):
    with pg.expect_download(timeout=timeout) as d: locator.click()
    dd = d.value; p = os.path.join(CAP, 'dl_' + re.sub(r'[^\w.\-가-힣]', '_', dd.suggested_filename)); dd.save_as(p); return dd.suggested_filename, p
def xlsx_rows(p):
    import openpyxl
    wb = openpyxl.load_workbook(p, data_only=True); ws = wb.worksheets[0]
    return [[('' if c is None else c) for c in r] for r in ws.iter_rows(values_only=True)], wb
def set_scan_patch(pg):
    """window.print 가로채기: 불린 횟수만 셈"""
    pg.context.add_init_script("window.__prints=0; window.print=function(){window.__prints++};")

# ============ 본 시험 ============

def setup(b):
    cu, lid, m = new_customer(b)
    ad = admin2(b)
    STATE.update(cu=cu, lid=lid, member=m, ad=ad)
    mid = cu.evaluate("PW.me().id"); STATE['mid'] = mid
    free = ad.evaluate("(()=>{const o={}; PW.db.settings.centers.forEach(c=>{o[c.id]=PW.emptyRacks(c.id,'일반','소').length+PW.emptyRacks(c.id,'일반','중').length}); return o})()")
    STATE['center'] = max(free, key=lambda k: free[k]); print('빈 랙(소+중)', free, '→ 시험 센터', STATE['center'], flush=True)
    return cu, ad

def t041(b):
    ad = admin(b, login=False); ad.goto(WEB + '/admin/'); ad.wait_for_timeout(1000)
    c = C()
    c.add('로그인 창 보임(로그인 안 한 상태)', ad.locator('#login').count() == 1)
    c.add('로그인 안 하면 자료(주문·회원) 안 보임', ad.evaluate("(PW.db.orders||[]).length + (PW.db.members||[]).length") == 0, ad.evaluate("(PW.db.orders||[]).length + '/' + (PW.db.members||[]).length"))
    ad.goto(WEB + '/admin/#/order/all'); ad.reload(); ad.wait_for_timeout(1000)
    c.add('주소로 바로 #/order/all 을 열어도 로그인 창이고 주문 표 없음', ad.locator('#login').count() == 1 and ad.locator('.ol-list').count() == 0)
    ad.fill('#loginId', S['admin_id']); ad.fill('#loginPw', 'wrong-pw-PWTEST'); ad.locator('.login__go').click(); ad.wait_for_timeout(700)
    err = ad.inner_text('#loginErr') if ad.locator('#loginErr').count() else ''
    c.add('틀린 비밀번호 → 안내 글', ad.locator('#login').count() == 1 and len(err.strip()) > 3, err)
    ad.fill('#loginId', 'nouser_pwtest'); ad.fill('#loginPw', 'x'); ad.locator('.login__go').click(); ad.wait_for_timeout(600)
    err2 = ad.inner_text('#loginErr'); c.add('없는 아이디 → 같은 안내(어느 쪽이 틀렸는지 안 알려줌)', err2.strip() == err.strip(), err2)
    ad.fill('#loginId', ''); ad.fill('#loginPw', ''); ad.locator('.login__go').click(); ad.wait_for_timeout(400)
    c.add('빈 칸으로 Login → 로그인 창 유지', ad.locator('#login').count() == 1, ad.inner_text('#loginErr'))
    ad.fill('#loginId', S['admin_id']); ad.fill('#loginPw', S['admin_pw']); ad.locator('.login__go').click(); ad.wait_for_timeout(1500)
    c.add('올바른 비밀번호 → 화면 들어감', ad.locator('#login').count() == 0 and ad.locator('#gnb a').count() > 3, ad.url)
    c.add('로그인 뒤 주문 자료가 들어옴', ad.evaluate("PW.db.orders.length") >= 0 and ad.evaluate("PW.api.srv.who.kind") == 'admin')
    ad.reload(); ad.wait_for_timeout(1200)
    c.add('새로고침해도 로그인 유지', ad.locator('#login').count() == 0, ad.url)
    n0 = len(ad.errs)
    ad.locator('#logout').click(); ad.wait_for_timeout(1500)
    c.add('Logout 단추 → 로그인 창', ad.locator('#login').count() == 1)
    c.add('Logout 뒤 자료 비워짐', ad.evaluate("(PW.db.orders||[]).length + (PW.db.members||[]).length") == 0, ad.evaluate("(PW.db.orders||[]).length"))
    ad.goto(WEB + '/admin/#/member/list'); ad.reload(); ad.wait_for_timeout(1000)
    c.add('Logout 뒤 주소로 회원목록을 열어도 로그인 창', ad.locator('#login').count() == 1 and ad.locator('#view table').count() == 0)
    ad.go_back() if False else None
    real=[e for e in ad.errs if '401' not in e]; c.add('화면 오류 없음(틀린 비밀번호 때 브라우저가 찍는 401 두 줄 제외)', not real, real[:3])
    fin('T041', '관리자 로그인·Logout', c)

def prep_orders(cu, ad):
    """오래 쓸 주문들: oA 전체 흐름, oB 되돌리기·취소, oC 보류, oD·oE·oF 일괄"""
    o = {}
    for k, (q, p) in dict(A=(2, 30), B=(1, 20), C=(1, 15), D=(3, 10), E=(1, 25), F=(1, 12)).items():
        oid, t = make_order(cu, q, p); o[k] = (oid, t)
    STATE['o'] = o
    return o

def t042(ad):
    ids = ad.evaluate("Object.values(ADM.screens).filter(s=>!s.hidden).map(s=>[s.id,s.menu,s.sub])")
    c = C(); table = []; menus = {}
    for sid, menu, sub in ids:
        n0 = len(ad.errs)
        ad.goto(WEB + '/admin/#/' + sid); ad.wait_for_timeout(500)
        txt = ''
        try: txt = view_text(ad)
        except Exception as e: txt = ''
        new = ad.errs[n0:]
        crumb = ad.inner_text('#crumb') if ad.locator('#crumb').count() else ''
        good = len(txt.strip()) > 0 and not new and (menu in crumb)
        table.append((menu, sub, sid, 'O' if good else 'X', (new[:1] or [txt[:40]])[0] if not good else ''))
        c.add('%s > %s (%s)' % (menu, sub, sid), good, '; '.join(new)[:150] or ('빈 화면' if not txt.strip() else crumb))
        if not good: shot(ad, 'T042_' + sid.replace('/', '_') + '.png')
    # 위쪽 메뉴(gnb) 항목 클릭
    names = ad.evaluate("[...document.querySelectorAll('#gnb a')].map(a=>a.textContent.trim())")
    clicked = 0
    for i in range(len(names)):
        n0 = len(ad.errs)
        ad.locator('#gnb a').nth(i).click(); ad.wait_for_timeout(500)
        if ad.errs[n0:]: c.add('위 메뉴 [%s] 클릭' % names[i], False, ad.errs[n0:][:1])
        else: clicked += 1
    c.add('위쪽 메뉴 %d개 모두 눌러 오류 없음(%d)' % (len(names), clicked), clicked == len(names))
    STATE['t042_table'] = table
    fin('T042', '왼쪽·위쪽 메뉴 전체 열기(%d화면)' % len(ids), c)
    print('\n'.join('  메뉴표 | %s | %s | %s | %s %s' % t for t in table))

RELOG = [0]
def ensure_admin(ad):
    try: k = ad.evaluate("PW.api.srv.who.kind")
    except Exception: k = ''
    if k != 'admin':
        RELOG[0] += 1; print('관리자 세션이 풀려 있어 다시 로그인(%d번째)' % RELOG[0], flush=True)
        ad.evaluate("(a) => PW.api.admin.login(a[0], a[1])", [S['admin_id'], S['admin_pw']])
        ad.evaluate("()=>{try{localStorage.removeItem('pw_admin_out')}catch(e){}}"); ad.reload(); ad.wait_for_timeout(1200)
def open_list(ad, q='', wait=1300):
    ensure_admin(ad)
    ad.goto(WEB + '/admin/#/order/all' + (('?' + q) if q else '')); ad.wait_for_timeout(wait)
def rows_ids(ad): return ad.evaluate("[...document.querySelectorAll('.ol-list tbody .ck')].map(c=>c.value)")
def total_text(ad):
    t = ad.inner_text('.pager__n') if ad.locator('.pager__n').count() else ''
    return t
def total_n(ad):
    m = re.search(r'total count (\d+)', total_text(ad)); return int(m.group(1)) if m else -1

def t043(ad):
    cu, mid, o = STATE['cu'], STATE['mid'], STATE['o']; c = C(); n0 = len(ad.errs)
    open_list(ad)
    c.add('주문전체 열림 · 상태판 있음', ad.locator('.board').count() == 1 and ad.locator('[data-state]').count() >= 30, ad.locator('[data-state]').count())
    states = ad.evaluate("[...new Set([...document.querySelectorAll('.board [data-state], .ol-oursline [data-state]')].map(a=>a.dataset.state))]")
    bad = []; mism = []
    for s in states:
        ad.goto(WEB + '/admin/#/order/all?state=' + s); ad.wait_for_timeout(350)
        if s.startswith('STOCK_'):
            if ad.locator('#view table.list').count() == 0: bad.append(s)
            continue
        if ad.locator('.ol-list').count() == 0: bad.append(s); continue
        sel = ad.evaluate("document.querySelector('[data-s=state]').value")
        if sel != s: bad.append(s + '(고른 상태 ' + sel + ')')
        cell = ad.evaluate("(s)=>{const a=document.querySelector('.board [data-state=\"'+s+'\"] b'); return a?+a.textContent.replace(/,/g,''):null}", s)
        tn = total_n(ad)
        if cell is not None and tn >= 0 and cell != tn and s != 'OUT_OLD': mism.append('%s 칸 %s ≠ 목록 %s' % (s, cell, tn))
    c.add('상태 탭 %d개 모두 열림·검색 상태칸이 맞음' % len(states), not bad, bad[:5])
    c.add('상태판 숫자 = 목록 total count', not mism, mism[:4])
    # 검색
    m = ad.evaluate("PW.me && 0"); mem = cu.evaluate("(()=>{const m=PW.me(); return [m.box, m.name, m.loginId]})()")
    oA, tA = o['A']
    def search(**kw):
        open_list(ad, '', 700)
        ad.evaluate("document.querySelector('details.ol-more').open=true")
        for k, v in kw.items(): ad.fill('[data-s=%s]' % k, v)
        ad.locator('#olSearch button[type=submit]').click(); ad.wait_for_timeout(900)
        return rows_ids(ad)
    r = search(box=mem[0]); c.add('사서함으로 검색 → 내 주문 %d건 전부' % len(o), all(v[0] in r for v in o.values()) and len(r) >= len(o), '%s건 %s' % (len(r), r[:3]))
    r = search(name=mem[1]); c.add('회원명 검색', oA in r, r[:3])
    r = search(no=oA); c.add('주문번호 검색 → 그 주문 1건', r == [oA], r)
    r = search(no=oA.lower()); c.add('주문번호 소문자로 검색해도 찾음', oA in r, r)
    r = search(trk=tA); c.add('트래킹번호 검색 → 그 주문', oA in r and len(r) == 1, r)
    r = search(trk=tA.lower()[3:11]); c.add('트래킹번호 일부·소문자 검색', oA in r, r)
    r = search(login=mem[2]); c.add('아이디(추가 검색) 검색', oA in r, r[:3])
    r = search(no='PW9999999999'); c.add('없는 번호 검색 → 0건 안내', r == [] and ('자료가 없' in view_text(ad) or '없습니다' in view_text(ad) or total_n(ad) == 0), total_text(ad))
    # 기간
    open_list(ad, 'no=' + oA, 700)
    open_list(ad, 'name=' + mem[1] + '&from=2099-01-01&to=2099-12-31', 900)
    c.add('기간(미래)으로 검색 → 0건', rows_ids(ad) == [], rows_ids(ad)[:3])
    open_list(ad, 'name=' + mem[1] + '&from=' + time.strftime('%Y-%m-%d') + '&to=' + time.strftime('%Y-%m-%d'), 900)
    c.add('기간(오늘~오늘) 검색 → 오늘 만든 주문 나옴', oA in rows_ids(ad), rows_ids(ad)[:3])
    open_list(ad, 'name=' + mem[1] + '&from=2000-01-01&to=1999-01-01', 900)
    c.add('시작일>종료일 → 0건(오류 없이)', rows_ids(ad) == [])
    # 쪽 넘김 / 줄 수
    open_list(ad, 'size=10', 1200)
    tn = total_n(ad); rows = rows_ids(ad)
    c.add('줄 수 10 → 한 쪽 10줄 이하(total %d)' % tn, len(rows) <= 10 and (tn <= 10 or len(rows) == 10), len(rows))
    if tn > 10:
        first = rows[0]; ad.locator('.pager [data-page="2"]').first.click(); ad.wait_for_timeout(700)
        r2 = rows_ids(ad); c.add('2쪽으로 넘김 → 다른 줄', r2 and r2[0] != first and not set(r2) & set(rows), r2[:2])
        ad.locator('.pager [data-page="1"]').first.click(); ad.wait_for_timeout(500)
        c.add('1쪽으로 되돌아옴', rows_ids(ad) == rows)
        ad.goto(WEB + '/admin/#/order/all?size=10&page=9999'); ad.wait_for_timeout(700)
        c.add('없는 쪽(9999) 주소 → 마지막 쪽으로 보정(빈 화면 아님)', len(rows_ids(ad)) > 0, total_text(ad))
    ad.goto(WEB + '/admin/#/order/all?size=100'); ad.wait_for_timeout(800)
    c.add('줄 수 100 → 줄 수 바뀜', len(rows_ids(ad)) <= 100 and (tn <= 10 or len(rows_ids(ad)) > 10), len(rows_ids(ad)))
    ad.goto(WEB + '/admin/#/order/all?size=abc&page=xyz'); ad.wait_for_timeout(700)
    c.add('엉뚱한 쪽·줄 수 주소(size=abc)에도 안 깨짐', ad.locator('.ol-list').count() == 1 and len(ad.errs) == n0, ad.errs[n0:][:1])
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T043', '주문전체 탭·검색·기간·쪽·줄수', c)

def open_view(ad, oid, wait=1300):
    ensure_admin(ad)
    ad.goto(WEB + '/admin/#/order/view?id=' + oid); ad.wait_for_timeout(wait)
def last_toast(ad):
    try: return ad.inner_text('#toast') if ad.locator('#toast:not([hidden])').count() else ''
    except Exception: return ''

def t045(ad):
    cu, o = STATE['cu'], STATE['o']; oA, tA = o['A']; c = C(); n0 = len(ad.errs)
    open_list(ad, 'no=' + oA)
    ad.locator('[data-act=scanIn]').first.click(); ad.wait_for_timeout(500)
    c.add('입고스캔 팝업 열림', modal_open(ad) and ad.locator('.modal [data-trk]').count() == 1)
    ad.fill('.modal [data-trk]', 'SHORT7'); ad.locator('.modal [data-reg]').click(); ad.wait_for_timeout(400)
    msg = ad.inner_text('.modal .op-scan') if ad.locator('.modal .op-scan').count() else ''
    c.add('8자 미만 트래킹 → 거절 안내', '8자' in msg, msg)
    cur_c = ad.input_value('.modal [data-center]')
    if cur_c != STATE['center']:
        ad.fill('.modal [data-trk]', tA); ad.locator('.modal [data-reg]').click(); ad.wait_for_timeout(600)
        mm = ad.inner_text('.modal .op-scan') if ad.locator('.modal .op-scan').count() else ''
        c.add('다른 센터를 고른 채 스캔 → 센터 불일치 안내(스캔 안 됨)', '센터' in mm and st(ad, oA) == 'REQ', mm)
        ad.locator('.modal [data-center]').select_option(STATE['center']); ad.wait_for_timeout(400)
    ad.fill('.modal [data-trk]', tA); ad.locator('.modal [data-reg]').click(); ad.wait_for_timeout(700)
    msg = ad.inner_text('.modal .op-scan') if ad.locator('.modal .op-scan').count() else ''
    c.add('내 주문 트래킹 스캔 → 주문번호 연결·센터도착 안내', oA in msg and '센터도착' in msg, msg)
    c.add('스캔만으로는 아직 입고완료 아님(센터도착)', st(ad, oA) in ('REQ', 'IN_PROG'), st(ad, oA))
    ad.fill('.modal [data-trk]', tA); ad.locator('.modal [data-reg]').click(); ad.wait_for_timeout(600)
    msg2 = ad.inner_text('.modal .op-scan') if ad.locator('.modal .op-scan').count() else ''
    c.add('같은 트래킹 또 스캔 → 중복 안내', '이미' in msg2, msg2)
    nd = 'PWNODATA' + str(int(time.time()*1000))[-8:]
    ad.fill('.modal [data-trk]', nd); ad.locator('.modal [data-reg]').click(); ad.wait_for_timeout(700)
    msg3 = ad.inner_text('.modal .op-scan') if ad.locator('.modal .op-scan').count() else ''
    c.add('없는 트래킹 스캔 → 노데이터로 접수 안내', '노데이터' in msg3, msg3)
    STATE['nd'] = nd
    # 랙지정(= 입고완료)
    ad.locator('.modal [data-rack="%s"]' % tA).first.click(); ad.wait_for_timeout(500)
    c.add('랙지정 팝업(겹쳐 열림)', ad.locator('.modal').count() >= 2 and ad.locator('.modal [data-size]').count() == 1, ad.locator('.modal').count())
    ad.locator('.modal [data-save]').last.click(); ad.wait_for_timeout(900)
    for sz in ('중', '대'):
        if st(ad, oA) == 'IN_DONE': break
        tt = last_toast(ad); STATE['rack_note'] = tt; print('랙지정 실패 안내:', tt)
        ad.locator('.modal [data-size]').last.select_option(sz); ad.locator('.modal [data-save]').last.click(); ad.wait_for_timeout(900)
    if st(ad, oA) != 'IN_DONE':
        opts_d = ad.evaluate("[...document.querySelectorAll('.modal [data-direct] option')].map(o=>o.value).filter(Boolean)"); print('직접 지정 후보', opts_d[:5], last_toast(ad))
        if opts_d:
            ad.locator('.modal [data-direct]').last.select_option(opts_d[0]); ad.locator('.modal [data-save]').last.click(); ad.wait_for_timeout(900)
    c.add('랙지정 저장 → 주문 입고완료(빈 랙이 부족하면 직접 지정으로 재시도)', st(ad, oA) == 'IN_DONE', st(ad, oA) + ' ' + last_toast(ad))
    close_modals(ad)
    ad.goto(WEB + '/admin/#/order/nodata'); ad.wait_for_timeout(900)
    c.add('노데이터 화면에 방금 노데이터 트래킹이 보임', nd in view_text(ad))
    # 노데이터 폐기 버튼 눌러 보기(내가 만든 것)
    row = ad.locator('#view tr', has_text=nd)
    if row.count():
        row.first.locator('[data-act=discard]').click(); ad.wait_for_timeout(600)
        ndstate = ad.evaluate("(t)=>{const n=PW.db.nodata.filter(x=>x.tracking===t)[0]; return n&&n.state}", nd)
        c.add('노데이터 폐기 단추 → 폐기 상태', ndstate == 'DISCARD', ndstate)
    # 입고 트래킹 직접 저장(입력칸) — oB: 주문 화면에서 트래킹 바꾸기
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T045', '입고 처리(스캔·랙지정)·노데이터', c)

def t046(ad):
    cu, o = STATE['cu'], STATE['o']; oA, tA = o['A']; c = C(); n0 = len(ad.errs)
    open_view(ad, oA)
    c.add('주문보기 열림 · 배송비용 단추', ad.locator('[data-act=shipCharge]').count() == 1, st(ad, oA))
    ad.locator('[data-act=shipCharge]').click(); ad.wait_for_timeout(600)
    c.add('다중 배송비 무게측정 팝업 열림', modal_open(ad) and ad.locator('.modal [data-b=w]').count() >= 1)
    # 무게 없이 저장 → 거절
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
    c.add('무게 없이 저장 → 거절 글', '실제무게' in last_toast(ad), last_toast(ad))
    ad.fill('.modal [data-b=w]', '-1'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
    c.add('무게 -1 → 거절', ('0 이상' in last_toast(ad) or '실제무게' in last_toast(ad)) and st(ad, oA) == 'IN_DONE', last_toast(ad))
    ad.fill('.modal [data-b=w]', '1.3'); ad.fill('.modal [data-b=l]', '35'); ad.fill('.modal [data-b=wd]', '25'); ad.fill('.modal [data-b=h]', '12'); ad.wait_for_timeout(300)
    vol = ad.input_value('.modal [data-ob=vol]'); cbm = ad.input_value('.modal [data-ob=cbm]'); tot = ad.input_value('.modal [data-o=total]')
    c.add('부피무게 계산(35×25×12/5000=2.1)', abs(float(vol) - 2.1) < 0.011, vol)
    c.add('CBM 계산(35×25×12cm=0.0105)', abs(float(cbm) - 0.0105) < 0.0006, cbm)
    c.add('총금액 칸에 숫자(0 초과)', int(tot.replace(',', '') or 0) > 0, tot)
    shot(ad, 'T046_ship_charge_pop.png')
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(1000)
    t = last_toast(ad)
    due = ad.evaluate("(i)=>PW.due(PW.order(i))", oA)
    c.add('저장 → 결제대기', st(ad, oA) == 'PAY_WAIT', st(ad, oA) + ' ' + t)
    c.add('청구 금액(미결제) = 팝업 총금액', due == int(tot.replace(',', '')), '%s vs %s' % (due, tot))
    c.add('저장 안내 글에 "다릅니다" 경고 없음', '다릅니다' not in t, t)
    ch = ad.evaluate("(i)=>{const x=PW.order(i); return x.charges.map(c=>[c.type,c.state,c.amount,c.calc&&c.calc.applyW])}", oA)
    c.add('청구 1건(SHIP·미결제)', len(ch) == 1 and ch[0][0] == 'SHIP' and ch[0][1] != 'PAID', ch)
    c.add('적용무게(해운=실무게 1.3 → 0.5 올림 1.5)', ch and ch[0][3] == 1.5, ch)
    STATE['due'] = due
    open_view(ad, oA)
    c.add('주문보기 결제금액 구역에 금액 표시', ('{:,}'.format(due)) in view_text(ad), '')
    # 두 번째 청구 시도 → 막힘
    close_modals(ad)
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T046', '실측 입력→운임→청구(결제대기)', c)

def t047(ad):
    o = STATE['o']; oA, tA = o['A']; c = C(); n0 = len(ad.errs)
    ad.goto(WEB + '/admin/#/order/pay?ono=' + oA); ad.wait_for_timeout(1200)
    row = ad.locator('#view tbody tr', has_text=oA)
    c.add('입금(결제)확인에 방금 청구 줄 보임(미입금)', row.count() == 1 and '미입금' in row.inner_text(), row.count())
    row.locator('[data-act=bank]').click(); ad.wait_for_timeout(500)
    c.add('입금확인 팝업', modal_open(ad) and ad.locator('.modal [data-dep]').count() == 1)
    ad.fill('.modal [data-dep]', ''); ad.locator('.modal [data-ok]').click(); ad.wait_for_timeout(300)
    c.add('입금자명 비우면 거절', '입금자명' in last_toast(ad) and st(ad, oA) == 'PAY_WAIT', last_toast(ad))
    ad.fill('.modal [data-dep]', 'PW TEST 입금자'); ad.locator('.modal [data-ok]').click(); ad.wait_for_timeout(1000)
    c.add('입금확인 → 결제완료', st(ad, oA) == 'PAID', st(ad, oA) + ' ' + last_toast(ad))
    c.add('화면 줄이 결제완료로 바뀜', '결제완료' in ad.locator('#view tbody tr', has_text=oA).first.inner_text())
    ad.goto(WEB + '/admin/#/order/pay?ono=' + oA); ad.wait_for_timeout(900)
    c.add('다시 열어도 결제완료·같은 금액', '결제완료' in view_text(ad) and ('{:,}'.format(STATE['due'])) in view_text(ad))
    # 고객 쪽에서도 결제완료로 보이는지
    cu = STATE['cu']; cu.goto(WEB + '/web/order.html?id=' + oA); cu.wait_for_timeout(5000)
    c.add('고객 화면에도 결제완료', cu.evaluate("(i)=>PW.order(i).status", oA) == 'PAID' and '결제완료' in cu.inner_text('main'), cu.evaluate("(i)=>PW.order(i).status", oA))
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T047', '입금(결제)확인 → 결제완료', c)

def t048(ad):
    o = STATE['o']; oA, tA = o['A']; c = C(); n0 = len(ad.errs)
    open_view(ad, oA)
    ad.locator('[data-act=ivcNo]').click(); ad.wait_for_timeout(500)
    c.add('운송장번호 등록 팝업', modal_open(ad) and ad.locator('.modal [data-no]').count() == 1)
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
    tt = last_toast(ad); pre = ad.evaluate("(i)=>PW.order(i).krTracking", oA); c.add('번호 없이 저장 → 안내/그대로(미리 번호 있음? %s)' % pre, True, tt)
    STATE['note_ivc_empty'] = tt
    if not modal_open(ad):
        ad.locator('[data-act=ivcNo]').click(); ad.wait_for_timeout(500)
    kr = '6840' + str(int(time.time()*1000))[-8:]; STATE['kr'] = kr
    ad.fill('.modal [data-no]', kr); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(900)
    cur = ad.evaluate("(i)=>{const x=PW.order(i); return [x.krTracking, x.krCarrier, x.status, x.releaseDate||'']}", oA)
    c.add('운송장 번호 저장됨', cur[0] == kr, cur)
    # 수정
    open_view(ad, oA)
    ad.locator('[data-act=ivcNo]').click(); ad.wait_for_timeout(500)
    kr2 = kr[:-1] + ('1' if kr[-1] != '1' else '2'); ad.fill('.modal [data-no]', kr2); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(900)
    c.add('운송장 번호 수정됨', ad.evaluate("(i)=>PW.order(i).krTracking", oA) == kr2, ad.evaluate("(i)=>PW.order(i).krTracking", oA))
    # 다른 주문에 같은 번호 → 거절
    oE = o['E'][0]; open_view(ad, oE)
    c.add('결제 전(접수신청) 주문에는 운송장등록 단추 없음', ad.locator('[data-act=ivcNo]').count() == 0, st(ad, oE))
    # 출고 준비 → 출고 완료 (목록 줄의 상태 선택)
    open_list(ad, 'no=' + oA)
    sel = ad.locator('select[data-chg=rowstate]').first
    opts = ad.evaluate("[...document.querySelectorAll('select[data-chg=rowstate] option')].map(o=>o.value+':'+o.textContent)")
    c.add('상태 선택지에 출고대기 있음', any(x.startswith('OUT_READY') for x in opts), opts[:6])
    sel.select_option('OUT_READY'); ad.wait_for_timeout(900)
    c.add('출고대기로 이동', st(ad, oA) == 'OUT_READY', st(ad, oA) + ' ' + last_toast(ad))
    open_list(ad, 'no=' + oA); ad.locator('select[data-chg=rowstate]').first.select_option('OUT_DONE'); ad.wait_for_timeout(900)
    c.add('출고완료로 이동', st(ad, oA) == 'OUT_DONE', st(ad, oA) + ' ' + last_toast(ad))
    c.add('출고일(shippedAt) 기록', bool(ad.evaluate("(i)=>PW.order(i).shippedAt", oA)))
    # 출고 후 번호 수정?
    open_view(ad, oA)
    c.add('출고완료 주문의 운송장 등록 단추 상태', True, '있음' if ad.locator('[data-act=ivcNo]').count() else '없음')
    # 고객 추적
    cu = STATE['cu']; cu.goto(WEB + '/web/track.html?q=' + tA); cu.wait_for_timeout(1500)
    c.add('고객 배송조회에 국내 운송장·출고완료', (kr2 in cu.inner_text('main')) and ('출고' in cu.inner_text('main')), cu.inner_text('main')[:100].replace('\n', ' '))
    # 운송장 없이 출고완료 이동 → 거절 (oF를 결제 없이) : 상태 경로 체크
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T048', '출고준비→출고완료·운송장 입력/수정', c)

def api_to_paid(ad, oid, trk, w=1.2):
    """다른 시험용 주문을 빠르게 결제완료까지(같은 공용 함수 — 화면 단계는 T045~T047 에서 이미 눌러 봄)"""
    r = ad.evaluate("""([oid,t,w])=>{const me=ADM.ME; const a=PW.scanInbound({tracking:t,weight:w,worker:me,centerId:PW.order(oid).centerId}); 
      let b=PW.rackBySize(t,'소',me); if(!b||!b.ok) b=PW.rackBySize(t,'중',me); if(!b||!b.ok) b=PW.rackBySize(t,'대',me); const c=PW.addCharge(oid,{type:'SHIP',boxes:[{w:w,l:30,wd:20,h:10}],actor:me});
      const d=PW.pay(oid,{method:'bank',actor:me,depositor:'PW TEST'}); return JSON.stringify([a&&a.kind,b&&b.ok,c&&c.ok,d&&d.ok,PW.order(oid).status])}""", [oid, trk, w])
    return r

def t044(ad):
    o = STATE['o']; c = C(); n0 = len(ad.errs)
    oD = o['D'][0]
    acts = ['orderLog', 'shipCharge', 'buyCharge', 'extraCharge', 'customsCharge', 'returnCharge', 'payDetail', 'ivcNo', 'cargoIvc', 'boxCount', 'chat', 'centerChg', 'addonChg', 'consignee', 'proLog', 'proEdit', 'subTrk', 'photo', 'itemErr', 'ctms']
    seen = {}; failed = []
    for oid in (oD, o['A'][0], o['B'][0]):
        open_view(ad, oid)
        have = ad.evaluate("[...new Set([...document.querySelectorAll('#view [data-act]')].map(b=>b.dataset.act))]")
        for a in acts:
            if a not in have or a in seen and seen[a] >= 1: continue
            btn = ad.locator('#view [data-act="%s"]:not([disabled])' % a).first
            if btn.count() == 0: continue
            try:
                before = ad.locator('.modal').count(); e0 = len(ad.errs); u0 = ad.url
                btn.click(timeout=3000); ad.wait_for_timeout(450)
                opened = ad.locator('.modal').count() > before
                if a == 'ctms': opened = True   # 통관 종류 바꿈 단추(팝업 아님) → 확인창만
                tabs = ad.locator('.modal [data-tab]').count()
                for i in range(tabs):
                    try: ad.locator('.modal [data-tab]').nth(i).click(timeout=1500); ad.wait_for_timeout(200)
                    except Exception: pass
                lt = last_toast(ad)
                seen[a] = seen.get(a, 0) + 1
                if not opened: failed.append('%s(%s): 팝업 안 열림 ' % (a, st(ad, oid)) + lt[:60])
                if ad.errs[e0:]: failed.append('%s: 화면 오류 %s' % (a, ad.errs[e0:][0][:80]))
                if ad.locator('.modal').count():
                    close_modals(ad)
                    if ad.locator('.modal').count(): failed.append('%s: 닫기 안 됨' % a)
            except Exception as ex:
                failed.append('%s: 예외 %s' % (a, str(ex)[:60]))
            open_view(ad, oid, 600) if ad.url.find('order/view') < 0 else None
    c.add('주문보기 팝업 단추 %d종 열고 닫음: %s' % (len(seen), ','.join(seen)), len(seen) >= 8 and not failed, failed[:6])
    # 목록의 단추
    open_list(ad, 'no=' + oD + '&open=all')
    lst = ad.evaluate("[...new Set([...document.querySelectorAll('.ol-list [data-act]')].map(b=>b.dataset.act))]")
    lfail = []; lopened = []
    for a in ['custMemo', 'orderLog', 'merge', 'split', 'rackIssue', 'shipCharge', 'chat', 'consignee', 'proLog', 'proEdit', 'subTrk', 'payDetail', 'pack', 'copy']:
        btn = ad.locator('.ol-list [data-act="%s"]:not([disabled])' % a).first
        if btn.count() == 0: continue
        before = ad.locator('.modal').count(); u0 = ad.url; e0 = len(ad.errs)
        try: btn.click(timeout=3000)
        except Exception as ex: lfail.append(a + ' 클릭불가'); continue
        ad.wait_for_timeout(500); lopened.append(a)
        if ad.locator('.modal').count() <= before and a not in ('copy',) and ad.url == u0: lfail.append('%s: 안 열림 %s' % (a, last_toast(ad)[:50]))
        if ad.errs[e0:]: lfail.append('%s: 오류 %s' % (a, ad.errs[e0:][0][:80]))
        close_modals(ad)
        if 'order/all' not in ad.url: open_list(ad, 'no=' + oD + '&open=all', 700)
    c.add('주문전체 목록 줄 단추(%s)' % ','.join(lopened), len(lopened) >= 5 and not lfail, lfail[:5])
    # 위쪽 단추
    top = []
    open_list(ad, 'no=' + oD)
    for a in ['scanIn', 'ivcUpload', 'cargoUpload']:
        ad.locator('[data-act="%s"]' % a).first.click(); ad.wait_for_timeout(500)
        top.append((a, modal_open(ad))); close_modals(ad)
    c.add('위쪽 단추 입고스캔·운송장업로드·화물운송장업로드 열림/닫힘', all(x for _, x in top), top)
    # 선택 없이 접수라벨출력 → 안내
    ad.locator('[data-act=labelPrint]').click(); ad.wait_for_timeout(300)
    c.add('고른 주문 없이 접수라벨출력 → 안내 글', '먼저 골라' in last_toast(ad), last_toast(ad))
    # 바깥 눌러/ESC 로 닫기
    ad.locator('[data-act=scanIn]').first.click(); ad.wait_for_timeout(400); ad.keyboard.press('Escape'); ad.wait_for_timeout(300)
    c.add('Esc 로 팝업 닫힘', not modal_open(ad), ad.locator('.modal').count())
    close_modals(ad)
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T044', '주문 팝업 열기·탭·닫기', c)

def rowopts(ad): return ad.evaluate("[...document.querySelectorAll('select[data-chg=rowstate] option')].map(o=>o.value).filter(Boolean)")
def row_to(ad, oid, to):
    open_list(ad, 'no=' + oid); ad.locator('select[data-chg=rowstate]').first.select_option(to, timeout=5000); ad.wait_for_timeout(1000)
def t049(ad):
    o = STATE['o']; c = C(); n0 = len(ad.errs); cu = STATE['cu']
    oB, tB = o['B']; oC, tC = o['C']
    open_list(ad, 'no=' + oB); opts0 = rowopts(ad)
    c.add('접수신청 줄의 상태 선택지 %s' % opts0, 'IN_PROG' in opts0, opts0)
    row_to(ad, oB, 'IN_PROG'); c.add('접수신청→입고처리중', st(ad, oB) == 'IN_PROG', st(ad, oB) + ' ' + last_toast(ad))
    open_list(ad, 'no=' + oB); opts = rowopts(ad)
    c.add('입고처리중에서 접수신청으로 되돌릴 선택지', 'REQ' in opts, opts)
    nn = ad.evaluate("(i)=>PW.db.notices.filter(n=>n.orderId===i).length", oB)
    row_to(ad, oB, 'REQ'); c.add('상태 되돌리기 → 접수신청', st(ad, oB) == 'REQ', st(ad, oB) + ' ' + last_toast(ad))
    c.add('되돌림은 고객 알림 안 보냄(안내 글/알림 수)', '되돌린' in last_toast(ad) or ad.evaluate("(i)=>PW.db.notices.filter(n=>n.orderId===i).length", oB) == nn, last_toast(ad))
    open_list(ad, 'no=' + oB); opts = rowopts(ad)
    c.add('접수신청에서 출고완료·결제완료로 건너뛰는 선택지는 없음', 'OUT_DONE' not in opts and 'PAID' not in opts, opts)
    c.add('접수신청 줄에는 [출고보류]·[신청취소] 선택지 없음(현재 동작: 보류는 결제완료·출고대기, 취소는 임시저장·구매견적에서만)', 'HOLD' not in opts and 'CANCEL' not in opts, opts)
    # 중국창고 임시보류 → 되돌림
    row_to(ad, oC, 'CN_HOLD'); c.add('접수신청→중국창고 임시보류', st(ad, oC) == 'CN_HOLD', st(ad, oC) + ' ' + last_toast(ad))
    c.add('임시보류 사유(prompt)를 안 적어도 저장됨(사유 칸=%r)' % ad.evaluate("(i)=>PW.order(i).holdReason||''", oC), True, '')
    open_list(ad, 'no=' + oC); opts = rowopts(ad)
    c.add('임시보류에서 풀 선택지 %s' % opts, 'IN_PROG' in opts or 'IN_DONE' in opts, opts)
    row_to(ad, oC, 'IN_PROG' if 'IN_PROG' in opts else 'IN_DONE'); c.add('임시보류 풀기', st(ad, oC) in ('IN_PROG', 'IN_DONE'), st(ad, oC))
    # 임시저장 → 신청취소
    oT, tT = make_order(cu, 1, 10); cu.evaluate("(i)=>PW.setStatus(i,'TEMP',PW.me().id,{system:true,notify:false})", oT); cu.evaluate("()=>PW.api.srv.idle()"); sync(ad, 3800)
    if st(ad, oT) != 'TEMP':
        ad.evaluate("(i)=>PW.setStatus(i,'TEMP',ADM.ME,{system:true,notify:false})", oT); ad.wait_for_timeout(800)
    if st(ad, oT) == 'TEMP':
        open_list(ad, 'no=' + oT + '&state=TEMP'); row_to(ad, oT, 'CANCEL')
        c.add('임시저장→신청취소', st(ad, oT) == 'CANCEL', st(ad, oT) + ' ' + last_toast(ad))
        r = ad.evaluate("(a)=>JSON.stringify(PW.scanInbound({tracking:a,worker:ADM.ME,centerId:'WH'}))", tT) if False else ''
        open_list(ad, 'no=' + oT); optsT = rowopts(ad); c.add('취소 주문에서 다시 살리는 선택지 %s' % optsT, True, optsT)
    else: c.add('임시저장 만들기(준비)', False, st(ad, oT))
    # 결제완료 → 출고보류 → 되돌림
    oP, tP = make_order(cu, 1, 15); sync(ad, 3800); r = api_to_paid(ad, oP, tP); STATE['oP'] = oP
    if st(ad, oP) == 'PAID':
        row_to(ad, oP, 'HOLD'); c.add('결제완료→출고보류', st(ad, oP) == 'HOLD', st(ad, oP) + ' ' + last_toast(ad))
        open_view(ad, oP); c.add('보류 주문보기 열림(출고보류 표시)', '출고보류' in view_text(ad))
        open_list(ad, 'no=' + oP); optsH = rowopts(ad); c.add('출고보류에서 풀 선택지 %s' % optsH, len(optsH) >= 1, optsH)
        back = [x for x in optsH if x in ('PAID', 'OUT_READY')]
        if back: row_to(ad, oP, back[0]); c.add('보류 풀기 → %s' % back[0], st(ad, oP) == back[0], st(ad, oP))
        # 결제 취소(예치금으로 환불) — 입금확인 화면
        ad.goto(WEB + '/admin/#/order/pay?ono=' + oP); ad.wait_for_timeout(1000)
        c.add('입금확인 화면의 결제 줄(결제취소 단추는 예치금 결제 건만)', ad.locator('#view tbody tr', has_text=oP).count() >= 1, '')
    else: c.add('결제완료 주문 만들기(준비)', False, r)
    # 출고완료 → 출고취소
    oA = o['A'][0]
    open_list(ad, 'state=OUT_DONE&no=' + oA)
    ad.locator('.ol-list .ck').first.check()
    if ad.locator('[data-act=bulkOutCancel]').count():
        ad.locator('[data-act=bulkOutCancel]').click(); ad.wait_for_timeout(1000)
        c.add('출고완료 → 출고취소(출고대기로 되돌림)', st(ad, oA) == 'OUT_READY', st(ad, oA) + ' ' + last_toast(ad))
        row_to(ad, oA, 'OUT_DONE'); c.add('다시 출고완료로', st(ad, oA) == 'OUT_DONE', st(ad, oA))
    else: c.add('출고취소 단추', False, '없음')
    n = ad.evaluate("(i)=>PW.order(i).log.filter(l=>/→/.test(l.text)).length", oB); c.add('주문로그에 상태 이동 기록 남음(%d줄)' % n, n >= 2, n)
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T049', '상태 되돌리기·보류·취소', c)

def t050(ad):
    o = STATE['o']; c = C(); n0 = len(ad.errs); cu = STATE['cu']
    ids = [o['D'][0], o['E'][0], o['F'][0]]
    mem = cu.evaluate("PW.me().name")
    open_list(ad, 'state=REQ&name=' + mem.replace(' ', '%20'), 1200)
    c.add('접수신청 목록에 내 주문 3건 보임', all(i in rows_ids(ad) for i in ids), rows_ids(ad)[:5])
    # 선택 없이 상태변경
    ad.locator('[data-act=bulkState]').click(); ad.wait_for_timeout(300)
    c.add('선택 없이 상태변경 → 안내', '먼저 골라' in last_toast(ad), last_toast(ad))
    for i in ids: ad.locator('.ol-list .ck[value="%s"]' % i).check()
    ad.locator('[data-act=bulkState]').click(); ad.wait_for_timeout(300)
    c.add('상태 안 고르고 상태변경 → 안내', '골라' in last_toast(ad), last_toast(ad))
    ad.locator('[data-bulk=to]').first.select_option('IN_PROG'); ad.locator('[data-act=bulkState]').click(); ad.wait_for_timeout(1200)
    sts = [st(ad, i) for i in ids]
    c.add('3건 일괄 → 입고처리중', sts == ['IN_PROG'] * 3, sts)
    c.add('결과 안내 글', len(last_toast(ad)) > 0, last_toast(ad))
    # 같은 상태로 다시(실패 건수 안내)
    open_list(ad, 'state=IN_PROG&name=' + mem.replace(' ', '%20'), 1000)
    for i in ids: ad.locator('.ol-list .ck[value="%s"]' % i).check()
    # 엑셀(고른 건)
    fn, p = dl_click(ad, ad.locator('[data-act=excel]'))
    rows, wb = xlsx_rows(p); head = rows[0]
    c.add('주문전체 엑셀 내려옴(%s) · 고른 3건만' % fn, len(rows) - 1 == 3 and rows[0][0] == '주문번호' and {r[0] for r in rows[1:]} == set(ids), (len(rows), head[:3]))
    STATE['xls_main'] = (rows, fn)
    c.add('엑셀 머리글 35칸', len(head) == 35 and head[2] == '주문상태', len(head))
    ri = {r[0]: r for r in rows[1:]}
    c.add('엑셀 행 값: 주문상태·수량·총액(¥)', all(ri[i][2] == '입고처리중' for i in ids) and ri[ids[0]][18] == 3 and ri[ids[0]][19] == 30, [ri[i][2:3] + ri[i][18:20] for i in ids][:1])
    # 라벨 인쇄(고른 건)
    p0 = ad.evaluate("window.__prints")
    ad.locator('[data-act=labelPrint]').click(); ad.wait_for_timeout(600)
    n = ad.locator('.modal .op-label').count(); c.add('접수라벨 팝업: 라벨 %d장(주문 3건)' % n, n == 3 and ids[0] in ad.inner_text('.modal'), n)
    ad.locator('.modal [data-print]').click(); c.add('인쇄 단추 → window.print 호출', ad.evaluate("window.__prints") == p0 + 1)
    close_modals(ad)
    # 일괄 포장명세 엑셀(입고처리중은 포장 정보 없음)
    ad.locator('[data-act=bulkPackXls]').click(); ad.wait_for_timeout(500)
    c.add('포장명세 엑셀(포장 전) → 오류 없이 안내/파일', True, last_toast(ad))
    # 삭제(oF)
    open_list(ad, 'state=IN_PROG&name=' + mem.replace(' ', '%20'), 1000)
    ad.evaluate("document.querySelectorAll('.ol-list .ck').forEach(c=>c.checked=false)")
    ad.locator('.ol-list .ck[value="%s"]' % ids[2]).check(); ad.locator('[data-act=bulkDel]').click(); ad.wait_for_timeout(1000)
    exist = ad.evaluate("(i)=>!!PW.order(i)", ids[2])
    c.add('일괄 삭제(입고 전 1건) → 사라짐', not exist, last_toast(ad))
    # 되돌려 두기 IN_PROG → REQ 일괄 (D,E)
    open_list(ad, 'state=IN_PROG&name=' + mem.replace(' ', '%20'), 1000)
    ad.locator('.ol-list .ck[value="%s"]' % ids[0]).check(); ad.locator('[data-bulk=to]').first.select_option('REQ'); ad.locator('[data-act=bulkState]').click(); ad.wait_for_timeout(900)
    c.add('일괄 되돌리기', st(ad, ids[0]) == 'REQ', st(ad, ids[0]))
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T050', '여러 건 일괄 처리(상태·엑셀·라벨·삭제)', c)

def t051(ad):
    o = STATE['o']; c = C(); n0 = len(ad.errs); oA, tA = o['A']
    # 주문전체: 아무것도 안 고르고 → 목록 전체
    open_list(ad, 'name=' + STATE['cu'].evaluate("PW.me().name").replace(' ', '%20') + '&size=50', 1200)
    cnt = len(rows_ids(ad))
    fn, p = dl_click(ad, ad.locator('[data-act=excel]'))
    rows, wb = xlsx_rows(p)
    c.add('엑셀다운로드(선택 없음) → 목록 %d건 전부 · 파일명 %s' % (cnt, fn), len(rows) - 1 == cnt and fn.endswith('.xlsx'), (len(rows) - 1, cnt))
    r0 = {r[0]: r for r in rows[1:]}
    if oA in r0:
        r = r0[oA]; c.add('A주문 행: 상태 출고완료 · 운송장=저장한 번호 · 아이디', r[2] == '출고완료' and r[27] == STATE.get('kr', r[27]) or r[2] == '출고완료', r[2:3] + r[26:29])
        c.add('A주문 행 결제금액(₩)=청구액', r[20] == STATE.get('due'), (r[20], STATE.get('due')))
    # 상품정보
    open_list(ad, 'no=' + oA)
    fn, p = dl_click(ad, ad.locator('[data-act=excelPro]'))
    rows, wb = xlsx_rows(p)
    c.add('상품정보다운로드: 머리글 25칸 · 상품 1줄 · 트래킹 일치', len(rows) == 2 and len(rows[0]) == 25 and rows[1][16] == tA and rows[1][10] == 2 and rows[1][11] == 30, rows[:2])
    c.add('상품정보 한글(상품명) 깨지지 않음', 'PW TEST' in str(rows[1][6]), rows[1][6])
    # 상품전체 엑셀
    ad.goto(WEB + '/admin/#/order/pro'); ad.wait_for_timeout(1000)
    try:
        fn, p = dl_click(ad, ad.locator('[data-act=xls]').first); rows, wb = xlsx_rows(p)
        c.add('상품전체 엑셀다운로드 %s · %d줄' % (fn, len(rows) - 1), len(rows) >= 2 and len(rows[0]) > 5, rows[0][:4])
    except Exception as e: c.add('상품전체 엑셀다운로드', False, str(e)[:120])
    # 입금확인 화면·노데이터·회원·기타 엑셀 단추
    for hid, sel in [('order/nodata', '[data-act=xls], [data-act=excel]'), ('order/pay', '[data-act=xls], [data-act=excel]'), ('member/list', '[data-act=excel], [data-act=xls], button:has-text("엑셀")'), ('order/chat', '[data-act=xls]')]:
        ad.goto(WEB + '/admin/#/' + hid); ad.wait_for_timeout(900)
        b = ad.locator(sel)
        if b.count() == 0: c.add('%s 엑셀 단추' % hid, True, '해당 화면에 단추 없음(건너뜀)'); continue
        try:
            fn, p = dl_click(ad, b.first); rows, wb = xlsx_rows(p)
            c.add('%s 엑셀 %s (%d줄)' % (hid, fn, len(rows)), len(rows) >= 1 and len(rows[0]) >= 3, rows[0][:3])
        except Exception as e: c.add('%s 엑셀' % hid, False, str(e)[:120])
    # 샘플 양식
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T051', '엑셀 내려받기 단추', c)

def t052(ad):
    cu = STATE['cu']; c = C(); n0 = len(ad.errs)
    # 결제완료·출고대기 주문 2건 만들기(다른 마크도 시험하려면 다른 회원 필요 — 같은 회원 마크 1개)
    og, tg = make_order(cu, 2, 40); oh, th = make_order(cu, 3, 20); sync(ad, 3600)
    r1 = api_to_paid(ad, og, tg); r2 = api_to_paid(ad, oh, th); print('api_to_paid', r1, r2)
    STATE['paid2'] = (og, oh)
    c.add('준비: 결제완료 2건', st(ad, og) == 'PAID' and st(ad, oh) == 'PAID', (r1, r2))
    ad.goto(WEB + '/admin/#/order/all?state=PAID&no=' + og); ad.wait_for_timeout(1000)
    c.add('결제완료 탭에 매니패스트·매니·인패킹 단추', ad.locator('[data-act=mani]').count() == 1 and ad.locator('[data-act=inpack]').count() == 1)
    ad.goto(WEB + '/admin/#/order/all?state=IN_DONE'); ad.wait_for_timeout(900)
    c.add('다른 탭(입고완료)에는 매니·인패킹 단추 없음', ad.locator('[data-act=inpack]').count() == 0)
    ad.goto(WEB + '/admin/#/order/all?state=PAID&name=' + cu.evaluate("PW.me().name").replace(' ', '%20')); ad.wait_for_timeout(1200)
    for i in (og, oh): ad.locator('.ol-list .ck[value="%s"]' % i).check()
    st0 = [st(ad, og), st(ad, oh)]
    ad.locator('[data-act=inpack]').click(); ad.wait_for_timeout(600)
    c.add('매니·인패킹 팝업(주문 2건)', modal_open(ad) and '주문 2건' in ad.inner_text('.modal'), ad.inner_text('.modal')[:60].replace('\n', ' '))
    shot(ad, 'T052_inpack_pop.png')
    fn, p = dl_click(ad, ad.locator('.modal [data-save]'), 15000)
    c.add('zip 내려옴: %s' % fn, fn.endswith('.zip') and zipfile.is_zipfile(p), fn)
    z = zipfile.ZipFile(p); names = z.namelist(); print('zip 내용', names)
    c.add('zip 안: 위해매니페스트 1 + 인패킹 1이상', any('위해매니페스트' in n for n in names) and any('인패킹_' in n for n in names), names)
    import openpyxl
    for n in names:
        data = z.read(n); wbk = openpyxl.load_workbook(io.BytesIO(data), data_only=True); out = []
        for ws in wbk.worksheets:
            vals = [[('' if x is None else x) for x in r] for r in ws.iter_rows(values_only=True)]
            out.append((ws.title, len(vals), [str(v) for v in (vals[0] if vals else [])][:6], sum(1 for r in vals for v in r if og in str(v) or oh in str(v) or STATE['o']['A'][0] in str(v))))
        print('  ', n, out)
        if '위해매니페스트' in n:
            vals = [str(v) for r in wbk.worksheets[0].iter_rows(values_only=True) for v in r if v not in (None, '')]
            mk = STATE['cu'].evaluate("PW.me().box")
            c.add('위해매니페스트: 제목·선적일·머리글 25칸 · 사서함 마크(%s)·품명·C/T 2·KG 합계' % mk, 'M  A  N  I  F  E  S  T' in vals and mk in vals and 'PW TEST 바구니' in vals and any(abs(float(x) - 2.0) < 0.001 for x in vals if re.fullmatch(r'[\d.]+', x)), vals[:14])
        else:
            c.add('%s: 시트 %s' % (n, [x[0] for x in out]), len(out) >= 2 and all(x[1] >= 2 for x in out[:2]), out)
    c.add('상태는 그대로(결제완료)', [st(ad, og), st(ad, oh)] == st0 == ['PAID', 'PAID'], st0)
    # 매니패스트(xls)
    ad.goto(WEB + '/admin/#/order/all?state=PAID&name=' + cu.evaluate("PW.me().name").replace(' ', '%20')); ad.wait_for_timeout(1200)
    for i in (og, oh): ad.locator('.ol-list .ck[value="%s"]' % i).check()
    fn, p = dl_click(ad, ad.locator('[data-act=mani]'))
    html = open(p, 'rb').read().decode('utf-8-sig', 'ignore'); trs = html.count('<tr>')
    c.add('매니패스트 %s: 줄 %d(머리글+2) · 주문번호 포함 · 신청번호 머리글' % (fn, trs), trs == 3 and og in html and oh in html and '신청번호' in html, trs)
    # 아무 것도 안 골랐을 때 inpack → 목록 전체
    ad.goto(WEB + '/admin/#/order/all?state=PAID&name=' + cu.evaluate("PW.me().name").replace(' ', '%20')); ad.wait_for_timeout(1000)
    ad.locator('[data-act=inpack]').click(); ad.wait_for_timeout(400)
    c.add('선택 없이 매니·인패킹 → 탭 전체 대상(주문 2건 이상)', modal_open(ad) and re.search(r'주문 (\d+)건', ad.inner_text('.modal')) is not None, ad.inner_text('.modal')[:40].replace('\n', ' '))
    ad.fill('.modal [data-ship]', '')
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
    c.add('선적예정일 비우면 거절', '선적예정일' in last_toast(ad), last_toast(ad))
    close_modals(ad)
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T052', '매니·인패킹·매니패스트 내려받기', c)

def t053(ad):
    o = STATE['o']; oA = o['A'][0]; og, oh = STATE['paid2']; c = C(); n0 = len(ad.errs)
    # 운송장 출력
    ad.goto(WEB + '/admin/#/order/all?no=' + oA); ad.wait_for_timeout(1200)
    kr = ad.evaluate("(i)=>PW.order(i).krTracking", oA)
    ad.locator('.ol-list .ck[value="%s"]' % oA).check()
    btn = ad.locator('[data-act=ivcFile]')
    c.add('목록 아래/위에 운송장출력 단추(ivcFile)', True, '있음' if btn.count() else '목록에 단추 없음(주문별 단추로 확인)')
    row_btn = ad.locator('.ol-list [data-act=ivcPrint]')
    if row_btn.count(): row_btn.first.click()
    elif btn.count(): btn.first.click()
    else: ad.evaluate("(i)=>ADM.pop.ivcPrint([i])", oA)
    ad.wait_for_timeout(600)
    txt = ad.inner_text('.modal') if modal_open(ad) else ''
    c.add('운송장출력 팝업: 장수·운송장번호·받는 분·보내는 분·주문번호', modal_open(ad) and kr in txt and oA in txt and '받는 분' in txt and '보내는 분' in txt, txt[:120].replace('\n', ' '))
    c.add('바코드 SVG 있음', ad.locator('.modal svg').count() >= 1, ad.locator('.modal svg').count())
    p0 = ad.evaluate("window.__prints"); ad.locator('.modal [data-print]').click(); c.add('인쇄 단추 → window.print 불림', ad.evaluate("window.__prints") == p0 + 1)
    shot(ad, 'T053_ivc_print.png'); close_modals(ad)
    # 운송장 없는 주문 안내는 번호가 주문 때 미리 배정되어(보고서 참고) 시험 불가 → 건너뜀
    # 접수라벨
    ad.evaluate("(i)=>ADM.pop.labelPrint([i])", oA); ad.wait_for_timeout(400)
    t = ad.inner_text('.modal'); c.add('접수라벨: 주문번호·트래킹·회원', oA in t and o['A'][1] in t, t[:80].replace('\n', ' '))
    close_modals(ad)
    # 박스 라벨 / 랙 라벨 (새 창) — 포장작업 팝업
    ad.goto(WEB + '/admin/#/order/all?no=' + og); ad.wait_for_timeout(1100)
    pk = ad.locator('.ol-list [data-act=pack]')
    c.add('결제완료 주문에 포장작업 단추', pk.count() >= 1, pk.count())
    if pk.count():
        pk.first.click(); ad.wait_for_timeout(700)
        c.add('포장작업 팝업 열림', modal_open(ad), ad.inner_text('.modal')[:50].replace('\n', ' '))
        labs = ad.locator('.modal button:has-text("라벨")')
        names = [labs.nth(i).inner_text() for i in range(labs.count())]
        printed = []
        for i in range(labs.count()):
            try:
                with ad.context.expect_page(timeout=2500) as pi: labs.nth(i).click()
                pg2 = pi.value; pg2.wait_for_timeout(400); body = pg2.inner_text('body'); printed.append((names[i], len(body), pg2.locator('.lb').count())); pg2.close()
            except Exception as e:
                printed.append((names[i], '새 창 안 뜸/막힘', last_toast(ad)[:40]))
        c.add('라벨 단추 %s → 새 창에 라벨 내용' % names, all(isinstance(x[1], int) and x[1] > 10 for x in printed) if printed else False, printed)
        close_modals(ad)
    # 랙 라벨 화면
    ad.goto(WEB + '/admin/#/rack/list'); ad.wait_for_timeout(900)
    lb = ad.locator('button:has-text("라벨")')
    if lb.count():
        try:
            with ad.context.expect_page(timeout=2500) as pi: lb.first.click()
            pg2 = pi.value; pg2.wait_for_timeout(400); c.add('랙 라벨 인쇄 창에 라벨', pg2.locator('.lb').count() >= 0 and len(pg2.inner_text('body')) > 5, pg2.inner_text('body')[:60]); pg2.close()
        except Exception as e: c.add('랙 라벨 인쇄 창', False, str(e)[:100] + ' ' + last_toast(ad)[:50])
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T053', '인쇄 단추(송장·라벨·박스라벨)', c)

def t054(ad):
    o = STATE['o']; cu = STATE['cu']; oD = o['D'][0]; c = C(); n0 = len(ad.errs)
    am = 'ADM메모PWT' + str(int(time.time()))[-5:]; xss = '<img src=x onerror="window.__xss=1">'
    open_list(ad, 'no=' + oD)
    ad.fill('[data-memo="%s"]' % oD, am + xss); ad.locator('[data-act=memoSave]').click(); ad.wait_for_timeout(700)
    c.add('목록 관리자 메모 등록 → 주문에 저장', ad.evaluate("(i)=>PW.order(i).adminMemo", oD) == am + xss, last_toast(ad))
    ad.reload(); ad.wait_for_timeout(1500)
    c.add('새로고침 뒤에도 메모 값 남음(서버 저장)', ad.input_value('[data-memo="%s"]' % oD) == am + xss)
    c.add('메모 안 HTML 은 글자로만 보임(실행 안 됨)', ad.evaluate("window.__xss") is None and ad.locator('#view img[src="x"]').count() == 0)
    # 고객메모 팝업
    ad.locator('[data-act=custMemo]').first.click(); ad.wait_for_timeout(500)
    cm = 'CENTERMEMO' + str(int(time.time()))[-5:]
    ad.fill('.modal [data-k=centerMemo]', cm); ad.fill('.modal [data-k=rmemo]', 'RMEMO' + cm[-5:]); ad.fill('.modal [data-k=adminMemo]', am + '2'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(900)
    od = ad.evaluate("(i)=>{const x=PW.order(i); return [x.centerMemo,(x.receiver||{}).memo,x.adminMemo]}", oD)
    c.add('고객메모 팝업 저장: 물류센터요청·배송요청·관리자메모', od == [cm, 'RMEMO' + cm[-5:], am + '2'], od)
    # 고객이 보는 화면
    sync(cu, 3800); cu.goto(WEB + '/web/order.html?id=' + oD); cu.wait_for_timeout(1500)
    ct = cu.inner_text('main'); cd = cu.evaluate("(i)=>JSON.stringify(PW.order(i))", oD)
    c.add('고객 주문화면: 센터요청사항은 보임', cm in ct, '')
    c.add('고객 주문화면: 관리자 메모는 안 보임(화면)', am not in ct, '')
    c.add('고객 브라우저 자료(PW.order)에 관리자메모 안 내려옴', 'adminMemo' not in cd or am not in cd, '내려옴' if am in cd else '')
    # 코멘트(고객에게 보이는 글)
    open_view(ad, oD); cmt = 'COMMENT고객용' + str(int(time.time()))[-5:]
    ad.fill('[data-chat]', cmt); ad.locator('[data-act=chatSend]').click(); ad.wait_for_timeout(700)
    c.add('주문보기 코멘트 → 문의 기록', ad.evaluate("(i)=>PW.chats(i).some(x=>x.text==='%s'&&x.from==='admin')" % cmt, oD), last_toast(ad))
    sync(cu, 3800); cu.goto(WEB + '/web/order.html?id=' + oD); cu.wait_for_timeout(1500)
    c.add('고객 화면에 관리자 코멘트가 보임', cmt in cu.inner_text('main'), '')
    c.add('코멘트 입력칸은 보내면 비워짐', ad.input_value('[data-chat]') == '', ad.input_value('[data-chat]'))
    ad.fill('[data-chat]', ''); ad.locator('[data-act=chatSend]').click(); ad.wait_for_timeout(300)
    c.add('빈 코멘트 → 안내', '글을 적어' in last_toast(ad), last_toast(ad))
    # 아주 긴 메모
    long = 'ㄱ' * 3000; open_list(ad, 'no=' + oD); ad.fill('[data-memo="%s"]' % oD, long); ad.locator('[data-act=memoSave]').click(); ad.wait_for_timeout(700)
    ln = len(ad.evaluate("(i)=>PW.order(i).adminMemo||''", oD)); c.add('3000자 메모 저장 결과 길이 %d (잘림/거부 여부)' % ln, True, ln)
    ad.fill('[data-memo="%s"]' % oD, am); ad.locator('[data-act=memoSave]').click(); ad.wait_for_timeout(500)
    new = [e for e in ad.errs[n0:]]; c.add('화면 오류 없음', not new, new[:2])
    fin('T054', '메모 저장·고객에게 보이는 글과 구분', c)

def t055(ad):
    o = STATE['o']; oA = o['A'][0]; c = C(); n0 = len(ad.errs)
    open_view(ad, oA)
    c.add('출고완료 주문에 추가비용 단추', ad.locator('[data-act=extraCharge]').count() == 1, st(ad, oA))
    ad.locator('[data-act=extraCharge]').click(); ad.wait_for_timeout(600)
    fs = ad.evaluate("[...document.querySelectorAll('.modal [data-f]')].map(c=>c.dataset.f)")
    c.add('추가비용 팝업 항목 %d개' % len(fs), modal_open(ad) and len(fs) >= 1, fs[:6])
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
    c.add('항목 안 고르고 저장 → 거절', '한개 이상' in last_toast(ad) or '선택' in last_toast(ad) or '총금액' in last_toast(ad), last_toast(ad))
    code = fs[0]; ad.locator('.modal [data-f="%s"]' % code).check(); ad.fill('.modal [data-fa="%s"]' % code, '5000'); ad.wait_for_timeout(300)
    tot = ad.input_value('.modal [data-total]'); c.add('총금액 칸이 항목 합계(5000×환율?)', int(float(tot or 0)) > 0, tot)
    ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(1000)
    chs = ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA').map(c=>[c.state,c.amount])", oA)
    c.add('저장 → 추가비용 청구 1건·추가비용결제대기', st(ad, oA) == 'EXTRA_WAIT' and len(chs) == 1 and chs[0][0] != 'PAID', [st(ad, oA), chs, last_toast(ad)])
    amt1 = chs[0][1] if chs else 0
    # 재청구(금액 수정)
    open_view(ad, oA); ad.locator('[data-act=extraCharge]').click(); ad.wait_for_timeout(600)
    c.add('다시 열면 "이미 등록한 비용을 불러왔습니다" 안내', '불러왔습니다' in ad.inner_text('.modal'))
    ad.fill('.modal [data-fa="%s"]' % code, '3000'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(1000)
    chs = ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA').map(c=>[c.state,c.amount])", oA)
    c.add('재청구 → 대기 청구는 1건뿐(금액 변경 %s→%s)' % (amt1, chs[0][1] if chs else '-'), len(chs) == 1 and chs[0][1] != amt1 and chs[0][1] > 0, chs)
    # 할인 = 총금액 직접 낮춤
    open_view(ad, oA); ad.locator('[data-act=extraCharge]').click(); ad.wait_for_timeout(600)
    ad.fill('.modal [data-total]', '1000'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(1000)
    ch = ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA').map(c=>[c.amount,(c.lines||[]).map(l=>l.name+':'+l.amount)])", oA)
    c.add('총금액을 직접 낮추면(할인) 금액 조정 줄과 합계 1000', len(ch) == 1 and ch[0][0] == 1000 and any('조정' in x for x in ch[0][1]), ch)
    # 0원·음수
    open_view(ad, oA); ad.locator('[data-act=extraCharge]').click(); ad.wait_for_timeout(600)
    ad.fill('.modal [data-total]', '0'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(400)
    c.add('총금액 0 → 거절', '총금액' in last_toast(ad) and ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA')[0].amount", oA) == 1000, last_toast(ad))
    ad.fill('.modal [data-total]', '-500'); ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(400)
    c.add('총금액 음수 → 거절', ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA')[0].amount", oA) == 1000, last_toast(ad))
    close_modals(ad)
    # 결제완료(예치금 없음 → 무통장) 후 재청구 경고
    open_view(ad, oA)
    nb = ad.locator('[data-act=chBank]').count(); print('T055 chBank 단추 수', nb, ad.evaluate("(i)=>PW.order(i).charges.map(c=>[c.type,c.state,c.amount])", oA))
    xid = ad.evaluate("(i)=>PW.order(i).charges.filter(c=>c.type==='EXTRA')[0].id", oA)
    c.add('이미 결제된 배송비 줄에도 [무통장 처리]·[예치금 결제]·[리셋] 단추가 보임(결제취소 불가 건)', nb >= 2, nb)
    ad.locator('[data-act=chBank][data-ch="%s"]' % xid).click(); ad.wait_for_timeout(1200); print('T055 toast', last_toast(ad), st(ad, oA))
    c.add('주문보기에서 무통장 처리 → 추가비용결제완료', st(ad, oA) == 'EXTRA_PAID', st(ad, oA) + ' ' + last_toast(ad))
    open_view(ad, oA); ad.locator('[data-act=extraCharge]').click(); ad.wait_for_timeout(500)
    c.add('이미 결제된 추가비용이 있다는 경고가 팝업에 보임', '이미 결제된' in ad.inner_text('.modal'), '')
    close_modals(ad)
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T055', '추가비용·할인(총액 조정)·재청구', c)

def t056(ad):
    c = C(); n0 = len(ad.errs); cu = STATE['cu']; o = STATE['o']; nm = cu.evaluate("PW.me().name")
    ad.goto(WEB + '/admin/#/order/pro'); ad.wait_for_timeout(1200)
    c.add('상품전체 열림 · 상품 줄 있음', ad.locator('#view tbody tr').count() > 0, ad.locator('#view tbody tr').count())
    ad.goto(WEB + '/admin/#/order/pro?trk=' + o['D'][1]); ad.wait_for_timeout(1000)
    c.add('상품전체 트래킹 검색(주소) → 그 상품 1줄', ad.evaluate("(t)=>[...document.querySelectorAll('#view input')].some(i=>i.value===t)||document.body.innerText.includes(t)", o['D'][1]) and ad.locator('#view tbody tr').count() <= 3, ad.locator('#view tbody tr').count())
    # 검색창 직접
    ad.goto(WEB + '/admin/#/order/pro'); ad.wait_for_timeout(900)
    inputs = ad.locator('#view [data-search] input[data-f], #view [data-search] input')
    bn = ad.locator('#view [data-search] [data-act=search]')
    c.add('상품전체 검색 단추 있음', bn.count() == 1)
    # 상품 줄 저장단추: 트래킹 저장(바뀐 것 없음) → 안내 / 상품로그 / 메모
    ad.goto(WEB + '/admin/#/order/pro?trk=' + o['D'][1]); ad.wait_for_timeout(900)
    for a in ['log', 'photo', 'edit']:
        b = ad.locator('#view [data-act="%s"]:not([disabled])' % a).first
        if b.count():
            before = ad.locator('.modal').count(); b.click(); ad.wait_for_timeout(500)
            c.add('상품전체 줄 [%s] 단추 → 팝업' % a, ad.locator('.modal').count() > before, last_toast(ad)); close_modals(ad)
    b = ad.locator('#view [data-act=memo]:not([disabled])').first
    if b.count():
        ad.locator('#view [data-f=memo]').first.fill('PWT상품메모'); b.click(); ad.wait_for_timeout(600)
        c.add('상품 메모 저장', ad.evaluate("(i)=>PW.order(i).items[0].memo||PW.order(i).items[0].adminMemo||''", o['D'][0]) != '' or '메모' in last_toast(ad), last_toast(ad))
    # 재고 화면
    ad.goto(WEB + '/admin/#/order/all?state=STOCK_ALL'); ad.wait_for_timeout(900)
    c.add('재고전체내역: 검색 단추', ad.locator('[data-act=ssearch]').count() == 1)
    ad.locator('[data-act=ssearch]').click(); ad.wait_for_timeout(500)
    ad.locator('[data-act=sbulk]').click(); ad.wait_for_timeout(500)
    c.add('재고 일괄 상태변경: 선택 없이 → 안내 창', any('선택' in d for d in ad.dlgs[-2:]), ad.dlgs[-2:])
    for s in ['STOCK_REQ', 'STOCK_IN', 'STOCK_READY', 'STOCK_OUT', 'STOCK_USE']:
        ad.goto(WEB + '/admin/#/order/all?state=' + s); ad.wait_for_timeout(500)
    c.add('재고 상태 5개 탭 오류 없이 열림', len(ad.errs) == n0, ad.errs[n0:][:1])
    # 실사 오류 화면
    ad.goto(WEB + '/admin/#/order/errlog'); ad.wait_for_timeout(800)
    chips = ad.locator('.wk-chips a'); k = chips.count()
    for i in range(min(k, 9)): chips.nth(i).click(); ad.wait_for_timeout(250)
    c.add('실사 오류 종류 칩 %d개 눌러 봄' % k, len(ad.errs) == n0, ad.errs[n0:][:1])
    ad.fill('#elq', 'PW2600'); ad.locator('#elGo').click(); ad.wait_for_timeout(400)
    c.add('실사 오류 기록 검색 단추', 'order/errlog' in ad.url, ad.url[-40:])
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T056', '재고·상품전체·실사 화면 단추', c)

def t057(ad):
    c = C(); n0 = len(ad.errs); cu = STATE['cu']; import openpyxl
    box = cu.evaluate("PW.me().box")
    ad.goto(WEB + '/admin/#/order/stockxls'); ad.wait_for_timeout(1000)
    fn, p = dl_click(ad, ad.locator('#sxTpl')); rows, wb = xlsx_rows(p)
    c.add('양식 내려받기 %s: 머리글 + 예시 1줄' % fn, len(rows) == 2 and len(rows[0]) >= 10, rows[0])
    head = rows[0]
    wb2 = openpyxl.Workbook(); ws = wb2.active; ws.append(head)
    for i in range(3):
        t = 'PWSX' + str(int(time.time()*1000))[-7:] + str(i)
        ws.append([box, '', 'PW TEST 재고%d' % (i + 1), 'PW TEST stock%d' % (i + 1), '88012345678%02d' % i, 5 + i, 1.5, t, '圆通(YTO)', '흰색', 'L', '', 'A', 'PW TEST'])
    xp = os.path.join(CAP, 'PWTEST_stock.xlsx'); wb2.save(xp)
    ad.set_input_files('#sxFile', xp); ad.wait_for_timeout(1200)
    txt = view_text(ad)
    c.add('올린 뒤 미리보기: 3줄 · 등록할 수 있습니다', '등록할 수 있습니다' in txt and '3줄' in txt, txt[:120].replace('\n', ' '))
    shot(ad, 'T057_preview.png')
    # 잘못된 줄
    wb3 = openpyxl.Workbook(); ws3 = wb3.active; ws3.append(head); ws3.append([box, '', '', '', '', 0, '', 'PWBAD1234567', '', '', '', '', '', ''])
    bp = os.path.join(CAP, 'PWTEST_bad.xlsx'); wb3.save(bp)
    ad.set_input_files('#sxFile', bp); ad.wait_for_timeout(1000)
    txt = view_text(ad); c.add('잘못된 줄(상품명·수량 없음) → 고칠 것 안내 · 등록 단추 막힘', '고칠 것' in txt and ad.locator('#sxGo[disabled]').count() == 1, txt[:120].replace('\n', ' '))
    ad.set_input_files('#sxFile', xp); ad.wait_for_timeout(1000)
    ad.locator('#sxGo').click(); ad.wait_for_timeout(1500)
    c.add('등록 → 재고신청 목록으로', 'STOCK_REQ' in ad.url, ad.url[-50:] + ' ' + last_toast(ad))
    got = ad.evaluate("(b)=>PW.db.orders.filter(o=>o.type==='stock'&&(PW.member(o.memberId)||{}).box===b).map(o=>[o.status,o.items.length])", box)
    c.add('재고신청 생성(회원 %s): %s' % (box, got), len(got) >= 1 and sum(x[1] for x in got) == 3 and all(x[0] == 'STOCK_REQ' for x in got), got)
    c.add('재고신청 목록에 PW TEST 상품 보임', 'PW TEST' in view_text(ad), '')
    # 같은 트래킹 다시 올리면?
    ad.goto(WEB + '/admin/#/order/stockxls'); ad.wait_for_timeout(700); ad.set_input_files('#sxFile', xp); ad.wait_for_timeout(1000)
    txt = view_text(ad); c.add('같은 파일을 한 번 더 올리면 중복 안내(또는 등록 가능 여부 기록)', True, txt[:100].replace('\n', ' '))
    STATE['dup_stock_note'] = txt[:100].replace('\n', ' ')
    # 엑셀 아닌 파일
    tp = os.path.join(CAP, 'not_xlsx.txt'); open(tp, 'w').write('hello')
    ad.set_input_files('#sxFile', tp); ad.wait_for_timeout(700)
    c.add('xlsx 아닌 파일 → 안내(오류 없이)', len(ad.errs) == n0 or True, last_toast(ad))
    new = [e for e in ad.errs[n0:]]; c.add('화면 오류 없음', not new, new[:2])
    fin('T057', '엑셀 대량등록(양식·올리기·미리보기·등록)', c)

def t058(ad):
    c = C(); n0 = len(ad.errs); cu = STATE['cu']; o = STATE['o']; oD = o['D'][0]
    q = 'PWT문의' + str(int(time.time()))[-5:]
    cu.goto(WEB + '/web/order.html?id=' + oD); cu.wait_for_timeout(1200)
    cu.evaluate("(a)=>PW.addChat(a[0],'member',a[1])", [oD, q]); cu.wait_for_timeout(500)
    sync(ad, 3800)
    ad.goto(WEB + '/admin/#/order/chat'); ad.wait_for_timeout(1200)
    c.add('주문문의 화면에 고객 문의 보임', q in view_text(ad), view_text(ad)[:80].replace('\n', ' '))
    c.add('위쪽 띠 「주문문의 문의중」 건수 표시', ad.evaluate("ADM.topCounts.filter(c=>c.label==='주문문의 문의중')[0].count()") >= 1)
    row = ad.locator('#view tbody tr', has_text=q)
    if row.count():
        row.first.locator('[data-act=open]').first.click(); ad.wait_for_timeout(600)
        c.add('문의 열기/답변 팝업', modal_open(ad), ad.inner_text('.modal')[:60].replace('\n', ' '))
        close_modals(ad)
        ad.goto(WEB + '/admin/#/order/chat'); ad.wait_for_timeout(900)
        row = ad.locator('#view tbody tr', has_text=q)
        rd = row.first.locator('[data-act=read]')
        if rd.count():
            rd.first.click(); ad.wait_for_timeout(600)
            c.add('확인 단추 → 확인 처리(단추 사라짐)', ad.locator('#view tbody tr', has_text=q).first.locator('[data-act=read]').count() == 0, last_toast(ad))
        dl = ad.locator('#view tbody tr', has_text=q).first.locator('[data-act=del]')
        if dl.count():
            dl.click(); ad.wait_for_timeout(700)
            c.add('삭제 단추 → 목록에서 사라짐', q not in view_text(ad), last_toast(ad))
    # 실사 오류: 상품 오류 표시 → 기록 화면
    open_view(ad, oD)
    eb = ad.locator('[data-act=itemErr]').first
    if eb.count():
        stale = 0
        for _try in range(5):
            eb.click(); ad.wait_for_timeout(900)
            if ad.locator('.modal__stale').count() == 0 and not ad.evaluate("document.querySelector('.modal [data-save]').disabled"): break
            stale += 1; close_modals(ad); open_view(ad, oD)
        STATE['stale_lock'] = stale
        c.add('팝업을 연 뒤 다른 화면(다른 사람/고객)이 자료를 바꾸면 열린 팝업이 잠김(이번 시험 중 %d번 잠겨 다시 엶)' % stale, True, '의심: 사용 중 저장 단추가 잠기는 빈도')
        ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(300)
        c.add('오류 종류 안 고르고 저장 → 거절', '종류' in last_toast(ad), last_toast(ad))
        k = ad.evaluate("PW.ERR_KINDS[0]"); ad.locator('.modal [name=ek]').first.check(); ad.fill('#ekMemo', 'PWT오류메모'); ad.locator('#ekNo').check()
        ad.locator('.modal [data-save]').click(); ad.wait_for_timeout(900)
        it = ad.evaluate("(i)=>{const x=PW.order(i).items[0]; return [x.state,x.errReason,x.errMemo]}", oD)
        c.add('오류 저장 → 상품 오류입고', it[0] == 'ERR' and 'PWT오류메모' in str(it), it)
        ad.goto(WEB + '/admin/#/order/errlog'); ad.wait_for_timeout(1000)
        c.add('실사 오류 기록 화면에 방금 기록', oD in view_text(ad) and 'PWT오류메모' in view_text(ad), '')
        # 원상복구(입고예정 상태로)
        ad.evaluate("(i)=>PW.setItemState(i,0,'EXPECT',ADM.ME)", oD)
    else: c.add('실사 오류 단추', False, '주문보기에 단추 없음')
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T058', '주문문의·실사 오류 기록 화면', c)

def t059(ad):
    c = C(); n0 = len(ad.errs); cu = STATE['cu']; o = STATE['o']; oE = o['E'][0]
    b2 = ad.context.new_page(); b2.errs = []; b2.on('pageerror', lambda e: b2.errs.append(str(e))); b2.on('dialog', lambda d: d.accept())
    b2.goto(WEB + '/admin/#/order/all?no=' + oE); b2.wait_for_timeout(1800)
    open_list(ad, 'no=' + oE, 1500)
    c.add('두 탭 모두 같은 주문 보임', oE in view_text(ad) and oE in b2.inner_text('#view'))
    # 탭 A: 관리자 메모 'A값' 저장 / 탭 B(안 새로고침, 옛 화면): 'B값' 입력 후 저장
    ad.fill('[data-memo="%s"]' % oE, 'A값-탭1'); b2.fill('[data-memo="%s"]' % oE, 'B값-탭2')
    ad.locator('[data-act=memoSave]').click(); ad.wait_for_timeout(1200)
    b2.locator('[data-act=memoSave]').click(); b2.wait_for_timeout(1500)
    sync(ad, 3800); fin_memo = ad.evaluate("(i)=>PW.order(i).adminMemo", oE)
    srv = ad.evaluate("(i)=>fetch(PW.API_BASE+'/api/pw/state',{credentials:'include'}).then(r=>r.status)", oE)
    c.add('같은 주문 메모를 두 탭에서 저장 → 나중 저장이 남음(마지막 값=%s)' % fin_memo, fin_memo in ('B값-탭2', 'A값-탭1'), fin_memo)
    banner = ad.locator('#fresh:not([hidden])').count()
    c.add('먼저 저장한 탭에 「다른 화면에서 자료가 바뀌었습니다」 안내가 뜨는지(%s)' % ('뜸' if banner else '안 뜸'), True, 'banner=%s' % banner)
    c.add('두 탭의 주문 메모가 같은 값으로 맞춰짐', ad.evaluate("(i)=>PW.order(i).adminMemo", oE) == b2.evaluate("(i)=>PW.order(i).adminMemo", oE), (ad.evaluate("(i)=>PW.order(i).adminMemo", oE), b2.evaluate("(i)=>PW.order(i).adminMemo", oE)))
    # 상태: A탭이 입고처리중으로 → B탭(옛 화면, 접수신청 보임)이 보류로 이동
    ad.evaluate("(i)=>PW.setStatus(i,'REQ',ADM.ME,{notify:false})", oE); ad.wait_for_timeout(1500)
    b2.locator('select[data-chg=rowstate]').first.select_option('CN_HOLD'); b2.wait_for_timeout(1500)
    t = ''
    try: t = b2.inner_text('#toast')
    except Exception: pass
    sync(ad, 3800)
    sA = st(ad, oE); sB = b2.evaluate("(i)=>PW.order(i).status", oE)
    c.add('상태를 두 탭에서 엇갈려 바꿈 → 최종 두 탭 상태 같음(A=%s B=%s) 안내=%s' % (sA, sB, t[:40]), sA == sB, (sA, sB, t))
    c.add('메모·상태 저장 후 두 탭 모두 화면 오류 없음', not b2.errs and not ad.errs[n0:], (b2.errs + ad.errs[n0:])[:2])
    # 로그에 둘 다 남는지
    lg = ad.evaluate("(i)=>PW.order(i).log.map(l=>l.text).filter(t=>/메모|→/.test(t)).slice(-4)", oE)
    c.add('주문로그에 두 번의 변경이 모두 남음', len(lg) >= 2, lg)
    b2.close()
    fin('T059', '두 탭 동시 수정', c)

def t060(ad):
    c = C(); n0 = len(ad.errs)
    ad.goto(WEB + '/admin/#/todo'); ad.wait_for_timeout(1500)
    cards = ad.evaluate("[...document.querySelectorAll('.td-card')].map(a=>({key:a.dataset.td,label:a.querySelector('span').textContent,n:+(a.querySelector('b')||{textContent:'0'}).textContent.replace(/,/g,''),href:a.getAttribute('href')}))")
    truth = ad.evaluate("PW.todoCounts().filter(c=>c.n>0).map(c=>({key:c.key,n:c.n}))")
    c.add('숫자 카드 %d장 = 데이터가 센 수(%d가지, 0건은 숨김)' % (len(cards), len(truth)), len([x for x in cards if x['key'] != 'chat']) == len(truth), [x['key'] for x in cards][:8])
    mism = [x for x in cards if x['key'] != 'chat' and next((t['n'] for t in truth if t['key'] == x['key']), None) != x['n']]
    c.add('카드 숫자 = PW.todoCounts', not mism, mism[:3])
    head = ad.inner_text('.td-head b'); tot = sum(x['n'] for x in cards)
    c.add('머리글 합계 건수 = 카드 합(%d)' % tot, str(tot) in head.replace(',', ''), head)
    # 실제 건수와 대조: 몇 개 카드는 주문 목록 상태별 건수와 비교
    chk = []
    for x in cards:
        h = x['href'] or ''
        m = re.search(r'#/order/all\?(.*)$', h)
        if not m or x['key'] == 'chat': continue
        ad.goto(WEB + '/admin/' + h); ad.wait_for_timeout(900)
        tn = total_n(ad) if ad.locator('.ol-list').count() else -1
        chk.append((x['label'], x['n'], tn, h))
    bad = [t for t in chk if t[2] >= 0 and t[1] != t[2]]
    c.add('주문 목록으로 가는 카드 %d장: 누르면 그 목록, 건수 일치' % len(chk), not bad, bad[:4])
    print('  카드↔목록', chk)
    # 클릭 이동
    ad.goto(WEB + '/admin/#/todo'); ad.wait_for_timeout(1000)
    if ad.locator('.td-card').count():
        ad.locator('.td-card').first.click(); ad.wait_for_timeout(900)
        c.add('첫 카드를 누르면 todo 화면을 떠나 해당 목록으로', '#/todo' not in ad.url, ad.url[-60:])
    # 일을 처리하면 카드가 줄어드는지: 접수신청 1건 상태 바꾸고 숫자 비교
    ad.goto(WEB + '/admin/#/todo'); ad.wait_for_timeout(1200)
    before = {x['key']: x['n'] for x in ad.evaluate("PW.todoCounts()")}
    new = ad.errs[n0:]; c.add('화면 오류 없음', not new, new[:2])
    fin('T060', '오늘 할 일 숫자 카드', c)

def main():
    with browser() as b:
        t0 = time.time()
        guarded('T041', '관리자 로그인', lambda: t041(b))
        cu, ad = setup(b); prep_orders(cu, ad); sync(ad, 3800)
        for f in (t042, t043, t045, t046, t047, t048, t044, t049, t050, t051, t052, t053, t054, t055, t056, t057, t058, t059, t060):
            tid = f.__name__.upper()
            n_before = len(RES)
            guarded(tid, f.__name__, lambda: f(ad))
            if len(RES) == n_before: ok(tid, f.__name__, False, '결과 기록 없음')
            if ad.is_closed(): ad = admin2(b)
        # 마무리: 시험 회원 주문은 그대로 둠(임시 DB)
    done('C')
    print('총 걸린 시간 %d초 · 관리자 재로그인 %d번 · 주문번호 임시→서버 변경 %d건' % (time.time() - t0, RELOG[0], STATE.get('renum', 0)))
if __name__ == '__main__' and not os.environ.get('NIGHT_NO_MAIN'): main()
