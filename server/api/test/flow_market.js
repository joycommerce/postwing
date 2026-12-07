/* 주문 자동처리(오픈마켓 연동) 시험 — 12/8
   [A] 업무 함수(shared/store*.js 를 vm 에 올려 바로): 수집 → 중복 없음 · 매칭 → 구매대행 신청서 · 한 주문 여러 줄 = 신청서 한 장 · 통관부호(형식·다른 이름) · 발송 꺼내기 한 번만 · 실패 다시 → 5번이면 실패 · 마진
   [B] 서버(MySQL 임시 서버 + API + 가짜 스마트스토어·쿠팡 서버 — 서명까지 검사): 키 저장 시 원문 없음 · 수집 · 매칭 · 통관부호 불일치 멈춤 · 발송처리 1번 · 실패 다시 · 남의 자료 거절 · 수강생 아님 거절
   실제 마켓에는 아무것도 보내지 않음(가짜 서버 주소만). 시험 이름은 모두 「PW TEST」
   실행: node test/flow_market.js */
'use strict';
const vm = require('vm');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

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
const nrow = (no, x) => Object.assign({ market: 'naver', key: 'naver:PT' + no, orderNo: 'PTO' + no, itemNo: 'PT' + no, productId: 'PT-P1', optionId: '', optionText: '색상: 회색', productName: 'PW TEST 수납함', qty: 1, amount: 19900, settle: 18000,
  receiver: { nameKo: 'PW TEST 구매자', phone: '010-0000-0000', zip: '04001', addr1: '서울 마포구 PW TEST', addrDet: '1호', pccc: 'P111122223333' } }, x || {});

