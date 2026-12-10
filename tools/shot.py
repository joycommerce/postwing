"""화면 검사: python tools/shot.py <쪽이름.html[?질의]> [로그인아이디] [--do "자바스크립트"]
http://localhost:8790/web/ 에서 연다(먼저 C:\포스트윙 에서 python -m http.server 8790 --bind 127.0.0.1, 끝나면 끔).
PC(1440)·모바일(390) 전체 캡처를 tools/out/ 에 남기고, 콘솔 오류·가로 넘침·깨진 링크를 출력한다."""
import sys, os, re
from playwright.sync_api import sync_playwright
args = sys.argv[1:]; do = None
if '--do' in args: i = args.index('--do'); do = args[i + 1]; del args[i:i + 2]
page_name = args[0]; login = args[1] if len(args) > 1 else None
BASE = 'http://localhost:8790/web/'; OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
slug = re.sub(r'[^\w가-힣]+', '_', page_name).strip('_')
with sync_playwright() as p:
    b = p.chromium.launch(channel='msedge'); bad = 0
    for w, tag, scale in [(1440, 'pc', 1), (390, 'm', 2)]:
        ctx = b.new_context(viewport={'width': w, 'height': 900}, device_scale_factor=scale); pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append('오류: ' + str(e))); pg.on('console', lambda m: errs.append('콘솔: ' + m.text) if m.type == 'error' else None)
        pg.on('requestfailed', lambda r: errs.append('못 불러옴: ' + r.url))
        pg.on('response', lambda r: errs.append('404: ' + r.url) if r.status == 404 else None)
        if login:
            pg.goto(BASE + 'login.html'); pg.wait_for_timeout(300); pg.evaluate(f"PW.login('{login}')")
        pg.goto(BASE + page_name); pg.wait_for_timeout(1200)
        if do: pg.evaluate(do); pg.wait_for_timeout(600)
        sw = pg.evaluate('document.documentElement.scrollWidth')
        if sw > w + 1:
            errs.append(f'가로 넘침: {sw}px > {w}px → ' + str(pg.evaluate("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).slice(0,5).map(e=>e.tagName+'.'+e.className)")))
        path = os.path.join(OUT, f'{slug}_{tag}.png'); pg.screenshot(path=path, full_page=True)
        print(f'[{tag}] {pg.url} → {path}'); [print('  ', e) for e in errs]; bad += len(errs); ctx.close()
    print('검사 결과:', '문제 없음' if not bad else f'문제 {bad}건'); b.close()
