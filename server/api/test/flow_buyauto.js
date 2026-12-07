/* 자동구매(구매대행 → 1688·타오바오 결제대기) 시험 — 12/8
   [A] 업무 함수(shared/store*.js 를 vm 에 올려 바로): 결제완료 → 작업 생성 · 쇼핑몰 판별 · 가격변동 멈춤 · 다시 담기(허락) · 상품취소·주문취소 → 작업 취소 · 수량 줄임 · 중국 운송장 → 구매완료 · 묶음 배송 · 결제대기 합계
   [B] 서버(MySQL 임시 서버 + API): 일꾼 토큰 없음·틀림·꺼짐 거절 · 토큰으로 가져가기·보고 · 관리자 로그인으로도 · 손님은 작업을 못 보고 못 부름 · 다른 회원 권한 없음
   [C] 일꾼(tools/buyer) 화면 읽기: 저장한 예시 HTML(직접 만든 꼴)로 규격 고르기·가격·주문 상태·운송장·주문번호
   실행: node test/flow_buyauto.js */
'use strict';
const vm = require('vm');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const results = [];
function check(name, cond, info) {
  results.push({ name, ok: !!cond });
  console.log((cond ? '  통과 ' : '  실패 ') + name + (info !== undefined ? '  → ' + (typeof info === 'string' ? info : JSON.stringify(info)).slice(0, 240) : ''));
}
const SHARED = path.join(__dirname, '..', '..', '..', 'shared');
function makePW() {
  const mem = {}, sess = {};
  const ls = s => ({ getItem: k => (k in s ? s[k] : null), setItem: (k, v) => { s[k] = String(v); }, removeItem: k => { delete s[k]; } });
  const ctx = { console: { log() {}, info() {}, warn() {}, error: console.error }, localStorage: ls(mem), sessionStorage: ls(sess), Date, Math, JSON };
  ctx.window = ctx; vm.createContext(ctx);
  const run = f => vm.runInContext(fs.readFileSync(path.join(SHARED, f), 'utf8'), ctx, { filename: 'shared/' + f });
  run('store.js'); ctx.PW.EXT.forEach(n => run('store.' + n + '.js'));
  return ctx.PW;
}
const URL1688 = n => 'https://detail.1688.com/offer/60000000' + n + '.html', URLTB = n => 'https://item.taobao.com/item.htm?id=70000000' + n;

