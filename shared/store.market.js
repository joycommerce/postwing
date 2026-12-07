/* 포스트윙 공용 확장 — 주문 자동처리(2단계: 셀러·수강생용, 12/8)
   흐름: 오픈마켓 주문 수집(서버 server/api/src/market.js 가 마켓 API 로 읽어 PW.mkImport) → 매칭표로 소싱 상품 찾기 → 구매대행 신청서(type 'buy') 자동 작성
         → (구매·입고·출고는 기존 흐름) → 출고완료 + 국내 운송장이 붙으면 발송 대기 → 서버가 마켓에 발송처리(PW.mkTakeDue → 마켓 API → PW.mkShipResult)
   이 파일은 자료·규칙만(마켓과 통신하지 않음). 마켓 키·토큰은 여기(PW.db)에 두지 않는다 — 서버 market_accounts 표에 암호화(화면·자료에는 끝 4자리만)
   자료
     db.mkOrders = [{id:'MK…', memberId, market:'naver'|'coupang', key(마켓:주문상품번호 — 같은 주문 두 번 안 받음), orderNo(마켓 주문번호), itemNo(주문상품번호),
                     boxId·vendorItemId(쿠팡 송장 올릴 때), productId, optionId, productName, optionText, qty, amount(판매가 합), settle(정산예정액 | null),
                     receiver:{nameKo, phone, zip, addr1, addrDet, addr, pccc, memo}, pcccCheck:{ok, real, why}(서버가 물어본 결과, 없으면 형식만),
                     state, why(멈춘 까닭), orderId(포스트윙 구매대행 주문), mapId, ship:{carrier, tracking, tries, next(ms), claim(ms), lastErr, sentAt}, at, payAt, log[]}]
       state: NEW 신규(자동 작성 꺼짐) · NEED_MATCH 매칭 필요 · PCCC_CHECK 통관부호 확인 · ORDERED 구매 진행 · SHIP_WAIT 발송 대기 · SENT 발송 완료 · FAIL 발송 실패 · SKIP 직접 처리 · CANCEL 취소
     db.mkMaps = [{id:'MM…', memberId, market, productId, optionKey('*' = 모든 옵션), label, url, shop, optText, mult(개수 배수), priceCny, customsId, nameEn, img, at}]
     회원 m.student(수강생 — 관리자만 켬) · m.mk = {auto(자동 작성, 기본 켬), centerId, methodId, autoPay, feeRate:{coupang:%}}
     설정 db.settings.mkOpenAll — 수강생이 아닌 셀러 회원에게도 열기 */
