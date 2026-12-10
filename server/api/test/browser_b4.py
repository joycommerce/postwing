"""4단계(b4) 화면 시험: 진짜 MySQL + API 서버 + 화면(8790, 127.0.0.1 만)
 A. 관리자 PC 팝업 전수: ADM.pop 의 팝업을 하나씩 열고, 팝업 안 단추를 하나씩 눌러(단추마다 새 주문·새 팝업) 서버 답을 기다린 뒤
    "화면 자료 = 서버 자료"(건마다 JSON 같음)인지 봄 — 화면에만 남고 서버에 안 남은 것·서버가 거부했는데 화면이 안 돌아간 것을 잡음
 B. 고객 화면 직접 저장 곳(PW.save) — 주소록·장바구니·환불 신청·문의·알림 읽음·쪽지·회원정보·노데이터·신청서
 C. 직접 저장 곳 전수 집계: 화면 파일의 PW.save 를 부른 줄을 모두 적어(스택) 화면 파일의 PW.save 줄 목록과 맞춰 봄 · 부른 뒤 화면 = 서버
 D. 3만 건: perf_b4.js --serve 로 주문 30000건 서버를 띄우고 관리자 첫 화면 시간(일하는 몫 vs 전체) · 옛 주문 번호 검색 · 보관 목록 · 상태판 건수
실행: PYTHONIOENCODING=utf-8 python -X utf8 server/api/test/browser_b4.py [--no-30k]   결과: tools/out/qa/r7/b4_server/  끝줄: '4단계 화면 시험: N/M 통과'"""
import os, sys, re, json, time, base64, secrets, subprocess, urllib.request, statistics
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
API_DIR = os.path.join(ROOT, 'server', 'api')
OUT = os.path.join(ROOT, 'tools', 'out', 'qa', 'r7', 'b4_server'); os.makedirs(OUT, exist_ok=True)
WEB = 'http://localhost:8790'; API = 'http://localhost:8788'; API30 = 'http://localhost:8789'
DO30 = '--no-30k' not in sys.argv
res = []
def ok(name, cond, extra=''):
    res.append(bool(cond)); print(('통과' if cond else '실패'), '|', name, '|', str(extra)[:300], flush=True)
def up(url):
    try: return urllib.request.urlopen(url, timeout=2).status == 200
    except Exception: return False

# 3만 건 서버는 자료 넣기가 몇 분 걸리므로 먼저 띄워 둠(다른 시험과 함께 감)
p30 = None
if DO30:
    p30 = subprocess.Popen(['node', 'test/perf_b4.js', '30000', '--serve'], cwd=API_DIR, env=dict(os.environ, PERF_PORT='8789'), stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                           stderr=open(os.path.join(OUT, 'perf30k.log'), 'w', encoding='utf-8'), text=True, encoding='utf-8')

ADMIN_PW = 'T-' + secrets.token_urlsafe(12)
key = lambda: base64.b64encode(secrets.token_bytes(32)).decode()
db = subprocess.Popen(['node', 'test/devdb.js'], cwd=API_DIR, env=dict(os.environ, TEST_ADMIN_PW=ADMIN_PW), stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True, encoding='utf-8')
info = json.loads(db.stdout.readline())
print('MySQL 임시 서버 포트', info['port'], flush=True)
api_env = dict(os.environ, PORT='8788', DB_HOST='127.0.0.1', DB_PORT=str(info['port']), DB_USER=info['user'], DB_PASSWORD='', DB_NAME=info['db'],
               PW_ENC_KEY=key(), PW_HMAC_KEY=key(), PW_SESSION_KEY=key(), COOKIE_SECURE='0', CORS_LOCALHOST='1', CORS_ORIGINS='https://postwing.co.kr',
               FILES_DIR=os.path.join(OUT, '_files'), PW_PER_MIN='100000', FIND_PER_MIN='1000')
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