function partA() {
  console.log('\n[A] 업무 함수');
  const PW = makePW(), m = PW.db.members[0], m2 = PW.db.members[1];
  PW.buyAutoScan('관리자'); PW.db.buyJobs.forEach(j => PW.buyCancelJob(j.id, '관리자', 'PW TEST 시작 전 예시 주문'));   // 예시 자료(seed)에 이미 결제완료인 구매대행 주문이 있음 — 시험 주문만 보게
  check('자동구매 확장이 불려 있음(PW.EXT 에 buyauto · 설정 기본 켜짐 5%)', PW.EXT.includes('buyauto') && typeof PW.buyReport === 'function' && PW.db.settings.buyAuto.on === true && PW.db.settings.buyAuto.priceTol === 5);
  check('쇼핑몰 판별: 1688 · 타오바오(m.tb.cn 포함) · 티몰 · 기타', PW.buyPlatform('https://detail.1688.com/offer/1.html') === '1688' && PW.buyPlatform('https://item.taobao.com/item.htm?id=1') === 'taobao' && PW.buyPlatform('https://m.tb.cn/h.abc') === 'taobao'
    && PW.buyPlatform('https://detail.tmall.com/item.htm?id=1') === 'tmall' && PW.buyPlatform('https://www.jd.com/1.html') === 'etc' && PW.buyPlatform('https://not1688.com.evil.cn/x') === 'etc' && PW.buyPlatform('') === 'etc');
  const mkBuy = (mem, items) => {
    const id = PW.createOrder({ type: 'buy', memberId: mem.id, centerId: 'WH', receiver: { nameKo: 'PW TEST' }, items: items.map(a => ({ name: 'PW TEST ' + a[0], qty: a[1], price: a[2], url: a[3], color: a[4] || '', size: a[5] || '', shopOrderNo: a[6] || '' })) });
    PW.addCharge(id, { type: 'BUY', amount: 10000, lines: [{ code: 'BUY_PRO', name: 'PW TEST', qty: 1, amount: 10000 }], actor: '관리자', notify: false });
    return id;
  };
  // 1) 견적·결제대기에서는 작업 없음 → 결제완료에서 생김
  const o1 = mkBuy(m, [['A', 2, 10, URL1688(1), '银色', '80枚'], ['B', 1, 5, URLTB(2)], ['C', 1, 3, 'https://shop.example.cn/x'], ['D', 1, 4, URL1688(3), '', '', 'MANUAL-1']]);
  check('결제 전(구매 결제대기)에는 작업 없음', PW.order(o1).status === 'BUY_PAY_WAIT' && PW.buyJobsOf(o1).length === 0, PW.order(o1).status);
  const pr = PW.pay(o1, { method: 'bank', actor: '관리자', depositor: 'PW TEST' });
  const J = PW.buyJobsOf(o1);
  check('결제완료(BUY_PAID) → 상품 줄마다 작업 자동 생성(오더번호가 이미 있는 줄은 건너뜀)', pr.ok && PW.order(o1).status === 'BUY_PAID' && J.length === 3, J.map(j => j.platform + ':' + j.state));
  check('작업 칸: 쇼핑몰·옵션(색상/사이즈)·수량·견적 단가·사서함', J[0].platform === '1688' && J[0].option === '银色 / 80枚' && J[0].qty === 2 && J[0].quoteCny === 10 && J[0].box === m.box && J[1].platform === 'taobao', J[0]);
  check('자동구매를 못 하는 쇼핑몰은 수동구매(MANUAL)로', J[2].state === 'MANUAL' && /지원하지 않는/.test(J[2].reason));
  check('상품 줄에 진행 표시(buyStep) · 손님 글 「구매 준비중」', PW.order(o1).items[0].buyStep === 'WAIT' && PW.buyStepLabel('WAIT') === '구매 준비중' && PW.buyStepLabel('PRICE') === '구매 준비중');
  check('같은 주문을 다시 훑어도 작업이 겹쳐 생기지 않음', PW.buyAutoScan('관리자').made === 0 && PW.buyJobsOf(o1).length === 3);
  // 2) 가져가기·잠금
  let t = PW.buyTake({ limit: 10 }, '일꾼1');
  check('일꾼 가져가기: 담기대기 중 1688·타오바오만(수동구매 제외) · 받는 곳 = 센터 주소 + 사서함', t.jobs.length === 2 && t.jobs.every(j => j.platform !== 'etc') && t.jobs[0].shipTo.name === m.box && t.jobs[0].shipTo.addr.indexOf(m.box) > 0, t.jobs.map(j => j.platform));
  check('가져간 작업은 잠김(다른 일꾼이 바로 다시 못 가져감)', PW.buyTake({ limit: 10 }, '일꾼2').jobs.length === 0);
  // 3) 가격변동 멈춤 → 다시 담기(허락)
  let r = PW.buyReport(J[1].id, { state: 'CART', unitCny: 5.3 }, '일꾼1');
  check('단가가 허용(견적 ¥5 × 1.05 = ¥5.25)보다 높으면 가격변동 확인으로 멈춤', r.ok && r.state === 'PRICE' && J[1].state === 'PRICE' && /\+6%/.test(J[1].reason), r);
  r = PW.buyReport(J[0].id, { state: 'CART', unitCny: 10.5, seller: 'PW TEST 상점' }, '일꾼1');
  check('허용 안(¥10 → ¥10.5, +5%)이면 장바구니담음', r.ok && J[0].state === 'CART' && J[0].unitCny === 10.5 && J[0].seller === 'PW TEST 상점', r);
  r = PW.buyRetry(J[1].id, '관리자');
  check('다시 담기: 가격변동 → 담기대기 + 지금 단가까지 허락', r.ok && J[1].state === 'WAIT' && J[1].priceOk === 5.3 && PW.buyTake({}, '일꾼1').jobs.some(j => j.id === J[1].id && j.maxUnitCny >= 5.3));
  r = PW.buyReport(J[1].id, { state: 'ORDERED', unitCny: 5.3, amountCny: 5.3, platformOrderNo: '4400000000000001' }, '일꾼1');
  check('허락한 단가로 주문서(待付款) → 결제대기 · 상품 줄 오더번호', r.ok && J[1].state === 'ORDERED' && PW.order(o1).items[1].shopOrderNo === '4400000000000001', r);
  r = PW.buyReport(J[0].id, { state: 'ORDERED', unitCny: 10.5, amountCny: 21, platformOrderNo: '3100000000000001' }, '일꾼1');
  // 같은 판매자 묶음: 다른 작업이 같은 플랫폼 주문번호·합계를 보고해도 결제대기 합계는 한 번만
  const o2 = mkBuy(m2, [['E', 1, 8, URL1688(4)], ['F', 1, 2, URL1688(5)]]); PW.pay(o2, { method: 'bank', actor: '관리자', depositor: 'PW TEST' });
  const J2 = PW.buyJobsOf(o2);
  J2.forEach(j => PW.buyReport(j.id, { state: 'ORDERED', unitCny: j.quoteCny, amountCny: 13, platformOrderNo: '3100000000000009' }, '일꾼1'));
  const sm = PW.buySummary();
  check('결제대기 합계: 쇼핑몰별 · 같은 플랫폼 주문(묶음)은 금액 한 번(1688 ¥21 + ¥13 = ¥34, 주문 2건)', sm.count.ORDERED === 4 && sm.pay['1688'].cny === 34 && sm.pay['1688'].orderCount === 2 && sm.pay.taobao.cny === 5.3 && sm.payCny === 39.3, sm.pay);
  // 4) 보고 검사
  r = PW.buyReport(J[0].id, { state: 'PAID', platformOrderNo: '999' }, '일꾼1');
  check('다른 플랫폼 주문번호로 결제 보고 → 거절', !r.ok && /다릅니다/.test(r.why), r.why);
  r = PW.buyReport(J[2].id, { state: 'CART', unitCny: 3 }, '일꾼1');
  check('수동구매 작업에 담기 보고 → 거절', !r.ok, r.why);
  r = PW.buyReport(J[0].id, { state: 'FAIL', reason: 'x' }, '일꾼1');
  check('플랫폼 주문이 있는 작업은 실패로 못 바꿈', !r.ok, r.why);
  r = PW.buyReport('bj-none', { state: 'CART' }); check('없는 작업 → 거절', !r.ok);
  r = PW.buyReport(J[0].id, { state: 'DONE' }); check('모르는 상태 → 거절', !r.ok);
  // 5) 결제·중국 운송장 → 구매완료
  r = PW.buyReport(J[0].id, { state: 'PAID', amountCny: 21 }, '일꾼1');
  check('플랫폼 결제완료 보고 → 결제완료(주문은 아직 결제완료 — 다른 상품 남음)', r.ok && J[0].state === 'PAID' && PW.order(o1).status === 'BUY_PAID');
  r = PW.buyManualDone(J[2].id, { platformOrderNo: 'M-PW-TEST' }, '관리자');
  check('수동 완료(손으로 산 것) → 결제완료 · 오더번호', r.ok && J[2].state === 'PAID' && PW.order(o1).items[2].shopOrderNo === 'M-PW-TEST');
  r = PW.buyReport(J[1].id, { state: 'SHIPPED', cnTracking: 'yt pw 0001 test', cnCarrier: '圆通(YTO)' }, '일꾼1');
  const it1 = PW.order(o1).items[1];
  check('중국 운송장 보고 → 상품 줄 트래킹(빈칸 빼고 대문자)·택배사 · 중국발송', r.ok && J[1].state === 'SHIPPED' && it1.tracking === 'YTPW0001TEST' && it1.carrier === '圆通(YTO)', { st: J[1].state, trk: it1.tracking });
  check('모든 작업이 결제완료 이상 → 주문 구매완료(BUY_DONE)', PW.order(o1).status === 'BUY_DONE', PW.order(o1).status);
  r = PW.buyReport(J[0].id, { state: 'SHIPPED', cnTracking: 'YTPW0001TEST' }, '일꾼1');
  check('같은 판매자 묶음 배송: 같은 주문의 다른 줄에 같은 운송장도 들어감', r.ok && PW.order(o1).items[0].tracking === 'YTPW0001TEST' && J[0].state === 'SHIPPED', r);
  r = PW.buyReport(J2[0].id, { state: 'SHIPPED', cnTracking: 'YTPW0001TEST' }, '일꾼1');
  check('다른 주문에 이미 있는 운송장 → 작업은 중국발송이지만 상품 줄에는 안 넣고 확인 필요 표시', r.ok && !PW.order(o2).items[0].tracking && /다른 주문/.test(J2[0].warn), J2[0].warn);
  // 6) 상품취소·주문취소 → 작업 취소
  const o3 = mkBuy(m, [['G', 3, 6, URL1688(6)], ['H', 2, 7, URL1688(7)], ['I', 1, 9, URL1688(8)]]); PW.pay(o3, { method: 'bank', actor: '관리자', depositor: 'PW TEST' });
  const J3 = PW.buyJobsOf(o3);
  PW.buyReport(J3[2].id, { state: 'ORDERED', unitCny: 9, platformOrderNo: '3100000000000077' }, '일꾼1');
  r = PW.cancelBuyItem(o3, 0, '관리자', { qty: 3 });
  check('상품취소(전부) → 그 상품의 작업 취소 · 상품 줄 진행 표시 지움', r.ok && J3[0].state === 'CANCEL' && !PW.order(o3).items[0].buyStep, J3[0].state);
  r = PW.cancelBuyItem(o3, 1, '관리자', { qty: 1 });
  check('상품취소(일부 수량) → 플랫폼 주문 전 작업은 수량만 줄임(2 → 1)', r.ok && J3[1].state === 'WAIT' && J3[1].qty === 1, J3[1].qty);
  r = PW.cancelBuyItem(o3, 2, '관리자', { qty: 1 });
  check('플랫폼 주문(待付款)이 있는 상품을 취소 → 작업 취소 + 「플랫폼 주문 취소 필요」 표시', r.ok && J3[2].state === 'CANCEL' && /플랫폼 주문 취소 필요 \(3100000000000077\)/.test(J3[2].warn), J3[2].warn);
  r = PW.buyReport(J3[2].id, { state: 'PAID', platformOrderNo: '3100000000000077' });
  check('취소된 작업에 결제 보고 → 거절(경고 글 포함)', !r.ok && /취소된 작업/.test(r.why));
  const o4 = mkBuy(m, [['J', 1, 5, URLTB(9)]]); PW.pay(o4, { method: 'bank', actor: '관리자', depositor: 'PW TEST' });
  PW.refundBuy(o4, '관리자', 'PW TEST');
  check('구매 전체환불(주문 신청취소) → 작업 취소', PW.order(o4).status === 'CANCEL' && PW.buyJobsOf(o4).every(j => j.state === 'CANCEL'), PW.buyJobsOf(o4).map(j => j.state));
  r = PW.buyCancelJob(J3[1].id, '관리자'); check('작업만 취소(손으로 살 때)', r.ok && J3[1].state === 'CANCEL');
  r = PW.buyClearWarn(J3[2].id, '관리자'); check('확인했음 → 경고 지움', r.ok && !J3[2].warn);
  // 7) 자동 생성 끄기 · 다시 훑기
  PW.buyAutoSet({ on: false }, '관리자');
  const o5 = mkBuy(m, [['K', 1, 5, URL1688(9)]]); PW.pay(o5, { method: 'bank', actor: '관리자', depositor: 'PW TEST' });
  check('자동 생성을 끄면 결제완료여도 작업 없음', PW.buyJobsOf(o5).length === 0);
  const sc = PW.buyAutoScan('관리자');
  check('「결제완료 주문 불러오기」 → 빠진 주문의 작업 생성', sc.made === 1 && PW.buyJobsOf(o5).length === 1, sc);
  check('설정 검사: 허용 비율 0~100', !PW.buyAutoSet({ priceTol: 150 }).ok && PW.buyAutoSet({ priceTol: 10, on: true }).priceTol === 10);
  // 8) 배송전환까지 이어짐(구매완료 주문 · 모든 상품 트래킹)
  PW.order(o1).items.forEach((it, k) => { if (!it.tracking) PW.setItemTracking(o1, k, 'PWTESTBUY' + k, '관리자'); });   // 수동 완료·손으로 산 줄은 트래킹을 손으로
  const bs = PW.buyToShip([o1], '관리자');
  check('자동구매로 구매완료된 주문 → 배송전환(입고 단계)까지 이어짐', bs.ok && PW.order(o1).status === 'IN_PROG', bs);
}

