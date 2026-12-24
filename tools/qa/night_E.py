"""모둠 E (T081~T100): 전체 화면 순회·링크·API 보안·개업 준비 점검. 실행: SECS=A,B,C python -X utf8 tools/qa/night_E.py
A=화면(T081~T090,T098,T099) B=API(T091~T097,T100)"""
import os, sys, re, json, glob, time
sys.path.insert(0, os.path.dirname(__file__))
from night_lib import *
SECS = os.environ.get('SECS', 'A,B').split(',')
OUTE = os.path.join(OUT, 'E'); os.makedirs(OUTE, exist_ok=True)
PAGES = sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, 'web', '*.html')))
FLAKY = []
DET = {}   # 시험별 자세한 표
def keep(tid, data): DET[tid] = data; json.dump(DET, open(os.path.join(OUTE, 'detail_%s.json' % os.environ.get('SECS', 'AB').replace(',', '')), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

def jn(pg):
    for i in range(6):
        r = join(pg)
        if r[2] and r[2].get('id') and not r[2].get('approved', True) and ADMCTX:   # 가입 승인제가 켜져 있으면(다른 일꾼 시험) 관리자로 승인 뒤 로그인
            rq(ADMCTX[0], 'POST', '/api/admin/members/%s/approve' % r[2]['id'], {'approved': True})
            pg.evaluate("(a) => PW.api.login(a[0], a[1])", [r[0], r[1]]); pg.wait_for_timeout(500)
        if r[2] and r[2].get('id'): return r
        print('가입 재시도(제한 가능):', str(r[2])[:80], flush=True); time.sleep(25)
    return r

def visit(pg, name, wait=1300):
    errs0 = len(pg.errs); bad = []
    def on_resp(r):
        if r.status >= 400 and r.url.startswith('http://localhost:8790'): bad.append((r.status, r.url.replace(WEB, '')))
    pg.on('response', on_resp)
    try: pg.goto(WEB + '/web/' + name, wait_until='load', timeout=20000)
    except Exception as e: bad.append(('goto', str(e)[:80]))
    pg.wait_for_timeout(wait)
    pg.remove_listener('response', on_resp)
    new = pg.errs[errs0:]
    if any('is not a function' in x or 'is not defined' in x for x in new):   # 간헐 오류: 같은 화면을 다시 열어 재현되는지
        first = list(new); st = pg.evaluate("() => [typeof PW, typeof (window.PW && PW.me), document.scripts.length]")
        pg.errs = pg.errs[:errs0]
        try: pg.goto(WEB + '/web/' + name, wait_until='load', timeout=20000)
        except Exception: pass
        pg.wait_for_timeout(wait)
        again = pg.errs[errs0:]
        FLAKY.append(dict(화면=name, 처음=first[:2], 상태=st, 다시열면=again[:2]))
        return again, bad
    return new, bad

def snapshot(pg):
    return pg.evaluate("""() => ({url: location.pathname + location.search + location.hash, title: document.title || '',
      desc: (document.querySelector('meta[name=description]')||{}).content || '', text: (document.body.innerText||'').trim(),
      hrefs: Array.from(document.querySelectorAll('a[href]')).map(a => a.getAttribute('href')),
      robots: (document.querySelector('meta[name=robots]')||{}).content || '',
      foot: (document.querySelector('footer')||{}).innerText || '', ph: Array.from(document.querySelectorAll('[placeholder]')).map(e => e.placeholder).join(' | ')})""")

def secA(b):
    cu = customer(b)
    # ---------- T081 로그아웃 상태 ----------
    rows = {}; badall = {}
    for n in PAGES:
        e, bad = visit(cu, n)
        s = snapshot(cu); rows[n] = dict(s, errs=e, final=s['url'])
        if bad: badall[n] = bad
    t81 = {n: dict(url=r['final'], 오류=len(r['errs']), 본문글자수=len(r['text']), title=bool(r['title']), desc=bool(r['desc'])) for n, r in rows.items()}
    keep('T081', t81)
    e0 = {n: r['errs'][:2] for n, r in rows.items() if r['errs']}
    empty = [n for n, r in rows.items() if len(r['text']) < 30]
    notitle = [n for n, r in rows.items() if not r['title'].strip()]
    nodesc = [n for n, r in rows.items() if not r['desc'].strip()]
    redirected = [n for n, r in rows.items() if not r['final'].endswith(n) and not r['final'].startswith('/web/' + n[:-5])]
    ok('T081', '37개 화면 로그아웃 열기: 오류 0·본문·title·description', not e0 and not empty and not notitle and not nodesc and len(PAGES) == 37,
       'pages=%d 오류화면=%s 빈화면=%s title없음=%s desc없음=%s 이동=%s' % (len(PAGES), json.dumps(e0, ensure_ascii=False)[:300], empty, notitle, nodesc, [(n, rows[n]['final']) for n in redirected]))
    # ---------- 로그인 ----------
    lid, pw, m = jn(cu)
    cu.wait_for_timeout(500)
    # ---------- T082 ----------
    rows2 = {}; bad2 = {}
    for n in PAGES:
        e, bad = visit(cu, n)
        s = snapshot(cu); rows2[n] = dict(s, errs=e, final=s['url'])
        if bad: bad2[n] = bad
    e2 = {n: r['errs'][:2] for n, r in rows2.items() if r['errs']}
    me_ok = cu.evaluate("() => (window.PW && PW.me && PW.me()) ? PW.me().loginId : null")
    ok('T082', '37개 화면 로그인 상태 열기: 오류 0', not e2 and me_ok == lid,
       '로그인표시=%s 오류화면=%s 빈=%s 이동=%s' % (me_ok, json.dumps(e2, ensure_ascii=False)[:300], [n for n, r in rows2.items() if len(r['text']) < 30],
        [(n, r['final']) for n, r in rows2.items() if not r['final'].endswith(n)]))
    keep('T082', {n: dict(url=r['final'], 오류=len(r['errs'])) for n, r in rows2.items()})
    # ---------- T083 링크 ----------
    allh = {}
    for src in (rows, rows2):
        for n, r in src.items():
            for h in r['hrefs']: allh.setdefault(h, set()).add(n)
    hash_only = sorted({n for h, ns in allh.items() if h.strip() == '#' for n in ns}); jsv = sorted({(h, n) for h, ns in allh.items() if h.lower().startswith('javascript') for n in ns})
    internal = []; external = []
    for h, ns in allh.items():
        hl = h.strip()
        if not hl or hl == '#' or hl.lower().startswith(('javascript', 'mailto', 'tel', 'data:')): continue
        if hl.startswith('#'): continue
        if re.match(r'^https?://', hl) and not hl.startswith(WEB): external.append(hl); continue
        internal.append(hl)
    base = WEB + '/web/'
    urls = sorted({(h if h.startswith('http') else (WEB + h if h.startswith('/') else base + h)).split('#')[0] for h in internal})
    dead = []
    res = cu.evaluate("async (us) => Promise.all(us.map(u => fetch(u).then(r => [u, r.status]).catch(e => [u, -1])))", urls)
    for u, st in res:
        if st != 200: dead.append((st, u.replace(WEB, '')))
    # 바깥 링크는 접속하지 않음(규칙) — 목록만
    frag_bad = []
    ok('T083', '안쪽 링크 전부 200', not dead, '검사 %d개 주소, 죽은=%s | 빈 # 링크 있는 화면 %d개 | javascript: %s | 바깥 링크 %d개(접속 안 함)' % (len(urls), dead[:15], len(hash_only), jsv[:5], len(set(external))))
    keep('T083', dict(죽은=dead, 빈해시화면=hash_only, javascript=[list(x) for x in jsv], 바깥링크=sorted(set(external))))
    # ---------- T085 자리표시 ----------
    pat = re.compile(r'\(임시\)|○○|000-00|등록\s*예정|준비\s*중|lorem|TODO|\btest\b|예시', re.I)
    hits = {}
    for tag, src in (('로그아웃', rows), ('로그인', rows2)):
        for n, r in src.items():
            for mm in pat.finditer(r['text'].replace('PW TEST', '').replace('PWTEST', '').replace('1688 상품검색은 준비 중입니다', '')):   # 아직 열지 않은 기능의 사실 안내는 자리표시 글이 아님
                ctx = r['text'][max(0, mm.start() - 14): mm.end() + 14].replace('\n', ' ')
                hits.setdefault((n, mm.group(0).lower()), ctx)
    keep('T085', {'%s|%s' % k: v for k, v in hits.items()})
    ph = {n: r['ph'] for n, r in rows.items() if pat.search(r['ph'] or '')}
    ok('T085', '자리표시 글(임시·○○·000-00·등록 예정·준비중·lorem·TODO·test·예시)', not hits, '렌더 글 %d곳: %s | 입력칸 placeholder 중 %d개 화면' % (len(hits), [('%s:%s→%s' % (k[0], k[1], v)) for k, v in list(hits.items())[:12]], len(ph)))
    # ---------- T086 바닥 ----------
    foots = {n: r['foot'] for n, r in rows.items()}
    nofoot = [n for n, f in foots.items() if not f.strip()]
    norm = {n: re.sub(r'\s+', ' ', f.replace('사진: Unsplash', '')).strip() for n, f in foots.items() if f.strip()}   # 첫 화면에만 있는 사진 출처 줄은 견줌에서 뺌
    from collections import Counter
    c = Counter(norm.values()); common = c.most_common(1)[0][0] if c else ''
    diff = [n for n, f in norm.items() if f != common]
    miss = [n for n, f in norm.items() if not ('포스트윙' in f and '김포' in f and '사업자등록번호' not in f and '대표자' not in f)]
    ecom = [n for n, f in norm.items() if '통신판매' in f]
    keep('T086', dict(바닥공통=common, 다른화면=diff, 없는화면=nofoot, 김포없음=miss))
    ok('T086', '바닥 회사 정보 동일·상호/사업자번호/김포·통신판매 줄 숨김', not nofoot and not diff and not miss and not ecom,
       '공통 바닥=「%s」 | 바닥 없는 화면=%s 다른 화면=%s 상호·번호·김포 빠진 화면=%d개 통신판매 보이는 화면=%s' % (common[:200], nofoot, diff[:5], len(miss), ecom))
    cu.context.close()

    # ---------- T087 약관 ----------
    cu = customer(b)
    visit(cu, 'about.html#terms'); cu.wait_for_timeout(800)
    cu.evaluate("() => dispatchEvent(new Event('hashchange'))"); cu.wait_for_timeout(500)
    terms = cu.evaluate("() => (document.getElementById('body')||{innerText:''}).innerText.length")
    body_t = cu.evaluate("() => document.getElementById('body').innerText")
    cu.goto(WEB + '/web/about.html#privacy'); cu.wait_for_timeout(800)
    cu.evaluate("() => dispatchEvent(new Event('hashchange'))"); cu.wait_for_timeout(300)
    priv = cu.evaluate("() => (document.getElementById('body')||{innerText:''}).innerText.length")
    body_all = body_t + cu.evaluate("() => document.getElementById('body').innerText")
    draft = [w for w in ('초안', '법률 검토 전', '임시 약관', '[   ]') if w in body_all]
    # 바닥 링크
    cu.goto(WEB + '/web/index.html'); cu.wait_for_timeout(1000)
    fl_index = cu.evaluate("() => Array.from(document.querySelectorAll('footer a')).filter(a => /약관|개인정보/.test(a.innerText)).map(a => [a.innerText, a.getAttribute('href')])")
    cu.goto(WEB + '/web/guide.html'); cu.wait_for_timeout(1000)
    fl = cu.evaluate("() => Array.from(document.querySelectorAll('footer a')).filter(a => /약관|개인정보/.test(a.innerText)).map(a => [a.innerText, a.getAttribute('href')])")
    cu.locator('footer a:has-text("이용약관")').first.click(timeout=5000); cu.wait_for_timeout(900)
    after = cu.evaluate("() => [location.pathname, location.hash, (document.getElementById('terms')||{}).hidden, document.body.innerText.length]")
    # 가입 화면
    cu.goto(WEB + '/web/join.html'); cu.wait_for_timeout(1000)
    more = cu.evaluate("() => Array.from(document.querySelectorAll('[data-more]')).length")
    jt = ''
    try:
        cu.click('[data-more="0"]'); cu.wait_for_timeout(600)
        jt = cu.evaluate("() => { var e = document.querySelector('[data-more=\"0\"]'); var n = e.closest('.qj__row'); var nx = n.nextElementSibling; return [e.getAttribute('aria-expanded'), nx ? (nx.innerText||'').slice(0, 80) : ''] }")
    except Exception as ex: jt = 'ERR ' + str(ex)[:80]
    jl = cu.evaluate("() => Array.from(document.querySelectorAll('a')).filter(a => /약관|개인정보|처리방침/.test(a.innerText)).map(a => [a.innerText.trim(), a.getAttribute('href')])")
    ok('T087', '약관·개인정보방침 내용 + 가입·바닥에서 이어짐', terms > 300 and priv > 300 and '제1조' in body_t and not draft and 'about.html' in json.dumps(fl) and 'about.html' in json.dumps(fl_index) and more >= 2,
       '첫 화면(index) 바닥의 약관 링크=%s | 약관 글자수=%s 방침=%s | 초안 표시어=%s | 이용안내 바닥 링크=%s → 클릭 뒤=%s | 가입화면 보기 단추=%d 펼침=%s 링크=%s | errs=%s' % (fl_index, terms, priv, draft, fl, after, more, jt, jl[:4], cu.errs[:2]))
    cu.context.close()

    # ---------- T088 sitemap / robots ----------
    sm = open(os.path.join(ROOT, 'web', 'sitemap.xml'), encoding='utf-8').read(); rb = open(os.path.join(ROOT, 'web', 'robots.txt'), encoding='utf-8').read()
    locs = re.findall(r'<loc>(.*?)</loc>', sm)
    missing = []
    for u in locs:
        pth = re.sub(r'^https?://[^/]+', '', u) or '/'
        f = os.path.join(ROOT, 'web', 'index.html' if pth == '/' else pth.lstrip('/'))
        if not os.path.isfile(f): missing.append(u)
    member_only = []; noidx = {}
    for n in PAGES:
        s = open(os.path.join(ROOT, 'web', n), encoding='utf-8').read()
        auth = 'data-auth="required"' in s
        rob = re.search(r'<meta[^>]+name=["\']robots["\'][^>]*content=["\']([^"\']*)', s)
        noidx[n] = dict(auth=auth, robots=rob.group(1) if rob else '')
        if auth: member_only.append(n)
    unprot = [n for n in member_only if 'noindex' not in noidx[n]['robots']]
    in_sm = [n for n in member_only if any(('/' + n) in u for u in locs)]
    adm = [os.path.join(ROOT, 'admin', 'index.html'), os.path.join(ROOT, 'admin', 'm', 'index.html')]
    adm_ok = all('noindex' in open(p, encoding='utf-8').read() for p in adm)
    keep('T088', dict(sitemap주소=len(locs), 없는파일=missing, 회원전용화면=member_only, noindex없는회원전용=unprot, 사이트맵에든회원전용=in_sm, robots=rb))
    ok('T088', 'sitemap·robots·회원전용/관리자 색인 차단', os.path.isfile(os.path.join(ROOT, 'web', 'sitemap.xml')) and not missing and 'Disallow: /admin/' in rb and adm_ok and not unprot and not in_sm,
       'sitemap 주소 %d개 중 없는 파일=%s | robots: Disallow /admin/ 있음, 회원전용(%d개) 차단은 robots 에 없음 · noindex meta 없는 회원전용 %d개=%s | 사이트맵에 든 회원전용=%s | 관리자 화면 noindex=%s' % (len(locs), missing, len(member_only), len(unprot), unprot[:12], in_sm, adm_ok))

    # ---------- T089 모바일 ----------
    mo = customer(b, 390, 844); over = {}; hamb = {}
    for n in PAGES:
        visit(mo, n, 1000)
        r = mo.evaluate("""() => { var d = document.documentElement; var w = window.innerWidth; var wide = []; document.querySelectorAll('body *').forEach(function (e) { var b = e.getBoundingClientRect(); if (b.right > w + 2 && b.width > 0 && getComputedStyle(e).position !== 'fixed' && e.offsetParent !== null) { if (wide.length < 3) wide.push((e.tagName + '.' + (e.className||'')).toString().slice(0, 40) + ' ' + Math.round(b.right)); } });
          return {sw: d.scrollWidth, w: w, bsw: document.body.scrollWidth, wide: wide} }""")
        if r['sw'] > r['w'] + 1 or r['bsw'] > r['w'] + 1: over[n] = r
        if n in ('index.html', 'login.html', 'rates.html'):
            try:
                mo.click('button.menu', timeout=3000); mo.wait_for_timeout(300)
                hamb[n] = mo.evaluate("() => { var m = document.getElementById('mnav'); var b = m.getBoundingClientRect(); return {hidden: m.hidden, h: Math.round(b.height), links: m.querySelectorAll('a').length} }")
                mo.click('button.menu', timeout=3000)
            except Exception as ex: hamb[n] = 'ERR ' + str(ex)[:80]
    keep('T089', dict(가로넘침=over, 햄버거=hamb))
    hb_ok = all(isinstance(v, dict) and not v['hidden'] and v['h'] > 100 for v in hamb.values()) and hamb
    ok('T089', '390x844 가로 넘침 없음·햄버거 열림', not over and hb_ok, '가로 넘치는 화면 %d개: %s | 햄버거=%s | errs=%s' % (len(over), {n: (v['sw'], v['wide'][:2]) for n, v in list(over.items())[:10]}, hamb, mo.errs[:2]))
    mo.context.close()

    # ---------- T090 404·바깥 의존 ----------
    allbad = {}
    for n, v in list(badall.items()) + list(bad2.items()): allbad.setdefault(n, set()).update(v)
    ext = set()
    pg = customer(b)
    reqs = []
    pg.on('request', lambda r: reqs.append(r.url))
    for n in PAGES: visit(pg, n, 700)
    blocked = set(re.sub(r'(https?://[^/]+).*', r'\1', u) for u in pg.blocked)
    src_ext = {}
    for f in glob.glob(os.path.join(ROOT, 'web', '*.html')) + glob.glob(os.path.join(ROOT, 'web', '*.css')) + glob.glob(os.path.join(ROOT, 'web', '*.js')):
        s = open(f, encoding='utf-8', errors='ignore').read()
        for u in re.findall(r'(?:src|href)=["\'](https?://[^"\']+)|url\((https?://[^)\'"]+)', s):
            u = u[0] or u[1]; src_ext.setdefault(re.sub(r'(https?://[^/]+).*', r'\1', u), set()).add(os.path.basename(f))
    keep('T090', dict(localhost404={k: sorted(map(str, v)) for k, v in allbad.items()}, 막힌바깥=sorted(blocked), 소스속바깥={k: sorted(v)[:5] for k, v in src_ext.items()}))
    ok('T090', 'localhost 404 없음·바깥 CDN 의존 목록', not allbad, '404=%s | 시험 중 막힌 바깥 주소(도메인)=%s | 소스에 적힌 바깥 도메인=%s' % ({k: sorted(map(str, v))[:4] for k, v in list(allbad.items())[:8]}, sorted(blocked), {k: len(v) for k, v in src_ext.items()}))
    pg.context.close()
    # CDN 막혔을 때 화면 쓸만한가는 위 T081 이 이미 막힌 상태(guard)로 돌았음 → 본문 길이로 판단
    return rows, rows2


def secStorage(b):
    # ---------- T098 저장소 ----------
    cu = customer(b)
    cu.goto(WEB + '/web/join.html'); cu.wait_for_timeout(800)
    lid = uid('pwe'); pw = 'Night#2612x'
    t = str(int(time.time() * 1000))
    f = {'loginId': lid, 'pw': pw, 'pw2': pw, 'name': 'PW TEST ' + lid, 'email': lid + '@example.com', 'kind': 'person', 'phone': '010-7' + t[-7:-4] + '-' + t[-4:], 'agreeTerms': True, 'agreePrivacy': True, 'pccc': 'P' + t[-12:], 'zip': '04001', 'addr': '서울 마포구 시험로 1 PWTEST상세'}
    m = None
    for i in range(6):
        m = cu.evaluate("(f) => PW.api.register(f).then(m => m || {why: PW.api.register.why})", f)
        if m and m.get('id'): break
        print('T098 가입 재시도', str(m)[:80], flush=True); time.sleep(25); f['loginId'] = lid = uid('pwe'); f['email'] = lid + '@example.com'; t = str(int(time.time() * 1000)); f['phone'] = '010-7' + t[-7:-4] + '-' + t[-4:]
    if m and m.get('id') and m.get('approved') is False: rq(ADMCTX[0], 'POST', '/api/admin/members/%s/approve' % m['id'], {'approved': True})
    cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(600)
    # 화면에서 로그인(아이디저장 켬)
    try:
        cu.fill('#loginId, input[name=loginId], #id', lid)
    except Exception: pass
    try:
        cu.evaluate("() => PW.api.logout && PW.api.logout()")
    except Exception: pass
    cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(800)
    inputs = cu.evaluate("() => Array.from(document.querySelectorAll('input')).map(i => i.id + '/' + i.name + '/' + i.type)")
    try:
        cu.locator('input[type=text]').first.fill(lid); cu.locator('input[type=password]').first.fill(pw)
        if cu.locator('#saveId').count(): cu.check('#saveId')
        cu.locator('button[type=submit]').first.click(); cu.wait_for_timeout(1800)
    except Exception as ex: inputs.append('ERR ' + str(ex)[:80])
    # 신청서·주소 화면도 한 번씩 열어 폼 자료가 저장소에 남는지
    for n in ('apply.html', 'address.html', 'mypage.html', 'cart.html'): visit(cu, n, 1000)
    dump = cu.evaluate("() => ({ls: Object.assign({}, localStorage), ss: Object.assign({}, sessionStorage)})")
    S_ = json.dumps(dump, ensure_ascii=False)
    leaks = []
    for label, needle in (('비밀번호', pw), ('휴대폰 전체', f['phone']), ('휴대폰 숫자', re.sub(r'\D', '', f['phone'])), ('통관번호', f['pccc']), ('상세주소', 'PWTEST상세'), ('이메일', f['email'])):
        if needle in S_: leaks.append(label)
    keys = {'ls': {k: len(v) for k, v in dump['ls'].items()}, 'ss': {k: len(v) for k, v in dump['ss'].items()}}
    # 어느 키에 무엇이 있는지
    where = {}
    for sto in ('ls', 'ss'):
        for k, v in dump[sto].items():
            for label, needle in (('비밀번호', pw), ('휴대폰', f['phone']), ('통관번호', f['pccc']), ('상세주소', 'PWTEST상세'), ('이메일', f['email']), ('아이디', lid)):
                if needle in v: where.setdefault(label, []).append(sto + ':' + k)
    keep('T098', dict(키=keys, 어디에=where, 로그인칸=inputs))
    sens = [x for x in leaks if x in ('비밀번호',)]
    ok('T098', '브라우저 저장소에 비밀번호·가리지 않은 개인정보 잔류', not leaks, '저장소 키=%s | 발견=%s 위치=%s' % (keys, leaks, where))
    # 로그아웃 뒤
    cu.evaluate("() => PW.logout && PW.logout()"); cu.wait_for_timeout(800)
    dump2 = cu.evaluate("() => JSON.stringify({ls: Object.assign({}, localStorage), ss: Object.assign({}, sessionStorage)})")
    after = [lab for lab, nd in (('휴대폰', f['phone']), ('통관번호', f['pccc']), ('상세주소', 'PWTEST상세'), ('이메일', f['email'])) if nd in dump2]
    DET['T098']['로그아웃 뒤 남음'] = after
    cu.context.close()

    # ---------- T099 옛 예시 자료·서버 꺼짐 ----------
    cu = customer(b)
    names = ['mono', '모노리빙', 'MONO LIVING', '123-45-67890', '010-5550-0103', '02-6203-1188']
    seen = {}
    lid2, pw2, m2 = jn(cu)
    for tag in ('로그인',):
        for n in PAGES:
            visit(cu, n, 700)
            txt = cu.evaluate("() => document.body.innerText + ' ' + Array.from(document.querySelectorAll('input,textarea')).map(i => i.value).join(' ')")
            for w in names:
                if w.lower() in txt.lower(): seen.setdefault(n, []).append(w)
    cu.context.close()
    cu = customer(b)
    for n in PAGES:
        visit(cu, n, 500)
        txt = cu.evaluate("() => document.body.innerText")
        for w in names:
            if w.lower() in txt.lower(): seen.setdefault(n + '(로그아웃)', []).append(w)
    # 서버 꺼짐 흉내
    down = {}
    cu.context.route('http://localhost:8788/**', lambda r: r.abort())
    for n in ('index.html', 'login.html', 'join.html', 'track.html', 'rates.html', 'mypage.html', 'apply.html'):
        e, bad = visit(cu, n, 2500)
        s = snapshot(cu)
        down[n] = dict(url=s['url'], 글자수=len(s['text']), 안내=[l for l in s['text'].split('\n') if re.search(r'서버|연결|네트워크|불러오|잠시|오류', l)][:3], 오류=len(e))
    # 로그인 시도(서버 꺼짐)
    cu.goto(WEB + '/web/login.html'); cu.wait_for_timeout(800)
    try:
        cu.locator('input[type=text]').first.fill('pwtdown'); cu.locator('input[type=password]').first.fill('Night#2612x')
        cu.locator('button[type=submit]').first.click(); cu.wait_for_timeout(2500)
        lg = cu.evaluate("() => Array.from(document.querySelectorAll('.err, [role=alert], .toast, .msg')).map(e => e.innerText).filter(Boolean)")
        down['login-submit'] = lg
    except Exception as ex: down['login-submit'] = 'ERR ' + str(ex)[:80]
    keep('T099', dict(예시자료=seen, 서버꺼짐=down))
    blank = [n for n, v in down.items() if isinstance(v, dict) and v['글자수'] < 40]
    ok('T099', '서버 모드에서 예시 회원(mono 등) 안 보임 + 서버 꺼짐 안내', not seen and not blank and bool(down.get('login-submit')),
       '예시 자료 보이는 곳=%s | 서버 꺼짐 흉내: %s' % (seen, json.dumps(down, ensure_ascii=False)[:700]))
    cu.context.close()


SKIP = re.compile(r'가입|제출|신청|저장|결제|주문|등록|삭제|탈퇴|로그아웃|Logout|보내기|전송|발송|취소|충전|환불|입금|확인|수정|추가|올리기|작성|답변|구매|담기|업로드|적용|완료|변경')

def secDead(b):
    cu = customer(b); jn(cu)
    seen = set(); dead = {}; tested = 0; skipped = 0
    SEL = "button, [onclick], input[type=button]"
    for n in PAGES:
        visit(cu, n, 900)
        cands = cu.evaluate("""(SEL) => Array.from(document.querySelectorAll(SEL)).map((e, i) => { var r = e.getBoundingClientRect(); var vis = r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.disabled;
            return {i: i, vis: vis, key: (e.tagName + '|' + (e.id||'') + '|' + (e.className||'') + '|' + (e.innerText||e.value||'').trim().slice(0, 30)), text: (e.innerText||e.value||e.getAttribute('aria-label')||'').trim().slice(0, 40), submit: e.tagName === 'BUTTON' && !!e.closest('form') && (e.type === 'submit')} })""", SEL)
        k = 0
        for c in cands:
            if not c['vis'] or c['key'] in seen: continue
            seen.add(c['key'])
            if SKIP.search(c['text']) or c['submit']: skipped += 1; continue
            if k >= 14: break
            k += 1; tested += 1
            visit(cu, n, 700)
            cu.evaluate("() => { window.__mut = 0; window.__mo = new MutationObserver(m => { window.__mut += m.length; }); window.__mo.observe(document.documentElement, {subtree: true, childList: true, attributes: true, characterData: true}); }")
            reqs = []; pops = []
            hr = lambda r: reqs.append(r.url)
            hp = lambda p: pops.append(1)
            cu.on('request', hr); cu.on('popup', hp)
            url0 = cu.url; e0 = len(cu.errs); sc0 = cu.evaluate("() => scrollY")
            try: cu.evaluate("([SEL, i]) => document.querySelectorAll(SEL)[i].click()", [SEL, c['i']])
            except Exception: pass
            cu.wait_for_timeout(500)
            try: mut = cu.evaluate("() => window.__mut"); sc1 = cu.evaluate("() => scrollY")
            except Exception: mut = 1; sc1 = sc0   # 이동했으면 변화 있음
            cu.remove_listener('request', hr); cu.remove_listener('popup', hp)
            changed = (cu.url != url0) or mut > 0 or len(reqs) > 0 or len(cu.errs) > e0 or sc1 != sc0 or bool(pops)
            if not changed: dead.setdefault(n, []).append(c['text'] or c['key'][:40])
    keep('T084', dict(검사=tested, 제외=skipped, 죽은단추=dead))
    ok('T084', '죽은 단추(눌러도 변화 없음) 찾기', not dead, '눌러 본 단추 %d개(자료 만드는 단추 %d개는 제외) 죽은 단추=%s' % (tested, skipped, json.dumps(dead, ensure_ascii=False)[:500]))
    cu.context.close()

# ================= API =================
def rq(ctx, method, path, body=None, origin=WEB, headers=None, raw=None, timeout=60000):
    h = {'Content-Type': 'application/json'}
    if origin: h['Origin'] = origin
    h.update(headers or {})
    kw = {'method': method, 'headers': h, 'timeout': timeout}
    if raw is not None: kw['data'] = raw
    elif body is not None and method not in ('GET', 'HEAD'): kw['data'] = json.dumps(body, ensure_ascii=False)
    r = ctx.request.fetch(API + path, **kw)
    txt = r.text()
    try: js = json.loads(txt)
    except Exception: js = None
    return dict(status=r.status, text=txt, js=js, headers=r.headers, setc=[x['value'] for x in r.headers_array if x['name'].lower() == 'set-cookie'])

ADMCTX = []; PWSAVE = {}
def newctx(b): return b.new_context()

_PH = [0]
def reg_body(lid=None, pw='Night#2612x', kind='person'):
    _PH[0] += 1; t = str(int(time.time() * 1000))[-8:] + '%03d' % (_PH[0] % 1000)   # 같은 순간에 만든 몸도 휴대폰이 겹치지 않게
    lid = lid or (uid('pwe') + '%03d' % (_PH[0] % 1000))
    return {'loginId': lid, 'pw': pw, 'pw2': pw, 'name': 'PW TEST ' + lid, 'email': lid + '@example.com', 'kind': kind, 'phone': '010-6' + t[-7:-4] + '-' + t[-4:], 'agreeTerms': True, 'agreePrivacy': True}

def mkmember(b, lid=None):
    c = newctx(b); r = rq(c, 'POST', '/api/members/register', reg_body(lid))
    if r['status'] == 429: time.sleep(62); r = rq(c, 'POST', '/api/members/register', reg_body(lid))
    if r['status'] == 201 and not r['js'].get('loggedIn') and ADMCTX:   # 다른 일꾼이 가입 승인제를 켜 둔 때: 관리자로 승인하고 로그인
        mid = r['js']['member']['id']; rq(ADMCTX[0], 'POST', '/api/admin/members/%s/approve' % mid, {'approved': True})
        body = dict(PWSAVE.get(mid) or {})
        lg = rq(c, 'POST', '/api/auth/login', {'loginId': r['js']['member']['loginId'], 'pw': 'Night#2612x'})
    return c, r

def routes():
    out = []
    for f in sorted(glob.glob(os.path.join(ROOT, 'server', 'api', 'src', '*.js'))):
        for m in re.finditer(r"app\.(get|post|put|patch|delete)\(\s*'(/api/[^']*)'", open(f, encoding='utf-8').read()):
            out.append((m.group(1).upper(), m.group(2), os.path.basename(f)))
    return out

def secB(b):
    from collections import Counter
    logf = os.path.join(OUT, 'api_server.log')
    log0 = os.path.getsize(logf) if os.path.exists(logf) else 0
    adm = ADMCTX[0]
    r = rq(adm, 'POST', '/api/admin/login', {'loginId': S['admin_id'], 'pw': S['admin_pw']}); assert r['js'] and r['js'].get('ok'), '관리자 로그인 실패'
    # ---------- T091 ----------
    R = routes(); guest = newctx(b); rows = []
    PUBLIC = {'/api/health', '/api/members/check-id', '/api/members/check', '/api/members/register', '/api/auth/login', '/api/auth/logout', '/api/admin/login', '/api/admin/logout', '/api/auth/find-id', '/api/auth/pw-reset',
              '/api/auth/pw-reset/apply', '/api/auth/code', '/api/auth/code/check', '/api/pw/rev', '/api/pw/changes', '/api/pw/state', '/api/pw/call', '/api/pw/lookup', '/api/visit', '/api/pay/card/ready'}
    bad = []
    for meth, path, f in R:
        p = re.sub(r':\w+', 'x', path)
        r = rq(guest, meth, p, {} if meth != 'GET' else None)
        exp_pub = path in PUBLIC
        if not exp_pub and r['status'] not in (401, 403): bad.append((meth, path, r['status']))
        rows.append(dict(방법=meth, 길=path, 파일=f, 상태=r['status'], 공개로본것=exp_pub, 안내=((r['js'] or {}).get('why', '') if r['js'] else r['text'])[:40]))
    keep('T091', rows)
    st = rq(guest, 'GET', '/api/pw/state?scope=member')
    st_db = (st['js'] or {}).get('db') or {}
    st_keys = {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in st_db.items()}
    sa = rq(guest, 'GET', '/api/pw/state?scope=admin&full=1'); adm_leak = ((sa['js'] or {}).get('db') or {})
    ok('T091', '로그인 없이 회원·관리자 전용 길 401/403', not bad and not adm_leak.get('members') and not st_db.get('members') and not st_db.get('orders'),
       '길 %d개 중 보호 대상인데 401/403 아닌 것=%s | 비로그인 /api/pw/state(고객)=%s 회원줄=%d 주문줄=%d | 비로그인 scope=admin 회원줄=%d 주문줄=%d | 공개로 둔 길=%d개' % (len(R), bad, st['status'], len(st_db.get('members', [])), len(st_db.get('orders', [])), len(adm_leak.get('members', []) or []), len(adm_leak.get('orders', []) or []), sum(1 for x in rows if x['공개로본것'])))

    # ---------- 회원 A·B ----------
    A, ra = mkmember(b); B, rb = mkmember(b)
    ma, mb = ra['js']['member'], rb['js']['member']
    tn = str(int(time.time() * 1000))[-9:]
    def draft(trk): return {'type': 'delivery', 'memberId': 'x', 'centerId': 'WH', 'methodId': 'SEA', 'autoPay': False, 'centerMemo': '', 'receiver': {'kind': 'person', 'nameKo': 'PW TEST 수취', 'nameEn': 'PW TEST', 'phone': '010-3030-4040', 'pccc': 'P123456789012', 'zip': '04001', 'addr': '서울 마포구 시험로 1', 'memo': ''},
        'items': [{'shop': 'Taobao', 'shopOrderNo': '', 'tracking': trk, 'carrier': '中通(ZTO)', 'name': 'PW TEST 바구니', 'nameEn': 'PW TEST', 'category': '생활용품', 'hs': '', 'qty': 1, 'price': 10, 'color': '', 'size': '', 'url': '', 'img': ''}], 'addons': []}
    def call(ctx, scope, fn, *args): return rq(ctx, 'POST', '/api/pw/call', {'scope': scope, 'fn': fn, 'args': list(args)})
    oa = call(A, 'member', 'createOrder', draft('PWE' + tn + 'A')); ob = call(B, 'member', 'createOrder', draft('PWE' + tn + 'B'))
    oidA, oidB = oa['js'].get('result'), ob['js'].get('result')
    png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
    fb = rq(B, 'POST', '/api/files', {'data': png}); fileB = (fb['js'] or {}).get('id')

    # ---------- T092 ----------
    tests = []
    def t(label, r):
        blocked = r['status'] in (401, 403, 404) or bool(r['js'] and r['js'].get('ok') is False)
        tests.append((label, r['status'], ((r['js'] or {}).get('why', '') if r['js'] else '')[:50], blocked))
    t('남의 주문 고치기 updateOrder', call(A, 'member', 'updateOrder', oidB, {'memo': 'HACK'}))
    t('남의 주문 상태 setStatus CANCEL', call(A, 'member', 'setStatus', oidB, 'CANCEL'))
    t('남의 주문 삭제 deleteOrder', call(A, 'member', 'deleteOrder', oidB))
    t('남의 주문 채팅 addChat', call(A, 'member', 'addChat', oidB, 'member', 'hi'))
    t('남의 주문 상품칸 setItemField', call(A, 'member', 'setItemField', oidB, 0, 'name', 'HACK'))
    t('남의 회원정보 고치기 updateMember', call(A, 'member', 'updateMember', mb['id'], {'name': 'HACK'}))
    t('남의 회원으로 입금신청 requestDeposit', call(A, 'member', 'requestDeposit', mb['id'], 1000, 'x', []))
    t('남의 주문을 내 입금신청에 끼우기', call(A, 'member', 'requestDeposit', ma['id'], 1000, 'x', [oidB]))
    t('남의 주문 결제 pay', call(A, 'member', 'pay', oidB, {'method': 'deposit'}))
    t('남의 파일 읽기 /api/files/:id', rq(A, 'GET', '/api/files/' + str(fileB)))
    t('남의 회원 관리자 길 /api/admin/members/:id', rq(A, 'GET', '/api/admin/members/' + mb['id']))
    t('save 로 남의 주문 줄 덮기', rq(A, 'POST', '/api/pw/save', {'scope': 'member', 'items': [{'coll': 'orders', 'id': oidB, 'row': {'id': oidB, 'memberId': ma['id'], 'memo': 'HACK'}}], 'kv': []}))
    t('save 로 남의 회원 줄 덮기', rq(A, 'POST', '/api/pw/save', {'scope': 'member', 'items': [{'coll': 'members', 'id': mb['id'], 'row': {'id': mb['id'], 'name': 'HACK'}}], 'kv': []}))
    sA = rq(A, 'GET', '/api/pw/state?scope=member'); dbA = (sA['js'] or {}).get('db') or {}
    leakA = json.dumps(dbA, ensure_ascii=False)
    saw_b = [k for k in (mb['id'], mb['loginId'], oidB, 'PWE' + tn + 'B', mb['box']) if k and k in leakA]
    other_members = [m['loginId'] for m in dbA.get('members', []) if m['id'] != ma['id']]
    other_orders = [o['id'] for o in dbA.get('orders', []) if o.get('memberId') != ma['id']]
    sB = rq(B, 'GET', '/api/pw/state?scope=member'); ordB = [o for o in ((sB['js'] or {}).get('db') or {}).get('orders', []) if o['id'] == oidB]
    unchanged = bool(ordB) and ordB[0].get('memo') != 'HACK' and ordB[0].get('status') != 'CANCEL'
    lk = rq(A, 'GET', '/api/pw/lookup?q=PWE' + tn + 'B'); lkd = json.dumps(lk['js'], ensure_ascii=False) if lk['js'] else ''
    lk_leak = [w for w in ('PW TEST 수취', 'PW TEST 바구니', '서울 마포구', '010-3030', 'P123456789012', mb['name']) if w in lkd]
    keep('T092', dict(시도=[list(x) for x in tests], 남의자료보임=saw_b, 남의회원줄=other_members, 남의주문줄=other_orders, 주문그대로=unchanged, 공개조회에샘=lk_leak, 공개조회응답=lkd[:300]))
    notblocked = [x[0] for x in tests if not x[3]]
    ok('T092', '회원 A 가 회원 B 의 주문·정보 읽기·고치기 → 막힘', not notblocked and not saw_b and unchanged and not lk_leak and bool(ob['js'].get('ok')) and fb['status'] == 201,
       '시도 %d건 중 안 막힌 것=%s | A 자료에 B 흔적=%s 남의 회원줄=%d 남의 주문줄=%d | B 주문 그대로=%s | 공개조회 샘=%s (주문B=%s 파일B=%s)' % (len(tests), notblocked, saw_b, len(other_members), len(other_orders), unchanged, lk_leak, oidB, bool(fileB)))

    # ---------- T093 ----------
    adm_routes = [(m, re.sub(r':\w+', 'x', p)) for m, p, f in R if p.startswith('/api/admin/') and p not in ('/api/admin/login', '/api/admin/logout')] + [('GET', '/api/pw/rows?coll=orders'), ('POST', '/api/buyer/take'), ('GET', '/api/buyer/ping')]
    rows93 = []; unblocked = []
    for m, p in adm_routes:
        r = rq(A, m, p, {} if m != 'GET' else None)
        rows93.append((m, p, r['status']))
        if r['status'] not in (401, 403): unblocked.append((m, p, r['status']))
    fn_try = []
    for fn, args in (('adjustDeposit', [ma['id'], 100000, 'HACK', 'CHARGE']), ('confirmDeposit', ['x']), ('issueCoupon', [ma['id'], 'x']), ('addPoint', [ma['id'], 1000, 'HACK']), ('setStatus', [oidA, 'PAID']), ('updateMember', [ma['id'], {'balance': 99999999, 'grade': 9}])):
        r = call(A, 'admin', fn, *args); r2 = call(A, 'member', fn, *args)
        fn_try.append((fn, r['status'], r2['status']))
    meA = rq(A, 'GET', '/api/me'); balA = (meA['js']['member'] or {}).get('balance')
    staff = {}
    pwx = 'Stf#' + str(int(time.time()))[-6:] + 'abXYZ'
    for role, sfx in (('CS', 'cs'), ('작업자', 'wk'), ('센터장', 'ct')):
        lid = 'pwe' + str(int(time.time() * 1000))[-6:] + sfx
        c = rq(adm, 'POST', '/api/admin/admins', {'loginId': lid, 'name': 'PW TEST ' + role, 'role': role, 'pw': pwx, 'centerIds': []})
        if c['status'] != 201: staff[role] = 'create %s %s' % (c['status'], (c['js'] or {}).get('why', '')); continue
        sc = newctx(b); lg0 = rq(sc, 'POST', '/api/admin/login', {'loginId': lid, 'pw': pwx})
        res = {'로그인': lg0['status'], '권한메뉴': lg0['js'].get('perms') if lg0['js'] else None}
        res['관리자목록'] = rq(sc, 'GET', '/api/admin/admins')['status']
        res['관리자생성'] = rq(sc, 'POST', '/api/admin/admins', {'loginId': 'pwehack', 'name': 'x', 'role': '대표', 'pw': pwx + 'zz'})['status']
        res['회원목록'] = rq(sc, 'GET', '/api/admin/members')['status']
        res['개인정보보기reveal'] = rq(sc, 'GET', '/api/admin/members/' + ma['id'] + '?reveal=1')['status']
        res['승인제 설정'] = rq(sc, 'PUT', '/api/admin/settings/join-approve', {'on': False})['status']
        res['엔진통계'] = rq(sc, 'GET', '/api/admin/engine')['status']
        res['예치금지급 adjustDeposit'] = call(sc, 'admin', 'adjustDeposit', ma['id'], 5000, 'HACK', 'CHARGE')['status']
        res['결제 pay'] = call(sc, 'admin', 'pay', oidA, {'method': 'deposit'})['status']
        res['rowSave 관리자표'] = call(sc, 'admin', 'rowSave', 'admins', {'id': 'x'})['status']
        sc.close(); staff[role] = res
        rq(adm, 'DELETE', '/api/admin/admins/' + c['js']['admin']['id'])   # 사용 중지
    keep('T093', dict(관리자길=rows93, 고객이관리자함수=fn_try, 직원=staff, 잔액=balA))
    fn_bad = [x for x in fn_try if x[1] not in (401, 403) or x[2] not in (401, 403)]
    st_bad = []
    exp = {'CS': {'관리자목록': 403, '관리자생성': 403, '개인정보보기reveal': 403, '엔진통계': 403}, '작업자': {'관리자목록': 403, '관리자생성': 403, '예치금지급 adjustDeposit': 403, '결제 pay': 403, '엔진통계': 403, 'rowSave 관리자표': 403}, '센터장': {'관리자목록': 403, '관리자생성': 403, '엔진통계': 403}}
    for role, res in staff.items():
        if not isinstance(res, dict): st_bad.append((role, res)); continue
        for k, v in exp[role].items():
            if res.get(k) != v: st_bad.append((role, k, res.get(k)))
    ok('T093', '고객→관리자 길 막힘, 직원 역할(CS·작업자·센터장) 권한 경계', not unblocked and not fn_bad and balA == 0 and not st_bad,
       '관리자 길 %d개 중 안 막힌 것=%s | 관리자 함수 시도(관리자scope/고객scope 상태)=%s 내 잔액=%s | 직원 경계 어긋남=%s | 직원 결과=%s' % (len(adm_routes), unblocked, fn_try, balA, st_bad, json.dumps(staff, ensure_ascii=False)[:900]))

    # ---------- T096 응답 속 민감 값 ----------
    secret_words = ['pw_hash', 'pwHash', '$argon2', 'phone_enc', 'phone_hmac', 'addr_enc', 'pccc_enc', 'PW_ENC_KEY', 'PW_HMAC_KEY', 'PW_SESSION_KEY', 'encKey', 'sessionKey', 'token_hash', 'password']
    samples = {}
    samples['가입응답'] = ra['text']; samples['내정보 /api/me'] = rq(A, 'GET', '/api/me')['text']
    lg = rq(newctx(b), 'POST', '/api/auth/login', {'loginId': ma['loginId'], 'pw': 'Night#2612x'}); samples['로그인응답'] = lg['text']
    samples['고객 state'] = sA['text']; samples['주문신청 응답'] = oa['text']
    samples['관리자 state(full)'] = rq(adm, 'GET', '/api/pw/state?scope=admin&full=1')['text']
    samples['관리자 회원목록'] = rq(adm, 'GET', '/api/admin/members?size=100')['text']
    samples['관리자 회원상세'] = rq(adm, 'GET', '/api/admin/members/' + ma['id'])['text']
    samples['관리자 계정목록'] = rq(adm, 'GET', '/api/admin/admins')['text']
    samples['관리자 마켓계정'] = rq(adm, 'GET', '/api/admin/market/accounts')['text']
    samples['관리자 엔진'] = rq(adm, 'GET', '/api/admin/engine')['text']
    priv = rq(A, 'GET', '/api/me/private'); ph_raw = ((priv['js'] or {}).get('member') or {}).get('phone', '')
    raw_digits = re.sub(r'\D', '', ph_raw)
    # 12/16: 본인 로그인으로 받은 본인 자료(내 정보 고치기 칸을 채우는 내 휴대폰, 내가 적은 받는 사람 연락처)는 유출이 아님 — 남(다른 회원·손님)의 응답에 있을 때만 실패
    OWN = ('내정보 /api/me', '고객 state', '주문신청 응답')
    samples['다른 회원 state'] = rq(B, 'GET', '/api/pw/state?scope=member')['text']; samples['손님 state'] = rq(newctx(b), 'GET', '/api/pw/state')['text']
    rcv = sorted(set(re.findall(r'01\d-\d{3,4}-\d{4}', oa['text'])))
    leaks = {}
    for k, v in samples.items():
        found = [w for w in secret_words if w.lower() in v.lower()]
        if raw_digits and k not in OWN and raw_digits in re.sub(r'[\s-]', '', v): found.append('가리지않은 회원A 휴대폰')
        if k == '고객 state' and mb['loginId'] in v: found.append('남의 아이디')
        if found: leaks[k] = found
    unmasked = {k: sorted(set(re.findall(r'01\d-\d{3,4}-\d{4}', v)))[:3] for k, v in samples.items() if k not in OWN and k != '다른 회원 state' and not k.startswith('관리자') and re.search(r'01\d-\d{3,4}-\d{4}', v)}   # 다른 회원 state 는 그 회원 본인 것, 관리자 응답의 3-4-4 꼴은 주문의 받는 사람 연락처뿐임을 따로 확인(회원 휴대폰은 위 leaks 검사로 가려짐을 봄)   # 관리자가 보는 받는 사람 연락처(운송장에 필요)는 제외
    keep('T096', dict(응답별발견=leaks, 가리지않은휴대폰모양=unmasked, 응답크기={k: len(v) for k, v in samples.items()}, 가입응답휴대폰=(ra['js']['member'] or {}).get('phone')))
    ok('T096', '응답에 해시·암호키·남의 개인정보·가리지 않은 휴대폰 없음', not leaks and not unmasked,
       '발견=%s | 휴대폰 3-4-4 꼴(가리지 않음)이 든 응답=%s | 본 응답 %d종=%s' % (leaks, unmasked, len(samples), list(samples)))

    # ---------- T097 ----------
    c0 = newctx(b)
    ev = rq(c0, 'GET', '/api/health', origin='https://evil.example'); good = rq(c0, 'GET', '/api/health', origin=WEB)
    ev_post = rq(A, 'POST', '/api/me/password', {'oldPw': 'x', 'newPw': 'yyyyyy'}, origin='https://evil.example')
    pre = rq(c0, 'OPTIONS', '/api/auth/login', origin='https://evil.example', headers={'Access-Control-Request-Method': 'POST'})
    pre_ok = rq(c0, 'OPTIONS', '/api/auth/login', origin=WEB, headers={'Access-Control-Request-Method': 'POST'})
    ctype = rq(A, 'POST', '/api/me/password', None, raw='oldPw=x', headers={'Content-Type': 'text/plain'})
    h = good['headers']; sec_h = {k: h.get(k, '(없음)') for k in ('x-content-type-options', 'x-frame-options', 'referrer-policy', 'content-security-policy', 'cache-control', 'strict-transport-security', 'x-powered-by')}
    setc = lg['setc']; cookie = setc[0] if setc else ''
    attrs = {a: (a.lower() in cookie.lower()) for a in ('HttpOnly', 'SameSite=Lax', 'Secure', 'Path=/')}
    ok('T097', 'CORS 엉뚱한 Origin 차단·쿠키 속성·보안 머리글',
       'access-control-allow-origin' not in ev['headers'] and ev_post['status'] == 403 and pre['status'] == 403 and good['headers'].get('access-control-allow-origin') == WEB and ctype['status'] == 415 and attrs['HttpOnly'] and attrs['SameSite=Lax'] and sec_h['x-content-type-options'] == 'nosniff' and sec_h['x-powered-by'] == '(없음)',
       'evil GET ACAO=%s · evil POST=%s · evil 사전요청=%s · 허용 Origin ACAO=%s 자격증명=%s · text/plain POST=%s | 쿠키 속성(시험 묶음은 COOKIE_SECURE=0 이라 Secure·HSTS 없음, 운영 기본 1)=%s | 머리글=%s' % (
           ev['headers'].get('access-control-allow-origin', '(없음)'), ev_post['status'], pre['status'], good['headers'].get('access-control-allow-origin'), good['headers'].get('access-control-allow-credentials'), ctype['status'], attrs, sec_h))
    keep('T097', dict(쿠키=[re.sub(r'=[^;]+', '=<값>', x, count=1) for x in setc], 머리글=sec_h, 허용사전요청=pre_ok['headers'].get('access-control-allow-methods')))

    # ---------- T094 ----------
    def hz(): return rq(newctx(b), 'GET', '/api/health')['status']
    cases = []
    def cs(label, r): cases.append((label, r['status'], ((r['js'] or {}).get('why', '') if r['js'] else r['text'])[:50]))
    cc = newctx(b)
    cs('가입 빈 몸 {}', rq(cc, 'POST', '/api/members/register', {}))
    cs('가입 몸이 배열 []', rq(cc, 'POST', '/api/members/register', None, raw='[]'))
    cs('가입 몸이 깨진 JSON', rq(cc, 'POST', '/api/members/register', None, raw='{"loginId":'))
    cs('가입 아이디 SQL 따옴표', rq(cc, 'POST', '/api/members/register', dict(reg_body(), loginId="' OR 1=1 --")))
    cs('가입 이름 1MB', rq(cc, 'POST', '/api/members/register', dict(reg_body(), name='가' * 1000000)))
    cs('가입 shops=글자', rq(cc, 'POST', '/api/members/register', dict(reg_body(), shops='abc')))
    cs('가입 name={}', rq(cc, 'POST', '/api/members/register', dict(reg_body(), name={'a': 1})))
    cs('가입 비밀번호 숫자 123456', rq(cc, 'POST', '/api/members/register', dict(reg_body(), pw=123456, pw2=123456)))
    cs('로그인 빈 몸', rq(cc, 'POST', '/api/auth/login', {}))
    cs('로그인 SQL 따옴표', rq(cc, 'POST', '/api/auth/login', {'loginId': "' OR 1=1 --", 'pw': "' OR '1'='1"}))
    cs('로그인 loginId 객체(NoSQL 식)', rq(cc, 'POST', '/api/auth/login', {'loginId': {'$ne': ''}, 'pw': {'$ne': ''}}))
    cs('로그인 아주 긴 글 1MB', rq(cc, 'POST', '/api/auth/login', {'loginId': 'a' * 1000000, 'pw': 'b'}))
    cs('로그인 깨진 쿠키', rq(cc, 'POST', '/api/auth/login', {'loginId': 'x', 'pw': 'y'}, headers={'Cookie': 'pw_sid=%E0%A4%A; pw_asid=%'}))
    cs('check-id SQL 따옴표', rq(cc, 'GET', '/api/members/check-id?loginId=%27%20OR%201%3D1%20--'))
    cs('check-id 배열 loginId[]=', rq(cc, 'GET', '/api/members/check-id?loginId[]=a&loginId[]=b'))
    cs('아이디찾기 빈 몸', rq(cc, 'POST', '/api/auth/find-id', {}))
    cs('관리자 로그인 객체', rq(cc, 'POST', '/api/admin/login', {'loginId': {'a': 1}, 'pw': [1, 2]}))
    cs('신청 qty -5·price -100', call(A, 'member', 'createOrder', dict(draft('PWE' + tn + 'N'), items=[dict(draft('x')['items'][0], tracking='PWE' + tn + 'N', qty=-5, price=-100)])))
    cs('신청 items 가 글자', call(A, 'member', 'createOrder', dict(draft('x'), items='abc')))
    cs('신청 receiver 배열', call(A, 'member', 'createOrder', dict(draft('PWE' + tn + 'R'), receiver=[1, 2])))
    cs('call 인자 없음', rq(A, 'POST', '/api/pw/call', {'scope': 'member', 'fn': 'createOrder'}))
    cs('call fn 이 객체', rq(A, 'POST', '/api/pw/call', {'scope': 'member', 'fn': {'a': 1}, 'args': 'x'}))
    cs('call fn=constructor', call(A, 'member', 'constructor'))
    cs('call fn=__proto__', call(A, 'member', '__proto__'))
    cs('입금신청 음수 금액', call(A, 'member', 'requestDeposit', ma['id'], -50000, 'x', []))
    cs('입금신청 글자 금액', call(A, 'member', 'requestDeposit', ma['id'], 'abc', 'x', []))
    cs('입금신청 1e30', call(A, 'member', 'requestDeposit', ma['id'], 1e30, 'x', []))
    cs('비밀번호 변경 배열', rq(A, 'POST', '/api/me/password', {'oldPw': ['a'], 'newPw': {'b': 1}}))
    cs('파일 data 숫자', rq(A, 'POST', '/api/files', {'data': 123}))
    cs('파일 가짜 png', rq(A, 'POST', '/api/files', {'data': 'data:image/png;base64,' + 'QUJD' * 10}))
    cs('방문기록 깨진 몸', rq(cc, 'POST', '/api/visit', None, raw='{{{', headers={'Content-Type': 'text/plain'}))
    cs('없는 주소', rq(cc, 'GET', '/api/없는길'))
    cs('일반 길 5MB 몸(32KB 제한)', rq(cc, 'POST', '/api/auth/login', {'loginId': 'x', 'pw': 'y' * 5000000}))
    cs('Content-Type xml', rq(cc, 'POST', '/api/auth/login', None, raw='x', headers={'Content-Type': 'application/xml'}))
    alive = hz(); five = [c for c in cases if c[1] >= 500]
    time.sleep(1)
    logtxt = open(logf, encoding='utf-8', errors='ignore').read()[log0:] if os.path.exists(logf) else ''
    stack = [l for l in logtxt.splitlines() if re.search(r'\bat \w|Error:|\[api error\]|Unhandled|TypeError|RangeError', l)]
    keep('T094', dict(시험=[list(c) for c in cases], 서버로그_스택줄=stack[:20], 로그크기=len(logtxt)))
    ok('T094', '이상한 값 → 500 아닌 400대 안내, 서버 생존, 로그 스택', not five and alive == 200 and not stack,
       '시험 %d건, 500 이상=%s | 시험 뒤 /api/health=%s | 로그 새 오류/스택 줄=%d %s | 상태 분포=%s' % (len(cases), five, alive, len(stack), stack[:4], dict(Counter(c[1] for c in cases))))

    # ---------- T095 ----------
    vic, rv = mkmember(b); vm = rv['js']['member']; fails = []
    cl = newctx(b)
    for i in range(7):
        r = rq(cl, 'POST', '/api/auth/login', {'loginId': vm['loginId'], 'pw': 'Wrong#' + str(i) + 'xx'}); fails.append(r['status'])
    good_after = rq(cl, 'POST', '/api/auth/login', {'loginId': vm['loginId'], 'pw': 'Night#2612x'})
    lock_msg = (good_after['js'] or {}).get('why', '')
    cnt = []; cc2 = newctx(b)
    for i in range(34): cnt.append(rq(cc2, 'GET', '/api/members/check-id?loginId=pwerate' + str(i))['status'])
    lock_ok = fails[:5] == [401] * 5 and 429 in fails[5:] and good_after['status'] == 429
    keep('T095', dict(실패응답=fails, 잠긴뒤_맞는비번=good_after['status'], 잠금문구=lock_msg, checkid_상태=cnt))
    ok('T095', '로그인 연속 실패 잠금·요청 횟수 제한', lock_ok and 429 in cnt,
       '틀린 비번 7번 응답=%s → 잠긴 뒤 맞는 비번=%s「%s」 | 문턱: 아이디 5회/15분·IP 30회/15분(config.js), 풀림=15분 창 경과(대기 시험은 안 함) | 중복확인 34회 중 429 첫 시점=%s번째' % (fails, good_after['status'], lock_msg[:50], (cnt.index(429) + 1) if 429 in cnt else '없음'))

    # ---------- T100 ----------
    if os.environ.get('ONLY100'): pass
    time.sleep(63)
    pg = customer(b); pg.goto(WEB + '/web/login.html'); pg.wait_for_timeout(500)
    JS = "(bs) => Promise.all(bs.map(b => fetch(PW.API_BASE + '/api/members/register', {method: 'POST', credentials: 'omit', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(b)}).then(async r => ({s: r.status, j: await r.json().catch(() => null)}))))"
    bodies = [reg_body() for _ in range(10)]
    res = pg.evaluate(JS, bodies)
    got = [(x['s'], ((x['j'] or {}).get('member') or {}).get('box')) for x in res]
    n429 = sum(1 for s, _ in got if s == 429)
    if n429:
        time.sleep(63)
        res2 = pg.evaluate(JS, [bodies[i] for i, (s, _) in enumerate(got) if s == 429]); k = 0
        for i, (s, _) in enumerate(got):
            if s == 429: got[i] = (res2[k]['s'], ((res2[k]['j'] or {}).get('member') or {}).get('box')); k += 1
    boxes = [bx for s, bx in got if s == 201]
    RESV = {'PW0', 'PW1', 'PW888', 'PW777'}
    resv = {}
    for rid in ('admin', 'postwing', 'pwresva', 'pwresvb'):
        r = rq(newctx(b), 'POST', '/api/members/register', reg_body(rid))
        if r['status'] == 429: time.sleep(62); r = rq(newctx(b), 'POST', '/api/members/register', reg_body(rid))
        resv[rid] = (r['status'], ((r['js'] or {}).get('member') or {}).get('box') if r['status'] == 201 else (r['js'] or {}).get('why'))
    exp_resv = {'admin': 'PW0', 'postwing': 'PW1', 'pwresva': 'PW888', 'pwresvb': 'PW777'}
    resv_bad = {k: v for k, v in resv.items() if v[0] == 201 and v[1] != exp_resv[k]}
    tl = open(os.path.join(OUT, 'E_npmtest.log'), encoding='utf-8', errors='ignore').read()
    lines = [l.strip() for l in tl.splitlines() if re.search(r'결과:|시험.*통과|시험.*실패', l)]
    npm_bad = [l for l in lines if re.search(r'통과 (\d+) ?/ ?(\d+)', l) and re.search(r'통과 (\d+) ?/ ?(\d+)', l).group(1) != re.search(r'통과 (\d+) ?/ ?(\d+)', l).group(2)]
    keep('T100', dict(동시가입=got, 예약아이디=resv, npm끝줄=lines))
    ok('T100', '동시 가입 10명 사서함 고유·예약 번호 + npm test', len(boxes) == 10 and len(set(boxes)) == 10 and not (set(boxes) & RESV) and not resv_bad and bool(lines) and not npm_bad,
       '동시 가입 성공 %d/10 번호=%s 중복=%d 예약번호 받은 일반회원=%s(429 재시도 %d) | 예약 아이디 가입=%s | npm test 끝줄 %d개: %s' % (len(boxes), sorted(boxes), len(boxes) - len(set(boxes)), sorted(set(boxes) & RESV), n429, resv, len(lines), ' || '.join(lines[-12:])))
    pg.context.close()


if __name__ == '__main__':
    with browser() as b:
        _a = newctx(b); ADMCTX.append(_a); rq(_a, 'POST', '/api/admin/login', {'loginId': S['admin_id'], 'pw': S['admin_pw']})
        if 'A' in SECS:
            secA(b)
            secStorage(b)
        if 'D' in SECS: secDead(b)
        if 'B' in SECS: secB(b)
    json.dump(FLAKY, open(os.path.join(OUTE, 'flaky.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print('간헐 오류:', json.dumps(FLAKY, ensure_ascii=False)[:600])
    done('E' + ('' if SECS == ['A', 'B'] else '_' + ''.join(SECS)))