function partA() {
  console.log('\n[A] 업무 함수');
  const PW = makePW(), d = PW.db;
  check('예시 모드: 시험 회원 m1 은 수강생 · 예시 수집 주문이 보임', PW.mkAllowed('m1') && PW.mkRows('m1').length >= 5);
  d.mkOrders = d.mkOrders.filter(r => !r.demo); d.mkMaps = [];
  const m = 'm2';
  check('수강생 아님 → 쓸 수 없음', !PW.mkAllowed(m));
  let r = PW.mkSaveMap(m, { market: 'naver', productId: 'PT-P1', url: 'https://detail.1688.com/offer/1.html' });
  check('수강생 아님 → 매칭 저장 거부', !r.ok && /수강생/.test(r.why), r.why);
  PW.mkSetStudent(m, true, 'PW TEST');
  check('관리자가 수강생 켜면 쓸 수 있음', PW.mkAllowed(m));

  // 수집 → 중복 없음
  r = PW.mkImport(m, [nrow(1), nrow(2, { productId: 'PT-P2' })]);
  check('수집 2건 → 둘 다 매칭 필요', r.added === 2 && r.need === 2 && PW.mkRows(m).every(x => x.state === 'NEED_MATCH'), r);
  r = PW.mkImport(m, [nrow(1), nrow(2, { productId: 'PT-P2' })]);
  check('같은 주문상품번호 다시 수집 → 0건 추가(중복 없음)', r.added === 0 && r.dup === 2 && PW.mkRows(m).length === 2, r);

  // 매칭 → 신청서
  const nOrd = d.orders.length;
  r = PW.mkSaveMap(m, { fromOrder: PW.mkRows(m).find(x => x.itemNo === 'PT1').id, optionKey: '*', url: 'https://detail.1688.com/offer/1.html', optText: '灰色', mult: 2, priceCny: 10, nameEn: 'PW TEST box' });
  const a1 = PW.mkRows(m).find(x => x.itemNo === 'PT1'), o1 = PW.order(a1.orderId);
  check('매칭 저장 → 그 상품 주문으로 구매대행 신청서 자동 작성', r.ok && r.created === 1 && a1.state === 'ORDERED' && o1 && o1.type === 'buy' && o1.status === 'BUY_QUOTE' && d.orders.length === nOrd + 1, r);
  check('신청서: 회원 = 셀러, 수취인 = 마켓 구매자(통관부호 포함), 개수 배수, 소싱 URL·옵션, 마켓 주문번호 연결',
    o1.memberId === m && o1.receiver.nameKo === 'PW TEST 구매자' && o1.receiver.pccc === 'P111122223333' && o1.items[0].qty === 2 && o1.items[0].url === 'https://detail.1688.com/offer/1.html' && o1.items[0].option === '灰色' && o1.market.orderNo === 'PTO1', { rcv: o1.receiver.nameKo, it: o1.items[0] });
  r = PW.mkImport(m, [nrow(3)]);
  check('한 번 매칭한 상품은 다음 주문부터 바로 신청서(매칭표 자동)', r.created === 1 && PW.mkRows(m).find(x => x.itemNo === 'PT3').state === 'ORDERED', r);

  // 한 주문 여러 줄 → 신청서 한 장
  r = PW.mkImport(m, [nrow(41, { orderNo: 'PTO4', productId: 'PT-P1' }), nrow(42, { orderNo: 'PTO4', productId: 'PT-P9' })]);
  check('한 마켓 주문의 한 줄이 매칭 필요면 다른 줄도 기다림', r.created === 0 && PW.mkRows(m).find(x => x.itemNo === 'PT41').state === 'NEW' && /같은 주문/.test(PW.mkRows(m).find(x => x.itemNo === 'PT41').why), PW.mkRows(m).find(x => x.itemNo === 'PT41').why);
  r = PW.mkSaveMap(m, { market: 'naver', productId: 'PT-P9', url: 'https://item.taobao.com/item.htm?id=1' });
  const l41 = PW.mkRows(m).find(x => x.itemNo === 'PT41'), l42 = PW.mkRows(m).find(x => x.itemNo === 'PT42');
  check('나머지 줄을 매칭하면 두 줄이 신청서 한 장(상품 2줄)', r.created === 1 && l41.orderId && l41.orderId === l42.orderId && PW.order(l41.orderId).items.length === 2 && PW.order(l41.orderId).items.some(i => i.shop === 'Taobao'));

  // 통관부호
  r = PW.mkImport(m, [nrow(5, { receiver: Object.assign({}, nrow(5).receiver, { pccc: 'P1234' }) })]);
  check('통관부호 형식 틀림 → 통관부호 확인(신청서 안 만듦)', r.created === 0 && r.pccc === 1 && PW.mkRows(m).find(x => x.itemNo === 'PT5').state === 'PCCC_CHECK');
  r = PW.mkSetPccc(m, PW.mkRows(m).find(x => x.itemNo === 'PT5').id, { pccc: 'P111122223333' });
  check('통관부호를 고치면 다시 처리 → 신청서', r.ok && r.state === 'ORDERED', r);
  r = PW.mkImport(m, [nrow(6, { receiver: Object.assign({}, nrow(6).receiver, { nameKo: 'PW TEST 다른사람' }) })]);
  const a6 = PW.mkRows(m).find(x => x.itemNo === 'PT6');
  check('같은 통관부호를 다른 이름이 쓴 적 → 통관부호 확인', r.created === 0 && a6.state === 'PCCC_CHECK' && /다른 이름/.test(a6.why), a6.why);
  r = PW.mkImport(m, [nrow(7, { pcccCheck: { ok: false, real: true, why: '관세청 조회: 이름과 통관부호가 맞지 않습니다' } })]);
  const a7 = PW.mkRows(m).find(x => x.itemNo === 'PT7');
  check('관세청 조회 불일치(서버가 물은 결과) → 통관부호 확인', a7.state === 'PCCC_CHECK' && /관세청/.test(a7.why));
  r = PW.mkSetPccc(m, a7.id, { confirm: true });
  check('관세청 불일치는 「확인했음」으로 넘어가지 않음', a7.state === 'PCCC_CHECK', a7.state);
  r = PW.mkSetPccc(m, a6.id, { confirm: true });
  check('「다른 이름이 쓴 적」은 셀러가 확인하면 진행 → 신청서', r.ok && a6.state === 'ORDERED' && r.created === 1, r);

  // 발송: 출고완료 + 운송장 → 발송 대기 → 꺼내기 1번 → 성공이면 다시 안 나감
  a1.receiver && (PW.order(a1.orderId).krCarrier = 'CJ대한통운', PW.order(a1.orderId).krTracking = '690000000000');
  PW.setStatus(a1.orderId, 'OUT_DONE', 'PW TEST', { system: true });
  check('출고완료 + 국내 운송장 → 발송 대기(운송장 옮김)', a1.state === 'SHIP_WAIT' && a1.ship.tracking === '690000000000', a1.state);
  const T = Date.now();
  let jobs = PW.mkTakeDue(T);
  check('발송 꺼내기: 1건 · 마켓 택배사 코드 CJGLS', jobs.length === 1 && jobs[0].id === a1.id && jobs[0].carrierCode === 'CJGLS' && jobs[0].itemNo === 'PT1', jobs);
  check('보내는 중(잡아 둔) 건은 다시 꺼내지 않음', PW.mkTakeDue(T + 1000).length === 0);
  PW.mkShipResult(a1.id, { ok: true }, T);
  check('성공 → 발송 완료 · 그 뒤로 다시 안 나감', a1.state === 'SENT' && PW.mkTakeDue(T + 3600000).length === 0);
  // 실패 → 기다렸다 다시 → 5번이면 실패
  const a3 = PW.mkRows(m).find(x => x.itemNo === 'PT3'), o3 = PW.order(a3.orderId);
  o3.krCarrier = 'CJ대한통운'; o3.krTracking = '690000000011'; PW.setStatus(o3.id, 'OUT_DONE', 'PW TEST', { system: true });
  let t = T;
  for (let i = 1; i <= 5; i++) { jobs = PW.mkTakeDue(t); if (jobs.length !== 1) break; PW.mkShipResult(a3.id, { ok: false, why: 'PW TEST 마켓 오류' }, t); if (i === 1) check('1번 실패 → 바로는 다시 안 꺼냄(5분 기다림)', PW.mkTakeDue(t + 60000).length === 0 && a3.state === 'SHIP_WAIT'); t += 4 * 3600000; }
  check('5번 실패 → 발송 실패로 멈춤(더 안 보냄)', a3.state === 'FAIL' && a3.ship.tries === 5 && PW.mkTakeDue(t + 86400000).length === 0, { st: a3.state, tries: a3.ship.tries });
  r = PW.mkRetry(m, a3.id);
  check('셀러가 다시 보내기 → 발송 대기(횟수 처음부터)', r.ok && a3.state === 'SHIP_WAIT' && a3.ship.tries === 0 && PW.mkTakeDue(t).length === 1);
  // 마진
  let mg = PW.mkMargin(a1);
  check('마진: 비용이 아직 없으면 미정(null)', mg.profit === null && mg.settle === 18000, mg);
  o1.charges.push({ id: 'cPT1', type: 'BUY', amount: 4000, state: 'PAID' }, { id: 'cPT2', type: 'SHIP', amount: 6000, state: 'PAID' });
  mg = PW.mkMargin(a1);
  check('마진: 정산예정 18,000 − 구매 4,000 − 배송 6,000 = 8,000 (44.4%)', mg.profit === 8000 && mg.rate === 44.4, mg);
  const cnt = PW.mkCounts(m);
  check('대시보드 건수(발송 완료 1 · 발송 대기 1)', cnt.SENT === 1 && cnt.SHIP_WAIT === 1, cnt);
}