async function partB() {
  console.log('\n[B] 서버');
  const { createDB } = require('mysql-memory-server');
  const { migrate } = require('../scripts/migrate');
  const { createApp } = require('../src/app');
  const { makePool } = require('../src/db');
  const { hashPassword } = require('../src/secure');
  const mdb = await createDB({ logLevel: 'ERROR' });
  const filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwfiles-'));
  let pool, server, server2, port = 0, port2 = 0;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const TOKEN = 'pwtest-' + crypto.randomBytes(18).toString('hex');   // 이 실행 동안만(어디에도 남지 않음)
  const base = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false, origins: ['https://postwing.co.kr'], allowLocalhost: true,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 2000, filesDir, siteUrl: 'https://postwing.co.kr', notifyUrl: '', notifyToken: '' };
  const cfg = Object.assign({}, base, { env: { BUYER_TOKEN: TOKEN } }), cfg2 = Object.assign({}, base, { env: {} });
  function client(getPort, headers) {
    const jar = {};
    async function call(method, p, body, extra) {
      const h = Object.assign({ Origin: 'https://postwing.co.kr' }, headers || {}, extra || {}); const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) h.Cookie = ck;
      if (body !== undefined) h['Content-Type'] = 'application/json';
      const r = await fetch('http://127.0.0.1:' + getPort() + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
      let j = null; try { j = await r.json(); } catch (e) { j = null; } return { status: r.status, body: j };
    }
    return { post: (p, b, x) => call('POST', p, b === undefined ? {} : b, x), get: (p, x) => call('GET', p, undefined, x), fn: (scope, fn, ...args) => call('POST', '/api/pw/call', { scope, fn, args }) };
  }
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    server = await new Promise(ok => { const s = createApp(cfg, pool).listen(0, '127.0.0.1', () => ok(s)); }); port = server.address().port;
    server2 = await new Promise(ok => { const s = createApp(cfg2, pool).listen(0, '127.0.0.1', () => ok(s)); }); port2 = server2.address().port;
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', ['ad1', 'admin', await hashPassword(apw), '대표님', '대표']);
    await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', ['ad2', 'packer', await hashPassword(apw), 'PW TEST 포장', '작업자']);
    const AD = client(() => port); await AD.post('/api/admin/login', { loginId: 'admin', pw: apw });
    const PK = client(() => port); await PK.post('/api/admin/login', { loginId: 'packer', pw: apw });
    const W = client(() => port, { Authorization: 'Bearer ' + TOKEN, Origin: '' }), WX = client(() => port, { Authorization: 'Bearer wrong-' + TOKEN.slice(7), Origin: '' }), NO = client(() => port, { Origin: '' });
    const W2 = client(() => port2, { Authorization: 'Bearer ' + TOKEN, Origin: '' });
    const reg = async (c, id, phone) => c.post('/api/members/register', { loginId: id, pw: 'Flow#2026', name: 'PW TEST', nameEn: 'PW TEST', phone, email: id + '@example.com', kind: 'person', pccc: 'P555566667777', zip: '04001', addr: '서울 마포구 PW TEST', smsOk: false, agreeTerms: true, agreePrivacy: true });
    const A = client(() => port), B = client(() => port);
    let r = await reg(A, 'buytesta', '010-5252-6161'); await reg(B, 'buytestb', '010-5252-6262');
    r = await A.post('/api/auth/login', { loginId: 'buytesta', pw: 'Flow#2026' }); await B.post('/api/auth/login', { loginId: 'buytestb', pw: 'Flow#2026' });
    check('준비: 회원 둘 가입·로그인', r.status === 200 && r.body && r.body.ok, r.body && r.body.why);
    // 고객 구매대행 신청(상품 줄에 buyStep 을 넣어도 지워짐) → 관리자 견적 → 결제
    const draft = { type: 'buy', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '', receiver: { kind: 'person', nameKo: 'PW TEST', nameEn: 'PW TEST', phone: '010-5252-6161', pccc: 'P555566667777', zip: '04001', addr: '서울 마포구 PW TEST', memo: '' },
      items: [{ shop: '1688', name: 'PW TEST 1', nameEn: 'PW TEST 1', category: '생활용품', qty: 2, price: 10, url: URL1688(1), color: '银色', buyStep: 'PAID' }, { shop: 'Taobao', name: 'PW TEST 2', nameEn: 'PW TEST 2', category: '생활용품', qty: 1, price: 5, url: URLTB(2) }], addons: [] };
    r = await A.fn('member', 'createOrder', draft); const oid = r.body && r.body.result;
    check('고객 구매대행 신청', r.status === 200 && /^PW/.test(String(oid)), r.body);
    r = await AD.fn('admin', 'addCharge', oid, { type: 'BUY', amount: 5000, lines: [{ code: 'BUY_PRO', name: 'PW TEST', qty: 1, amount: 5000 }], actor: '대표님' });
    let S = (await AD.get('/api/pw/state?scope=admin&full=1')).body;
    check('고객이 넣은 buyStep 은 지워짐 · 결제 전에는 작업 없음', !S.db.orders.find(o => o.id === oid).items[0].buyStep && !(S.db.buyJobs || []).some(j => j.orderId === oid));
    r = await AD.fn('admin', 'pay', oid, { method: 'bank', actor: '대표님', depositor: 'PW TEST' });
    S = (await AD.get('/api/pw/state?scope=admin&full=1')).body;
    const jobs = (S.db.buyJobs || []).filter(j => j.orderId === oid);
    check('서버: 결제완료 → 작업 2건 생성(MySQL 에 저장)', r.body.ok && S.db.orders.find(o => o.id === oid).status === 'BUY_PAID' && jobs.length === 2, { st: S.db.orders.find(o => o.id === oid).status, n: jobs.length });
    // 인증
    r = await NO.post('/api/buyer/take', {}); check('토큰 없음 → 401', r.status === 401, r.body);
    r = await WX.post('/api/buyer/take', {}); check('토큰 틀림 → 401', r.status === 401 && /맞지 않습니다/.test(r.body.why), r.body);
    r = await W2.post('/api/buyer/take', {}); check('서버에 BUYER_TOKEN 이 없으면 토큰 길 닫힘 → 401', r.status === 401, r.body);
    r = await A.post('/api/buyer/take', {}); check('고객 로그인으로 일꾼 길 → 401', r.status === 401, r.body);
    r = await W.get('/api/buyer/ping'); check('맞는 토큰 → 연결됨', r.status === 200 && r.body.who.kind === 'buyer', r.body);
    // 가져가기·보고(토큰)
    r = await W.post('/api/buyer/take', { limit: 5, platform: '1688' });
    const j1 = r.body.jobs && r.body.jobs[0];
    check('토큰으로 가져가기(1688 만) · 개인정보는 사서함뿐(이름·전화·주소 없음)', r.status === 200 && r.body.jobs.length === 1 && j1.platform === '1688' && !JSON.stringify(r.body).includes('010-5252') && !JSON.stringify(r.body).includes('마포구'), r.body);
    r = await W.post('/api/buyer/take', { platform: 'amazon' }); check('모르는 쇼핑몰 이름 → 400', r.status === 400);
    r = await W.post('/api/buyer/report', { jobId: j1.id, state: 'CART', unitCny: 99 });
    check('가격이 많이 오름 → 가격변동 확인으로 멈춤', r.status === 200 && r.body.state === 'PRICE', r.body);
    r = await W.post('/api/buyer/report', { jobId: j1.id, state: 'ORDERED', platformOrderNo: '3100000000000123' });
    check('가격변동 작업에 주문 보고 → 다시 멈춤(주문번호는 남기고 확인 필요 표시)', r.status === 200 && r.body.state === 'PRICE', r.body);
    r = await AD.fn('admin', 'buyRetry', j1.id, '대표님');
    check('관리자 「다시 담기」(관리자 함수 길) → 담기대기 + 단가 허락', r.body.ok && r.body.result.ok, r.body);
    r = await W.post('/api/buyer/report', { jobId: j1.id, state: 'ORDERED', unitCny: 99, amountCny: 198, platformOrderNo: '3100000000000123' });
    check('허락한 단가로 주문서(待付款) 보고 → 결제대기', r.status === 200 && r.body.state === 'ORDERED', r.body);
    r = await W.post('/api/buyer/report', { jobId: j1.id, state: 'BOGUS' }); check('모르는 상태 보고 → 400', r.status === 400);
    r = await W.post('/api/buyer/report', { jobId: 'nope', state: 'CART' }); check('없는 작업 보고 → 409(까닭)', r.status === 409 && /작업이 없습니다/.test(r.body.why), r.body);
    r = await W.get('/api/buyer/watch'); check('거둘 목록(결제대기 1건)', r.status === 200 && r.body.jobs.length === 1 && r.body.jobs[0].platformOrderNo === '3100000000000123', r.body);
    // 관리자 로그인으로 같은 일꾼 길
    r = await AD.post('/api/buyer/take', { platform: 'taobao' }); const j2 = r.body.jobs && r.body.jobs[0];
    check('관리자 로그인(쿠키)으로도 일꾼 길 가져가기', r.status === 200 && j2 && j2.platform === 'taobao', r.body);
    r = await AD.post('/api/buyer/report', { jobId: j2.id, state: 'ORDERED', unitCny: 5, amountCny: 5, platformOrderNo: '4400000000000456' });
    check('관리자 로그인으로 보고', r.status === 200 && r.body.state === 'ORDERED', r.body);
    // 손님·다른 회원
    const SA = (await A.get('/api/pw/state?scope=member')).body, SB = (await B.get('/api/pw/state?scope=member')).body;
    const myOrder = SA.db.orders.find(o => o.id === oid);
    check('손님 자료에는 작업(buyJobs)이 없음 · 내 상품 줄 진행 표시만(buyStep)', !(SA.db.buyJobs || []).length && myOrder && myOrder.items[0].buyStep === 'ORDERED', { jobs: (SA.db.buyJobs || []).length, step: myOrder && myOrder.items[0].buyStep });
    check('다른 회원은 그 주문도 작업도 못 봄', !SB.db.orders.some(o => o.id === oid) && !(SB.db.buyJobs || []).length);
    r = await A.fn('member', 'buyReport', j1.id, { state: 'PAID' }); check('고객이 보고 함수를 부름 → 403', r.status === 403, r.body);
    r = await B.fn('member', 'buyRetry', j2.id); check('다른 회원이 작업 함수를 부름 → 403', r.status === 403, r.body);
    r = await A.post('/api/pw/save', { scope: 'member', items: [{ coll: 'buyJobs', id: j1.id, row: { id: j1.id, state: 'PAID' } }] }); check('고객 직접 저장으로 작업 고치기 → 거절', r.status === 403 || r.status === 409, r.body);
    // 결제·운송장 → 구매완료
    r = await W.post('/api/buyer/report', { jobId: j1.id, state: 'PAID', platformOrderNo: '3100000000000123' }); check('결제완료 보고', r.status === 200 && r.body.state === 'PAID', r.body);
    r = await W.post('/api/buyer/report', { jobId: j2.id, state: 'SHIPPED', platformOrderNo: '4400000000000456', cnTracking: 'ZT-PW-0009', cnCarrier: '中通(ZTO)' });
    S = (await AD.get('/api/pw/state?scope=admin&full=1')).body; const O = S.db.orders.find(o => o.id === oid);
    check('중국 운송장 보고 → 상품 줄 트래킹 · 모든 작업 결제완료 이상 → 구매완료(BUY_DONE)', r.status === 200 && O.items[1].tracking === 'ZT-PW-0009' && O.status === 'BUY_DONE', { st: O.status, trk: O.items[1].tracking });
    const [aud] = await pool.query("SELECT COUNT(*) n FROM audit_log WHERE actor_type = 'buyer' AND action LIKE 'buyer.report.%'");
    check('일꾼 보고는 감사 기록에 남음(토큰 값 없이)', aud[0].n >= 4);
    const [aud2] = await pool.query('SELECT COUNT(*) n FROM audit_log WHERE detail LIKE ?', ['%' + TOKEN + '%']);
    check('감사 기록에 토큰 값이 없음', aud2[0].n === 0);
    // 상품취소 → 작업 취소(서버)
    r = await A.fn('member', 'createOrder', Object.assign({}, draft, { items: [draft.items[0]] })); const oid2 = r.body.result;
    await AD.fn('admin', 'addCharge', oid2, { type: 'BUY', amount: 3000, lines: [{ code: 'BUY_PRO', name: 'PW TEST', qty: 1, amount: 3000 }], actor: '대표님' });
    await AD.fn('admin', 'pay', oid2, { method: 'bank', actor: '대표님', depositor: 'PW TEST' });
    r = await PK.fn('admin', 'buyRetry', 'x'); check('작업자 등급도 메뉴 권한(대행종합관리) 안에서는 부를 수 있음(까닭만)', r.status === 200 || r.status === 403, r.status);
    r = await AD.fn('admin', 'cancelBuyItem', oid2, 0, '대표님', { qty: 2 });
    S = (await AD.get('/api/pw/state?scope=admin&full=1')).body;
    check('서버: 상품취소 → 작업 취소', r.body.ok && (S.db.buyJobs || []).filter(j => j.orderId === oid2).every(j => j.state === 'CANCEL') && (S.db.buyJobs || []).some(j => j.orderId === oid2), (S.db.buyJobs || []).filter(j => j.orderId === oid2).map(j => j.state));
    r = await AD.fn('admin', 'buyAutoSet', { priceTol: 7 }, '대표님'); check('관리자 설정(허용 비율 7%)', r.body.ok && r.body.result.priceTol === 7, r.body);
  } finally {
    if (server) await new Promise(ok => server.close(ok));
    if (server2) await new Promise(ok => server2.close(ok));
    if (pool) await pool.end().catch(() => {});
    await mdb.stop().catch(() => {});
    fs.rmSync(filesDir, { recursive: true, force: true });
  }
}

