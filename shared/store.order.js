/* 포스트윙 공용 자료 — 주문 흐름 확장: 반품·재고(보관)·서브 송장·합배송 신청·주문 복사/삭제 (store.js 뒤에 자동으로 불림)
   자료 구조 설명: 기획/재고_반품_자료구조.md */
(function (root) {
  'use strict';
  var PW = root.PW, S = PW.STATUS_TABLE;
  function fail(why) { return { ok: false, why: why }; }
  function U() { return PW._; }

  /* ================= 상태·코드 더하기 (기존 코드값은 그대로) ================= */
  S.BUY_FINAL   = { name: '구매최종완료',     group: '구매대행', next: [] };
  S.CN_HOLD     = { name: '중국창고 임시보류', group: '오류',     next: ['IN_PROG', 'IN_DONE', 'CANCEL'] };
  S.STOCK_REQ   = { name: '재고신청',         group: '재고관리', next: ['STOCK_IN', 'STOCK_ERR', 'CANCEL'] };
  S.STOCK_ERR   = { name: '재고 오류입고',    group: '재고관리', next: ['STOCK_IN', 'STOCK_REQ'] };
  S.STOCK_IN    = { name: '재고입고',         group: '재고관리', next: ['STOCK_READY', 'STOCK_ERR'] };
  S.STOCK_READY = { name: '재고등록(사용가능)', group: '재고관리', next: ['STOCK_OUT', 'STOCK_IN'] };
  S.STOCK_OUT   = { name: '재고소진',         group: '재고관리', next: ['STOCK_READY'] };
  function addNext(code, to) { if (S[code].next.indexOf(to) < 0) S[code].next.push(to); }
  addNext('BUY_DONE', 'BUY_FINAL');
  ['REQ', 'IN_PROG', 'IN_DONE'].forEach(function (c) { addNext(c, 'CN_HOLD'); });
  if (PW.GROUPS.indexOf('재고관리') < 0) PW.GROUPS.push('재고관리');
  PW.ITEM_STATE.CENTER = '센터도착'; PW.ITEM_STATE.PART = '부분입고'; PW.ITEM_STATE.SOLDOUT = '품절';
  PW.ORDER_TYPE = { delivery: '배송대행', buy: '구매대행', 'return': '반품대행', stock: '재고관리' };
  PW.RETURN_WAYS = ['리턴레이블(첨부파일)', '리턴레이블(박스동봉)', '반품접수번호', '센터택배이용'];
  PW.orderKind = function (o) { return PW.ORDER_TYPE[o.type] || '배송대행'; };

  /* ================= 입고 상태 다시 계산 ================= */
  var DONE_ITEM = ['ARRIVED', 'DISCARD', 'SOLDOUT'];
  function live(o) { return o.items.filter(function (i) { return i.state !== 'DISCARD' && i.state !== 'SOLDOUT'; }); }
  /* 주문의 상품 입고 상태: 입고예정 / 부분입고 / 입고완료 */
  PW.wareState = function (o) {
    var l = live(o), n = l.filter(function (i) { return i.state === 'ARRIVED'; }).length;
    var some = l.some(function (i) { return i.state === 'ARRIVED' || i.state === 'PART' || i.state === 'CENTER' || i.state === 'ERR'; });
    return l.length && n === l.length ? '입고완료' : some ? '부분입고' : '입고예정';
  };
  var RECALC = ['REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN', 'BUY_DONE', 'STOCK_REQ', 'STOCK_IN', 'STOCK_ERR'];
  /* 상품 줄 상태를 보고 주문 상태를 맞춤(입고 전후 구간에서만) */
  function recalc(o, actor) {
    if (RECALC.indexOf(o.status) < 0) return;
    var stock = o.type === 'stock';
    var err = o.items.some(function (i) { return i.state === 'ERR'; });
    var all = o.items.length && o.items.every(function (i) { return DONE_ITEM.indexOf(i.state) >= 0; });
    var some = o.items.some(function (i) { return i.state !== 'WAIT'; });
    var to = stock ? (err ? 'STOCK_ERR' : all ? 'STOCK_IN' : 'STOCK_REQ')
      : (err ? 'ERR_IN' : all ? 'IN_DONE' : some ? 'IN_PROG' : (o.status === 'BUY_DONE' || o.status === 'NOT_ARRIVED' ? o.status : 'REQ'));
    if (to !== o.status) PW.setStatus(o.id, to, actor, { system: true, noSave: true, notify: to === 'IN_DONE' });
  }
  function itemLog(it, actor, text) { it.log = it.log || []; it.log.push({ at: PW.now(), actor: actor || '관리자', text: text }); }
  PW.itemLog = function (orderId, idx, actor, text) { var o = PW.order(orderId), it = o && o.items[idx]; if (it) { itemLog(it, actor, text); PW.save(); } };

  /* ⑤ 상품별 입고상태 직접 바꾸기 (주문 상태 다시 계산) */
  PW.setItemState = function (orderId, idx, state, actor) {
    var o = PW.order(orderId), it = o && o.items[idx];
    if (!it) return fail('상품 없음');
    if (!PW.ITEM_STATE[state]) return fail('없는 입고상태입니다');
    if (it.state === state) return { ok: true };
    var from = it.state; it.state = state;
    if (state === 'ARRIVED') { it.arrivedAt = it.arrivedAt || PW.now(); if (o.type === 'stock') { it.inAt = it.inAt || it.arrivedAt; if (it.remain == null) it.remain = +it.qty || 0; } }
    if (state === 'WAIT') { it.arrivedAt = ''; }
    var text = '상품 입고상태 ' + PW.ITEM_STATE[from] + ' → ' + PW.ITEM_STATE[state] + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text);
    recalc(o, actor || '관리자');
    PW.save(); return { ok: true, ware: PW.wareState(o), status: o.status };
  };
  PW.setItemMemo = function (orderId, idx, memo, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    it.memo = String(memo || '').trim(); itemLog(it, actor, '상품 메모: ' + (it.memo || '(지움)')); o.updated = PW.now(); PW.save(); return { ok: true };
  };
  PW.setItemField = function (orderId, idx, key, value, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var names = { shopOrderNo: '오더번호', barcode: '바코드번호', rack: '랙번호', code: '자체관리코드' };
    if (!names[key]) return fail('바꿀 수 없는 칸입니다');
    var before = it[key] || ''; it[key] = String(value || '').trim();
    var text = names[key] + ' ' + (before || '없음') + ' → ' + (it[key] || '없음') + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };
  /* 상품 줄 더하기·복사·삭제 (삭제: 1줄뿐이면 안 됨, 입고예정만) */
  PW.addItem = function (orderId, item, actor) {
    var o = PW.order(orderId); if (!o) return fail('주문 없음');
    var it = U().clone(item || {}); it.state = 'WAIT'; it.qty = Math.max(1, +it.qty || 1); it.price = +it.price || 0;
    if (!it.name && !it.nameEn) return fail('상품명을 적어 주십시오');
    if (it.tracking) { var hit = PW.findByTracking(it.tracking); if (hit) return fail('다른 주문(' + hit.order.id + ')에 이미 있는 송장번호입니다'); }
    o.items.push(it); U().log(o, actor || '관리자', '상품 추가: ' + (it.name || it.nameEn)); itemLog(it, actor, '상품 등록');
    U().linkNodata(o, it); recalc(o, actor || '관리자'); PW.save(); return { ok: true, index: o.items.length - 1 };
  };
  PW.copyItem = function (orderId, idx, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var c = U().clone(it); c.state = 'WAIT'; c.tracking = ''; c.subTrackings = []; c.arrivedSubs = []; c.arrivedAt = ''; c.inWeight = 0; c.cod = 0; c.rack = ''; c.photos = []; c.log = []; c.memo = '';
    o.items.splice(idx + 1, 0, c); U().log(o, actor || '관리자', '상품 복사: ' + (it.name || it.nameEn)); recalc(o, actor || '관리자'); PW.save(); return { ok: true };
  };
  PW.removeItem = function (orderId, idx, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    if (o.items.length < 2) return fail('상품이 한 줄뿐이면 지울 수 없습니다');
    if (it.state !== 'WAIT') return fail('입고예정인 상품만 지울 수 있습니다');
    o.items.splice(idx, 1); U().log(o, actor || '관리자', '상품 삭제: ' + (it.name || it.nameEn)); recalc(o, actor || '관리자'); PW.save(); return { ok: true };
  };

  /* ================= ③ 서브 송장 (한 상품에 중국 택배가 여러 개) ================= */
  var baseFind = PW.findByTracking;
  PW.findByTracking = function (trk) {
    var h = baseFind(trk); if (h) return h;
    var n = PW.norm(trk); if (!n) return null;
    PW.db.orders.some(function (o) {
      return o.items.some(function (it, idx) {
        var s = (it.subTrackings || []).filter(function (x) { return PW.norm(x) === n; })[0];
        if (s) { h = { order: o, item: it, index: idx, sub: s }; return true; } return false;
      });
    });
    return h;
  };
  PW.setSubTrackings = function (orderId, idx, list, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var seen = {}, out = [], bad = '';
    (list || []).forEach(function (t) {
      t = String(t || '').trim(); var n = PW.norm(t); if (!n || seen[n]) return; seen[n] = 1;
      if (n === PW.norm(it.tracking)) { bad = bad || '대표 송장번호와 같은 번호는 넣을 수 없습니다'; return; }
      var hit = PW.findByTracking(t); if (hit && hit.item !== it) { bad = bad || '다른 주문(' + hit.order.id + ')에 이미 있는 송장번호입니다: ' + t; return; }
      out.push(t);
    });
    if (bad) return fail(bad);
    var before = (it.subTrackings || []).join(', '); it.subTrackings = out;
    var text = 'Sub Tracking ' + (before || '없음') + ' → ' + (out.join(', ') || '없음') + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };
  /* 그 상품 줄에 와야 하는 송장 전부(대표 + 서브) */
  PW.itemTrackings = function (it) { return [it.tracking].concat(it.subTrackings || []).filter(Boolean); };
  function afterArrive(o, it, actor) {
    if (o.type !== 'stock') return;
    it.inAt = it.inAt || it.arrivedAt || PW.now(); if (it.remain == null) it.remain = +it.qty || 0;
    recalc(o, actor); PW.save();
  }
  var baseScan = PW.scanInbound;
  PW.scanInbound = function (q) {
    var hit = PW.findByTracking(q.tracking);
    if (hit && hit.order.status !== 'CANCEL' && (hit.item.subTrackings || []).length) return scanSub(q, hit);
    var r = baseScan(q);
    if (r.kind === 'order') { itemLog(r.item, q.worker || '작업자', '입고스캔 ' + r.item.tracking + (q.cod ? ' · 착불 ¥' + q.cod : '')); afterArrive(r.order, r.item, q.worker || '작업자'); r.done = r.order.status === 'IN_DONE' || r.order.status === 'STOCK_IN'; }
    return r;
  };
  /* 서브 송장이 있는 줄: 대표·서브 송장이 전부 도착해야 입고완료 */
  function scanSub(q, hit) {
    var db = PW.db, o = hit.order, it = hit.item, actor = q.worker || '작업자', n = PW.norm(q.tracking);
    var dupe = db.packages.filter(function (p) { return PW.norm(p.tracking) === n; })[0];
    if (dupe) return { kind: 'dup', package: dupe, order: dupe.orderId ? PW.order(dupe.orderId) : null };
    var rec = { id: U().uid('k'), at: PW.now(), tracking: String(q.tracking).trim(), centerId: q.centerId || db.settings.centers[0].id, carrier: q.carrier || '',
      weight: +q.weight || 0, cod: +q.cod || 0, rack: q.rack || '', box: (q.box || '').toUpperCase(), memo: q.memo || '', photos: q.photos || [], worker: actor, orderId: o.id, memberId: o.memberId };
    db.packages.push(rec);
    it.arrivedSubs = it.arrivedSubs || []; it.arrivedSubs.push(rec.tracking);
    it.subWeight = (+it.subWeight || 0) + rec.weight; it.subCod = (+it.subCod || 0) + rec.cod;
    var need = PW.itemTrackings(it), got = need.filter(function (t) { return it.arrivedSubs.some(function (a) { return PW.norm(a) === PW.norm(t); }); }).length, all = got >= need.length;
    itemLog(it, actor, '입고스캔 ' + rec.tracking + ' (' + got + '/' + need.length + ')' + (rec.cod ? ' · 착불 ¥' + rec.cod : ''));
    if (all) {
      var keep = it.tracking; U().receive(o, it, rec, actor); it.tracking = keep; it.inWeight = Math.round(it.subWeight * 100) / 100; it.cod = it.subCod;
      if (o.type === 'stock') { it.inAt = it.inAt || it.arrivedAt; if (it.remain == null) it.remain = +it.qty || 0; recalc(o, actor); }
    } else {
      it.state = 'PART'; if (rec.rack) { it.rack = it.rack || rec.rack; if (!o.rack) o.rack = rec.rack; }
      U().log(o, actor, '입고스캔 ' + rec.tracking + ' · 서브 송장 ' + got + '/' + need.length + ' 도착 (' + (it.name || it.nameEn || '') + ')');
      if (['REQ', 'TEMP', 'NOT_ARRIVED', 'BUY_DONE'].indexOf(o.status) >= 0) PW.setStatus(o.id, 'IN_PROG', actor, { system: true, noSave: true, notify: false });
    }
    PW.save();
    return { kind: 'order', order: o, item: it, done: o.status === 'IN_DONE' || o.status === 'STOCK_IN', arrived: PW.arrived(o), total: o.items.length, partial: !all, subArrived: got, subTotal: need.length };
  }

  /* ================= ① 반품 ================= */
  var RETURNABLE = ['REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'ERR_IGN', 'CN_HOLD', 'STOCK_IN', 'STOCK_ERR'];
  PW.canReturn = function (o) { return !!o && o.type !== 'return' && RETURNABLE.indexOf(o.status) >= 0; };
  /* 원 주문의 상품 줄 일부(또는 전부)로 새 반품 주문을 만든다. info: {reason, way, receiver{name, phone, zip, addr}, memo, tracking}
     일부만 반품하면 그 줄이 원 주문에서 빠지고, 전부 반품하면 원 주문은 신청취소(반품 전환)로 간다. 돌려줌 {ok, id} */
  PW.requestReturn = function (orderId, itemIdxs, info, actor) {
    var o = PW.order(orderId); info = info || {}; actor = actor || '회원';
    if (!o) return fail('주문 없음');
    if (!PW.canReturn(o)) return fail(PW.STATUS(o.status) + ' 주문은 반품을 신청할 수 없습니다');
    var idxs = (itemIdxs || []).map(Number).filter(function (i, k, a) { return o.items[i] && a.indexOf(i) === k; });
    if (!idxs.length) return fail('반품할 상품을 골라 주십시오');
    var all = idxs.length >= o.items.length;
    var moved = o.items.filter(function (_, i) { return idxs.indexOf(i) >= 0; });
    var id = PW.createOrder({ type: 'return', memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: U().clone(o.receiver),
      items: U().clone(moved).map(function (it) { it.srcOrderId = o.id; return it; }), addons: [], centerMemo: info.memo || '', actor: actor }, true);
    var n = PW.order(id); n.status = 'RET_REQ'; n.prevOrderIds = [o.id]; n.rack = o.rack;
    n.returnInfo = { reason: info.reason || '', way: info.way || PW.RETURN_WAYS[3], receiver: U().clone(info.receiver || {}), memo: info.memo || '', labelFile: info.labelFile || '', srcTracking: info.tracking || '', carrier: '', tracking: '', sentAt: '' };
    n.log = []; U().log(n, actor, '반품 신청 (' + o.id + ' 에서 상품 ' + moved.length + '줄)' + (info.reason ? ' · ' + info.reason : ''));
    moved.forEach(function (it) { PW.db.packages.forEach(function (p) { if (it.tracking && PW.norm(p.tracking) === PW.norm(it.tracking)) p.orderId = id; }); });
    if (all) {
      o.returnOrderId = id;
      PW.setStatus(o.id, 'CANCEL', actor, { force: true, noSave: true, notify: false, memo: '반품대행 ' + id + ' (으)로 전환' });
    } else {
      o.items = o.items.filter(function (_, i) { return idxs.indexOf(i) < 0; });
      U().log(o, actor, '반품 신청: 상품 ' + moved.length + '줄 → ' + id);
      recalc(o, actor);
    }
    PW.save(); return { ok: true, id: id };
  };
  /* 반품 정보(방법·반품처) 고치기 */
  PW.setReturnInfo = function (orderId, patch, actor) {
    var o = PW.order(orderId); if (!o || o.type !== 'return') return fail('반품 주문이 아닙니다');
    o.returnInfo = o.returnInfo || {}; Object.keys(patch || {}).forEach(function (k) { o.returnInfo[k] = patch[k]; });
    U().log(o, actor || '관리자', '반품정보 변경'); PW.save(); return { ok: true };
  };
  /* 반품 송장(판매자에게 보낸 중국 택배) */
  PW.setReturnTracking = function (orderId, carrier, no, actor) {
    var o = PW.order(orderId); if (!o || o.type !== 'return') return fail('반품 주문이 아닙니다');
    no = String(no || '').trim(); if (!no) return fail('반품 송장번호를 적어 주십시오');
    o.returnInfo = o.returnInfo || {}; var before = o.returnInfo.tracking || '없음';
    o.returnInfo.carrier = carrier || o.returnInfo.carrier || ''; o.returnInfo.tracking = no; o.returnInfo.sentAt = PW.now();
    U().log(o, actor || '관리자', '반품 송장 ' + before + ' → ' + (o.returnInfo.carrier ? o.returnInfo.carrier + ' ' : '') + no); PW.save(); return { ok: true };
  };
  PW.completeReturn = function (orderId, actor) {
    var o = PW.order(orderId); if (!o || o.type !== 'return') return fail('반품 주문이 아닙니다');
    if (o.status !== 'RET_PAID') return fail('반품 결제완료 주문만 반품완료로 넘길 수 있습니다');
    if (!(o.returnInfo || {}).tracking) return fail('반품 송장번호를 먼저 등록해 주십시오');
    return PW.setStatus(o.id, 'RET_DONE', actor || '관리자');
  };
  /* 환불완료: amount 가 있으면 그만큼 회원 예치금으로 돌려줌 */
  PW.refundReturn = function (orderId, amount, actor) {
    var o = PW.order(orderId), m = o && PW.member(o.memberId); if (!o || o.type !== 'return') return fail('반품 주문이 아닙니다');
    if (o.status !== 'RET_DONE') return fail('반품완료 주문만 환불완료로 넘길 수 있습니다');
    amount = Math.round(+amount || 0);
    if (amount > 0 && m) { U().ledger(m, 'REFUND', amount, o.id, '반품 환불'); o.refundAmount = amount; U().log(o, actor || '관리자', '반품 환불 ' + PW.won(amount) + ' → 예치금'); }
    return PW.setStatus(o.id, 'REFUND_DONE', actor || '관리자', { amount: amount });
  };
  /* 고객이 오류입고 주문에서 고르는 것: 'ignore' 그대로 진행 / 'return' 반품 신청. info {reason, receiver, tracking, memo} */
  PW.customerResolveError = function (orderId, choice, info) {
    var o = PW.order(orderId); info = info || {};
    if (!o) return fail('주문 없음');
    if (o.status !== 'ERR_IN' && o.status !== 'STOCK_ERR') return fail('오류입고 주문이 아닙니다');
    if (choice === 'ignore') {
      if (o.type === 'stock') { o.items.forEach(function (i) { if (i.state === 'ERR') { i.state = 'ARRIVED'; i.errResolved = '그대로 진행'; } }); U().log(o, '회원', '오류 무시하고 진행' + (info.memo ? ' · ' + info.memo : '')); recalc(o, '회원'); PW.save(); return { ok: true }; }
      return PW.resolveError(orderId, '회원', info.memo || '', true);
    }
    if (choice === 'return') {
      var idxs = []; o.items.forEach(function (i, k) { if (i.state === 'ERR') idxs.push(k); });
      if (!idxs.length) idxs = o.items.map(function (_, k) { return k; });
      return PW.requestReturn(orderId, idxs, info, '회원');
    }
    return fail('고를 수 없는 처리입니다');
  };
  /* 구매대행 전체 환불: 받은 구매비용을 예치금으로 돌려주고 신청취소로 */
  PW.refundBuy = function (orderId, actor, memo) {
    var o = PW.order(orderId); actor = actor || '관리자';
    if (!o || o.type !== 'buy') return fail('구매대행 주문이 아닙니다');
    if (PW.arrived(o) > 0 && ['IN_PROG', 'IN_DONE', 'ERR_IN', 'BUY_DONE', 'BUY_PAID'].indexOf(o.status) < 0) return fail('이 상태에서는 전체 환불을 할 수 없습니다');
    var sum = 0;
    o.charges.filter(function (c) { return c.type === 'BUY' && c.state === 'PAID'; }).forEach(function (c) { var r = PW.cancelPay(o.id, c.id, actor, '구매전체환불'); if (r.ok) sum += c.amount; });
    o.charges.filter(function (c) { return c.type === 'BUY' && c.state === 'WAIT'; }).forEach(function (c) { PW.cancelCharge(o.id, c.id, actor, '구매전체환불'); });
    PW.setStatus(o.id, 'CANCEL', actor, { force: true, notify: false, memo: '구매전체환불' + (memo ? ' · ' + memo : '') });
    return { ok: true, amount: sum };
  };

  /* ================= ② 재고(보관) ================= */
  /* 재고 신청. draft: {memberId, centerId, items:[{name, nameEn, barcode, qty, price, tracking, carrier, category, color, size, img}], memo, actor} → {ok, id}
     상품 줄 칸: barcode 바코드 · qty 맡긴 수량 · remain 남은 수량 · rack 랙 · inAt 입고 시각 */
  PW.requestStock = function (draft) {
    draft = draft || {}; var m = PW.member(draft.memberId);
    if (!m) return fail('회원 없음');
    if (!(draft.items || []).length) return fail('보관할 상품을 한 줄 이상 적어 주십시오');
    var id = PW.createOrder({ type: 'stock', memberId: m.id, centerId: draft.centerId, methodId: draft.methodId || 'SEA', receiver: draft.receiver || {},
      items: draft.items.map(function (i) { var c = U().clone(i); c.qty = Math.max(1, +c.qty || 1); c.price = +c.price || 0; c.remain = c.qty; c.barcode = c.barcode || ''; c.rack = ''; c.inAt = ''; return c; }),
      addons: draft.addons || [], centerMemo: draft.memo || draft.centerMemo || '', actor: draft.actor || '회원' }, true);
    var o = PW.order(id);
    if (o.status !== 'IN_DONE' && o.status !== 'IN_PROG') o.status = 'STOCK_REQ'; else { o.status = 'STOCK_REQ'; recalc(o, draft.actor || '회원'); }
    o.log = []; U().log(o, draft.actor || '회원', '재고 신청 (상품 ' + o.items.length + '줄)');
    o.items.forEach(function (it) { if (it.state === 'ARRIVED') { it.inAt = it.arrivedAt; } });
    PW.save(); return { ok: true, id: id };
  };
  PW.stockRemain = function (o) { return o.items.reduce(function (s, i) { return s + (+i.remain || 0); }, 0); };
  PW.stockOrders = function (memberId) { return PW.db.orders.filter(function (o) { return o.type === 'stock' && (!memberId || o.memberId === memberId); }); };
  PW.stockUses = function (stockOrderId) { return (PW.db.stockUses || []).filter(function (u) { return !stockOrderId || u.stockOrderId === stockOrderId; }); };
  /* 재고에서 배송 신청: lines [{idx, qty}], opt {receiver, methodId, dest, addons, centerMemo, autoPay} → 새 배송 주문(입고완료에서 시작) {ok, id} */
  PW.shipFromStock = function (stockOrderId, lines, opt, actor) {
    var s = PW.order(stockOrderId); opt = opt || {}; actor = actor || '회원';
    if (!s || s.type !== 'stock') return fail('재고 주문이 아닙니다');
    if (s.status !== 'STOCK_READY') return fail('재고등록(사용가능) 상태의 재고만 배송 신청할 수 있습니다');
    lines = (lines || []).map(function (l) { return { idx: +l.idx, qty: Math.floor(+l.qty || 0) }; }).filter(function (l) { return l.qty > 0; });
    if (!lines.length) return fail('보낼 수량을 적어 주십시오');
    for (var k = 0; k < lines.length; k++) {
      var src = s.items[lines[k].idx];
      if (!src) return fail('상품 없음');
      if (lines[k].qty > (+src.remain || 0)) return fail((src.name || src.nameEn) + ' 남은 수량은 ' + (+src.remain || 0) + '개입니다');
    }
    var m = PW.member(s.memberId) || {};
    var receiver = opt.receiver || { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '' };
    var items = lines.map(function (l) {
      var c = U().clone(s.items[l.idx]); c.qty = l.qty; c.state = 'ARRIVED'; c.arrivedAt = c.inAt || c.arrivedAt || PW.now(); c.srcTracking = c.tracking || ''; c.tracking = ''; c.subTrackings = []; c.arrivedSubs = [];
      c.stockOrderId = s.id; c.stockIdx = l.idx; delete c.remain; c.log = []; return c;
    });
    var id = PW.createOrder({ type: 'delivery', memberId: s.memberId, centerId: s.centerId, methodId: opt.methodId || s.methodId, receiver: receiver, items: items,
      addons: opt.addons || [], centerMemo: opt.centerMemo || '', autoPay: !!opt.autoPay, dest: opt.dest || null, actor: actor }, true);
    var n = PW.order(id); n.status = 'IN_DONE'; n.stockOrderId = s.id; n.prevOrderIds = [s.id]; n.rack = s.rack || (items[0] || {}).rack || '';
    n.log = []; U().log(n, actor, '재고 배송 신청 (재고 ' + s.id + ')');
    var used = [];
    lines.forEach(function (l) { var it = s.items[l.idx]; it.remain = (+it.remain || 0) - l.qty; used.push({ idx: l.idx, name: it.name || it.nameEn || '', barcode: it.barcode || '', qty: l.qty, remain: it.remain }); });
    PW.db.stockUses = PW.db.stockUses || [];
    PW.db.stockUses.push({ id: U().uid('su'), at: PW.now(), stockOrderId: s.id, orderId: id, memberId: s.memberId, lines: used, actor: actor });
    U().log(s, actor, '재고 배송 ' + used.map(function (u) { return u.name + ' ' + u.qty + '개'; }).join(', ') + ' → ' + id);
    if (PW.stockRemain(s) <= 0) PW.setStatus(s.id, 'STOCK_OUT', actor, { system: true, noSave: true, notify: false });
    PW.save(); return { ok: true, id: id };
  };
  /* 재고 수량 손으로 고치기(실사 결과) */
  PW.adjustStock = function (stockOrderId, idx, remain, actor, memo) {
    var s = PW.order(stockOrderId), it = s && s.items[idx]; if (!it || s.type !== 'stock') return fail('재고 상품 없음');
    var before = +it.remain || 0; it.remain = Math.max(0, Math.floor(+remain || 0));
    var text = '재고 수량 ' + before + ' → ' + it.remain + ' (' + (it.name || '') + ')' + (memo ? ' · ' + memo : '');
    U().log(s, actor || '관리자', text); itemLog(it, actor, text);
    if (s.status === 'STOCK_READY' && PW.stockRemain(s) <= 0) PW.setStatus(s.id, 'STOCK_OUT', actor || '관리자', { system: true, noSave: true, notify: false });
    else if (s.status === 'STOCK_OUT' && PW.stockRemain(s) > 0) PW.setStatus(s.id, 'STOCK_READY', actor || '관리자', { system: true, noSave: true, notify: false });
    PW.save(); return { ok: true };
  };

  /* 재고 상품 줄 고치기. patch: {name, nameEn, barcode, qty, price, tracking, carrier, category, color, size, img, memo}
     재고신청 단계에서는 전부, 입고 뒤에는 이름·바코드·메모 같은 글자 칸만(수량·송장은 관리자 PW.adjustStock 으로) */
  PW.updateStock = function (stockOrderId, itemIdx, patch, actor) {
    var s = PW.order(stockOrderId), it = s && s.items[itemIdx]; patch = patch || {};
    if (!s || s.type !== 'stock' || !it) return fail('재고 상품 없음');
    var early = s.status === 'STOCK_REQ' && it.state === 'WAIT';
    var free = ['name', 'nameEn', 'barcode', 'category', 'color', 'size', 'img', 'memo', 'price'], lock = ['qty', 'tracking', 'carrier'], changed = [];
    for (var i = 0; i < lock.length; i++) if (patch[lock[i]] !== undefined && String(patch[lock[i]]) !== String(it[lock[i]] == null ? '' : it[lock[i]]) && !early) return fail('입고된 재고는 수량·송장번호를 바꿀 수 없습니다. 고객센터에 문의해 주십시오');
    if (patch.tracking !== undefined && PW.norm(patch.tracking) !== PW.norm(it.tracking) && String(patch.tracking).trim()) { var hit = PW.findByTracking(patch.tracking); if (hit && hit.item !== it) return fail('다른 주문(' + hit.order.id + ')에 이미 있는 송장번호입니다'); }
    free.concat(lock).forEach(function (k) {
      if (patch[k] === undefined) return;
      var v = k === 'qty' ? Math.max(1, Math.floor(+patch[k] || 1)) : k === 'price' ? (+patch[k] || 0) : String(patch[k]).trim();
      if (String(it[k] == null ? '' : it[k]) === String(v)) return;
      changed.push(k + ' ' + (it[k] == null || it[k] === '' ? '없음' : it[k]) + ' → ' + (v === '' ? '없음' : v)); it[k] = v;
      if (k === 'qty') it.remain = v;
    });
    if (!changed.length) return { ok: true };
    var text = '재고 상품 수정 (' + (it.name || it.nameEn || '') + '): ' + changed.join(', ');
    U().log(s, actor || '회원', text); itemLog(it, actor || '회원', text);
    if (early && it.tracking) U().linkNodata(s, it);
    recalc(s, actor || '회원'); PW.save(); return { ok: true };
  };
  /* 재고 삭제(재고신청 단계에서만). itemIdx 가 숫자면 그 줄만(마지막 한 줄이면 신청 전체), 'all'·없음이면 신청 전체 */
  PW.deleteStock = function (stockOrderId, itemIdx, actor) {
    var s = PW.order(stockOrderId); if (!s || s.type !== 'stock') return fail('재고 주문이 아닙니다');
    if (s.status !== 'STOCK_REQ') return fail('재고신청 단계에서만 지울 수 있습니다');
    var whole = itemIdx == null || itemIdx === 'all' || itemIdx === '' || (s.items.length < 2 && s.items[+itemIdx]);
    if (whole) {
      if (s.items.some(function (i) { return i.state !== 'WAIT'; })) return fail('이미 도착한 상품이 있어 지울 수 없습니다');
      U().log(s, actor || '회원', '재고 신청 삭제'); s.deletedAt = PW.now(); s.deletedBy = actor || '회원';
      PW.db.orders = PW.db.orders.filter(function (x) { return x !== s; }); PW.db.deleted = (PW.db.deleted || []).concat([s]);
      PW.save(); return { ok: true, all: true };
    }
    var it = s.items[+itemIdx]; if (!it) return fail('재고 상품 없음');
    if (it.state !== 'WAIT') return fail('이미 도착한 상품은 지울 수 없습니다');
    s.items.splice(+itemIdx, 1); U().log(s, actor || '회원', '재고 상품 삭제: ' + (it.name || it.nameEn || '')); recalc(s, actor || '회원');
    PW.save(); return { ok: true, all: false };
  };

  /* ================= 고객이 고칠 수 있는 범위 ================= */
  PW.canCustomerEdit = function (o) {
    var st = o && o.status;
    if (st === 'TEMP' || st === 'REQ') return { items: true, waitItemsOnly: false, receiver: true, cancel: true };
    if (st === 'IN_PROG' || st === 'NOT_ARRIVED') return { items: true, waitItemsOnly: true, receiver: true, cancel: false };
    return { items: false, waitItemsOnly: false, receiver: false, cancel: false };
  };

  /* ================= 합배송 신청(고객) ================= */
  PW.requestMerge = function (ids, memberId) {
    var list = (ids || []).map(PW.order).filter(Boolean);
    if (list.length < 2) return fail('두 건 이상 골라 주십시오');
    if (list.some(function (o) { return o.memberId !== memberId; })) return fail('내 주문만 합배송을 신청할 수 있습니다');
    var a = list[0];
    if (list.some(function (o) { return o.centerId !== a.centerId || o.methodId !== a.methodId; })) return fail('같은 센터·운송방식 주문만 합배송할 수 있습니다');
    if (list.some(function (o) { return ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED'].indexOf(o.status) < 0 || (o.charges || []).length; })) return fail('입고완료까지의 주문(비용 청구 전)만 합배송을 신청할 수 있습니다');
    var req = { ids: list.map(function (o) { return o.id; }), at: PW.now() };
    list.forEach(function (o) { o.mergeReq = U().clone(req); U().log(o, '회원', '합배송 신청: ' + req.ids.join(', ')); });
    PW.save(); return { ok: true, ids: req.ids };
  };
  PW.cancelMerge = function (ids) {
    var n = 0; (ids || []).forEach(function (id) { var o = PW.order(id); if (o && o.mergeReq) { (o.mergeReq.ids || []).concat([id]).forEach(function (x) { var y = PW.order(x); if (y && y.mergeReq) { delete y.mergeReq; U().log(y, '회원', '합배송 신청 취소'); n++; } }); } });
    if (n) PW.save(); return { ok: true, count: n };
  };
  var baseMerge = PW.mergeOrders;
  PW.mergeOrders = function (ids, actor) {
    var r = baseMerge(ids, actor);
    if (r && r.ok) { PW.db.orders.forEach(function (o) { if (o.mergeReq && (o.mergeReq.ids || []).some(function (x) { return ids.indexOf(x) >= 0; })) delete o.mergeReq; }); PW.save(); }
    return r;
  };

  /* ================= ④ 주문복사 · ⑥ 삭제 · 메모 · 박스 수 ================= */
  PW.copyOrder = function (id, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    if (o.type === 'return' || o.type === 'stock') return fail(PW.orderKind(o) + ' 주문은 복사할 수 없습니다');
    var items = U().clone(o.items).map(function (it) {
      ['arrivedAt', 'inWeight', 'cod', 'rack', 'errReason', 'errMemo', 'errPhotos', 'errResolved', 'arrivedSubs', 'subWeight', 'subCod', 'log', 'memo', 'stockOrderId', 'stockIdx', 'srcOrderId'].forEach(function (k) { delete it[k]; });
      it.state = 'WAIT'; it.tracking = ''; it.subTrackings = []; it.photos = []; return it;
    });
    var nid = PW.createOrder({ type: o.type, memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: U().clone(o.receiver), items: items, addons: U().clone(o.addons || []),
      centerMemo: o.centerMemo, autoPay: o.autoPay, dest: o.dest ? U().clone(o.dest) : null, actor: actor || '관리자' }, false);
    var n = PW.order(nid); n.copiedFrom = o.id; U().log(n, actor || '관리자', '주문복사: ' + o.id + ' → ' + nid + ' (송장번호는 비움)'); U().log(o, actor || '관리자', '주문복사 → ' + nid);
    PW.save(); return { ok: true, id: nid };
  };
  PW.deleteOrder = function (id, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    if (o.status !== 'TEMP' && o.status !== 'CANCEL') return fail('임시저장·신청취소 주문만 지울 수 있습니다. 먼저 신청취소로 옮겨 주십시오 (' + o.id + ' ' + PW.STATUS(o.status) + ')');
    if ((o.charges || []).some(function (c) { return c.state === 'PAID'; })) return fail('결제된 비용이 있는 주문은 지울 수 없습니다 (' + o.id + ')');
    U().log(o, actor || '관리자', '주문 삭제'); o.deletedAt = PW.now(); o.deletedBy = actor || '관리자';
    PW.db.orders = PW.db.orders.filter(function (x) { return x !== o; });
    PW.db.deleted = (PW.db.deleted || []).concat([o]);
    PW.save(); return { ok: true };
  };
  PW.setAdminMemo = function (id, memo, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    var before = o.adminMemo || ''; o.adminMemo = String(memo || '').trim();
    if (before !== o.adminMemo) U().log(o, actor || '관리자', '관리자메모 ' + (before || '없음') + ' → ' + (o.adminMemo || '없음'));
    PW.save(); return { ok: true };
  };
  PW.boxCount = function (o) { return +o.boxCount || (o.boxes || []).length || 1; };
  PW.setBoxCount = function (id, n, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    n = Math.max(1, Math.min(50, Math.floor(+n || 1))); var before = PW.boxCount(o); if (before === n) return { ok: true };
    o.boxCount = n; if ((o.subTrackings || []).length > n - 1) o.subTrackings = o.subTrackings.slice(0, n - 1);
    U().log(o, actor || '관리자', '박스 수 ' + before + ' → ' + n); PW.save(); return { ok: true };
  };
  PW.setAutoPay = function (id, on, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    o.autoPay = !!on; U().log(o, actor || '관리자', '결제 방식 → ' + (o.autoPay ? '자동결제' : '수동결제')); PW.save(); return { ok: true };
  };
  /* 통관 방식 손으로 정하기: 'list' 목록통관 / 'general' 일반통관 */
  PW.setCustomsType = function (id, type, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    if (type !== 'list' && type !== 'general') return fail('없는 통관 방식입니다');
    o.customsType = type; U().log(o, actor || '관리자', '통관 방식 → ' + (type === 'list' ? '목록통관' : '일반통관')); PW.save(); return { ok: true };
  };
  PW.setDestWork = function (id, patch, actor) {
    var o = PW.order(id); if (!o || !o.dest) return fail('받을 곳 정보가 없습니다');
    o.dest.work = o.dest.work || {}; Object.keys(patch || {}).forEach(function (k) { o.dest.work[k] = patch[k]; });
    U().log(o, actor || '관리자', '직출고 작업: ' + Object.keys(patch || {}).map(function (k) { return k + '=' + patch[k]; }).join(', ')); PW.save(); return { ok: true };
  };
  /* 입금요청: 결제 안 된 비용이 있는 주문의 회원에게 알림을 남김 */
  PW.requestPayNotice = function (id, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    var due = PW.due(o); if (due <= 0) return fail('결제할 비용이 없는 주문입니다 (' + o.id + ')');
    var text = '[포스트윙] 주문 ' + o.id + ' 결제 ' + PW.won(due) + ' 을 기다립니다. 마이페이지에서 결제해 주십시오.';
    var sent = false;
    // 알림 확장(store.notify.js)이 있으면 그 문구 틀(PAY_ASK 입금요청)로 보냄. 직원이 직접 누른 것이라 중복 막기는 건너뜀
    if (PW.sendNotice) { try { var r = PW.sendNotice(o.memberId, 'PAY_ASK', { '금액': PW.won(due), amount: due }, { orderId: o.id, by: actor || '관리자', force: true, noSave: true }); sent = !!(r && (r.ok || r.notice)); } catch (e) { sent = false; } }
    if (!sent) PW.db.notices.push({ id: U().uid('n'), at: PW.now(), memberId: o.memberId, orderId: o.id, tpl: 'PAY_REQ', text: text, read: false });
    U().log(o, actor || '관리자', '입금요청 알림 ' + PW.won(due)); PW.save(); return { ok: true, amount: due };
  };

  /* ================= ⑦ 가짜 시험 자료 (한 번만) ================= */
  function photo(label, color) {
    return 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="' + (color || '#DCE6F5') + '"/><rect x="170" y="130" width="300" height="220" rx="10" fill="#fff" stroke="#8A97AD" stroke-width="4"/><text x="320" y="250" font-size="30" text-anchor="middle" fill="#3B4A63" font-family="sans-serif">' + label + '</text><text x="320" y="440" font-size="20" text-anchor="middle" fill="#6B7487" font-family="sans-serif">실사 사진(가짜)</text></svg>');
  }
  function seed2(db) {
    var realSave = PW.save, realNow = PW.now, clock = null, ago = U().ago;
    PW.save = function () {}; PW.now = function () { return clock || realNow(); };
    try {
      var mk = function (memberId, days, method, items, addons, opt) {
        opt = opt || {}; clock = ago(days, 9, 40); var m = PW.member(memberId);
        return PW.createOrder({ type: opt.type || 'delivery', memberId: memberId, centerId: 'WH', methodId: method, autoPay: !!opt.autoPay, centerMemo: opt.memo || '',
          receiver: { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '부재 시 문 앞' },
          items: items.map(function (a) { return { shop: a[5] || 'Taobao', shopOrderNo: '', tracking: a[0], carrier: a[6] || '中通(ZTO)', name: a[1], nameEn: a[2], category: a[7] || '기타', hs: '', qty: a[3], price: a[4], color: a[8] || '', size: a[9] || '', url: a[10] || '', img: '' }; }),
          addons: addons || [] }, true);
      };
      var scan = function (days, trk, w, rack, extra) { clock = ago(days, 14, 10); var q = { tracking: trk, weight: w, rack: rack, worker: '王芳', carrier: '中通(ZTO)' }; Object.keys(extra || {}).forEach(function (k) { q[k] = extra[k]; }); return PW.scanInbound(q); };
      if (!PW.member('m1') || !PW.member('m5')) return;

      // 반품 1: 입고완료 주문 2줄 중 1줄 → 반품신청
      var r1 = mk('m1', 6, 'SEA', [['SF2200118801', '무선 이어폰', 'Wireless earphones', 1, 129, 'JD', '顺丰(SF)', '전자기기', '화이트'], ['SF2200118802', '이어폰 케이스', 'Earphone case', 2, 19, 'Taobao', '顺丰(SF)', '전자기기']], [{ code: 'INSPECT', qty: 3 }]);
      scan(5, 'SF2200118801', 0.3, 'A-002', { photos: [photo('무선 이어폰 1'), photo('무선 이어폰 2', '#F5E6DC')] }); scan(5, 'SF2200118802', 0.2, 'A-002', { photos: [photo('이어폰 케이스')] });
      clock = ago(4, 11, 5); PW.requestReturn(r1, [0], { reason: '불량 (한쪽 소리가 안 남)', way: '센터택배이용', receiver: { name: '深圳市华强电子商行', phone: '0755-0000-0000', zip: '518000', addr: '广东省深圳市福田区华强北路 00号' }, memo: '판매자와 반품 협의 끝남' }, '회원');
      // 반품 2: 전체 반품 → 반품비용 → 결제완료 (반품 송장 등록·반품완료 기다림)
      var r2 = mk('m4', 7, 'SEA', [['JT0090031177', '원목 스툴', 'Wood stool', 1, 188, 'Taobao', '极兔(J&T)', '가구·인테리어']], []);
      scan(6, 'JT0090031177', 3.4, 'B-002', { photos: [photo('원목 스툴')] });
      clock = ago(5, 10, 20); var rr = PW.requestReturn(r2, [0], { reason: '색상이 주문과 다름', way: '반품접수번호', receiver: { name: '杭州木艺家居', phone: '0571-0000-0000', zip: '310000', addr: '浙江省杭州市余杭区○○路 00号' }, memo: '' }, '회원');
      clock = ago(4, 15, 0); PW.addCharge(rr.id, { type: 'RETURN', amount: 9500, lines: [{ code: 'RET', name: '반품비용', qty: 1, amount: 3000 }, { code: 'RET_CN', name: '현지배송비용', qty: 1, amount: 6500 }], memo: '무게 3.4kg', actor: '관리자' });
      clock = ago(3, 9, 10); PW.pay(rr.id, { method: 'bank', actor: '관리자', depositor: '박서연' });

      // 재고 3건: 재고신청 / 재고입고 / 재고등록(사용가능, 한 번 배송 신청함)
      clock = ago(2, 10, 0); PW.requestStock({ memberId: 'm3', centerId: 'WH', items: [{ name: '실리콘 주걱', nameEn: 'Silicone spatula', barcode: '8809000000011', qty: 200, price: 6, tracking: 'ZT6600120001', carrier: '中通(ZTO)', category: '주방용품', shop: '1688' }], memo: '로켓그로스 입고용으로 보관' });
      clock = ago(5, 10, 0); var s2 = PW.requestStock({ memberId: 'm3', centerId: 'WH', items: [{ name: '면 행주 10매', nameEn: 'Cotton dishcloth 10p', barcode: '8809000000028', qty: 120, price: 9, tracking: 'ZT6600120002', carrier: '中通(ZTO)', category: '주방용품', shop: '1688' }], memo: '' });
      scan(3, 'ZT6600120002', 7.5, 'B-007', { photos: [photo('면 행주 박스')] });
      clock = ago(9, 10, 0); var s3 = PW.requestStock({ memberId: 'm3', centerId: 'WH', items: [{ name: '스테인리스 집게', nameEn: 'Stainless tongs', barcode: '8809000000035', qty: 300, price: 7, tracking: 'ZT6600120003', carrier: '中通(ZTO)', category: '주방용품', shop: '1688' }, { name: '집게 걸이', nameEn: 'Tongs hook', barcode: '8809000000042', qty: 100, price: 3, tracking: 'ZT6600120004', carrier: '中通(ZTO)', category: '주방용품', shop: '1688' }], memo: '주문 들어오는 대로 나눠 출고' });
      scan(8, 'ZT6600120003', 12.0, 'B-008', { photos: [photo('집게 300개')] }); scan(8, 'ZT6600120004', 2.1, 'B-008');
      clock = ago(7, 11, 0); PW.setStatus(s3.id, 'STOCK_READY', '王芳');
      clock = ago(2, 13, 30); PW.shipFromStock(s3.id, [{ idx: 0, qty: 50 }, { idx: 1, qty: 20 }], { methodId: 'SEA', dest: { type: 'ROCKET', centerName: '동탄1센터', bookingDate: '', memo: '재고에서 출고' } }, '회원');
      void s2;

      // 구매대행: 결제대기 / 결제완료 / 구매완료 / 구매최종완료
      var buy = function (memberId, days, name, en, qty, price) { return mk(memberId, days, 'SEA', [['', name, en, qty, price, 'Taobao', '', '생활용품', '', '', 'https://item.taobao.com/item.htm?id=000000']], [], { type: 'buy' }); };
      var quote = function (id, days, cny) { clock = ago(days, 16, 0); var fx = db.settings.fx.CNY, p = Math.round(cny * fx), fee = Math.round(p * 0.08);
        PW.addCharge(id, { type: 'BUY', amount: p + fee + 1950, lines: [{ code: 'PRO', name: '상품 구매비용', qty: 1, amount: p }, { code: 'FEE', name: '구매수수료 8%', qty: 1, amount: fee }, { code: 'CN', name: '현지배송비', qty: 1, amount: 1950 }], memo: '환율 ¥1 = ₩' + fx, actor: '관리자' }); };
      var b1 = buy('m1', 3, '디퓨저 세트', 'Diffuser set', 2, 58); quote(b1, 2, 116);
      var b2 = buy('m3', 5, '주방 타이머', 'Kitchen timer', 30, 12); quote(b2, 4, 360); clock = ago(3, 11, 0); PW.pay(b2, { method: 'bank', actor: '관리자', depositor: '모노리빙' });
      var b3 = buy('m4', 8, '벽걸이 선반', 'Wall shelf', 2, 96); quote(b3, 7, 192); clock = ago(6, 11, 0); PW.pay(b3, { method: 'bank', actor: '관리자', depositor: '박서연' });
      clock = ago(5, 15, 0); PW.setStatus(b3, 'BUY_DONE', '관리자'); PW.setItemTracking(b3, 0, 'YT5530017720', '관리자');
      var b4 = buy('m1', 12, '패브릭 파우치', 'Fabric pouch', 5, 22); quote(b4, 11, 110); clock = ago(10, 11, 0); PW.pay(b4, { method: 'bank', actor: '관리자', depositor: '김민지' });
      clock = ago(9, 15, 0); PW.setStatus(b4, 'BUY_DONE', '관리자'); clock = ago(1, 15, 0); PW.setStatus(b4, 'BUY_FINAL', '관리자', { notify: false });

      // 오류입고 1건
      var e1 = mk('m2', 3, 'SEA', [['YD4320018831', '유리컵 6P', 'Glass cup 6p', 3, 36, 'Taobao', '韵达(Yunda)', '주방용품'], ['YD4320018849', '컵받침', 'Coaster', 6, 5, 'Taobao', '韵达(Yunda)', '주방용품']], [{ code: 'INSPECT', qty: 2 }]);
      scan(2, 'YD4320018831', 2.6, 'A-005', { photos: [photo('유리컵 파손', '#F7DADA')] });
      clock = ago(2, 14, 40); PW.markError(e1, 0, { reason: '파손', memo: '3세트 중 1세트 깨짐', photos: [photo('깨진 유리컵', '#F7DADA')], worker: '王芳' });
      // 출고보류 1건 (결제완료 뒤 보류)
      var h1 = mk('m3', 6, 'SEA', [['ZT7740025518', '규조토 발매트', 'Diatomite mat', 20, 28, '1688', '中通(ZTO)', '생활용품']], [], { autoPay: true });
      scan(5, 'ZT7740025518', 9.8, 'B-003'); clock = ago(4, 10, 0); PW.startPack(h1, '王芳'); PW.addCharge(h1, { type: 'SHIP', boxes: [{ w: 9.8, l: 60, wd: 40, h: 30 }], actor: '王芳' });
      clock = ago(3, 16, 0); PW.setStatus(h1, 'HOLD', '관리자', { memo: '통관 서류(원산지) 확인 중', notify: false });
      // 신청취소 1건, 미도착 1건
      var c1 = mk('m5', 2, 'AIR', [['ST7790040021', '보조배터리', 'Power bank', 1, 139, 'JD', '申通(STO)', '전자기기']], []);
      clock = ago(1, 10, 0); PW.setStatus(c1, 'CANCEL', '회원', { memo: '고객 요청 (배터리 항공 불가 안내)', notify: false });
      var n1 = mk('m5', 9, 'SEA', [['ST7790040039', '여행용 파우치', 'Travel pouch', 2, 35, 'Taobao', '申通(STO)', '가방·잡화']], []);
      clock = ago(2, 10, 0); PW.setStatus(n1, 'IN_PROG', '관리자', { system: true, notify: false }); PW.setStatus(n1, 'NOT_ARRIVED', '관리자', { memo: '판매자 발송 뒤 7일 넘게 도착하지 않음', notify: false });
      // 이미 있던 입고 화물 몇 건에 실사 사진을 붙여 둠(사진 보기 시험용)
      db.packages.forEach(function (p, i) { if (!(p.photos || []).length && p.orderId && i % 2 === 0) p.photos = [photo('실사 ' + p.tracking.slice(-4))]; });
      db.seedOrder2 = true;
    } finally { PW.save = realSave; PW.now = realNow; }
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('pw_v2', JSON.stringify(db)); } catch (e) { /* 저장 못 해도 화면은 뜬다 */ }
  }
  PW.ensure(function (db) {
    db.stockUses = db.stockUses || []; db.deleted = db.deleted || [];
    db.orders.forEach(function (o) { o.items.forEach(function (it) { if (!it.subTrackings) it.subTrackings = []; }); });
    if (!db.seedOrder2) { try { seed2(db); } catch (e) { console.error(e); db.seedOrder2 = true; } }
  });
})(typeof window !== 'undefined' ? window : globalThis);