/* ---------------- 가짜 마켓 서버(서명 검사 흉내) ---------------- */
function fakeNaver(cred) {
  const S = { tokens: new Set(), dispatch: [], tokenCalls: 0, badSign: 0, failDispatch: 0, orders: [] };
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
      const u = new URL(req.url, 'http://x'), send = (st, j) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
      if (req.method === 'POST' && u.pathname === '/external/v1/oauth2/token') {
        S.tokenCalls++;
        const f = new URLSearchParams(body), ts = f.get('timestamp');
        const want = Buffer.from(bcrypt.hashSync(cred.clientId + '_' + ts, cred.clientSecret), 'utf8').toString('base64');
        if (f.get('client_id') !== cred.clientId || f.get('client_secret_sign') !== want || Math.abs(Date.now() - +ts) > 300000 || f.get('grant_type') !== 'client_credentials' || f.get('type') !== 'SELF') { S.badSign++; return send(401, { code: 'GW.AUTHN', message: '서명 틀림' }); }
        const tk = crypto.randomBytes(12).toString('hex'); S.tokens.add(tk); return send(200, { access_token: tk, expires_in: 10800, token_type: 'Bearer' });
      }
      const tk = String(req.headers.authorization || '').replace(/^Bearer /, '');
      if (!S.tokens.has(tk)) return send(401, { code: 'GW.AUTHN', message: '토큰 없음' });
      if (req.method === 'GET' && u.pathname === '/external/v1/pay-order/seller/product-orders/last-changed-statuses') {
        if (!/\+09:00$/.test(u.searchParams.get('lastChangedFrom') || '') || u.searchParams.get('lastChangedType') !== 'PAYED') return send(400, { message: '쿼리 꼴 틀림' });
        return send(200, { data: { count: S.orders.length, lastChangeStatuses: S.orders.map(o => ({ orderId: o.order.orderId, productOrderId: o.productOrder.productOrderId, lastChangedType: 'PAYED' })) } });
      }
      if (req.method === 'POST' && u.pathname === '/external/v1/pay-order/seller/product-orders/query') {
        const ids = (JSON.parse(body || '{}').productOrderIds || []); return send(200, { data: S.orders.filter(o => ids.includes(o.productOrder.productOrderId)) });
      }
      if (req.method === 'POST' && u.pathname === '/external/v1/pay-order/seller/product-orders/dispatch') {
        const b = JSON.parse(body || '{}'), list = b.dispatchProductOrders || []; S.dispatch.push(b);
        if (S.failDispatch > 0) { S.failDispatch--; return send(200, { data: { successProductOrderIds: [], failProductOrderInfos: list.map(x => ({ productOrderId: x.productOrderId, code: 'PW_TEST', message: 'PW TEST 일부러 실패' })) } }); }
        const okList = list.filter(x => x.deliveryMethod === 'DELIVERY' && x.deliveryCompanyCode && x.trackingNumber && /\+09:00$/.test(x.dispatchDate));
        return send(200, { data: { successProductOrderIds: okList.map(x => x.productOrderId), failProductOrderInfos: [] } });
      }
      send(404, { message: '없는 주소' });
    });
  });
  return { srv, S };
}
function fakeCoupang(cred) {
  const S = { badSign: 0, ack: [], invoices: [], failInvoice: 0, sheets: [], gets: 0 };
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', c => { body += c; }); req.on('end', () => {
      const send = (st, j) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
      const i = req.url.indexOf('?'), p = i >= 0 ? req.url.slice(0, i) : req.url, q = i >= 0 ? req.url.slice(i + 1) : '';
      const m = /^CEA algorithm=HmacSHA256, access-key=([^,]+), signed-date=(\d{6}T\d{6}Z), signature=([0-9a-f]{64})$/.exec(String(req.headers.authorization || ''));
      const sig = m && crypto.createHmac('sha256', cred.secretKey).update(m[2] + req.method + p + q).digest('hex');
      const dt = m && Date.UTC(2000 + +m[2].slice(0, 2), +m[2].slice(2, 4) - 1, +m[2].slice(4, 6), +m[2].slice(7, 9), +m[2].slice(9, 11), +m[2].slice(11, 13));
      if (!m || m[1] !== cred.accessKey || sig !== m[3] || Math.abs(Date.now() - dt) > 300000) { S.badSign++; return send(401, { code: 'UNAUTHORIZED', message: 'HMAC 서명 틀림' }); }
      const vp = '/v2/providers/openapi/apis/api/v4/vendors/' + cred.vendorId;
      if (req.method === 'GET' && p === '/v2/providers/openapi/apis/api/v5/vendors/' + cred.vendorId + '/ordersheets') {
        S.gets++;
        const sp = new URLSearchParams(q);
        if (sp.get('status') !== 'ACCEPT' || !/^\d{4}-\d{2}-\d{2}\+09:00$/.test(sp.get('createdAtFrom') || '')) return send(400, { message: '쿼리 꼴 틀림' });
        return send(200, { code: 200, data: S.sheets, nextToken: '' });
      }
      if (req.method === 'PATCH' && p === vp + '/ordersheets/acknowledgement') { const b = JSON.parse(body || '{}'); S.ack.push(b); return send(200, { code: 200, data: { responseCode: 0, responseList: (b.shipmentBoxIds || []).map(x => ({ shipmentBoxId: x, succeed: true })) } }); }
      if (req.method === 'POST' && p === vp + '/orders/invoices') {
        const b = JSON.parse(body || '{}'); S.invoices.push(b);
        if (S.failInvoice > 0) { S.failInvoice--; return send(200, { code: 200, data: { responseCode: 99, responseList: [{ succeed: false, resultCode: 'PW_TEST', retryRequired: true, resultMessage: 'PW TEST 일부러 실패' }] } }); }
        return send(200, { code: 200, data: { responseCode: 0, responseList: [{ shipmentBoxId: b.orderSheetInvoiceApplyDtos[0].shipmentBoxId, succeed: true, resultCode: 'OK' }] } });
      }
      send(404, { message: '없는 주소' });
    });
  });
  return { srv, S };
}
const listen = s => new Promise(ok => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
const nOrder = (po, oid, pid, opt, name, pccc) => ({ order: { orderId: oid, ordererName: 'PW TEST', paymentDate: '2026-12-08T10:00:00.000+09:00' },
  productOrder: { productOrderId: po, productId: pid, productName: 'PW TEST 상품 ' + pid, productOption: opt, optionManageCode: '', quantity: 1, totalPaymentAmount: 19900, expectedSettlementAmount: 18000, productOrderStatus: 'PAYED',
    individualCustomUniqueCode: pccc, shippingAddress: { name, tel1: '010-0000-0000', zipCode: '04001', baseAddress: '서울 마포구 PW TEST', detailedAddress: '1호' } } });

async function partB() {
  console.log('\n[B] 서버 + 가짜 마켓');
  const { createDB } = require('mysql-memory-server');
  const { migrate } = require('../scripts/migrate');
  const { createApp } = require('../src/app');
  const { makePool } = require('../src/db');
  const { hashPassword } = require('../src/secure');
  // 시험용 키(이 실행에서만 만든 가짜 값 — 어디에도 저장하지 않음)
  const nCred = { clientId: 'PWTEST' + crypto.randomBytes(6).toString('hex'), clientSecret: bcrypt.genSaltSync(4) };
  const cCred = { vendorId: 'A' + String(crypto.randomInt(10000000, 99999999)), accessKey: crypto.randomUUID(), secretKey: crypto.randomBytes(20).toString('hex') };
  const NV = fakeNaver(nCred), CP = fakeCoupang(cCred);
  const nPort = await listen(NV.srv), cPort = await listen(CP.srv);
  const mdb = await createDB({ logLevel: 'ERROR' });
  const filesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pwfiles-'));
  let pool, server, port = 0, app;
  const dbc = { host: '127.0.0.1', port: mdb.port, user: mdb.username, password: '', database: mdb.dbName, connectionLimit: 5 };
  const rnd = () => crypto.randomBytes(32);
  const cfg = { db: dbc, encKey: rnd(), hmacKey: rnd(), sessionKey: rnd(), cookieSecure: true, cookieDomain: '', trustProxy: false, origins: ['https://postwing.co.kr'], allowLocalhost: true,
    memberHours: 12, adminHours: 8, loginMaxFail: 5, loginIpMaxFail: 30, loginWindowMin: 15, checkPerMin: 100, registerPerMin: 100, findPerMin: 40, pwPerMin: 3000, filesDir, siteUrl: 'https://postwing.co.kr', notifyUrl: '', notifyToken: '',
    marketEnv: { MARKET_LIVE: '1', MARKET_NAVER_BASE: 'http://127.0.0.1:' + nPort + '/external', MARKET_COUPANG_BASE: 'http://127.0.0.1:' + cPort, MARKET_EVERY_MIN: '600', MARKET_SHIP_EVERY_MIN: '600' },
    pcccCheck: async (name, pccc) => (pccc === 'P999988887777' ? { ok: false, real: true, why: '관세청 조회: 이름과 통관부호가 맞지 않습니다' } : { ok: true, real: true }) };
  const base = () => 'http://127.0.0.1:' + port;
  function client() {
    const jar = {};
    async function call(method, p, body) {
      const h = { Origin: 'https://postwing.co.kr' }; const ck = Object.keys(jar).map(k => k + '=' + jar[k]).join('; '); if (ck) h.Cookie = ck;
      if (body !== undefined) h['Content-Type'] = 'application/json';
      const r = await fetch(base() + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      for (const c of r.headers.getSetCookie()) { const [kv, ...attrs] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i).trim(), v = kv.slice(i + 1).trim(); if (/max-age=0/i.test(attrs.join(';')) || !v) delete jar[k]; else jar[k] = v; }
      const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch (e) { j = null; } return { status: r.status, body: j, text };
    }
    return { post: (p, b) => call('POST', p, b === undefined ? {} : b), put: (p, b) => call('PUT', p, b), del: p => call('DELETE', p, {}), get: p => call('GET', p), fn: (scope, fn, ...args) => call('POST', '/api/pw/call', { scope, fn, args }) };
  }
  const secrets = [nCred.clientSecret, nCred.clientId, cCred.accessKey, cCred.secretKey];
  const leaks = s => secrets.filter(x => String(s).indexOf(x) >= 0).length;
  try {
    await migrate(dbc, () => {});
    pool = makePool(dbc);
    app = createApp(cfg, pool);
    server = await new Promise(ok => { const s = app.listen(0, '127.0.0.1', () => ok(s)); }); port = server.address().port;
    const MK = app.locals.market, E = app.locals.engine;
    const apw = 'Adm!n-' + crypto.randomBytes(6).toString('hex');
    await pool.execute('INSERT INTO admins (id, login_id, pw_hash, name, role, center_ids, use_yn, created_at) VALUES (?,?,?,?,?,JSON_ARRAY(),1,NOW())', ['ad1', 'admin', await hashPassword(apw), '대표님', '대표']);
    const AD = client(); await AD.post('/api/admin/login', { loginId: 'admin', pw: apw });
    const reg = async (c, id, ph) => (await c.post('/api/members/register', { loginId: id, pw: 'Flow#2026', name: 'PW TEST', nameEn: 'PW TEST', phone: ph, email: id + '@example.com', kind: 'person', pccc: 'P555566667777', zip: '04001', addr: '서울 마포구 PW TEST', smsOk: true, agreeTerms: true, agreePrivacy: true })).body;
    const A = client(), B = client();
    const ra = await reg(A, 'mktest01', '010-5151-7001'), rb = await reg(B, 'mktest02', '010-5151-7002');
    const aId = ra && ra.member && ra.member.id, bId = rb && rb.member && rb.member.id;
    check('준비: 회원 2명 가입', aId && bId);

    // 수강생 아님 → 거절
    let r = await A.get('/api/market/accounts');
    check('수강생 아님 → 마켓 연동 화면 거절(403)', r.status === 403 && /수강생/.test(r.body.why), r.body);
    r = await A.put('/api/market/accounts/naver', nCred);
    check('수강생 아님 → 키 저장 거절(403)', r.status === 403);
    r = await A.fn('member', 'mkSaveMap', aId, { market: 'naver', productId: 'X', url: 'https://detail.1688.com/offer/1.html' });
    check('수강생 아님 → 업무 함수(매칭 저장) 거절', r.status === 403 && /수강생/.test(r.body.why), r.body);
    r = await A.fn('member', 'mkSetStudent', aId, true);
    check('고객이 스스로 수강생 켜기 → 거절', r.status === 403, r.body && r.body.why);
    r = await A.fn('member', 'updateMember', aId, { student: true });
    check('고객이 회원정보 수정으로 student 칸 넣기 → 거절', r.status === 403, r.body && r.body.why);
    r = await AD.fn('admin', 'mkSetStudent', aId, true, '대표님');
    check('관리자가 수강생 켬', r.body.ok && r.body.result.ok, r.body);

    // 키 저장: 응답·DB·감사 기록에 원문 없음
    r = await A.put('/api/market/accounts/naver', { clientId: nCred.clientId, clientSecret: 'not-a-salt' });
    check('키 꼴 검사(시크릿 꼴 틀림 → 400, 원문 안 돌려줌)', r.status === 400 && leaks(r.text) === 0, r.body);
    r = await A.put('/api/market/accounts/naver', nCred);
    check('스마트스토어 키 저장 · 응답에 원문 없음(끝 4자리만)', r.body.ok && leaks(r.text) === 0 && r.body.account.tail.clientId === '…' + nCred.clientId.slice(-4), r.body);
    r = await A.put('/api/market/accounts/coupang', Object.assign({}, cCred, { secretKey: crypto.randomBytes(20).toString('hex') }));   // 먼저 틀린 Secret Key
    check('쿠팡 키 저장(일부러 틀린 Secret) · 응답에 원문 없음', r.body.ok && leaks(r.text) === 0, r.body);
    r = await A.get('/api/market/accounts');
    check('연동 목록: 두 마켓 · 원문 없음', r.body.ok && r.body.accounts.length === 2 && leaks(r.text) === 0, r.body.accounts.map(x => x.market));
    const [dbRows] = await pool.query('SELECT cred_enc, tail FROM market_accounts');
    const [aud] = await pool.query("SELECT detail, target FROM audit_log WHERE action LIKE 'member.market%'");
    check('DB 는 암호문만(원문 없음) · 감사 기록에도 원문 없음', dbRows.length === 2 && dbRows.every(x => leaks(x.cred_enc.toString('latin1')) === 0 && leaks(x.tail) === 0) && aud.length >= 2 && aud.every(x => leaks(JSON.stringify(x)) === 0));
    const st0 = (await A.get('/api/pw/state?scope=member')).text;
    check('업무 자료(화면에 주는 자료)에도 키 없음', leaks(st0) === 0);

    // 수집
    NV.S.orders = [nOrder('PTN1', 'PTNO1', 'PT-NP1', '색상: 회색', 'PW TEST 구매자', 'P111122223333'), nOrder('PTN2', 'PTNO2', 'PT-NP2', '', 'PW TEST 구매자', 'P111122223333'),
      nOrder('PTN3', 'PTNO3', 'PT-NP1', '색상: 회색', 'PW TEST 불일치', 'P999988887777')];
    CP.S.sheets = [{ shipmentBoxId: 640000000001, orderId: 27000000001, orderedAt: '2026-12-08T09:00:00', paidAt: '2026-12-08T09:01:00', status: 'ACCEPT', receiver: { name: 'PW TEST 쿠팡구매자', safeNumber: '0507-0000-0000', addr1: '서울 마포구 PW TEST', addr2: '2호', postCode: '04001' },
      overseaShippingInfoDto: { personalCustomsClearanceCode: 'P222233334444' }, orderItems: [{ vendorItemId: 85000000001, sellerProductId: 15000000001, sellerProductName: 'PW TEST 쿠팡 상품', sellerProductItemName: '단품', shippingCount: 2, cancelCount: 0, holdCountForCancel: 0, salesPrice: { currencyCode: 'KRW', units: 12900, nanos: 0 }, orderPrice: { currencyCode: 'KRW', units: 25800, nanos: 0 } }] }];
    let s1 = await MK.syncMember(aId);
    const nv1 = s1.find(x => x.market === 'naver'), cp1 = s1.find(x => x.market === 'coupang');
    check('스마트스토어: bcrypt 서명 토큰 → 수집 3건', nv1 && nv1.ok && nv1.added === 3 && NV.S.badSign === 0, nv1);
    check('쿠팡: 틀린 Secret → 가짜 서버가 HMAC 서명 거절(401) · 실패 기록 · 수집 0', cp1 && !cp1.ok && /401/.test(cp1.why) && CP.S.badSign === 1, cp1);
    r = await A.get('/api/market/accounts');
    check('실패 까닭이 연동 목록에 보임(키 원문 없음)', /401/.test((r.body.accounts.find(x => x.market === 'coupang') || {}).lastErr) && leaks(r.text) === 0);
    await A.put('/api/market/accounts/coupang', cCred);
    s1 = await MK.syncMember(aId);
    check('쿠팡: 맞는 키 → HMAC 서명 통과 · 1건(수량 2, 금액 units 25,800)', s1.find(x => x.market === 'coupang').ok && s1.find(x => x.market === 'coupang').added === 1 && CP.S.badSign === 1, s1);
    const view = async c => ((await c.get('/api/pw/state?scope=member')).body.db.mkOrders || []);
    let mine = await view(A);
    const cpRow = mine.find(x => x.market === 'coupang');
    check('쿠팡 줄: 수량 2 · 판매가 25,800 · 통관부호 · 박스·옵션 번호', cpRow && cpRow.qty === 2 && cpRow.amount === 25800 && cpRow.receiver.pccc === 'P222233334444' && cpRow.boxId === '640000000001' && cpRow.vendorItemId === '85000000001', cpRow);
    check('스마트스토어 줄: 정산예정액·수취인·통관부호', mine.some(x => x.itemNo === 'PTN1' && x.settle === 18000 && x.receiver.nameKo === 'PW TEST 구매자' && x.receiver.pccc === 'P111122223333'));
    check('매칭 전: 4건 모두 매칭 필요', mine.length === 4 && mine.every(x => x.state === 'NEED_MATCH'), mine.map(x => x.state));
    s1 = await MK.syncMember(aId);
    mine = await view(A);
    check('다시 수집 → 중복 없음(4건 그대로)', s1.every(x => x.ok && x.added === 0) && mine.length === 4, s1);

    // 매칭 → buy 주문
    const n1 = mine.find(x => x.itemNo === 'PTN1');
    r = await A.fn('member', 'mkSaveMap', aId, { fromOrder: n1.id, optionKey: '*', url: 'https://detail.1688.com/offer/100.html', optText: '灰色', mult: 1, priceCny: 12 });
    check('매칭 저장(고객) → 신청서 1장 자동 작성', r.body.ok && r.body.result.ok && r.body.result.created === 1, r.body);
    mine = await view(A);
    const m1 = mine.find(x => x.itemNo === 'PTN1'), m3 = mine.find(x => x.itemNo === 'PTN3');
    const ords = (await A.get('/api/pw/state?scope=member')).body.db.orders;
    const o1 = ords.find(o => o.id === m1.orderId);
    check('구매대행 주문(type buy) · 수취인 = 마켓 구매자 · 통관부호 · 마켓 주문번호 연결 · 관세청 확인 표시', o1 && o1.type === 'buy' && o1.memberId === aId && o1.receiver.nameKo === 'PW TEST 구매자' && o1.receiver.pccc === 'P111122223333' && o1.market.orderNo === 'PTNO1' && o1.receiver.pcccChecked === true, o1 && { t: o1.type, rc: o1.receiver.nameKo, mk: o1.market });
    check('통관부호 불일치(관세청 조회 결과) → 통관부호 확인에서 멈춤 · 신청서 없음', m3.state === 'PCCC_CHECK' && !m3.orderId && /관세청/.test(m3.why), m3.state);
    check('매칭 안 된 상품 → 매칭 필요로 남음', mine.find(x => x.itemNo === 'PTN2').state === 'NEED_MATCH');
    r = await A.fn('member', 'mkSaveMap', aId, { fromOrder: cpRow.id, url: 'https://item.taobao.com/item.htm?id=200', mult: 3 });
    mine = await view(A);
    const c1 = mine.find(x => x.market === 'coupang'), oc = (await A.get('/api/pw/state?scope=member')).body.db.orders.find(o => o.id === c1.orderId);
    check('쿠팡 주문도 매칭 → 신청서(수량 2 × 배수 3 = 6)', c1.state === 'ORDERED' && oc && oc.items[0].qty === 6 && oc.items[0].shop === 'Taobao', oc && oc.items[0]);

    // 남의 자료
    r = await B.get('/api/market/accounts');
    check('다른 회원(수강생 아님): 연동 화면 거절', r.status === 403);
    await AD.fn('admin', 'mkSetStudent', bId, true, '대표님');
    r = await B.get('/api/market/accounts');
    check('다른 회원(수강생): 내 연동만 보임(A 의 키 안 보임)', r.body.ok && r.body.accounts.length === 0 && leaks(r.text) === 0);
    check('다른 회원: 업무 자료에 A 의 수집 주문·매칭 안 보임', (await view(B)).length === 0 && !((await B.get('/api/pw/state?scope=member')).body.db.mkMaps || []).length);
    r = await B.fn('member', 'mkRetry', bId, m3.id);
    check('다른 회원 수집 주문 다시 처리 → 거절', r.status === 403 && /다른 회원/.test(r.body.why), r.body);
    r = await B.fn('member', 'mkSaveMap', bId, { fromOrder: n1.id, url: 'https://detail.1688.com/offer/1.html' });
    check('다른 회원 주문으로 매칭 저장 → 거절', r.status === 403, r.body && r.body.why);
    r = await B.fn('member', 'mkSetPccc', aId, m3.id, { pccc: 'P111122223333' });
    check('회원 id 를 남의 것으로 넣어도 → 거절', r.status === 403, r.body && r.body.why);
    r = await B.post('/api/pw/save', { scope: 'member', items: [{ coll: 'mkOrders', id: m3.id, row: Object.assign({}, m3, { state: 'SENT' }), prev: 'x' }] });
    check('화면 직접 저장으로 수집 주문 고치기 → 거절', r.status >= 400, r.status);

    // 출고완료 + 운송장 → 발송처리 1번
    await E.system(PW => { const o = PW.order(m1.orderId); o.krCarrier = 'CJ대한통운'; o.krTracking = '690000001114'; PW.setStatus(o.id, 'OUT_DONE', 'PW TEST', { system: true }); return 1; });
    let t1 = await MK.shipTick();
    mine = await view(A);
    check('출고완료 + CJ 운송장 → 스마트스토어 발송처리 1번(코드 CJGLS · 운송장 · 주문상품번호)', NV.S.dispatch.length === 1 && NV.S.dispatch[0].dispatchProductOrders[0].productOrderId === 'PTN1' && NV.S.dispatch[0].dispatchProductOrders[0].deliveryCompanyCode === 'CJGLS' && NV.S.dispatch[0].dispatchProductOrders[0].trackingNumber === '690000001114', NV.S.dispatch[0]);
    check('발송 완료 표시', mine.find(x => x.itemNo === 'PTN1').state === 'SENT', t1);
    await MK.shipTick(); await MK.shipTick();
    check('다시 돌려도 발송처리 두 번 안 감(1번 그대로)', NV.S.dispatch.length === 1);

    // 쿠팡: 실패 → 다시
    CP.S.failInvoice = 1;
    await E.system(PW => { const o = PW.order(c1.orderId); o.krCarrier = 'CJ대한통운'; o.krTracking = '690000001125'; PW.setStatus(o.id, 'OUT_DONE', 'PW TEST', { system: true }); return 1; });
    await MK.shipTick();
    mine = await view(A);
    let cr = mine.find(x => x.market === 'coupang');
    check('쿠팡 송장업로드 실패 → 발송 대기에 남고 실패 1번 기록(까닭)', CP.S.invoices.length === 1 && cr.state === 'SHIP_WAIT' && cr.ship.tries === 1 && /일부러 실패/.test(cr.ship.lastErr), cr.ship);
    check('송장 올리기 전 상품준비중 처리 · 송장 본문(박스·주문·옵션·CJGLS·분리배송 아님)', CP.S.ack.length === 1 && CP.S.invoices[0].orderSheetInvoiceApplyDtos[0].shipmentBoxId === 640000000001 && CP.S.invoices[0].orderSheetInvoiceApplyDtos[0].deliveryCompanyCode === 'CJGLS' && CP.S.invoices[0].orderSheetInvoiceApplyDtos[0].splitShipping === false, CP.S.invoices[0]);
    await MK.shipTick();
    check('기다리는 동안(5분)은 다시 안 보냄', CP.S.invoices.length === 1);
    await E.system(PW => { PW.mkOrder(cr.id).ship.next = Date.now() - 1; return 1; });   // 5분 지난 것으로
    await MK.shipTick();
    mine = await view(A); cr = mine.find(x => x.market === 'coupang');
    check('기다린 뒤 다시 → 성공 · 발송 완료', CP.S.invoices.length === 2 && cr.state === 'SENT', cr.state);
    await MK.shipTick();
    check('성공 뒤로는 다시 안 감', CP.S.invoices.length === 2);

    // 관리자: 연동 회원 목록(원문 없음)
    r = await AD.get('/api/admin/market/accounts');
    check('관리자 연동 회원 목록: A 의 두 마켓 · 키 원문 없음', r.body.ok && r.body.accounts.filter(x => x.memberId === aId).length === 2 && leaks(r.text) === 0, r.body.accounts && r.body.accounts.length);
    const admView = (await AD.get('/api/pw/state?scope=admin')).body.db;
    check('관리자 자료: 수집 주문(실패 건 보기용) 보임 · 키 없음', (admView.mkOrders || []).length === 4 && leaks(JSON.stringify(admView)) === 0);
    check('네이버 토큰은 한 번 받아 재사용(토큰 요청 1번)', NV.S.tokenCalls === 1, NV.S.tokenCalls);
    // 키 지우기
    r = await A.del('/api/market/accounts/naver');
    check('연동 키 지우기', r.body.ok && r.body.deleted === 1);
    MK.stop();
  } finally {
    if (server) await new Promise(ok => server.close(ok));
    if (pool) await pool.end().catch(() => {});
    await mdb.stop().catch(() => {});
    NV.srv.close(); CP.srv.close();
    fs.rmSync(filesDir, { recursive: true, force: true });
  }
}

(async () => {
  try { partA(); await partB(); } catch (e) { console.error(e); results.push({ name: '예외', ok: false }); }
  const bad = results.filter(r => !r.ok);
  console.log('\n주문 자동처리 시험 ' + (results.length - bad.length) + '/' + results.length + ' 통과');
  process.exit(bad.length ? 1 : 0);
})();