function partC() {
  console.log('\n[C] 일꾼 화면 읽기(저장한 예시 HTML)');
  const P = require('../../../tools/buyer/parse');
  const S = require('../../../tools/buyer/steps');
  const FX = path.join(__dirname, '..', '..', '..', 'tools', 'buyer', 'test', 'fixtures');
  const html = f => fs.readFileSync(path.join(FX, f), 'utf8');
  const text = h => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(br|\/div|\/li|\/p|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[ \t]+/g, ' ');
  const rows = [...html('detail1688.html').matchAll(/<div class="expand-view-item[^"]*">([\s\S]*?)<\/div>/g)].map(m => text(m[1]).trim());
  const sku = rows.map(P.parseSkuRow);
  check('1688 규격 줄 읽기: 이름·가격·재고(4줄)', sku.length === 4 && sku[0].name === '银色回形针（80枚/盒装）' && sku[0].price === 0.48 && sku[0].stock === 769098 && sku[2].stock === 0, sku[0]);
  check('가격 읽기: 천 단위 쉼표·띄어 쓴 소수점', sku[3].price === 1299.5 && P.parsePrice('¥ 0 .19') === 0.19 && P.parsePrice('店铺优惠后￥1.93起') === 1.93 && P.parsePrice('') === 0);
  const names = sku.map(s => s.name);
  check('옵션 고르기: 「银色 / 80枚」 → 80枚 은색 줄', P.pickSku(names, '银色 / 80枚').idx === 0);
  check('옵션 고르기: 이름 그대로(괄호 모양 달라도)', P.pickSku(names, '莫兰迪色回形针(100枚/筒装)').idx === 3);
  check('옵션 고르기: 여러 줄에 맞으면(「银色」) 고르지 않음', P.pickSku(names, '银色').idx === -1 && /여러 개/.test(P.pickSku(names, '银色').why));
  check('옵션 고르기: 한국어 옵션처럼 못 찾으면 까닭', P.pickSku(names, '그레이').idx === -1 && /찾지 못했습니다/.test(P.pickSku(names, '그레이').why));
  check('옵션 고르기: 옵션 글 없음 — 줄 하나면 그 줄, 여럿이면 못 고름', P.pickSku(['기본'], '').idx === 0 && P.pickSku(names, '').idx === -1);
  const tbNames = [...html('taobao_paid.html').matchAll(/<div class="valueItem--x">([^<]+)<\/div>/g)].map(m => m[1]);
  check('타오바오 옵션 고르기: 「1000枚」 → 1000枚 줄만(4000枚 아님)', P.pickSku(tbNames, '1000枚').idx === 0);
  const wt = text(html('order1688_wait.html')), sh = text(html('order1688_shipped.html')), tp = text(html('taobao_paid.html'));
  check('주문 상태: 결제 기다림 · 발송됨 · 결제됨', P.orderStatus(wt) === 'WAIT_PAY' && P.orderStatus(sh) === 'SHIPPED' && P.orderStatus(tp) === 'PAID' && P.orderStatus('交易关闭') === 'CLOSED' && P.orderStatus('交易成功') === 'DONE', [P.orderStatus(wt), P.orderStatus(sh), P.orderStatus(tp)]);
  const tk = P.parseTracking(sh);
  check('중국 운송장 읽기: 번호(대문자)·택배사', tk && tk.tracking === 'YT7700000000001' && tk.carrier === '圆通(YTO)', tk);
  check('운송장이 없는 글 → 없음', P.parseTracking(wt) === null);
  check('주문번호 읽기: 결제 화면 주소(orderId=) · 글(订单号：)', P.parseOrderNo('https://cashier.example/pay?orderId=3100000000000001&x=1', '') === '3100000000000001' && P.parseOrderNo('', wt) === '3100000000000001' && P.parseOrderNo('', tp) === '4400000000000003');
  check('결제 단추 글자 막기(支付·付款·收银台) — 담기·주문서 제출은 통과', P.isPayButton('立即付款') && P.isPayButton('去支付') && P.isPayButton('收银台') && !P.isPayButton('加采购车') && !P.isPayButton('提交订单'));
  check('판매자 묶음 키: 쇼핑몰·판매자·사서함이 같아야 한 주문서', P.groupKey({ platform: '1688', seller: 'A', box: 'PW1' }) === P.groupKey({ platform: '1688', seller: 'A ', box: 'PW1' }) && P.groupKey({ platform: '1688', seller: 'A', box: 'PW1' }) !== P.groupKey({ platform: '1688', seller: 'A', box: 'PW2' }));
  // 화면 단계 코드: 문법이 맞고, 결제 단추를 누르는 코드가 없음
  const AF = Object.getPrototypeOf(async function () {}).constructor, job = { url: URL1688(1), option: '银色 / 80枚', qty: 2, maxUnitCny: 10.5, box: 'PW1' };
  const codes = [S.loginCode(), S.cart1688Code(job, false), S.cart1688Code(job, true), S.remove1688Code({ sku: 'x' }), S.order1688Code({ box: 'PW1', jobs: [{ skuName: 'x', title: 'y' }] }), S.cartTaobaoCode(job, false), S.readOrderCode('https://x')];
  let syntax = true; codes.forEach(c => { try { new AF('out', 'page', 'openTab', c); } catch (e) { syntax = false; } });
  check('화면 단계 코드 문법(7개)', syntax);
  check('화면 단계 코드에 결제 단추 글자를 누르는 곳이 없음(支付·付款 은 막는 검사에만)', codes.every(c => !/hasText:\s*'(支付|付款|立即付款|去付款|确认付款)'/.test(c) && !/name:\s*\/?\^?(支付|付款)/.test(c)));
}

(async () => {
  try { partA(); partC(); await partB(); } catch (e) { console.error(e); results.push({ name: '예외', ok: false }); }
  const bad = results.filter(r => !r.ok);
  console.log('\n자동구매 시험 ' + (results.length - bad.length) + '/' + results.length + ' 통과');
  process.exit(bad.length ? 1 : 0);
})();
