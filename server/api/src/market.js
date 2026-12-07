/* 주문 자동처리 — 오픈마켓 연동(서버 전용, 12/8)
   하는 일
     ① 회원이 넣은 마켓 키를 암호화해 market_accounts 표에 둠(응답·화면·로그에는 끝 4자리만. 브라우저 저장소에 두지 않음)
     ② MARKET_EVERY_MIN 분마다 회원별로 결제완료 주문을 읽어 업무 엔진 PW.mkImport(같은 주문상품번호는 한 번만) → 매칭·통관부호 확인 → 구매대행 신청서 자동 작성(store.market.js)
     ③ MARKET_SHIP_EVERY_MIN 분마다 PW.mkTakeDue(출고완료 + 국내 운송장 → 발송 대기 건)를 꺼내 마켓 발송처리 → PW.mkShipResult(성공 1번이면 끝 · 실패는 다시, 5번이면 실패로 멈춤)
   안전장치: MARKET_LIVE=1 이 아니면 마켓과 통신하지 않음(키 저장·화면만). 실제 발송처리는 실제 고객에게 나가는 일이라 대표 승인 뒤에 켬
   설정(.env 또는 서버 환경변수): MARKET_LIVE · MARKET_EVERY_MIN(기본 10) · MARKET_SHIP_EVERY_MIN(기본 5) · MARKET_NAVER_BASE · MARKET_COUPANG_BASE(시험용 가짜 서버 주소)
   공식 문서(12/8 확인)
     네이버 커머스API  인증 https://apicenter.commerce.naver.com/docs/commerce-api/current/exchange-sellers-auth
                       변경 주문 https://apicenter.commerce.naver.com/docs/commerce-api/current/seller-get-last-changed-status-pay-order-seller
                       주문 상세 https://apicenter.commerce.naver.com/docs/commerce-api/current/seller-get-product-orders-pay-order-seller
                       발송처리  https://apicenter.commerce.naver.com/docs/commerce-api/current/seller-dispatch-product-orders-pay-order-seller
     쿠팡 OPEN API     서명(HMAC) https://developers.coupang.com/ko/getting-started/creating-hmac-signature
                       발주서 목록(v5) https://developers.coupang.com/ko/api/shipments/po-list-query-paging-by-day
                       상품준비중 https://developers.coupang.com/ko/api/shipments/changing-the-status-to-product-in-preparation
                       송장업로드 https://developers.coupang.com/ko/api/shipments/uploading-waybills
   주소(고객, 로그인·수강생): GET /api/market/accounts · PUT /api/market/accounts/:market · DELETE /api/market/accounts/:market · POST /api/market/sync
   주소(관리자, 회원관리): GET /api/admin/market/accounts */
'use strict';
const crypto = require('crypto');
const { t16 } = require('./db');

