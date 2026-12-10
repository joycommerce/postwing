"""통합 시험: 고객 신청서 접수(화면) → 관리자 입고·운임 청구(자료 함수, 관리자 탭) → 고객 결제(화면) → 출고 → 고객 화면 확인.
python tools/e2e.py  (시험 서버 필요: python -m http.server 8790 --bind 127.0.0.1, 끝나면 끔). 끝에 '통합 시험: N/N 통과'."""
import os, sys
from playwright.sync_api import sync_playwright
B='http://localhost:8790'; OUT=os.path.join(os.path.dirname(__file__),'out','e2e'); os.makedirs(OUT,exist_ok=True)
res=[]
def ok(name,cond,extra=''):
    res.append(bool(cond)); print(('통과' if cond else '실패'),'|',name,'|',extra,flush=True)
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge'); ctx=b.new_context(viewport={'width':1440,'height':900})
    errs=[]
    cu=ctx.new_page(); cu.on('pageerror',lambda e:errs.append('고객:'+str(e))); cu.on('dialog',lambda d:d.accept())
    ad=ctx.new_page(); ad.on('pageerror',lambda e:errs.append('관리자:'+str(e)))
    # 0. 처음 상태로
    cu.goto(B+'/web/login.html'); cu.wait_for_timeout(500); cu.evaluate("localStorage.removeItem('pw_v2'); sessionStorage.clear()"); cu.reload(); cu.wait_for_timeout(500)
    # 1. 로그인(화면)
    cu.fill('input[type=text], input:not([type])','mono') if cu.locator('input[type=text]').count() else None
    cu.locator('input').first.fill('mono'); cu.locator('input[type=password]').first.fill('x'); cu.locator('button[type=submit], form button').first.click(); cu.wait_for_timeout(900)
    ok('로그인 뒤 마이페이지로 이동','mypage.html' in cu.url,cu.url)
    before=cu.evaluate("PW.myOrders(PW.me().id).length")
    # 2. 신청서(화면): 받을 곳 로켓그로스
    cu.goto(B+'/web/apply.html'); cu.wait_for_timeout(900)
    # 새 신청서(아름 구성): 유의사항 동의 → 운송방식 → 받을 곳 → 받는 사람 → 상품 줄(칸 이름은 placeholder)
    cu.check('#agree'); cu.evaluate("document.querySelector('input[name=method][value=SEA]').click()")
    cu.evaluate("document.querySelector('input[name=dest][value=ROCKET]').click()"); cu.wait_for_timeout(300)
    cu.select_option('#d_centerName',index=1); cu.fill('#d_bookingNo','12345678')
    cu.fill('#r_phone','01062031188')
    row=cu.locator('#items .it').first
    def fill_ph(ph,val): row.locator(f"input[placeholder='{ph}'], input[aria-label='{ph}']").first.fill(val)
    fill_ph('트래킹번호(Tracking No)','E2E'+'7788990011')
    row.locator("select[data-k='customsId']").select_option(label='[목록통관] 생활용품> 수납 바구니')
    fill_ph('상품명 영문','Storage basket'); fill_ph('수량','10'); fill_ph('단가(¥)','32'); fill_ph('색상','white'); fill_ph('사이즈','free')
    fill_ph('이미지URL','https://postwing.co.kr/img/og-logo.png'); fill_ph('쿠팡 상품 바코드','S0012345678')
    cu.screenshot(path=OUT+'/1_apply.png',full_page=True)
    cu.locator("button:text-is('접수신청')").first.click(); cu.wait_for_timeout(1500)
    oid=cu.evaluate("(()=>{const l=PW.myOrders(PW.me().id); return l.length?l[0].id:null})()")
    after=cu.evaluate("PW.myOrders(PW.me().id).length"); o=cu.evaluate(f"PW.order('{oid}')")
    ok('접수 신청으로 주문 1건 생김',after==before+1,f'{oid} {o and o["status"]}')
    ok('상태 접수신청·받을 곳 로켓그로스 저장',o and o['status']=='REQ' and (o.get('dest') or {}).get('type')=='ROCKET',str((o or {}).get('dest')))
    ok('접수 뒤 주문 상세로 이동','order.html' in cu.url,cu.url)
    # 3. 관리자 탭: 관리자 화면이 이 주문을 읽는가 + 입고 스캔
    ad.goto(B+'/admin/#/order/all?no='+oid); ad.wait_for_timeout(1200)   # 4차: 조건 없이 열면 빈 목록(아름 실측) → 주문번호로 검색해서 봄
    ok('관리자 화면에 새 주문번호가 보임',oid in ad.content(),oid)
    r=ad.evaluate("PW.load(); JSON.stringify(PW.scanInbound({tracking:'E2E7788990011', weight:8.2, rack:'A-001', worker:'王芳'}).kind)")
    cu.wait_for_timeout(1200); cu.goto(B+'/web/mypage.html'); cu.wait_for_timeout(900)
    st=cu.evaluate(f"PW.order('{oid}').status"); ok('입고 스캔 뒤 고객 쪽 상태 입고완료',st=='IN_DONE',f'{r} {st}')
    ok('마이페이지 목록에 입고완료 표시','입고완료' in cu.inner_text('main'))
    # 4. 관리자: 포장 → 운임 청구
    ad.evaluate(f"PW.load(); PW.startPack('{oid}','王芳'); PW.addCharge('{oid}',{{type:'SHIP', boxes:[{{w:8.2,l:60,wd:40,h:40}}]}})")
    cu.reload(); cu.wait_for_timeout(900); due=cu.evaluate(f"PW.due(PW.order('{oid}'))"); st=cu.evaluate(f"PW.order('{oid}').status")
    ok('운임 청구 뒤 결제대기·낼 돈 생김',st=='PAY_WAIT' and due>0,f'{st} {due}')
    ok('위 회원 정보 줄에 미결제 표시','미결제' in cu.inner_text('.util'))
    # 5. 고객: 결제(화면, 예치금)
    cu.goto(B+f'/web/pay.html?id={oid}'); cu.wait_for_timeout(900); bal0=cu.evaluate("PW.me().balance")
    cu.screenshot(path=OUT+'/2_pay.png',full_page=True)
    full=cu.locator("button:has-text('예치금 전액 사용'), label:has-text('예치금 전액 사용')")   # 새 결제 화면: 예치금 전액 사용을 먼저 누름
    if full.count(): full.first.click(); cu.wait_for_timeout(300)
    cu.locator('#useAll').click(); cu.wait_for_timeout(300); cu.locator('#payBtn').click(); cu.wait_for_timeout(500); cu.locator('#payGo').click(); cu.wait_for_timeout(1200)
    st=cu.evaluate(f"PW.order('{oid}').status"); bal1=cu.evaluate("PW.me().balance")
    ok('예치금 결제 뒤 결제완료·잔액 차감',st=='PAID' and bal0-bal1==due,f'{st} {bal0}->{bal1} (청구 {due})')
    # 6. 관리자: 출고 스캔 → 출고완료
    r=ad.evaluate(f"PW.load(); JSON.stringify([PW.scanOut('{oid}',{{krTracking:'684000111222',krCarrier:'CJ대한통운'}}), PW.shipOut('{oid}','관리자')])")
    cu.goto(B+f'/web/order.html?id={oid}'); cu.wait_for_timeout(900); st=cu.evaluate(f"PW.order('{oid}').status")
    ok('출고 뒤 상태 출고완료',st=='OUT_DONE',r)
    t=cu.inner_text('main'); ok('주문 상세에 국내 운송장 번호 표시','684000111222' in t)
    ok('관리자 주문 화면에 받을 곳(로켓그로스) 표시','로켓' in ad.inner_text('body'))
    ok('주문 상세에 받을 곳·예약번호 표시','로켓그로스' in t and '12345678' in t)
    cu.screenshot(path=OUT+'/3_order_done.png',full_page=True)
    # 7. 배송 조회(로그아웃 상태) · 알림함
    cu.goto(B+'/web/inbox.html'); cu.wait_for_timeout(700); ok('알림함에 이 주문 알림',oid in cu.inner_text('main'))
    cu.evaluate("PW.logout()"); cu.goto(B+'/web/track.html?q=E2E7788990011'); cu.wait_for_timeout(900); t=cu.inner_text('main')
    ok('로그아웃 상태 배송 조회: 출고완료 보이고 이름은 안 보임','684000111222' in t and '모노리빙' not in t)
    cu.screenshot(path=OUT+'/4_track.png',full_page=True)
    ok('화면 오류 없음',not errs,'; '.join(errs)[:300])
    b.close()
print(f'통합 시험: {sum(res)}/{len(res)} 통과')