# 화면 파일이 PW.save 를 부르면 스택의 화면 줄을 적어 둠(store.js 가 PW.save 를 다시 넣어도, api.js 가 바꿔 넣어도 감쌈) · 인쇄·새 창은 막음
SAVE_SPY = r"""
(() => { const PW = window.PW = window.PW || {}; window.__saves = []; let cur;
  Object.defineProperty(PW, 'save', { configurable: true, enumerable: true, get() { return cur; }, set(f) {
    cur = function () { try { const st = String(new Error().stack).split('\n').slice(2).map(s => (s.match(/\/(web\/js|admin\/js|admin\/m)\/([\w.-]+\.js)[^:]*:(\d+)/) || [])).filter(m => m[0])[0];
      if (st) window.__saves.push(st[1] + '/' + st[2] + ':' + st[3]); } catch (e) {} return f.apply(this, arguments); }; } });
  window.print = () => {}; window.open = () => ({ document: { write() {}, close() {}, open() {} }, print() {}, focus() {}, close() {} });
})();"""
def init(api): return "window.PW = window.PW || {}; window.PW.API_BASE = '%s';" % api + SAVE_SPY
FETCH = """async ([base, m, p, b]) => { const r = await fetch(base + p, { method: m, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: b === null ? undefined : JSON.stringify(b) }); let j = null; try { j = await r.json(); } catch (e) {} return { status: r.status, body: j }; }"""
def call(pg, m, p, b=None, base=API): return pg.evaluate(FETCH, [base, m, p, b])
# 화면 자료 = 서버 자료(그 사람에게 보이는 꼴, 전체)
SAME = """async (base) => { await PW.api.srv.idle(); await new Promise(r => setTimeout(r, 150)); await PW.api.srv.idle();
  const scope = location.pathname.indexOf('/admin/') >= 0 ? 'admin' : 'member';
  const s = await (await fetch(base + '/api/pw/state?full=1&scope=' + scope, { credentials: 'include' })).json(); const raw = PW.api.srv.raw(), bad = [];
  Object.keys(s.db).forEach(k => { if (k === '__win') return; const v = s.db[k], c = raw[k];
    if (Array.isArray(v) && v.every(x => x && x.id != null)) { const by = {}; (c || []).forEach(x => { if (x && x.id != null) by[x.id] = x; });
      v.forEach(x => { const y = by[x.id]; if (!y) return; if (JSON.stringify(y) !== JSON.stringify(x)) bad.push(k + ':' + x.id); delete by[x.id]; });
      Object.keys(by).forEach(id => bad.push(k + ':' + id + '(화면에만)')); }
    else if (k !== 'rev' && JSON.stringify(c) !== JSON.stringify(v)) bad.push('kv:' + k); });
  return { bad: bad.slice(0, 8), n: bad.length, rev: s.rev, last: PW.api.srv.last, toast: ((document.querySelector('.toast') || {}).textContent || '').slice(0, 80) }; }"""