const REAL = { naver: 'https://api.commerce.naver.com/external', coupang: 'https://api-gateway.coupang.com' };
const NAME = { naver: '스마트스토어', coupang: '쿠팡' };
const FIELDS = {
  naver: { clientId: /^[A-Za-z0-9_-]{8,64}$/, clientSecret: /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{22}$/ },
  coupang: { vendorId: /^[A-Z][0-9]{8}$/, accessKey: /^[A-Za-z0-9-]{8,80}$/, secretKey: /^[A-Za-z0-9-]{8,120}$/ }
};
const FIELD_NAME = { clientId: '애플리케이션 ID', clientSecret: '애플리케이션 시크릿', vendorId: '업체코드', accessKey: 'Access Key', secretKey: 'Secret Key' };
const last4 = v => { const s = String(v || ''); return s ? '…' + s.slice(-4) : ''; };
const pad = n => String(n).padStart(2, '0');
/* 한국 시각 ISO(+09:00) — 네이버 날짜 칸 */
function kstIso(ms) { const d = new Date(ms + 9 * 3600000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}.000+09:00`; }
function kstYmd(ms) { return kstIso(ms).slice(0, 10); }
const money = v => (v && typeof v === 'object' ? Math.round(+v.units || 0) : Math.round(+v || 0));   // 쿠팡 금액은 {currencyCode, units, nanos}
const idNum = v => { const n = Number(v); return Number.isSafeInteger(n) ? n : String(v); };
const clean = s => String(s == null ? '' : s).replace(/[\r\n]+/g, ' ').slice(0, 280);

/* 쿠팡 HMAC 서명: signed-date(UTC yyMMddTHHmmssZ) + method + path + query(? 없이) → HmacSHA256 hex */
function coupangAuth(method, path, query, accessKey, secretKey, now) {
  const d = new Date(now || Date.now());
  const dt = String(d.getUTCFullYear()).slice(2) + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + 'Z';
  const sig = crypto.createHmac('sha256', secretKey).update(dt + method + path + (query || '')).digest('hex');
  return `CEA algorithm=HmacSHA256, access-key=${accessKey}, signed-date=${dt}, signature=${sig}`;
}
/* 네이버 서명: bcrypt(client_id + "_" + timestamp, client_secret 을 salt 로) → base64 */
function naverSign(clientId, clientSecret, ts) {
  const bcrypt = require('bcryptjs');
  return Buffer.from(bcrypt.hashSync(clientId + '_' + ts, clientSecret), 'utf8').toString('base64');
}

/* ---------- 마켓 응답 → PW.mkImport 한 줄 ---------- */
function fromNaver(d) {
  const po = d.productOrder || {}, od = d.order || {}, sa = po.shippingAddress || {};
  return { market: 'naver', key: 'naver:' + po.productOrderId, orderNo: String(od.orderId || ''), itemNo: String(po.productOrderId || ''), productId: String(po.productId || ''),
    optionId: po.optionManageCode ? String(po.optionManageCode) : '', optionText: po.productOption || '', productName: po.productName || '', qty: +po.quantity || 1,
    amount: Math.round(+po.totalPaymentAmount || 0), settle: po.expectedSettlementAmount == null ? null : Math.round(+po.expectedSettlementAmount), payAt: String(od.paymentDate || '').slice(0, 16).replace('T', ' '),
    receiver: { nameKo: sa.name || '', phone: sa.tel1 || sa.tel2 || '', zip: sa.zipCode || '', addr1: sa.baseAddress || '', addrDet: sa.detailedAddress || '', pccc: po.individualCustomUniqueCode || '', memo: po.shippingMemo || '' } };
}
function fromCoupang(s) {
  const r = s.receiver || {}, ov = s.overseaShippingInfoDto || {};
  return (s.orderItems || []).map(it => {
    const n = (+it.shippingCount || 0) - (+it.cancelCount || 0) - (+it.holdCountForCancel || 0);
    if (n <= 0) return null;
    return { market: 'coupang', key: 'coupang:' + s.shipmentBoxId + ':' + it.vendorItemId, orderNo: String(s.orderId || ''), itemNo: s.shipmentBoxId + '-' + it.vendorItemId, boxId: String(s.shipmentBoxId || ''),
      vendorItemId: String(it.vendorItemId || ''), productId: String(it.sellerProductId || ''), optionId: String(it.vendorItemId || ''), optionText: it.sellerProductItemName || it.vendorItemName || '',
      productName: it.sellerProductName || it.vendorItemName || '', qty: n, amount: money(it.orderPrice) || money(it.salesPrice) * n, settle: null, payAt: String(s.paidAt || s.orderedAt || '').slice(0, 16).replace('T', ' '),
      receiver: { nameKo: r.name || '', phone: r.safeNumber || r.receiverNumber || '', zip: r.postCode || '', addr1: r.addr1 || '', addrDet: r.addr2 || '', pccc: ov.personalCustomsClearanceCode || '', memo: s.parcelPrintMessage || '' } };
  }).filter(Boolean);
}

function makeMarket({ pool, sec, engine, env, log, pcccCheck }) {
  env = env || process.env; log = log || (() => {});
  const live = /^(1|true|yes)$/i.test(String(env.MARKET_LIVE || ''));
  const base = { naver: String(env.MARKET_NAVER_BASE || REAL.naver).replace(/\/+$/, ''), coupang: String(env.MARKET_COUPANG_BASE || REAL.coupang).replace(/\/+$/, '') };
  const every = Math.max(1, +(env.MARKET_EVERY_MIN || 10)), shipEvery = Math.max(1, +(env.MARKET_SHIP_EVERY_MIN || 5));
  const tokens = new Map();   // 네이버 토큰(메모리에만): 회원 id → {token, exp}
  const state = { lastTick: '', lastShip: '', running: false, shipping: false, calls: 0 };
  const aad = (memberId, market) => 'market_accounts.cred:' + memberId + ':' + market;
  const why0 = '실제 마켓 연결은 아직 꺼져 있습니다(대표 승인 뒤 켬). 키는 저장해 두었다가 켜지면 바로 수집합니다';

  /* ---------- 키 ---------- */
  function checkCred(market, b) {
    const f = FIELDS[market]; if (!f) return { why: '지원하지 않는 마켓입니다' };
    const out = {};
    for (const k of Object.keys(f)) {
      const v = String((b || {})[k] == null ? '' : b[k]).trim();
      if (!v) return { why: FIELD_NAME[k] + ' 을(를) 넣어 주십시오', field: k };
      if (!f[k].test(v)) return { why: FIELD_NAME[k] + ' 꼴이 맞지 않습니다. 마켓 화면에서 복사한 값을 그대로 붙여 넣어 주십시오', field: k };
      out[k] = v;
    }
    return { cred: out };
  }
  const tailOf = cred => JSON.stringify(Object.fromEntries(Object.keys(cred).map(k => [k, last4(cred[k])])));
  function pub(r) {
    let tail = {}; try { tail = JSON.parse(r.tail || '{}'); } catch (e) { tail = {}; }
    return { market: r.market, name: NAME[r.market], tail, use: !!r.use_yn, lastSyncAt: t16(r.last_sync_at), lastOkAt: t16(r.last_ok_at), lastAdded: Number(r.last_added || 0), lastErr: r.last_err || '' };
  }
  async function accountsOf(memberId) { const [rows] = await pool.execute('SELECT * FROM market_accounts WHERE member_id = ? ORDER BY market', [memberId]); return rows; }
  async function account(memberId, market) { const [rows] = await pool.execute('SELECT * FROM market_accounts WHERE member_id = ? AND market = ?', [memberId, market]); return rows[0] || null; }
  const credOf = r => JSON.parse(sec.dec(r.cred_enc, aad(r.member_id, r.market)));
  async function saveAccount(memberId, market, body) {
    const c = checkCred(market, body); if (!c.cred) return { ok: false, why: c.why, field: c.field };
    const enc = sec.enc(JSON.stringify(c.cred), aad(memberId, market)), tail = tailOf(c.cred);
    await pool.execute(`INSERT INTO market_accounts (id, member_id, market, cred_enc, tail, use_yn) VALUES (?,?,?,?,?,1)
      ON DUPLICATE KEY UPDATE cred_enc = VALUES(cred_enc), tail = VALUES(tail), use_yn = 1, last_err = ''`, ['ma' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'), memberId, market, enc, tail]);
    if (market === 'naver') tokens.delete(memberId);
    return { ok: true, account: pub(await account(memberId, market)) };
  }
  async function deleteAccount(memberId, market) { const [r] = await pool.execute('DELETE FROM market_accounts WHERE member_id = ? AND market = ?', [memberId, market]); if (market === 'naver') tokens.delete(memberId); return { ok: true, deleted: r.affectedRows }; }

  /* ---------- 통신 ---------- */
  async function http(url, opt) {
    state.calls++;
    const r = await fetch(url, Object.assign({ signal: AbortSignal.timeout(20000) }, opt));
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : {}; } catch (e) { j = null; }
    return { status: r.status, j: j || {}, text: j ? '' : text.slice(0, 200) };
  }
  const errOf = (x, what) => clean(what + ' 실패 (' + x.status + ') ' + ((x.j && (x.j.message || x.j.msg || (x.j.error && (x.j.error.message || x.j.error)) || x.j.code)) || x.text || ''));

  /* 네이버: 토큰(3시간, 남은 시간이 30분 넘으면 같은 토큰을 줌 — 2시간 지나면 새로 받음) */
  async function naverToken(memberId, cred, force) {
    const t = tokens.get(memberId);
    if (!force && t && t.exp > Date.now()) return t.token;
    const ts = Date.now();
    const body = new URLSearchParams({ client_id: cred.clientId, timestamp: String(ts), client_secret_sign: naverSign(cred.clientId, cred.clientSecret, ts), grant_type: 'client_credentials', type: 'SELF' });
    const x = await http(base.naver + '/v1/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
    if (x.status !== 200 || !x.j.access_token) throw new Error(errOf(x, '스마트스토어 인증'));
    tokens.set(memberId, { token: x.j.access_token, exp: Date.now() + Math.min(7200, Math.max(60, (+x.j.expires_in || 10800) - 1800)) * 1000 });
    return x.j.access_token;
  }
  async function naverCall(memberId, cred, method, path, body, what) {
    for (let i = 0; i < 2; i++) {
      const tk = await naverToken(memberId, cred, i > 0);
      const x = await http(base.naver + path, { method, headers: Object.assign({ Authorization: 'Bearer ' + tk, Accept: 'application/json' }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
      if (x.status === 401 && i === 0) { tokens.delete(memberId); continue; }
      if (x.status < 200 || x.status >= 300) throw new Error(errOf(x, what));
      return x.j;
    }
  }
  async function naverFetch(acc, cred, fromMs) {
    const ids = new Set(), now = Date.now();
    let from = Math.max(fromMs, now - 7 * 86400000);
    for (let w = 0; w < 8 && from < now; w++) {   // 한 번에 24시간씩(문서: lastChangedTo 를 빼면 시작부터 24시간)
      const to = Math.min(now, from + 86400000);
      let q = { lastChangedFrom: kstIso(from), lastChangedTo: kstIso(to), lastChangedType: 'PAYED', limitCount: '300' };
      for (let p = 0; p < 20; p++) {
        const j = await naverCall(acc.member_id, cred, 'GET', '/v1/pay-order/seller/product-orders/last-changed-statuses?' + new URLSearchParams(q).toString(), null, '스마트스토어 변경 주문 조회');
        const d = j.data || {};
        (d.lastChangeStatuses || []).forEach(x => { if (x && x.productOrderId) ids.add(String(x.productOrderId)); });
        if (!d.more || !d.more.moreFrom) break;
        q = Object.assign({}, q, { lastChangedFrom: d.more.moreFrom, moreSequence: String(d.more.moreSequence || '') });
      }
      from = to;
    }
    const out = [], list = [...ids];
    for (let i = 0; i < list.length; i += 300) {
      const j = await naverCall(acc.member_id, cred, 'POST', '/v1/pay-order/seller/product-orders/query', { productOrderIds: list.slice(i, i + 300) }, '스마트스토어 주문 상세 조회');
      (j.data || []).forEach(d => { if (d && d.productOrder && d.productOrder.productOrderStatus === 'PAYED') out.push(fromNaver(d)); });
    }
    return out;
  }
  async function naverShip(acc, cred, job) {
    const j = await naverCall(acc.member_id, cred, 'POST', '/v1/pay-order/seller/product-orders/dispatch',
      { dispatchProductOrders: [{ productOrderId: job.itemNo, deliveryMethod: 'DELIVERY', deliveryCompanyCode: job.carrierCode, trackingNumber: job.tracking, dispatchDate: kstIso(Date.now()) }] }, '스마트스토어 발송처리');
    const d = j.data || {};
    if ((d.successProductOrderIds || []).map(String).includes(String(job.itemNo))) return { ok: true };
    const f = (d.failProductOrderInfos || []).filter(x => String(x.productOrderId) === String(job.itemNo))[0];
    return { ok: false, why: clean('스마트스토어가 받지 않았습니다' + (f ? ' — ' + (f.message || f.code || '') : '')) };
  }

  /* 쿠팡: 결제완료(ACCEPT) 발주서 — 최근 7일(상품준비중으로 넘기기 전까지 ACCEPT 에 남음) */
  async function coupangCall(cred, method, path, query, body, what) {
    const x = await http(base.coupang + path + (query ? '?' + query : ''), { method, headers: Object.assign({ Authorization: coupangAuth(method, path, query, cred.accessKey, cred.secretKey), 'X-Requested-By': cred.vendorId, Accept: 'application/json' }, body ? { 'Content-Type': 'application/json;charset=UTF-8' } : {}), body: body ? JSON.stringify(body) : undefined });
    if (x.status < 200 || x.status >= 300) throw new Error(errOf(x, what));
    return x.j;
  }
  async function coupangFetch(acc, cred) {
    const now = Date.now(), path = '/v2/providers/openapi/apis/api/v5/vendors/' + encodeURIComponent(cred.vendorId) + '/ordersheets', out = [];
    let next = '';
    for (let p = 0; p < 40; p++) {
      const query = 'createdAtFrom=' + kstYmd(now - 6 * 86400000) + '%2B09:00&createdAtTo=' + kstYmd(now) + '%2B09:00&status=ACCEPT&maxPerPage=50' + (next ? '&nextToken=' + encodeURIComponent(next) : '');
      const j = await coupangCall(cred, 'GET', path, query, null, '쿠팡 발주서 조회');
      (j.data || []).forEach(s => fromCoupang(s).forEach(r => out.push(r)));
      next = j.nextToken || ''; if (!next) break;
    }
    return out;
  }
  async function coupangShip(acc, cred, job) {
    const vp = '/v2/providers/openapi/apis/api/v4/vendors/' + encodeURIComponent(cred.vendorId);
    // 송장은 상품준비중(INSTRUCT)에만 올라감 → 먼저 상품준비중 처리(이미 넘어간 묶음은 실패해도 그대로 송장으로)
    try { await coupangCall(cred, 'PATCH', vp + '/ordersheets/acknowledgement', '', { vendorId: cred.vendorId, shipmentBoxIds: [idNum(job.boxId)] }, '쿠팡 상품준비중 처리'); } catch (e) { log('market.ack', { why: clean(e.message) }); }
    const j = await coupangCall(cred, 'POST', vp + '/orders/invoices', '', { vendorId: cred.vendorId, orderSheetInvoiceApplyDtos: [{ shipmentBoxId: idNum(job.boxId), orderId: idNum(job.orderNo), vendorItemId: idNum(job.vendorItemId),
      deliveryCompanyCode: job.carrierCode, invoiceNumber: job.tracking, splitShipping: false, preSplitShipped: false, estimatedShippingDate: '' }] }, '쿠팡 송장업로드');
    const d = j.data || {}, r = (d.responseList || [])[0] || {};
    if (r.succeed === true || (d.responseCode === 0 && r.succeed !== false)) return { ok: true };
    return { ok: false, why: clean('쿠팡이 받지 않았습니다 — ' + (r.resultMessage || r.resultCode || d.responseMessage || '')), final: r.retryRequired === false && /DUPLICATE|CANCELED|INVALID_INVOICE/.test(String(r.resultCode || '')) };
  }
  const ADAPT = { naver: { fetch: naverFetch, ship: naverShip }, coupang: { fetch: coupangFetch, ship: coupangShip } };

  /* ---------- 수집 ---------- */
  const allowed = memberId => engine.read(PW => (PW.mkAllowed ? PW.mkAllowed(memberId) : false));
  async function syncAccount(acc) {
    const startMs = Date.now();
    try {
      if (!(await allowed(acc.member_id))) throw new Error('수강생·허용 회원이 아니어서 수집하지 않습니다');
      const cred = credOf(acc), from = acc.sync_from ? new Date(acc.sync_from).getTime() : startMs - 3 * 86400000;
      const rows = await ADAPT[acc.market].fetch(acc, cred, from);
      if (pcccCheck) for (const r of rows) { try { r.pcccCheck = await pcccCheck(r.receiver.nameKo, r.receiver.pccc, r.receiver.phone); } catch (e) { r.pcccCheck = null; } }
      const res = await engine.system(PW => PW.mkImport(acc.member_id, rows, { actor: '주문 수집' }));
      const v = (res && res.result && res.result.value) || {};
      await pool.execute('UPDATE market_accounts SET last_sync_at = NOW(), last_ok_at = NOW(), last_added = ?, last_err = \'\', sync_from = ? WHERE id = ?', [v.added || 0, new Date(startMs - 10 * 60000), acc.id]);
      if (v.added) log('market.sync', { market: acc.market, added: v.added, created: v.created || 0 });
      return Object.assign({ ok: true, market: acc.market }, v);
    } catch (e) {
      const why = clean(e.message || e);
      await pool.execute('UPDATE market_accounts SET last_sync_at = NOW(), last_err = ? WHERE id = ?', [why, acc.id]).catch(() => {});
      log('market.sync.fail', { market: acc.market, why });
      return { ok: false, market: acc.market, why };
    }
  }
  async function syncMember(memberId) {
    const out = [];
    for (const acc of await accountsOf(memberId)) if (acc.use_yn) out.push(await syncAccount(acc));
    return out;
  }
  async function syncAll() {
    if (state.running) return { ok: false, why: '이미 수집 중입니다' };
    state.running = true;
    try {
      const [accs] = await pool.query('SELECT * FROM market_accounts WHERE use_yn = 1 ORDER BY member_id, market');
      const out = []; for (const a of accs) out.push(await syncAccount(a));
      state.lastTick = new Date().toISOString();
      return { ok: true, list: out };
    } finally { state.running = false; }
  }

  /* ---------- 발송처리 ---------- */
  async function shipTick() {
    if (state.shipping) return { ok: false, why: '이미 보내는 중입니다' };
    state.shipping = true;
    try {
      const r = await engine.system(PW => (PW.mkTakeDue ? PW.mkTakeDue(Date.now(), 50) : []));
      const jobs = (r && r.result && r.result.value) || [], out = [];
      for (const job of jobs) {
        let res;
        try {
          const acc = await account(job.memberId, job.market);
          if (!acc || !acc.use_yn) res = { ok: false, why: NAME[job.market] + ' 연동 키가 없습니다. 주문 자동처리 > 마켓 연동에서 키를 넣어 주십시오' };
          else res = await ADAPT[job.market].ship(acc, credOf(acc), job);
        } catch (e) { res = { ok: false, why: clean(e.message || e) }; }
        await engine.system(PW => PW.mkShipResult(job.id, res, Date.now()));
        out.push({ id: job.id, ok: !!res.ok });
        log(res.ok ? 'market.ship' : 'market.ship.fail', { market: job.market, why: res.ok ? '' : res.why });
      }
      state.lastShip = new Date().toISOString();
      return { ok: true, list: out };
    } finally { state.shipping = false; }
  }

  let t1 = null, t2 = null;
  function start() {
    if (!live || t1) return false;
    t1 = setInterval(() => { syncAll().catch(e => log('market.tick.fail', { why: clean(e.message) })); }, every * 60000);
    t2 = setInterval(() => { shipTick().catch(e => log('market.ship.tick.fail', { why: clean(e.message) })); }, shipEvery * 60000);
    if (t1.unref) t1.unref(); if (t2.unref) t2.unref();
    return true;
  }
  function stop() { if (t1) clearInterval(t1); if (t2) clearInterval(t2); t1 = t2 = null; }
  function status() { return { live, every: every + '분', shipEvery: shipEvery + '분', why: live ? '' : why0, lastTick: state.lastTick, lastShip: state.lastShip }; }
  return { live, why0, saveAccount, deleteAccount, accountsOf, pub, syncMember, syncAll, shipTick, start, stop, status, _state: state, _tokens: tokens };
}

function mountMarket(app, { cfg, pool, sec, auth, engine, wrap, fail, slow, needAdmin, M, env, pcccCheck }) {
  const mk = makeMarket({ pool, sec, engine, env: env || process.env, log: (k, d) => console.warn('[market] ' + k + ' ' + JSON.stringify(d || {})), pcccCheck });
  const lastSync = new Map();
  /* 로그인한 수강생·허용 회원만 */
  async function needSeller(req, res) {
    const s = await auth.readSession(req, 'member');
    const r = s && await M.byId(s.actorId);
    if (!r || r.left_yn || !r.approved) { fail(res, 401, '로그인이 필요합니다'); return null; }
    const ok = await engine.read(PW => (PW.mkAllowed ? PW.mkAllowed(r.id) : false));
    if (!ok) { fail(res, 403, '주문 자동처리는 수강생·허용 회원만 쓸 수 있습니다'); return null; }
    return r;
  }
  const marketOf = (req, res) => { const m = String(req.params.market || ''); if (!NAME[m]) { fail(res, 400, '지원하지 않는 마켓입니다'); return null; } return m; };
  app.get('/api/market/accounts', wrap(async (req, res) => {
    const r = await needSeller(req, res); if (!r) return;
    res.json({ ok: true, live: mk.live, why: mk.live ? '' : mk.why0, accounts: (await mk.accountsOf(r.id)).map(mk.pub) });
  }));
  app.put('/api/market/accounts/:market', slow(20), wrap(async (req, res) => {
    const r = await needSeller(req, res); if (!r) return;
    const m = marketOf(req, res); if (!m) return;
    const out = await mk.saveAccount(r.id, m, req.body || {});
    if (!out.ok) return fail(res, 400, out.why, { field: out.field });
    await auth.audit('member', r.id, 'member.market.save', m, req);   // 키 값은 남기지 않음
    res.json(out);
  }));
  app.delete('/api/market/accounts/:market', wrap(async (req, res) => {
    const r = await needSeller(req, res); if (!r) return;
    const m = marketOf(req, res); if (!m) return;
    const out = await mk.deleteAccount(r.id, m);
    await auth.audit('member', r.id, 'member.market.delete', m, req);
    res.json(out);
  }));
  app.post('/api/market/sync', wrap(async (req, res) => {
    const r = await needSeller(req, res); if (!r) return;
    if (!mk.live) return fail(res, 400, mk.why0);
    if (Date.now() - (lastSync.get(r.id) || 0) < 60000) return fail(res, 429, '1분 뒤에 다시 눌러 주십시오');
    lastSync.set(r.id, Date.now());
    res.json({ ok: true, list: await mk.syncMember(r.id) });
  }));
  /* 관리자: 연동 회원 목록(키는 끝 4자리만) */
  app.get('/api/admin/market/accounts', needAdmin({ menu: '회원관리' }), wrap(async (req, res) => {
    const [rows] = await pool.query('SELECT a.*, m.name member_name, m.login_id, m.box FROM market_accounts a JOIN members m ON m.id = a.member_id ORDER BY a.updated_at DESC LIMIT 2000');
    res.json(Object.assign({ ok: true, accounts: rows.map(x => Object.assign(mk.pub(x), { memberId: x.member_id, memberName: x.member_name, loginId: x.login_id, box: x.box })) }, mk.status()));
  }));
  mk.start();
  return mk;
}

module.exports = { makeMarket, mountMarket, coupangAuth, naverSign, fromNaver, fromCoupang, REAL };