(function (root) {
  'use strict';
  var PW = root.PW; if (!PW) return;
  var U = function () { return PW._; };
  var fail = function (why) { return { ok: false, why: why }; };
  var int0 = function (x) { var n = Math.floor(+x); return isFinite(n) && n > 0 ? n : 0; };
  var str = function (v, n) { return String(v == null ? '' : v).trim().slice(0, n || 200); };

  PW.MK = { naver: '스마트스토어', coupang: '쿠팡' };
  PW.MK_STATE = { NEW: '신규', NEED_MATCH: '매칭 필요', PCCC_CHECK: '통관부호 확인', ORDERED: '구매 진행', SHIP_WAIT: '발송 대기', SENT: '발송 완료', FAIL: '발송 실패', SKIP: '직접 처리', CANCEL: '취소' };
  /* 국내 택배사(PW.KR_CARRIERS 저장값) → 마켓 택배사 코드.
     CJ대한통운 CJGLS: 네이버 발송처리 문서(https://apicenter.commerce.naver.com/docs/commerce-api/current/seller-dispatch-product-orders-pay-order-seller)·
     쿠팡 택배사 코드표(https://developers.coupang.com/ko/api/logistics/courier-code) 둘 다 확인. 한진 HANJIN·경동 KDEXP 는 쿠팡 표 확인, 대신 DAESIN 은 실제 연결 전 대조 필요 */
  PW.MK_CARRIER = { 'CJ대한통운': 'CJGLS', '한진택배': 'HANJIN', '경동화물': 'KDEXP', '대신화물': 'DAESIN' };
  PW.MK_MAX_TRY = 5;                                   // 발송처리 실패 다시 하기 횟수(넘으면 발송 실패로 멈춤)
  var BACKOFF = [5, 15, 60, 180];                      // 다시 할 때까지 기다리는 분(1·2·3·4번째 실패 뒤)
  var CLAIM_MS = 10 * 60000;                           // 서버가 보내는 중이라고 잡아 둔 건은 10분 동안 다시 내지 않음(두 번 보내지 않게)
  var SHIPPED = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'];
  var OPEN = ['NEW', 'NEED_MATCH', 'PCCC_CHECK'];

  PW.ensure(function (db) {
    if (!Array.isArray(db.mkMaps)) db.mkMaps = [];
    if (!Array.isArray(db.mkOrders)) { db.mkOrders = []; demo(db); }
  });

  /* ---------- 쓸 수 있는 회원 ---------- */
  PW.mkAllowed = function (memberId) {
    var m = PW.member(memberId); if (!m || m.left) return false;
    return m.student === true || !!(PW.db.settings && PW.db.settings.mkOpenAll);
  };
  PW.mkConf = function (memberId) {
    var m = PW.member(memberId) || {}, c = m.mk || {}, c0 = (PW.db.settings.centers || [])[0] || {};
    return { auto: c.auto !== false, centerId: c.centerId || c0.id || '', methodId: c.methodId || 'SEA', autoPay: !!c.autoPay, feeRate: c.feeRate || {} };
  };
  /* 회원 설정: 자동 작성 켜기·끄기, 받을 센터·운송방식, 자동결제, 쿠팡 판매수수료율(정산예정액 추정용) */
  PW.mkSetConf = function (memberId, conf, actor) {
    var m = PW.member(memberId); if (!m) return fail('회원 없음');
    if (!PW.mkAllowed(memberId)) return fail('주문 자동처리는 수강생·허용 회원만 쓸 수 있습니다');
    conf = conf || {}; var c = m.mk = m.mk || {};
    if (conf.auto !== undefined) c.auto = !!conf.auto;
    if (conf.centerId !== undefined) { if (conf.centerId && !PW.center(conf.centerId)) return fail('없는 배송센터입니다'); c.centerId = str(conf.centerId, 20); }
    if (conf.methodId !== undefined) { if (conf.methodId && !PW.METHODS[conf.methodId]) return fail('없는 운송방식입니다'); c.methodId = str(conf.methodId, 10); }
    if (conf.autoPay !== undefined) c.autoPay = !!conf.autoPay;
    if (conf.feeRate && typeof conf.feeRate === 'object') {
      c.feeRate = c.feeRate || {};
      Object.keys(PW.MK).forEach(function (k) { if (conf.feeRate[k] === undefined) return; var v = +conf.feeRate[k]; if (conf.feeRate[k] === '' || conf.feeRate[k] === null) delete c.feeRate[k]; else if (isFinite(v) && v >= 0 && v < 50) c.feeRate[k] = Math.round(v * 100) / 100; });
    }
    PW.save();
    var r = c.auto ? PW.mkProcess(memberId) : { created: 0 };
    return { ok: true, created: r.created || 0 };
  };
  /* 관리자: 수강생 표시 켜기·끄기 · 모든 셀러 회원에게 열기 */
  PW.mkSetStudent = function (memberId, on, actor) {
    var m = PW.member(memberId); if (!m) return fail('회원 없음');
    on = !!on; if (!!m.student === on) return { ok: true, same: true };
    m.student = on; (m.mkLog = m.mkLog || []).push({ at: PW.now(), by: actor || '관리자', text: '수강생(주문 자동처리) ' + (on ? '켬' : '끔') });
    if (m.mkLog.length > 30) m.mkLog.splice(0, m.mkLog.length - 30);
    PW.save(); return { ok: true, on: on };
  };
  PW.mkSetOpenAll = function (on) { PW.db.settings.mkOpenAll = !!on; PW.save(); return { ok: true, on: !!on }; };

  /* ---------- 찾기 ---------- */
  PW.mkOrder = function (id) { return (PW.db.mkOrders || []).filter(function (x) { return x.id === id; })[0]; };
  PW.mkMap = function (id) { return (PW.db.mkMaps || []).filter(function (x) { return x.id === id; })[0]; };
  var norm = function (s) { return String(s == null ? '' : s).replace(/\s+/g, '').toLowerCase(); };
  PW.mkOptKey = function (r) { return r.optionId ? 'id:' + String(r.optionId) : r.optionText ? 'txt:' + norm(r.optionText) : '*'; };
  PW.mkFindMap = function (r) {
    var list = (PW.db.mkMaps || []).filter(function (x) { return x.memberId === r.memberId && x.market === r.market && String(x.productId) === String(r.productId); });
    var k = PW.mkOptKey(r);
    return list.filter(function (x) { return x.optionKey === k; })[0] || list.filter(function (x) { return x.optionKey === '*'; })[0] || null;
  };
  function own(memberId, id) { var r = PW.mkOrder(id); return r && r.memberId === memberId ? r : null; }
  function rlog(r, by, text) { (r.log = r.log || []).push({ at: PW.now(), by: by || '시스템', text: text }); if (r.log.length > 40) r.log.splice(0, r.log.length - 40); }

  /* ---------- 수집한 주문 넣기(서버만 부름) ----------
     rows: 서버 어댑터가 마켓 응답을 같은 꼴로 바꾼 것 [{market, key, orderNo, itemNo, boxId, vendorItemId, productId, optionId, productName, optionText, qty, amount, settle, payAt, receiver, pcccCheck}]
     → {ok, added, dup, created(만든 구매대행 주문 수), need, pccc} */
  PW.mkImport = function (memberId, rows, opt) {
    opt = opt || {};
    if (!PW.member(memberId)) return fail('회원 없음');
    var db = PW.db, have = {}, added = 0, dup = 0;
    db.mkOrders.forEach(function (x) { have[x.key] = 1; });
    (rows || []).forEach(function (s) {
      if (!s || !PW.MK[s.market]) return;
      var key = str(s.key, 120); if (!key || have[key]) { dup++; return; }
      have[key] = 1; added++;
      var rc = s.receiver || {}, a1 = str(rc.addr1, 200), a2 = str(rc.addrDet, 200);
      var conf = PW.mkConf(memberId), amount = Math.round(+s.amount || 0), settle = s.settle == null || s.settle === '' ? null : Math.round(+s.settle);
      if (settle === null && conf.feeRate[s.market] > 0 && amount > 0) { settle = Math.round(amount * (1 - conf.feeRate[s.market] / 100)); }
      var r = { id: U().uid('MK'), memberId: memberId, market: s.market, key: key, orderNo: str(s.orderNo, 60), itemNo: str(s.itemNo, 60), boxId: str(s.boxId, 40), vendorItemId: str(s.vendorItemId, 40),
        productId: str(s.productId, 60), optionId: str(s.optionId, 80), productName: str(s.productName, 200), optionText: str(s.optionText, 200), qty: int0(s.qty) || 1, amount: amount,
        settle: settle, settleEst: s.settle == null && settle !== null ? true : undefined, payAt: str(s.payAt, 25),
        receiver: { nameKo: str(rc.nameKo, 60), phone: str(rc.phone, 30), zip: str(rc.zip, 10), addr1: a1, addrDet: a2, addr: [a1, a2].filter(Boolean).join(' '), pccc: str(rc.pccc, 20).toUpperCase(), memo: str(rc.memo, 200) },
        pcccCheck: s.pcccCheck && typeof s.pcccCheck === 'object' ? { ok: !!s.pcccCheck.ok, real: !!s.pcccCheck.real, why: str(s.pcccCheck.why, 200) } : null,
        state: 'NEW', why: '', orderId: '', mapId: '', ship: null, at: PW.now(), log: [] };
      if (r.settleEst === undefined) delete r.settleEst;
      rlog(r, opt.actor || '주문 수집', PW.MK[s.market] + ' 주문 수집 (' + r.orderNo + ')');
      db.mkOrders.unshift(r);
    });
    var p = added ? PW.mkProcess(memberId) : { created: 0 };
    if (!added) PW.save();
    return { ok: true, added: added, dup: dup, created: p.created || 0, need: p.need || 0, pccc: p.pccc || 0 };
  };

  /* 통관부호 검사(이 자료 안에서 할 수 있는 만큼): 없음 · 형식 · 관세청 조회 결과(서버가 물었으면) · 같은 부호를 다른 이름이 쓴 적 */
  var nameN = function (s) { return String(s || '').replace(/\s+/g, ''); };
  var nameMask = function (s) { s = String(s || ''); return s ? s.charAt(0) + '*'.repeat(Math.max(1, Math.min(3, s.length - 1))) : ''; };
  PW.mkPcccWhy = function (r) {
    var rc = r.receiver || {}, p = String(rc.pccc || '').toUpperCase();
    if (!p) return '통관부호가 없습니다';
    if (!/^P\d{12}$/.test(p)) return '통관부호 형식이 맞지 않습니다 (P + 숫자 12자리)';
    if (r.pcccCheck && r.pcccCheck.ok === false) return r.pcccCheck.why || '관세청 조회: 이름과 통관부호가 맞지 않습니다';
    if (r.pcccConfirmed) return '';
    var nm = nameN(rc.nameKo), other = '';
    (PW.db.mkOrders || []).forEach(function (x) { if (!other && x !== r && x.memberId === r.memberId && String((x.receiver || {}).pccc || '').toUpperCase() === p && nameN((x.receiver || {}).nameKo) !== nm && x.state !== 'PCCC_CHECK') other = (x.receiver || {}).nameKo; });
    (PW.db.orders || []).forEach(function (o) { if (!other && o.memberId === r.memberId && o.receiver && String(o.receiver.pccc || '').toUpperCase() === p && nameN(o.receiver.nameKo) && nameN(o.receiver.nameKo) !== nm) other = o.receiver.nameKo; });
    return other ? '같은 통관부호를 다른 이름(' + nameMask(other) + ')이 쓴 적이 있습니다. 수취인 이름과 통관부호를 확인해 주십시오' : '';
  };

  /* ---------- 매칭·통관부호 확인 → 구매대행 신청서 자동 작성 ----------
     한 마켓 주문(orderNo)의 상품 줄이 모두 준비되면 신청서 한 장으로(배송비 한 번). 한 줄이라도 매칭·통관부호가 안 되면 그 주문은 기다림 */
  PW.mkProcess = function (memberId, ids) {
    var db = PW.db, conf = PW.mkConf(memberId), out = { ok: true, created: 0, need: 0, pccc: 0, orders: [] };
    var rows = db.mkOrders.filter(function (r) { return r.memberId === memberId && OPEN.indexOf(r.state) >= 0 && (!ids || ids.indexOf(r.id) >= 0); });
    var ready = {};
    rows.forEach(function (r) {
      var map = PW.mkFindMap(r), was = r.state, why;
      if (!map) { r.state = 'NEED_MATCH'; r.why = '매칭표에 없는 상품·옵션입니다'; r.mapId = ''; out.need++; }
      else if ((why = PW.mkPcccWhy(r))) { r.state = 'PCCC_CHECK'; r.why = why; r.mapId = map.id; out.pccc++; }
      else { r.mapId = map.id; r.why = ''; r.state = 'NEW'; (ready[r.orderNo + '|' + r.market] = ready[r.orderNo + '|' + r.market] || []).push(r); }
      if (was !== r.state && r.state !== 'NEW') rlog(r, '주문 자동처리', PW.MK_STATE[r.state] + ' — ' + r.why);
    });
    Object.keys(ready).forEach(function (k) {
      var list = ready[k], first = list[0];
      // 같은 마켓 주문의 다른 줄이 아직 멈춰 있으면 기다림
      var rest = db.mkOrders.filter(function (x) { return x.memberId === memberId && x.market === first.market && x.orderNo === first.orderNo && list.indexOf(x) < 0 && OPEN.indexOf(x.state) >= 0; });
      if (rest.length) { list.forEach(function (r) { r.why = '같은 주문의 다른 상품이 ' + PW.MK_STATE[rest[0].state] + ' 입니다'; }); return; }
      if (!conf.auto) { list.forEach(function (r) { r.why = '자동 작성이 꺼져 있습니다'; }); return; }
      var id = createBuy(memberId, list, conf);
      if (id) { out.created++; out.orders.push(id); }
    });
    PW.save();
    return out;
  };
  function createBuy(memberId, list, conf) {
    var first = list[0], rc = first.receiver;
    var items = list.map(function (r) {
      var m = PW.mkMap(r.mapId) || {};
      return { shop: m.shop || '', url: m.url || '', name: m.label || r.productName, nameEn: m.nameEn || '', option: m.optText || '', color: '', size: '', qty: r.qty * (int0(m.mult) || 1),
        price: +m.priceCny || 0, customsId: m.customsId || '', category: '', img: m.img || '', memo: PW.MK[r.market] + ' ' + r.orderNo + (r.optionText ? ' · ' + r.optionText : '') };
    });
    var draft = { type: 'buy', memberId: memberId, centerId: conf.centerId, methodId: conf.methodId, autoPay: conf.autoPay, dest: null, addons: [], actor: '주문 자동처리',
      centerMemo: '[주문 자동처리] ' + PW.MK[first.market] + ' 주문 ' + first.orderNo,
      receiver: { kind: 'person', nameKo: rc.nameKo, nameEn: '', phone: rc.phone, pccc: rc.pccc, bizNo: '', zip: rc.zip, addr: rc.addr, addr1: rc.addr1, addrDet: rc.addrDet, memo: rc.memo || '',
        pcccChecked: !!(first.pcccCheck && first.pcccCheck.ok && first.pcccCheck.real), pcccReal: !!(first.pcccCheck && first.pcccCheck.real) },
      items: items };
    var id = PW.createOrder(draft, false), o = id && PW.order(id);
    if (!o) { list.forEach(function (r) { r.why = '구매대행 신청서를 만들지 못했습니다' + (PW.createOrder.why ? ' (' + PW.createOrder.why + ')' : ''); }); return ''; }
    o.market = { market: first.market, orderNo: first.orderNo, mkIds: list.map(function (r) { return r.id; }) };
    U().log(o, '주문 자동처리', PW.MK[first.market] + ' 주문 ' + first.orderNo + ' 에서 자동 작성 (' + list.length + '줄)');
    list.forEach(function (r) { r.state = 'ORDERED'; r.orderId = id; r.why = ''; rlog(r, '주문 자동처리', '구매대행 신청서 ' + id + ' 자동 작성'); });
    return id;
  }

  /* ---------- 매칭표 ---------- */
  /* map: {id?, market, productId, optionKey('*' 모든 옵션 · 비우면 주문의 옵션에서), fromOrder(주문 id — 그 주문의 상품·옵션으로), url, shop, optText, mult, priceCny, customsId, nameEn, label, img} */
  PW.mkSaveMap = function (memberId, map, actor) {
    if (!PW.mkAllowed(memberId)) return fail('주문 자동처리는 수강생·허용 회원만 쓸 수 있습니다');
    map = map || {};
    var src = map.fromOrder ? own(memberId, map.fromOrder) : null;
    if (map.fromOrder && !src) return fail('주문 없음');
    var market = src ? src.market : map.market, productId = str(src ? src.productId : map.productId, 60);
    if (!PW.MK[market]) return fail('마켓을 고르십시오');
    if (!productId) return fail('마켓 상품번호가 없습니다');
    var url = str(map.url, 500);
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) return fail('소싱 상품 주소(1688·타오바오 URL)를 넣어 주십시오');
    var mult = int0(map.mult) || 1; if (mult > 1000) return fail('개수 배수가 너무 큽니다');
    var key = map.optionKey === '*' ? '*' : map.optionKey ? str(map.optionKey, 220) : src ? PW.mkOptKey(src) : '*';
    var shop = str(map.shop, 30) || (/1688\.com/i.test(url) ? '1688' : /taobao|tmall/i.test(url) ? 'Taobao' : '');
    var db = PW.db, cur = map.id ? PW.mkMap(map.id) : null;
    if (map.id && (!cur || cur.memberId !== memberId)) return fail('매칭 없음');
    var same = db.mkMaps.filter(function (x) { return x !== cur && x.memberId === memberId && x.market === market && x.productId === productId && x.optionKey === key; })[0];
    if (same) cur = same;   // 같은 상품·옵션은 한 줄(덮어씀)
    var row = cur || { id: U().uid('MM'), memberId: memberId, at: PW.now() };
    Object.assign(row, { market: market, productId: productId, optionKey: key, label: str(map.label, 200) || (src ? src.productName + (src.optionText && key !== '*' ? ' / ' + src.optionText : '') : row.label || ''),
      url: url, shop: shop, optText: str(map.optText, 200), mult: mult, priceCny: Math.max(0, Math.round((+map.priceCny || 0) * 100) / 100), customsId: str(map.customsId, 40), nameEn: str(map.nameEn, 200), img: str(map.img, 500), updated: PW.now() });
    if (!cur) db.mkMaps.unshift(row);
    var p = PW.mkProcess(memberId);
    return { ok: true, id: row.id, created: p.created, orders: p.orders };
  };
  PW.mkDelMap = function (memberId, mapId) {
    var m = PW.mkMap(mapId); if (!m || m.memberId !== memberId) return fail('매칭 없음');
    PW.db.mkMaps.splice(PW.db.mkMaps.indexOf(m), 1); PW.save(); return { ok: true };
  };

  /* 통관부호·수취인 이름 고치기(또는 확인했다고 표시) → 다시 처리. confirm:true 는 「같은 부호를 다른 이름이 쓴 적」만 넘어감(관세청 불일치·형식 틀림은 못 넘어감) */
  PW.mkSetPccc = function (memberId, id, f, actor) {
    var r = own(memberId, id); if (!r) return fail('주문 없음');
    if (['NEW', 'NEED_MATCH', 'PCCC_CHECK'].indexOf(r.state) < 0) return fail('이미 신청서를 만든 주문입니다. 포스트윙 주문(' + r.orderId + ')의 수취인을 고쳐 주십시오');
    f = f || {}; var rc = r.receiver, changed = [];
    if (f.nameKo !== undefined && str(f.nameKo, 60) && str(f.nameKo, 60) !== rc.nameKo) { changed.push('이름 ' + rc.nameKo + ' → ' + str(f.nameKo, 60)); rc.nameKo = str(f.nameKo, 60); }
    if (f.pccc !== undefined && str(f.pccc, 20).toUpperCase() !== rc.pccc) { changed.push('통관부호 변경'); rc.pccc = str(f.pccc, 20).toUpperCase(); }
    if (changed.length) { r.pcccCheck = null; r.pcccConfirmed = false; }   // 바꾸면 지난 조회 결과는 버림(서버가 다시 물음)
    if (f.confirm) r.pcccConfirmed = true;
    rlog(r, actor || '회원', changed.length ? '수취인 고침 / ' + changed.join(' / ') : f.confirm ? '통관부호 확인했음(그대로 진행)' : '다시 처리');
    var p = PW.mkProcess(memberId);
    return { ok: true, state: r.state, why: r.why, created: p.created };
  };
  /* 직접 처리(자동처리에서 뺌) · 다시 넣기 */
  PW.mkSkip = function (memberId, id, on, actor) {
    var r = own(memberId, id); if (!r) return fail('주문 없음');
    if (on !== false) {
      if (['NEW', 'NEED_MATCH', 'PCCC_CHECK', 'FAIL', 'SHIP_WAIT'].indexOf(r.state) < 0) return fail(PW.MK_STATE[r.state] + ' 주문은 뺄 수 없습니다');
      r.skipFrom = r.state; r.state = 'SKIP'; rlog(r, actor || '회원', '직접 처리로 뺌'); PW.save(); return { ok: true };
    }
    if (r.state !== 'SKIP') return fail('직접 처리 주문이 아닙니다');
    r.state = r.orderId ? (r.skipFrom === 'SHIP_WAIT' || r.skipFrom === 'FAIL' ? 'SHIP_WAIT' : 'ORDERED') : 'NEW'; delete r.skipFrom;
    if (r.ship) { r.ship.tries = 0; r.ship.next = 0; r.ship.claim = 0; }
    rlog(r, actor || '회원', '자동처리로 다시 넣음');
    if (r.state === 'NEW') PW.mkProcess(memberId); else PW.save();
    return { ok: true, state: r.state };
  };
  /* 발송 실패 → 다시 보내기(횟수 처음부터). 매칭·통관부호에 멈춘 주문은 다시 처리 */
  PW.mkRetry = function (memberId, id, actor) {
    var r = own(memberId, id); if (!r) return fail('주문 없음');
    if (r.state === 'FAIL') {
      r.state = 'SHIP_WAIT'; r.ship = Object.assign(r.ship || {}, { tries: 0, next: 0, claim: 0 }); r.why = '';
      rlog(r, actor || '회원', '발송처리 다시 보내기'); PW.save(); return { ok: true, state: r.state };
    }
    if (OPEN.indexOf(r.state) >= 0) { var p = PW.mkProcess(memberId); return { ok: true, state: r.state, why: r.why, created: p.created }; }
    return fail(PW.MK_STATE[r.state] + ' 주문은 다시 할 일이 없습니다');
  };

  /* ---------- 출고 확인 → 발송 대기 ----------
     연결된 구매대행 주문이 출고완료이고 국내 운송장이 있으면 발송 대기(서버가 마켓에 보냄). 주문이 취소되면 취소 */
  function follow(r) {
    if (['ORDERED', 'SHIP_WAIT'].indexOf(r.state) < 0 || !r.orderId) return false;
    var o = PW.order(r.orderId);
    if (!o) return false;
    if (o.status === 'CANCEL') { r.state = 'CANCEL'; r.why = '포스트윙 주문이 취소됐습니다'; rlog(r, '주문 자동처리', '포스트윙 주문 ' + o.id + ' 취소 → 자동처리 멈춤'); return true; }
    var shipped = o.krTracking && (SHIPPED.indexOf(o.status) >= 0 || !!o.shippedAt);
    if (!shipped) return false;
    if (r.state === 'SHIP_WAIT' && r.ship && r.ship.tracking === o.krTracking) return false;
    r.state = 'SHIP_WAIT'; r.why = '';
    r.ship = { carrier: o.krCarrier || PW.KR_CARRIERS[0], tracking: o.krTracking, tries: 0, next: 0, claim: 0, lastErr: '', at: PW.now() };
    rlog(r, '주문 자동처리', '출고완료 · ' + PW.krCarrierName(r.ship.carrier) + ' ' + r.ship.tracking + ' → 발송 대기');
    return true;
  }
  PW.mkFollow = function () { var n = 0; (PW.db.mkOrders || []).forEach(function (r) { if (follow(r)) n++; }); if (n) PW.save(); return { ok: true, changed: n }; };
  PW.hooks.status.push(function (o, from, to) {
    if (!o || !o.market || (to !== 'OUT_DONE' && to !== 'CANCEL')) return;
    (PW.db.mkOrders || []).forEach(function (r) { if (r.orderId === o.id) follow(r); });
  });

  /* ---------- 발송처리(서버만) ----------
     PW.mkTakeDue(nowMs, limit) → 보낼 건 [{id, memberId, market, orderNo, itemNo, boxId, vendorItemId, carrierCode, tracking}] — 꺼낸 건은 10분 동안 잡아 둠(두 번 안 보냄)
     PW.mkShipResult(id, {ok, why, final}, nowMs) → 성공이면 발송 완료(다시 안 나감), 실패면 횟수 +1 · 기다렸다 다시, PW.MK_MAX_TRY 번이면 발송 실패 */
  PW.mkTakeDue = function (nowMs, limit) {
    nowMs = +nowMs || Date.now(); limit = int0(limit) || 50;
    var out = [], ch = false;
    (PW.db.mkOrders || []).forEach(function (r) { if (follow(r)) ch = true; });
    (PW.db.mkOrders || []).forEach(function (r) {
      if (out.length >= limit || r.state !== 'SHIP_WAIT' || !r.ship) return;
      var s = r.ship; if ((s.claim && nowMs - s.claim < CLAIM_MS) || (s.next && s.next > nowMs)) return;
      var code = PW.MK_CARRIER[s.carrier];
      if (!code) { r.state = 'FAIL'; s.lastErr = r.why = PW.krCarrierName(s.carrier) + ' 은(는) 마켓 택배사 코드가 없습니다. 마켓에서 직접 발송처리해 주십시오'; rlog(r, '주문 자동처리', '발송 실패 — ' + r.why); ch = true; return; }
      s.claim = nowMs; ch = true;
      out.push({ id: r.id, memberId: r.memberId, market: r.market, orderNo: r.orderNo, itemNo: r.itemNo, boxId: r.boxId, vendorItemId: r.vendorItemId, carrierCode: code, tracking: s.tracking });
    });
    if (ch) PW.save();
    return out;
  };
  PW.mkShipResult = function (id, res, nowMs) {
    var r = PW.mkOrder(id); res = res || {}; nowMs = +nowMs || Date.now();
    if (!r || !r.ship) return fail('주문 없음');
    var s = r.ship; s.claim = 0;
    if (r.state === 'SENT') return { ok: true, same: true };
    if (res.ok) { r.state = 'SENT'; s.sentAt = PW.now(); s.lastErr = ''; r.why = ''; rlog(r, '주문 자동처리', PW.MK[r.market] + ' 발송처리 완료 (' + PW.krCarrierName(s.carrier) + ' ' + s.tracking + ')'); PW.save(); return { ok: true, state: r.state }; }
    s.tries = (s.tries || 0) + 1; s.lastErr = str(res.why, 300) || '마켓이 받지 않았습니다';
    if (res.final || s.tries >= PW.MK_MAX_TRY) { r.state = 'FAIL'; r.why = s.lastErr; s.next = 0; rlog(r, '주문 자동처리', '발송 실패(' + s.tries + '번) — ' + s.lastErr); }
    else { s.next = nowMs + BACKOFF[Math.min(BACKOFF.length - 1, s.tries - 1)] * 60000; r.why = s.lastErr + ' · ' + s.tries + '번째 실패, 다시 보냄'; rlog(r, '주문 자동처리', '발송처리 실패(' + s.tries + '번) — ' + s.lastErr); }
    PW.save(); return { ok: true, state: r.state, tries: s.tries };
  };

  /* ---------- 마진: 정산예정액 − 구매비용 − 포스트윙 배송비(국제 배송·추가·통관) ----------
     한 신청서에 마켓 주문 여러 줄이면 정산예정액 비율로 나눔. 값이 없으면 null(화면은 「미정」) */
  PW.mkMargin = function (r) {
    var settle = r.settle == null ? null : +r.settle, buy = null, ship = null, o = r.orderId ? PW.order(r.orderId) : null;
    if (o) {
      var sib = (PW.db.mkOrders || []).filter(function (x) { return x.orderId === o.id; }), tot = sib.reduce(function (a, x) { return a + (+x.settle || +x.amount || 0); }, 0);
      var share = tot > 0 ? (+r.settle || +r.amount || 0) / tot : 1 / Math.max(1, sib.length);
      var sum = function (types) { var v = 0, hit = false; (o.charges || []).forEach(function (c) { if (types.indexOf(c.type) >= 0 && c.state !== 'VOID') { v += (+c.amount || 0) - (+c.refundedGoods || 0); hit = true; } }); return hit ? Math.round(v * share) : null; };
      buy = sum(['BUY']); ship = sum(['SHIP', 'EXTRA', 'CUSTOMS']);
    } else if (r.demoCost) { buy = r.demoCost.buy == null ? null : r.demoCost.buy; ship = r.demoCost.ship == null ? null : r.demoCost.ship; }
    var done = settle !== null && buy !== null && ship !== null, profit = done ? settle - buy - ship : null;
    return { settle: settle, buy: buy, ship: ship, profit: profit, rate: done && settle > 0 ? Math.round(profit / settle * 1000) / 10 : null, done: done, est: !!r.settleEst };
  };

  /* ---------- 화면용 모음 ---------- */
  PW.mkRows = function (memberId, f) {
    f = f || {};
    return (PW.db.mkOrders || []).filter(function (r) {
      if (memberId && r.memberId !== memberId) return false;
      if (f.state && (f.state === 'DONE' ? r.state !== 'SENT' : f.state !== r.state)) return false;
      if (f.market && r.market !== f.market) return false;
      if (f.q) { var q = norm(f.q); if ([r.orderNo, r.itemNo, r.productName, r.optionText, (r.receiver || {}).nameKo, r.orderId].map(norm).join('|').indexOf(q) < 0) return false; }
      return true;
    });
  };
  /* 대시보드 칸(0 건 칸도 돌려줌 — 숨김은 화면이). 신규 = 오늘 수집 */
  PW.mkCounts = function (memberId) {
    var c = { NEW: 0, NEED_MATCH: 0, PCCC_CHECK: 0, ORDERED: 0, SHIP_WAIT: 0, SENT: 0, FAIL: 0, today: 0 }, today = PW.today();
    PW.mkRows(memberId).forEach(function (r) { if (c[r.state] !== undefined) c[r.state]++; if (String(r.at).slice(0, 10) === today) c.today++; });
    return c;
  };
  /* 관리자: 회원별 모음(연동 회원 목록·실패 건) */
  PW.mkByMember = function () {
    var by = {};
    (PW.db.mkOrders || []).forEach(function (r) { var b = by[r.memberId] = by[r.memberId] || { memberId: r.memberId, total: 0, fail: 0, need: 0, pccc: 0, wait: 0, sent: 0, last: '' }; b.total++; if (r.state === 'FAIL') b.fail++; if (r.state === 'NEED_MATCH') b.need++; if (r.state === 'PCCC_CHECK') b.pccc++; if (r.state === 'SHIP_WAIT') b.wait++; if (r.state === 'SENT') b.sent++; if (r.at > b.last) b.last = r.at; });
    (PW.db.members || []).forEach(function (m) { if (m.student && !by[m.id]) by[m.id] = { memberId: m.id, total: 0, fail: 0, need: 0, pccc: 0, wait: 0, sent: 0, last: '' }; });
    return Object.keys(by).map(function (k) { return by[k]; });
  };

  /* ---------- 예시 자료(브라우저 예시 모드의 시험 회원 m1 만 — 서버 자료에는 m1 이 없고, 처음 켤 때 서버가 비움) ---------- */
  function demo(db) {
    var m = (db.members || []).filter(function (x) { return x.id === 'm1' && x.loginId === 'test1'; })[0]; if (!m) return;
    if (m.student === undefined) m.student = true;
    var t = function (d, h) { var x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 10, 0, 0); var p = function (n) { return String(n).padStart(2, '0'); }; return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes()); };
    var rc = function (nm, pc) { return { nameKo: nm, phone: '0507-0000-0000', zip: '04001', addr1: '서울 마포구 월드컵북로 12', addrDet: '예시 302호', addr: '서울 마포구 월드컵북로 12 예시 302호', pccc: pc, memo: '' }; };
    db.mkMaps.push({ id: 'MMdemo1', memberId: 'm1', market: 'naver', productId: '9000000001', optionKey: '*', label: '예시 접이식 수납함', url: 'https://detail.1688.com/offer/000000000001.html', shop: '1688', optText: '회색 L', mult: 1, priceCny: 18.5, customsId: '', nameEn: 'Folding storage box', img: '', at: t(9, 10) });
    var row = function (id, market, st, d, nm, pc, x) { return Object.assign({ id: id, memberId: 'm1', market: market, key: market + ':' + id, orderNo: '2026' + id.slice(-4) + '0001', itemNo: '2026' + id.slice(-4) + '0101', boxId: '', vendorItemId: '', productId: '9000000001', optionId: '',
      productName: '예시 접이식 수납함', optionText: '그레이 / L', qty: 1, amount: 19900, settle: 18110, payAt: t(d, 9), receiver: rc(nm, pc), pcccCheck: null, state: st, why: '', orderId: '', mapId: '', ship: null, at: t(d, 9), log: [], demo: true }, x || {}); };
    db.mkOrders.push(
      row('MKdemo0001', 'naver', 'NEED_MATCH', 0, '예시고객', 'P000000000001', { productId: '9000000002', productName: '예시 실리콘 주방 집게', optionText: '블랙', amount: 8900, settle: 8100, why: '매칭표에 없는 상품·옵션입니다' }),
      row('MKdemo0002', 'coupang', 'PCCC_CHECK', 0, '예시고객', 'P00000000', { boxId: '100000000002', vendorItemId: '80000000002', productId: '7000000002', productName: '예시 차량용 정리함', optionText: '단품', amount: 15900, settle: null, why: '통관부호 형식이 맞지 않습니다 (P + 숫자 12자리)' }),
      row('MKdemo0003', 'naver', 'ORDERED', 1, '예시고객', 'P000000000003', { mapId: 'MMdemo1', orderId: '', demoCost: { buy: 4100, ship: null } }),
      row('MKdemo0004', 'naver', 'SENT', 4, '예시고객', 'P000000000004', { mapId: 'MMdemo1', qty: 2, amount: 39800, settle: 36220, demoCost: { buy: 8200, ship: 9800 }, ship: { carrier: 'CJ대한통운', tracking: '예시운송장0004', tries: 0, next: 0, claim: 0, lastErr: '', sentAt: t(1, 15) } }),
      row('MKdemo0005', 'coupang', 'FAIL', 5, '예시고객', 'P000000000005', { boxId: '100000000005', vendorItemId: '80000000005', productId: '7000000005', productName: '예시 욕실 선반', optionText: '화이트', amount: 23900, settle: null, demoCost: { buy: 6300, ship: 7400 },
        why: '예시: 마켓이 받지 않았습니다(상품준비중 상태가 아님)', ship: { carrier: 'CJ대한통운', tracking: '예시운송장0005', tries: 5, next: 0, claim: 0, lastErr: '예시: 마켓이 받지 않았습니다(상품준비중 상태가 아님)' } })
    );
  }
})(typeof window !== 'undefined' ? window : globalThis);