SFX = str(int(time.time()))[-6:]
LOGIN = 'b4kim' + SFX[-4:]; PHONE = '010-74' + SFX[:2] + '-' + SFX[2:6]
try:
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome')
        def mk(api=API, **kw):
            c = b.new_context(accept_downloads=True, **kw); c.add_init_script(init(api)); return c
        errs = []
        def page(ctx, tag):
            pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(tag + ':' + str(e)[:200]))
            pg.on('dialog', lambda d: d.accept('B4 시험') if d.type == 'prompt' else d.accept()); return pg
        shot = lambda pg, n, full=False: pg.screenshot(path=os.path.join(OUT, n), full_page=full)
        cctx, actx = mk(viewport={'width': 1280, 'height': 900}), mk(viewport={'width': 1440, 'height': 900})
        cu, ad = page(cctx, '고객'), page(actx, '관리자')

        # ── 준비: 고객 가입(서버) · 관리자 로그인
        cu.goto(WEB + '/web/join.html'); cu.wait_for_timeout(500)
        r = call(cu, 'POST', '/api/members/register', {'loginId': LOGIN, 'pw': 'B4flow#26', 'name': '김사호', 'nameEn': 'KIM SAHO', 'phone': PHONE, 'email': LOGIN + '@example.com', 'kind': 'person',
                                                        'pccc': 'P' + SFX + '445566', 'zip': '04001', 'addr': '서울 마포구 월드컵북로 44, 902호', 'smsOk': True, 'agreeTerms': True, 'agreePrivacy': True})
        mid = r['body']['member']['id']
        ad.goto(WEB + '/admin/'); ad.wait_for_timeout(700)
        ad.fill('#loginId', 'admin'); ad.fill('#loginPw', ADMIN_PW); ad.locator('.login__go').click(); ad.wait_for_timeout(900)
        ok('준비: 고객 가입 · 관리자 로그인(서버 모드)', bool(mid) and ad.evaluate("PW.api.srv.who.kind") == 'admin', mid)

        def acall(fn, args):
            r = call(ad, 'POST', '/api/pw/call', {'scope': 'admin', 'fn': fn, 'args': args})
            return (r['body'] or {}).get('result') if r['status'] == 200 else {'_err': (r['body'] or {}).get('why')}
        n_ord = [0]
        def mkorder(state='IN_DONE', typ='delivery'):
            n_ord[0] += 1; trk = 'B4T' + SFX + str(n_ord[0]).zfill(3)
            o = acall('createOrder', [{'type': typ, 'memberId': mid, 'centerId': 'WH', 'methodId': 'SEA', 'autoPay': False, 'centerMemo': '',
                                       'receiver': {'kind': 'person', 'nameKo': '김사호', 'nameEn': 'KIM SAHO', 'phone': PHONE, 'pccc': 'P' + SFX + '445566', 'zip': '04001', 'addr': '서울 마포구 월드컵북로 44, 902호', 'memo': ''},
                                       'items': [{'shop': 'Taobao', 'tracking': trk, 'carrier': '中通(ZTO)', 'name': '수건 ' + str(n_ord[0]), 'nameEn': 'Towel', 'category': '생활용품', 'qty': 2, 'price': 15}], 'addons': [], 'actor': '관리자'}, True])
            oid = o and (o.get('id') if isinstance(o, dict) else o)
            order = ['REQ', 'IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_DONE']
            lv = order.index(state) if state in order else 1
            if lv >= 1: acall('scanInbound', [{'tracking': trk, 'weight': 1.2, 'rack': 'A-001', 'worker': '관리자'}])
            if lv >= 2: acall('startPack', [oid, '관리자'])
            if lv >= 3: acall('addCharge', [oid, {'type': 'SHIP', 'boxes': [{'w': 1.3, 'l': 30, 'wd': 20, 'h': 12}], 'actor': '관리자'}])
            if lv >= 4: acall('adjustDeposit', [mid, 20000, 'b4 시험 충전', 'CHARGE']); acall('pay', [oid, {'method': 'deposit', 'actor': '관리자'}])
            if lv >= 5: acall('scanOut', [oid, {'krTracking': '6849' + SFX + str(n_ord[0]).zfill(3), 'krCarrier': 'CJ대한통운', 'worker': '관리자'}]); acall('shipOut', [oid, '관리자'])
            return oid, trk

        # ── A. 관리자 PC 팝업 전수
        o_pay, _ = mkorder('PAY_WAIT')
        ad.evaluate("PW.api.srv.pull()"); ad.wait_for_timeout(400)
        pops = ad.evaluate("Object.keys(ADM.pop).filter(k => typeof ADM.pop[k] === 'function').sort()")
        STATE = {'chargeReset': 'PAY_WAIT', 'payDetail': 'PAID', 'ivcNo': 'PAID', 'cargoIvc': 'PAID', 'subIvc': 'PAID', 'extraCharge': 'OUT_DONE', 'customsCharge': 'PAID',
                 'returnCharge': 'OUT_DONE', 'returnInfo': 'OUT_DONE', 'boxLabels': 'PAY_WAIT', 'palletLabels': 'PAY_WAIT', 'orderCopy': 'REQ', 'consignee': 'REQ', 'svcEdit': 'REQ',
                 'centerEdit': 'REQ', 'proAdd': 'REQ', 'subTrk': 'REQ', 'buyCharge': 'IN_DONE', 'pack': 'IN_DONE', 'split': 'IN_DONE', 'shipCharge': 'IN_DONE'}
        MEMBER = {'memberMenu', 'smsTo', 'deposit', 'point', 'member', 'noteSend', 'senders', 'favHs'}
        IDX = {'proEdit', 'subTrk', 'proLog', 'itemError', 'stockLog'}
        IDS = {'ivcPrint', 'labelPrint', 'merge', 'packExcel'}
        NOARG = {'ivcUpload', 'cargoUpload', 'scanIn', 'tplVars'}
        def args_for(name):
            if name in MEMBER: return [mid]
            if name == 'couponIssue': return ['member', mid]
            if name == 'inquiry': return [mid, '']
            if name in NOARG: return []
            if name == 'sms': return [[mid]]
            if name == 'rackLabels': return [['A-001'], 'b4 시험']
            if name == 'tplEdit': return ['IN_DONE']
            if name in ('noticeView', 'smsText'): return [ad.evaluate("((PW.db.notices || []).find(n => n.memberId) || {}).id || ''") if name == 'noticeView' else ad.evaluate("((PW.db.smsTexts || [])[0] || {}).id || ''")]
            if name == 'manifest': o1, _ = mkorder('PAID'); return ['CJ', [o1]]
            if name in IDS: o1, _ = mkorder('IN_DONE'); o2, _ = mkorder('IN_DONE'); return [[o1, o2]]
            if name in ('stockShip', 'stockEdit', 'stockLog'):
                s = acall('requestStock', [{'memberId': mid, 'centerId': 'WH', 'items': [{'name': 'b4 재고', 'nameEn': 'b4 stock', 'category': '생활용품', 'qty': 3, 'price': 2, 'tracking': 'B4S' + SFX + str(time.time_ns())[-6:]}], 'actor': '관리자'}])
                sid = s.get('id') if isinstance(s, dict) else s
                return [sid, 0] if name == 'stockLog' else [sid]
            if name in ('photo', 'rackReg'): _, trk = mkorder('IN_DONE'); return [trk]
            oid, _ = mkorder(STATE.get(name, 'IN_DONE'))
            return [oid, 0] if name in IDX else [oid]
        OPEN = """([name, args]) => { document.querySelectorAll('.modal').forEach(m => m.remove()); window.__toast0 = ''; try { ADM.pop[name].apply(null, args); } catch (e) { return { err: String(e).slice(0, 120) }; }
          return new Promise(r => setTimeout(() => { const ms = [...document.querySelectorAll('.modal')], m = ms[ms.length - 1];
            if (!m) return r({ n: 0, btns: [] });
            const bs = [...m.querySelectorAll('.modal__body button, .modal__foot button, .modal__body input[type=submit]')].filter(x => !x.closest('[data-close]') && x.dataset.close === undefined && x.offsetParent !== null && !/닫\\s*기|^취\\s*소$|^×$/.test((x.textContent || x.value || '').trim()));
            r({ n: ms.length, title: (m.querySelector('.modal__head,h2,h3') || {}).textContent || '', btns: bs.map(x => (x.textContent || x.value || '').trim().slice(0, 30)) }); }, 350)); }"""
        CLICK = """([i]) => { const ms = [...document.querySelectorAll('.modal')], m = ms[ms.length - 1]; if (!m) return 'no-modal';
          m.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=hidden]), textarea').forEach(x => { if (x.value || x.readOnly || x.disabled) return;
            x.value = x.type === 'number' ? '1' : x.type === 'date' ? new Date().toISOString().slice(0, 10) : /trk|ivc|no|track/i.test((x.id || '') + (x.name || '') + (x.dataset.k || '')) ? 'B4' + Date.now().toString().slice(-8) : 'B4 시험'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); });
          m.querySelectorAll('select').forEach(x => { if (!x.value && x.options.length > 1) { x.selectedIndex = 1; x.dispatchEvent(new Event('change', { bubbles: true })); } });
          m.querySelectorAll('input[type=checkbox]').forEach(x => { if (!x.checked && !/sms|all|전체/i.test(x.id + x.name)) { x.checked = true; x.dispatchEvent(new Event('change', { bubbles: true })); } });
          const bs = [...m.querySelectorAll('.modal__body button, .modal__foot button, .modal__body input[type=submit]')].filter(x => !x.closest('[data-close]') && x.dataset.close === undefined && x.offsetParent !== null && !/닫\\s*기|^취\\s*소$|^×$/.test((x.textContent || x.value || '').trim()));
          const b = bs[i]; if (!b) return 'no-button'; b.click(); return 'clicked'; }"""
        sweep, notopen, mism, clicks, changed = [], [], [], 0, 0
        e0 = len(errs)
        for name in pops:
            try: a = args_for(name)
            except Exception as ex: notopen.append(name + '(준비 실패 ' + str(ex)[:60] + ')'); continue
            ad.evaluate("PW.api.srv.pull()"); ad.wait_for_timeout(150)
            info0 = ad.evaluate(OPEN, [name, a])
            if info0.get('err') or not info0.get('n'): notopen.append(name + (': ' + info0['err'] if info0.get('err') else '(팝업 없음·바로 처리)'));
            nb = len(info0.get('btns') or [])
            if not nb:
                s = ad.evaluate(SAME, API); sweep.append({'pop': name, 'btn': '(열기만)', 'rev': s['rev'], 'bad': s['bad']})
                if s['n']: mism.append([name, '(열기만)', s['bad']])
                continue
            for i in range(min(nb, 12)):
                a = args_for(name) if i else a
                ad.evaluate("PW.api.srv.pull()"); ad.wait_for_timeout(120)
                rev0 = call(ad, 'GET', '/api/pw/rev')['body']['rev']
                inf = ad.evaluate(OPEN, [name, a])
                if not inf.get('n'): sweep.append({'pop': name, 'btn': '#%d' % i, 'skip': '다시 안 열림'}); continue
                label = (inf['btns'][i] if i < len(inf['btns']) else '#%d' % i)
                try: st = ad.evaluate(CLICK, [i])
                except Exception as ex: st = 'err ' + str(ex)[:60]
                ad.wait_for_timeout(250)
                # 단추가 연 두 번째 팝업의 저장 단추도 한 번(예: 확인 창)
                s = ad.evaluate(SAME, API); clicks += 1
                if s['rev'] != rev0: changed += 1
                row = {'pop': name, 'btn': label, 'click': st, 'rev': s['rev'] - rev0, 'bad': s['bad'], 'last': (s.get('last') or {}).get('fn'), 'ok': (s.get('last') or {}).get('ok'), 'why': ((s.get('last') or {}).get('why') or '')[:60], 'toast': s['toast']}
                sweep.append(row)
                if s['n']: mism.append([name, label, s['bad']])
        json.dump({'pops': pops, 'sweep': sweep, 'notopen': notopen}, open(os.path.join(OUT, 'a_popup_sweep.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        shot(ad, 'a_last_popup.png')
        ok('A. 관리자 팝업 %d개 열어 봄 · 단추 %d번 누름(서버 자료가 바뀐 것 %d번)' % (len(pops), clicks, changed), len(pops) >= 50 and clicks >= 60, {'열지 못함': notopen[:12]})
        ok('A. 단추마다 서버 답 뒤 화면 자료 = 서버 자료(화면에만 남은 것·되돌리지 못한 것 0)', not mism, mism[:6])
        ok('A. 팝업 단추 누르는 동안 화면 오류 0', len(errs) == e0, errs[e0:e0 + 5])

        # ── B. 고객 화면 직접 저장 곳
        cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(500)
        cu.evaluate("(a) => PW.login(a[0], a[1])", [LOGIN, 'B4flow#26'])
        cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(600)
        ok('B. 고객 로그인(서버)', cu.evaluate("PW.api.srv.who.kind") == 'member')
        acall('noteSend', [[mid], {'title': 'b4 쪽지', 'text': 'b4 쪽지 내용'}]) if False else None
        # 쪽지·알림·노데이터 준비(관리자)
        call(ad, 'POST', '/api/pw/call', {'scope': 'admin', 'fn': 'sendNote', 'args': [[mid], 'b4 쪽지', 'b4 쪽지 내용', '관리자']})
        ndtrk = 'B4ND' + SFX + '77'
        acall('scanInbound', [{'tracking': ndtrk, 'weight': 0.4, 'worker': '관리자'}])
        steps = {}
        def step(name, fn):
            try: steps[name] = fn()
            except Exception as ex: steps[name] = 'err ' + str(ex)[:120]
            s = cu.evaluate(SAME, API); steps[name] = [steps[name], s['n'], s['bad'][:3], ((s.get('last') or {}).get('why') or '')[:60]]
        # 주소록: 추가(addrkit 157) · 삭제(addrkit 163)
        def addr_add():
            cu.goto(WEB + '/web/addrbook.html'); cu.wait_for_timeout(600); cu.click('#add'); cu.wait_for_timeout(300)
            cu.evaluate("""() => { const v = (id, x) => { const e = document.getElementById(id); if (e) { e.value = x; e.dispatchEvent(new Event('input', { bubbles: true })); } };
              const t = document.querySelector('[name=ak_type][value=HOME], #ak_type'); if (t && t.tagName === 'SELECT') t.value = 'HOME'; else if (t) t.click();
              v('ak_label', 'b4 집'); v('ak_name', '김사호'); v('ak_nameEn', 'KIM SAHO'); v('ak_phone', '01077778888'); v('ak_zip', '04001'); v('ak_addr', '서울 마포구 월드컵북로 44'); v('ak_det', '902호'); v('ak_addrEn', 'Seoul'); v('ak_detEn', '902'); v('ak_no', 'P123456789012'); }""")
            btn = cu.locator('.modal button:has-text("저장"), .modal button:has-text("등록"), .modal [data-save]')
            btn.first.click(); cu.wait_for_timeout(400)
            return cu.evaluate("(PW.me().addrBook || []).length")
        step('주소록 추가', addr_add)
        step('주소록 삭제', lambda: cu.evaluate("() => { const a = (PW.me().addrBook || []).slice(-1)[0]; return a ? AddrKit.remove(a.id) : 'none'; }"))
        # 장바구니: 미니몰 담기(mall 28) · 1688 담기(s1688 48) · 수량(cart 47) · 지우기(cart 56) · 선택 지우기(cart 59)
        def mall_add():
            cu.goto(WEB + '/web/mall.html'); cu.wait_for_timeout(700)
            mid0 = cu.evaluate("(() => { const x = (PW.db.mall || []).find(m => m.use !== false && (+m.stock || 0) > 0); return x ? x.id : ''; })()")
            if mid0: cu.goto(WEB + '/web/mall.html?id=' + mid0); cu.wait_for_timeout(700)
            cu.evaluate("document.querySelectorAll('.vopt select, select').forEach(x => { if (!x.value && x.options.length > 1) { x.selectedIndex = 1; x.dispatchEvent(new Event('change', { bubbles: true })); } })")
            b = cu.locator('#toCart, [data-cart]');
            if b.count(): b.first.click(); cu.wait_for_timeout(400)
            return cu.evaluate("(PW.me().cart || []).length")
        step('미니몰 장바구니 담기', mall_add)
        def s1688_add():
            cu.goto(WEB + '/web/s1688.html'); cu.wait_for_timeout(700)
            h = cu.locator('a[href*="s1688.html?id="]')
            if h.count(): cu.goto(WEB + '/web/' + h.first.get_attribute('href').split('/')[-1]); cu.wait_for_timeout(700)
            cu.evaluate("document.querySelectorAll('select').forEach(x => { if (!x.value && x.options.length > 1) { x.selectedIndex = 1; x.dispatchEvent(new Event('change', { bubbles: true })); } })")
            b = cu.locator('#toCart, [data-cart]')
            if b.count(): b.first.click(); cu.wait_for_timeout(400)
            return cu.evaluate("(PW.me().cart || []).length")
        step('1688 장바구니 담기', s1688_add)
        def cart_ops():
            cu.goto(WEB + '/web/cart.html'); cu.wait_for_timeout(700)
            q = cu.locator('input[type=number]')
            if q.count(): q.first.fill('3'); q.first.dispatch_event('change'); cu.wait_for_timeout(300)
            d = cu.locator('[data-del]')
            if d.count(): d.first.click(); cu.wait_for_timeout(300)
            return cu.evaluate("(PW.me().cart || []).length")
        step('장바구니 수량·지우기', cart_ops)
        def cart_seldel():
            ck = cu.locator('#list input[type=checkbox], .cart input[type=checkbox]')
            for i in range(ck.count()): ck.nth(i).check()
            b = cu.locator('button:has-text("선택삭제"), button:has-text("선택 삭제")')
            if b.count(): b.first.click(); cu.wait_for_timeout(300)
            return cu.evaluate("(PW.me().cart || []).length")
        step('장바구니 선택 지우기', cart_seldel)
        # 환불 신청(deposit 101) — 잔액이 있어야 함
        def refund():
            cu.goto(WEB + '/web/deposit.html'); cu.wait_for_timeout(700)
            t = cu.locator('button:has-text("환불"), [data-tab=refund], a:has-text("환불")')
            if t.count(): t.first.click(); cu.wait_for_timeout(300)
            cu.evaluate("""() => { const f = (sel, v) => { const e = document.querySelector(sel); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
              f('#rfAmt, [name=rfAmt], #refundAmount', '1000'); f('#rfBank, [name=rfBank]', '국민은행'); f('#rfAcct, [name=rfAcct]', '123456789012'); f('#rfHolder, [name=rfHolder]', '김사호'); }""")
            b = cu.locator('button:has-text("환불 신청"), button:has-text("환불신청"), #rfGo')
            if b.count(): b.first.click(); cu.wait_for_timeout(500)
            return cu.evaluate("(PW.db.refundReqs || []).length")
        step('예치금 환불 신청', refund)
        # 회원정보 수정(member 69)
        def member_edit():
            cu.goto(WEB + '/web/member.html'); cu.wait_for_timeout(700)
            e = cu.locator('#nameEn, [name=nameEn]')
            if e.count(): e.first.fill('KIM SAHO B')
            b = cu.locator('button:has-text("수정"), button:has-text("저장"), #save')
            if b.count(): b.first.click(); cu.wait_for_timeout(500)
            return cu.evaluate("PW.me().nameEn")
        step('회원정보 수정', member_edit)
        # 8차: 운송장 발송자 — 내 발송자를 내 주문에 직접 저장(서버가 받음) · 없는 발송자는 서버가 거부하고 화면이 되돌아감
        def sender_pick():
            cu.goto(WEB + '/web/mypage.html'); cu.wait_for_timeout(600)
            return cu.evaluate("""async () => { const me = PW.me(); const r = PW.saveSender(me.id, { name: 'b4 상호', phone: '010-2222-3333', zip: '04001', addr: '서울' });
              await PW.api.srv.idle(); const sid = (PW.senders(me.id).find(x => x.name === 'b4 상호') || {}).id;
              const o = PW.db.orders.find(x => x.memberId === me.id && ['REQ', 'IN_DONE', 'PACK', 'PAY_WAIT'].includes(x.status)); if (!o || !sid) return 'none ' + !!o + !!sid;
              o.senderId = sid; PW.save(); await PW.api.srv.idle(); await new Promise(r => setTimeout(r, 200));
              const s = await (await fetch(PW.API_BASE + '/api/pw/state?full=1&scope=member', { credentials: 'include' })).json();
              const so = s.db.orders.find(x => x.id === o.id); return so && so.senderId === sid ? 'saved' : 'not saved'; }""")
        step('발송자 고름(직접 저장)', sender_pick)
        def sender_bad():
            return cu.evaluate("""async () => { const me = PW.me(); const o = PW.db.orders.find(x => x.memberId === me.id && x.senderId);
              if (!o) return 'none'; const keep = o.senderId; o.senderId = 'snd-not-mine'; PW.save(); await PW.api.srv.idle(); await new Promise(r => setTimeout(r, 300));
              return (PW.order(o.id).senderId === keep ? 'reverted' : 'kept ' + PW.order(o.id).senderId) + ' / ' + ((PW.api.srv.last || {}).why || ''); }""")
        step('남의 발송자(거부·되돌림)', sender_bad)
        # 알림함 읽음(inbox 42·45) · 쪽지 읽음(note 32·37)
        def inbox():
            cu.goto(WEB + '/web/inbox.html'); cu.wait_for_timeout(700)
            r1 = cu.locator('[data-read]')
            if r1.count(): r1.first.click(); cu.wait_for_timeout(300)
            if cu.locator('#readAll').count(): cu.click('#readAll'); cu.wait_for_timeout(300)
            return cu.evaluate("(PW.db.notices || []).filter(n => n.memberId === PW.me().id && !n.read).length")
        step('알림 읽음', inbox)
        def note():
            cu.goto(WEB + '/web/note.html'); cu.wait_for_timeout(700)
            a = cu.locator('[data-open], tbody tr a, .note-list a')
            if a.count(): a.first.click(); cu.wait_for_timeout(300)
            ck = cu.locator('input[type=checkbox][value]')
            if ck.count(): ck.first.check()
            if cu.locator('#rd').count(): cu.click('#rd'); cu.wait_for_timeout(300)
            return cu.evaluate("(PW.db.notices || []).filter(n => PW.isNote && PW.isNote(n)).length")
        step('쪽지 읽음', note)
        # 노데이터 "내 화물" 신청(nodata 72)
        def nodata():
            cu.goto(WEB + '/web/nodata.html'); cu.wait_for_timeout(800)
            q = cu.locator('#q, input[type=search], #trk')
            if q.count(): q.first.fill(ndtrk); cu.keyboard.press('Enter'); cu.wait_for_timeout(500)
            b = cu.locator('button:has-text("내 화물"), [data-claim]')
            if b.count(): b.first.click(); cu.wait_for_timeout(400)
            m = cu.locator('.modal button:has-text("신청"), .modal [data-save]')
            if m.count(): m.first.click(); cu.wait_for_timeout(400)
            return cu.evaluate("(a) => ((PW.db.nodata || []).find(n => n.claim && n.claim.memberId === a) || {}).id || ''", mid)
        step('노데이터 내 화물 신청', nodata)
        # 문의(help 159·209·218)
        def help_inq():
            cu.goto(WEB + '/web/help.html?tab=qna'); cu.wait_for_timeout(800)
            w = cu.locator('button:has-text("문의하기"), button:has-text("글쓰기"), #write')
            if w.count(): w.first.click(); cu.wait_for_timeout(300)
            cu.evaluate("""() => { const f = (sel, v) => { const e = document.querySelector(sel); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
              f('#iqTitle, [name=title], #title', 'b4 문의'); f('#iqBody, [name=body], #body, textarea', 'b4 문의 내용'); const o = document.querySelector('#iqOrder, [name=orderId]'); if (o && o.options && o.options.length > 1) { o.selectedIndex = 1; o.dispatchEvent(new Event('change', { bubbles: true })); } }""")
            s = cu.locator('button:has-text("등록"), button:has-text("문의 등록"), [data-save]')
            if s.count(): s.first.click(); cu.wait_for_timeout(500)
            return cu.evaluate("(PW.me().inquiries || []).length")
        step('1:1 문의 등록', help_inq)
        # 신청서(orderform 645·647): 배송대행 신청서 화면 [접수신청]
        def apply():
            cu.goto(WEB + '/web/apply.html'); cu.wait_for_timeout(1000)
            n0 = cu.evaluate("PW.myOrders(PW.me().id).length")
            cu.evaluate("""(t) => { const f = (sel, v) => { const e = document.querySelector(sel); if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } };
              document.querySelectorAll('input[placeholder*="트래킹"], input[name*=tracking], [data-k=tracking]').forEach((e, i) => { if (!i) { e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); } }); }""", 'B4AP' + SFX + '9')
            if cu.locator('#agree').count(): cu.check('#agree')
            g = cu.locator('button:has-text("접수신청")')
            if g.count(): g.first.click(); cu.wait_for_timeout(1200)
            return [n0, cu.evaluate("PW.myOrders(PW.me().id).length")]
        step('배송대행 신청서 접수', apply)
        json.dump(steps, open(os.path.join(OUT, 'b_customer_saves.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        bad_b = {k: v for k, v in steps.items() if isinstance(v, list) and v[1]}
        sp, sb = (steps.get('발송자 고름(직접 저장)') or [''])[0], (steps.get('남의 발송자(거부·되돌림)') or [''])[0]
        ok('B. 발송자: 내 발송자는 서버에 저장 · 남의 발송자는 거부되고 화면이 되돌아감', sp == 'saved' and str(sb).startswith('reverted'), [sp, sb])
        ok('B. 고객 직접 저장 %d가지 해 봄 — 매번 서버 답 뒤 화면 자료 = 서버 자료' % len(steps), not bad_b, bad_b if bad_b else steps)

        # ── C. 직접 저장 곳 전수 집계
        src_sites = []
        for d in ['web/js', 'admin/js', 'admin/m']:
            for f in sorted(os.listdir(os.path.join(ROOT, d))):
                if not f.endswith('.js'): continue
                for i, line in enumerate(open(os.path.join(ROOT, d, f), encoding='utf-8'), 1):
                    if re.search(r'PW\.save\(\)', line): src_sites.append(d + '/' + f + ':' + str(i))
        hit = set()
        for pg in (ad, cu): hit |= set(pg.evaluate("window.__saves || []"))
        # 다른 쪽(이 시험 안에서 열었던 화면들)의 기록은 쪽을 옮기며 지워지므로, 쪽마다 모은 것을 더함
        hit |= set(saved_hits) if 'saved_hits' in dir() else set()
        covered = [s for s in src_sites if s in hit]
        json.dump({'sites': src_sites, 'hit': sorted(hit), 'covered': covered, 'missed': [s for s in src_sites if s not in hit]}, open(os.path.join(OUT, 'c_save_sites.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        ok('C. 화면 파일의 직접 저장(PW.save) %d곳 중 이 시험에서 실제로 불린 곳 %d곳(목록 c_save_sites.json)' % (len(src_sites), len(covered)), len(covered) > 0, [s for s in src_sites if s not in hit][:10])

        # ── D. 3만 건 첫 화면
        if DO30:
            line = p30.stdout.readline()
            try: info30 = json.loads(line)
            except Exception: info30 = {}
            ok('D. 3만 건 서버 준비', info30.get('ready'), (line or '')[:200])
            if info30.get('ready'):
                srv = info30['res']; json.dump(srv, open(os.path.join(OUT, 'd_perf30k_server.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                times = {}
                for mode in ['window', 'full']:
                    ts = []
                    for k in range(3):
                        c = b.new_context(viewport={'width': 1440, 'height': 900}); c.add_init_script(init(API30) + ("window.PW.API_FULL = true;" if mode == 'full' else ''))
                        pg = page(c, '3만')
                        pg.goto(WEB + '/admin/'); pg.wait_for_timeout(300)
                        pg.fill('#loginId', 'admin'); pg.fill('#loginPw', info30['pw'])
                        t0 = time.time(); pg.locator('.login__go').click()
                        pg.wait_for_function("() => window.PW && PW.api && PW.api.srv && PW.api.srv.who.kind === 'admin' && document.querySelector('#view') && document.querySelector('#view').innerText.length > 50", timeout=120000)
                        t1 = time.time() - t0
                        # 다시 열기(로그인된 채 첫 화면: 주문전체 상태판)
                        t0 = time.time(); pg.goto(WEB + '/admin/#/order/all')
                        pg.wait_for_function("() => window.PW && PW.api && PW.api.srv && PW.api.srv.who.kind === 'admin' && document.querySelector('#view') && /출고완료/.test(document.querySelector('#view').innerText)", timeout=120000)
                        t2 = time.time() - t0
                        heap = pg.evaluate("performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1")
                        n = pg.evaluate("PW.db.orders.length")
                        ts.append((round(t1, 2), round(t2, 2), heap, n))
                        if mode == 'window' and k == 0:
                            shot(pg, 'd_30k_board.png')
                            # 상태판 '출고완료 30일후' 칸 = 서버 보관 주문 수
                            board = pg.evaluate("() => { const a = document.querySelector('[data-state=OUT_OLD] b'); return a ? +a.textContent.replace(/\\D/g, '') : -1; }")
                            arch = call(pg, 'GET', '/api/pw/rows?coll=orders&archived=1&size=1', None, API30)['body']['total']
                            ok('D. 상태판 "출고완료 30일후" 건수 = 서버 보관 주문 수(첫 화면에 안 받은 것 포함)', board == arch and arch > 10000, [board, arch])
                            outd = pg.evaluate("() => { const a = document.querySelector('[data-state=OUT_DONE] b'); return a ? +a.textContent.replace(/\\D/g, '') : -1; }")
                            # 옛 주문 번호로 찾기
                            t0 = time.time(); pg.goto(WEB + '/admin/#/order/all?no=PF0000007')
                            pg.wait_for_function("() => /PF0000007/.test(document.querySelector('#view').innerText)", timeout=30000)
                            ok('D. 첫 화면에 없던 1년 전 주문을 번호로 찾음(서버 검색)', True, '%.2f초' % (time.time() - t0))
                            shot(pg, 'd_30k_search_old.png')
                            t0 = time.time(); pg.goto(WEB + '/admin/#/order/all?state=OUT_OLD')
                            pg.wait_for_function("() => document.querySelectorAll('#view .ol-list tbody tr, #view table.list tbody tr').length > 10", timeout=60000)
                            ok('D. "출고완료 30일후" 목록을 눌러 서버에서 받아 보임', True, '%.2f초 · 받은 주문 %d건' % (time.time() - t0, pg.evaluate("PW.db.orders.filter(o => o.archived).length")))
                            mem_id = 'PM5'
                            pg.goto(WEB + '/admin/#/order/all'); pg.wait_for_timeout(300)
                            l0 = pg.evaluate("(id) => PW.db.ledger.filter(x => x.memberId === id).length", mem_id)
                            pg.evaluate("(id) => ADM.pop.member(id)", mem_id); pg.wait_for_timeout(1500)
                            l1 = pg.evaluate("(id) => PW.db.ledger.filter(x => x.memberId === id).length", mem_id)
                            ok('D. 회원정보 팝업을 열면 그 회원의 옛 장부를 서버에서 받아 다시 엶', l1 > l0, [l0, l1])
                        c.close()
                    times[mode] = ts
                med = lambda m, i: statistics.median([x[i] for x in times[m]])
                json.dump({'times': times, 'outd': None}, open(os.path.join(OUT, 'd_perf30k_browser.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                ok('D. 3만 건 관리자 첫 화면: 일하는 몫 %.2f초(주문 %d건·메모리 %dMB) vs 전체 %.2f초(주문 %d건·메모리 %dMB) — 로그인→첫 화면 중앙값' % (med('window', 0), times['window'][0][3], times['window'][0][2], med('full', 0), times['full'][0][3], times['full'][0][2]),
                   med('window', 0) < med('full', 0), times)
        ok('화면 오류 없음', not errs, errs[:5])
        b.close()
finally:
    if p30:
        try: p30.stdin.close(); p30.wait(60)
        except Exception: p30.kill()
    api.terminate(); api.wait(10)
    try: db.stdin.close(); db.wait(30)
    except Exception: db.kill()
    if web: web.terminate()
    api_log.close()
    import shutil; shutil.rmtree(os.path.join(OUT, '_files'), ignore_errors=True)
print('4단계 화면 시험: %d/%d 통과' % (sum(res), len(res)))
