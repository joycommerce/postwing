/* 포스트윙 공용 자료 — 주문 흐름 확장: 반품·재고(보관)·서브 송장·합배송 신청·주문 복사/삭제 (store.js 뒤에 자동으로 불림)
   자료 구조 설명: 기획/재고_반품_자료구조.md */
(function (root) {
  'use strict';
  var PW = root.PW, S = PW.STATUS_TABLE;
  function fail(why) { return { ok: false, why: why }; }
  function U() { return PW._; }

  /* ================= 상태·코드 더하기 (기존 코드값은 그대로) ================= */
  S.BUY_FINAL   = { name: '구매최종완료',     group: '구매대행', next: [] };
  S.CN_HOLD     = { name: '중국창고 임시보류', group: '오류',     next: ['IN_PROG', 'IN_DONE'], nextSys: ['CANCEL'] };   // 우리에게만 있는 상태
  S.STOCK_REQ   = { name: '재고신청',         group: '재고관리', next: ['STOCK_IN', 'STOCK_ERR', 'CANCEL'] };
  S.STOCK_ERR   = { name: '재고 오류입고',    group: '재고관리', next: ['STOCK_IN', 'STOCK_REQ'] };
  S.STOCK_IN    = { name: '재고입고',         group: '재고관리', next: ['STOCK_READY', 'STOCK_ERR'] };
  S.STOCK_READY = { name: '재고등록(사용가능)', group: '재고관리', next: ['STOCK_OUT', 'STOCK_IN'] };
  S.STOCK_OUT   = { name: '재고소진',         group: '재고관리', next: ['STOCK_READY'] };
  /* 아름 전이표(next)에 없는 길은 nextExtra 에 둔다 — 화면이 상태변경 select 맨 끝에 덧붙임 */
  function addExtra(code, to) { var t = S[code]; t.nextExtra = t.nextExtra || []; if (t.next.indexOf(to) < 0 && t.nextExtra.indexOf(to) < 0) t.nextExtra.push(to); }
  addExtra('BUY_DONE', 'BUY_FINAL');
  ['REQ', 'IN_PROG', 'IN_DONE'].forEach(function (c) { addExtra(c, 'CN_HOLD'); });
  if (PW.GROUPS.indexOf('재고관리') < 0) PW.GROUPS.push('재고관리');
  PW.ITEM_STATE.CENTER = '센터도착'; PW.ITEM_STATE.PART = '부분입고(수량)'; PW.ITEM_STATE.SOLDOUT = '품절(배송)';   // 아름 입고상태 select 글자 그대로
  PW.ORDER_TYPE = { delivery: '배송대행', buy: '구매대행', 'return': '반품대행', stock: '재고관리' };
  PW.RETURN_WAYS = ['리턴레이블(첨부파일)', '리턴레이블(박스동봉)', '반품접수번호', '센터택배이용'];
  PW.orderKind = function (o) { return PW.ORDER_TYPE[o.type] || '배송대행'; };
  /* 화면에 보이는 상태 이름(아름 글자). 관리자 상태판·고객 주문 상세가 같은 이름을 쓰게 한 곳에 둔다. 묶음 이름(구매대행·입/출고·반품관리·재고관리)과 함께 보여야 뜻이 갈린다(결제대기가 셋).
     우리에게만 있는 상태는 가까운 아름 이름 + PW.STATUS_SUB 의 덧글(포장중·미도착·환불). 기록·안내 글에는 겹치지 않는 PW.STATUS(code) 를 그대로 쓴다 */
  PW.STATUS_LABEL = { BUY_QUOTE: '구매견적', BUY_PAY_WAIT: '결제대기', BUY_PAID: '결제완료', BUY_DONE: '구매완료', BUY_FINAL: '구매최종완료', TEMP: '임시저장', REQ: '접수신청',
    IN_PROG: '입고처리중', IN_DONE: '입고완료', PACK: '입고완료', PAY_WAIT: '결제대기', PAID: '결제완료', OUT_READY: '출고대기', OUT_DONE: '출고완료', EXTRA_WAIT: '추가비용결제대기', EXTRA_PAID: '추가비용결제완료',
    ERR_IN: '오류입고', ERR_IGN: '오류무시', NOT_ARRIVED: '오류입고', HOLD: '출고보류', CN_HOLD: '중국창고 임시보류', CANCEL: '신청취소',
    RET_REQ: '반품신청', RET_PAY_WAIT: '결제대기', RET_PAID: '결제완료', RET_DONE: '반품완료', REFUND_DONE: '반품완료',
    STOCK_REQ: '재고신청', STOCK_ERR: '오류입고', STOCK_IN: '입고완료', STOCK_READY: '사용가능', STOCK_OUT: '재고소진' };
  PW.STATUS_SUB = { PACK: '포장중', NOT_ARRIVED: '미도착', REFUND_DONE: '환불' };
  /* o 를 주면 출고완료 30일후 묶음(archived)은 '출고완료 30일후' */
  PW.statusLabel = function (code, o) { return o && PW.isArchived(o) && code === 'OUT_DONE' ? '출고완료 30일후' : PW.STATUS_LABEL[code] || PW.STATUS(code); };

  /* ================= 입고 상태 다시 계산 ================= */
  var DONE_ITEM = ['ARRIVED', 'DISCARD', 'SOLDOUT'];
  function live(o) { return o.items.filter(function (i) { return i.state !== 'DISCARD' && i.state !== 'SOLDOUT'; }); }
  /* 주문의 상품 입고 상태: 입고예정 / 부분입고 / 입고완료 */
  /* detail 을 참으로 주면 스캔만 된(랙 지정 전) 주문을 '센터도착'으로 돌려준다 — 주문 상세 머리 「접수신청 (상품 : 센터도착)」용(4차 q8 표1-6 · q2 표4-15). 안 주면 예전 그대로 세 가지 */
  PW.wareState = function (o, detail) {
    var l = live(o), n = l.filter(function (i) { return i.state === 'ARRIVED'; }).length;
    var some = l.some(function (i) { return i.state === 'ARRIVED' || i.state === 'PART' || i.state === 'ERR'; });   // 센터도착(스캔만)은 아직 입고예정(아름 실측: 스캔 뒤에도 목록 입고상태 입고예정)
    if (detail && !some && l.some(function (i) { return i.state === 'CENTER'; })) return '센터도착';
    return l.length && n === l.length ? '입고완료' : some ? '부분입고' : '입고예정';
  };
  var RECALC = ['REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN', 'BUY_DONE', 'STOCK_REQ', 'STOCK_IN', 'STOCK_ERR'];
  /* 상품 줄 상태를 보고 주문 상태를 맞춤(입고 전후 구간에서만) */
  function recalc(o, actor) {
    if (RECALC.indexOf(o.status) < 0) return;
    var stock = o.type === 'stock';
    var err = o.items.some(function (i) { return i.state === 'ERR'; });
    var all = o.items.length && o.items.every(function (i) { return DONE_ITEM.indexOf(i.state) >= 0; });
    var some = o.items.some(function (i) { return i.state !== 'WAIT' && i.state !== 'CENTER'; });   // 센터도착(스캔만)은 주문 상태를 움직이지 않음
    if (!stock && err && o.status === 'ERR_IN') return;   // 관리자가 오류입고로 옮겨 둔 주문은 오류 상품이 풀릴 때까지 그대로
    var to = stock ? (err ? 'STOCK_ERR' : all ? 'STOCK_IN' : 'STOCK_REQ')
      : (all ? 'IN_DONE' : some ? 'IN_PROG' : (o.status === 'BUY_DONE' || o.status === 'NOT_ARRIVED' ? o.status : 'REQ'));   // 오류입고는 상품 단위(아름) — 오류 상품이 있으면 입고처리중
    if (to !== o.status) PW.setStatus(o.id, to, actor, { system: true, noSave: true, notify: to === 'IN_DONE' });
  }
  function itemLog(it, actor, text) { it.log = it.log || []; it.log.push({ at: PW.now(), actor: actor || '관리자', text: text }); }
  PW.itemLog = function (orderId, idx, actor, text) { var o = PW.order(orderId), it = o && o.items[idx]; if (it) { itemLog(it, actor, text); PW.save(); } };

  /* ================= 고칠 수 있는 범위 (관리자·고객 공용) =================
     PW.canEdit(주문, 'items' 상품 수정·추가·복사·삭제 | 'state' 상품 입고상태 | 'receiver' 수취인 | 'addons' 부가서비스 | 'center' 센터·운송방식, 'admin'|'member') → {ok, why}
     비용 청구 뒤(결제대기 이후)·출고 뒤·끝난 주문은 상품을 못 고친다. 구매대행의 결제된 구매비용은 청구로 치지 않는다(구매 뒤에 입고가 이어지므로) */
  var AFTER_BILL = ['PAY_WAIT', 'PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'HOLD', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE', 'CANCEL', 'BUY_FINAL'];
  var ENDED = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'CANCEL', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL'];
  function billed(o) { return (o.charges || []).some(function (c) { return c.type !== 'BUY' || c.state === 'WAIT'; }); }
  function roleOf(actor) { return actor === '회원' ? 'member' : 'admin'; }
  function billedShip(o) { return (o.charges || []).some(function (c) { return c.type !== 'BUY'; }); }   // 구매비용 말고 다른 청구가 있는지
  function anyIn(o) { return (o.items || []).some(function (i) { return i.state && i.state !== 'WAIT'; }); }
  PW.canEdit = function (o, what, role) {
    if (!o) return fail('주문 없음');
    var st = o.status, admin = role !== 'member', yes = { ok: true };
    function no(t) { return fail(PW.STATUS(st) + ' 주문은 ' + t + ' 수 없습니다' + (billed(o) && AFTER_BILL.indexOf(st) < 0 ? ' (비용 청구 뒤)' : '')); }
    function isIn(list) { return list.indexOf(st) >= 0; }
    if (what === 'state' && isIn(['STOCK_READY', 'STOCK_OUT'])) return fail('배송에 쓰는 재고(' + PW.statusLabel(st) + ')는 상품 입고상태를 바꿀 수 없습니다. 재고 상태를 입고완료로 되돌린 뒤 바꿔 주십시오');   // 4차 q5 F8
    if (what === 'state') return isIn(AFTER_BILL) || st === 'PACK' || billed(o) ? fail('비용 청구 뒤(결제대기 이후)에는 상품 입고상태를 바꿀 수 없습니다 (' + PW.STATUS(st) + ')') : yes;
    if (what === 'items') {
      if (isIn(AFTER_BILL) || isIn(['PACK', 'BUY_PAY_WAIT', 'BUY_PAID', 'STOCK_READY', 'STOCK_OUT']) || billed(o)) return no('상품을 고칠');
      // 아름 실측(아름_7): 고객은 임시저장·접수신청은 전부, 입고처리중은 입고예정 상품만 수정·삭제 + 상품 추가, 입고완료부터는 못 고침
      return admin || isIn(['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'BUY_QUOTE', 'STOCK_REQ']) ? yes : no('상품을 고칠');
    }
    if (what === 'receiver') {
      if (admin) return isIn(ENDED) ? no('수취인을 고칠') : yes;
      return isIn(['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'IN_DONE', 'ERR_IN', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE']) && !billedShip(o) ? yes : no('수취인을 고칠');   // 구매대행은 구매비용 청구 뒤에도 수취인 수정(아름 실측)
    }
    if (what === 'addons') {
      if (isIn(AFTER_BILL) || (o.charges || []).some(function (c) { return c.type === 'SHIP'; })) return no('부가서비스를 고칠');
      return admin || (isIn(['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE']) && !billedShip(o)) ? yes : no('부가서비스를 고칠');   // 고객은 입고완료부터 수취인 수정만(아름_7 실측 · 4차 q8 표1-18). 관리자는 입고완료에서도 저장(q9 21)
    }
    if (what === 'center') {
      // 아름 실측: 고객은 임시저장에서만(접수신청 뒤 「주문서가 운송방식 변경이 불가한 상태입니다」), 구매대행은 배송전환 전까지. 관리자는 입고 전까지
      if (!admin) return isIn(['TEMP', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'STOCK_REQ']) && !billedShip(o) && !anyIn(o) ? yes : fail('주문서가 운송방식 변경이 불가한 상태입니다 (' + PW.STATUS(st) + ')');
      return isIn(['TEMP', 'REQ', 'NOT_ARRIVED', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'STOCK_REQ']) && !billedShip(o) && !anyIn(o) ? yes : no('센터·운송방식을 바꿀');
    }
    if (what === 'dest') {   // 예약번호·입고센터·픽업일: 결제완료부터 잠김(구매대행의 구매비용 결제는 치지 않음)
      var paidShip = (o.charges || []).some(function (c) { return c.type !== 'BUY' && c.state === 'PAID'; });
      if (isIn(['PAID', 'OUT_READY', 'OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'HOLD', 'CANCEL', 'RET_REQ', 'RET_PAY_WAIT', 'RET_PAID', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL']) || paidShip)
        return admin && !isIn(ENDED) ? yes : fail('결제완료 뒤에는 예약번호·입고센터·픽업일을 바꿀 수 없습니다 (' + PW.STATUS(st) + ')' + (admin ? '' : '. 바꿔야 하면 주문 문의로 요청해 주십시오'));
      return yes;
    }
    if (what === 'barcode') {   // 상품별 바코드: 입고완료부터 잠김. 관리자는 입고완료 뒤에도 출고 전까지 교체 가능
      if (isIn(['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'CN_HOLD', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'STOCK_REQ'])) return yes;
      if (admin) return isIn(ENDED) ? fail(PW.STATUS(st) + ' 주문은 상품 바코드를 바꿀 수 없습니다') : yes;
      return fail('입고완료 뒤에는 상품 바코드를 바꿀 수 없습니다 (' + PW.STATUS(st) + '). 바꿔야 하면 주문 문의로 요청해 주십시오');
    }
    if (what === 'returnInfo') {   // 반품 방법·반송지: 고객은 반품신청 단계에서만, 관리자는 반품완료 전까지(4차 q8 표1-20: 아름은 반송지 수정 가능)
      if (o.type !== 'return') return fail('반품 주문이 아닙니다');
      return (admin ? !isIn(['RET_DONE', 'REFUND_DONE', 'CANCEL']) : st === 'RET_REQ') ? yes : no('반품 정보를 고칠');
    }
    if (what === 'docs') return st === 'CANCEL' ? fail('신청취소 주문은 문서를 올릴 수 없습니다') : yes;   // 동봉·부착 문서: 출고완료 뒤에도 올리고 지울 수 있음
    return fail('알 수 없는 항목입니다');
  };
  /* 센터가 하는 운송방식인지 */
  PW.checkCenterMethod = function (centerId, methodId) {
    var c = PW.center(centerId);
    if (!c) return fail('없는 센터입니다');
    if (!PW.METHODS[methodId]) return fail('없는 운송방식입니다');
    if ((c.methods || []).indexOf(methodId) < 0) return fail(c.name + '에서는 ' + PW.METHODS[methodId].name + ' 운송을 하지 않습니다');
    return { ok: true };
  };
  PW.setCenter = function (orderId, centerId, methodId, actor) {
    var o = PW.order(orderId); if (!o) return fail('주문 없음');
    centerId = centerId || o.centerId; methodId = methodId || o.methodId;
    if (centerId === o.centerId && methodId === o.methodId) return { ok: true };
    var ce = PW.canEdit(o, 'center', roleOf(actor)); if (!ce.ok) return ce;
    var cm = PW.checkCenterMethod(centerId, methodId); if (!cm.ok) return cm;
    var before = ((PW.center(o.centerId) || {}).name || o.centerId) + ' / ' + (PW.METHODS[o.methodId] || {}).name;
    o.centerId = centerId; o.methodId = methodId;
    U().log(o, actor || '관리자', '센터·운송방식 ' + before + ' → ' + PW.center(centerId).name + ' / ' + PW.METHODS[methodId].name); PW.save(); return { ok: true };
  };

  /* ================= 신청서의 재고 줄(재고불러오기) 차감 =================
     상품 줄의 stockOrderId·stockIdx·qty 를 보고 재고 주문 상품의 remain 을 차감·복원한다. 주문마다 지금 차감해 둔 수량을 o.stockTaken{'재고주문|줄': 수량} 에 둔다.
     아름 실측(아름_7 4절): 임시저장을 저장하는 순간부터 차감한다(신청취소·삭제하면 복원). 재고 줄은 처음부터 입고완료이고,
     재고 줄만 있는 주문은 접수신청을 건너뛰어 곧바로 입고완료, 새 상품이 섞이면 새 상품 입고를 기다린다(입고처리중).
     모자라면 차감하지 않고 그 줄에 stockShort:true (관리자 주문보기에 "재고 부족") */
  function stockKey(it) { return it && it.stockOrderId && it.stockIdx != null && it.stockIdx !== '' ? it.stockOrderId + '|' + (+it.stockIdx) : ''; }
  function stockLine(k) { var p = k.split('|'), s = PW.order(p[0]); return s && s.type === 'stock' && s.items[+p[1]] ? { s: s, it: s.items[+p[1]], idx: +p[1] } : null; }
  /* 배송에 쓸 수 있는 재고 줄인지: 재고 주문이 사용가능(이미 이 주문이 차감해 둔 것이 있으면 재고소진도)이고 그 상품이 입고완료 */
  function stockUsable(x, had) { return !!x && x.it.state === 'ARRIVED' && (x.s.status === 'STOCK_READY' || (x.s.status === 'STOCK_OUT' && had > 0)); }
  function stockWant(o) {
    var w = {};
    if (!o || (o.type !== 'delivery' && o.type !== 'buy') || o.status === 'CANCEL' || o.deletedAt) return w;   // 임시저장도 차감(아름 실측: 임시저장을 저장하는 순간 재고가 줄어듦)
    (o.items || []).forEach(function (it) { var k = stockKey(it); if (k) w[k] = (w[k] || 0) + Math.max(0, Math.floor(+it.qty || 0)); });
    return w;
  }
  function stockFlip(s, actor) {
    if (s.status === 'STOCK_READY' && PW.stockRemain(s) <= 0) PW.setStatus(s.id, 'STOCK_OUT', actor, { system: true, noSave: true, notify: false });
    else if (s.status === 'STOCK_OUT' && PW.stockRemain(s) > 0) PW.setStatus(s.id, 'STOCK_READY', actor, { system: true, noSave: true, notify: false });
  }
  function syncStock(o, actor) {
    if (!o || (o.type !== 'delivery' && o.type !== 'buy')) return false;
    var want = stockWant(o), have = o.stockTaken || {}, keys = Object.keys(want), short = {}, used = {}, changed = false;
    Object.keys(have).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
    if (!keys.length) return false;
    actor = actor || '시스템';
    keys.forEach(function (k) {
      var d = (want[k] || 0) - (have[k] || 0); if (!d) return;
      var x = stockLine(k);
      if (!x) { if (d > 0) short[k] = '재고 상품 없음'; else { delete have[k]; changed = true; } return; }
      if (d > 0 && !stockUsable(x, have[k])) { short[k] = (x.it.name || x.it.nameEn || '') + ' (사용가능 상태가 아닌 재고)'; return; }
      if (d > 0 && (x.s.memberId !== o.memberId || d > (+x.it.remain || 0))) { short[k] = (x.it.name || x.it.nameEn || '') + ' (신청 ' + want[k] + '개, 남은 ' + (+x.it.remain || 0) + '개)'; return; }   // 모자라면 가능한 만큼도 차감하지 않음
      x.it.remain = (+x.it.remain || 0) - d; have[k] = (have[k] || 0) + d; if (!have[k]) delete have[k]; changed = true;
      (used[x.s.id] = used[x.s.id] || { s: x.s, lines: [] }).lines.push({ idx: x.idx, name: x.it.name || x.it.nameEn || '', barcode: x.it.barcode || '', qty: d, remain: x.it.remain });
    });
    (o.items || []).forEach(function (it) {
      var k = stockKey(it); if (!k) return;
      if (short[k]) { if (!it.stockShort) { it.stockShort = true; changed = true; U().log(o, '시스템', '재고 부족: ' + short[k] + ' — 재고를 차감하지 못했습니다'); } if (it.state === 'ARRIVED' && it.stockIn) { it.state = 'WAIT'; it.arrivedAt = ''; delete it.stockIn; } }
      else {
        if (it.stockShort) { delete it.stockShort; changed = true; }
        if (want[k] && it.state === 'WAIT') { var sl = stockLine(k); it.state = 'ARRIVED'; it.stockIn = true; it.arrivedAt = (sl && (sl.it.inAt || sl.it.arrivedAt)) || PW.now(); if (sl && !it.rack) it.rack = sl.it.rack || ''; changed = true; }   // 재고 줄은 이미 센터에 있는 상품
      }
    });
    if (o.stockTaken === undefined || changed) { o.stockTaken = have; changed = true; }
    PW.db.stockUses = PW.db.stockUses || [];
    Object.keys(used).forEach(function (sid) {
      var u = used[sid], back = u.lines.every(function (l) { return l.qty < 0; });
      PW.db.stockUses.push({ id: U().uid('su'), at: PW.now(), stockOrderId: sid, orderId: o.id, memberId: o.memberId, lines: u.lines, actor: actor, kind: back ? '복원' : '신청서' });
      U().log(u.s, actor, (back ? '재고 복원 ' : '신청서 재고 사용 ') + u.lines.map(function (l) { return l.name + ' ' + Math.abs(l.qty) + '개'; }).join(', ') + (back ? ' ← ' : ' → ') + o.id);
      stockFlip(u.s, actor);
    });
    return changed;
  }
  /* 접수 전에 화면이 부르는 검사. items: 신청서 상품 줄, opt: {orderId 고치는 중인 주문(이미 차감해 둔 수량은 빼고 봄), memberId 내 재고인지} → {ok, why} */
  PW.checkStockLines = function (items, opt) {
    opt = opt || {}; var o = opt.orderId && PW.order(opt.orderId), have = (o && o.stockTaken) || {}, w = {}, keys = [];
    (items || []).forEach(function (it) { var k = stockKey(it); if (!k) return; if (w[k] == null) { w[k] = 0; keys.push(k); } w[k] += Math.max(0, Math.floor(+it.qty || 0)); });
    for (var i = 0; i < keys.length; i++) {
      var x = stockLine(keys[i]); if (!x) return fail('재고 상품을 찾지 못했습니다');
      if (opt.memberId && x.s.memberId !== opt.memberId) return fail('내 재고만 신청할 수 있습니다');
      if (!stockUsable(x, have[keys[i]])) return fail((x.it.name || x.it.nameEn || '재고 상품') + ' 은(는) 사용가능 상태의 재고가 아닙니다');
      var avail = (+x.it.remain || 0) + (have[keys[i]] || 0);
      if (w[keys[i]] > avail) return fail((x.it.name || x.it.nameEn || '재고 상품') + ' 남은 수량은 ' + avail + '개입니다 (신청 ' + w[keys[i]] + '개)');
    }
    return { ok: true };
  };
  PW.syncStockLines = function (orderId, actor) { var o = PW.order(orderId), c = syncStock(o, actor); if (c) PW.save(); return { ok: true, changed: !!c, short: !!o && (o.items || []).some(function (i) { return i.stockShort; }) }; };
  /* 상품 줄 일련번호 proNo: 전체 주문에서 겹치지 않는 번호(db.seq.pro). 새 주문(신청·나눔·묶음·복사·반품·재고 배송)의 줄은 늘 새 번호를 받고,
     옮겨 온 줄의 옛 번호는 prevProNo 에 남는다. 상품 추가·복사·노데이터 연결 줄도 새 번호 */
  function nextPro() { var q = PW.db.seq; q.pro = (q.pro || 0) + 1; return q.pro; }
  function fillPro(o) { var seen = {}; (o.items || []).forEach(function (it) { if (!it.proNo || seen[it.proNo] || !/^\d{1,15}$/.test(String(it.proNo))) it.proNo = nextPro(); seen[it.proNo] = 1; }); }   // 숫자가 아닌 번호는 새로 매김(12/16 보안)
  PW.itemByProNo = function (proNo) {
    var hit = null; PW.db.orders.some(function (o) { return o.items.some(function (it, i) { if (String(it.proNo) === String(proNo)) { hit = { order: o, item: it, index: i }; return true; } return false; }); });
    return hit;
  };
  function hasStockLine(o) { return (o.items || []).some(function (it) { return stockKey(it); }); }
  /* 재고 줄이 든 접수신청 주문: 재고 줄만이면 입고완료, 새 상품이 섞였으면 입고처리중 */
  function stockStatus(o, actor) { if (o && o.status === 'REQ' && hasStockLine(o) && (o.type === 'delivery' || o.type === 'buy')) recalc(o, actor || '시스템'); }
  var baseCreate = PW.createOrder;
  PW.createOrder = function (draft, submit) {
    var id = baseCreate.apply(PW, arguments), o = PW.order(id);
    if (o) {
      o.items.forEach(function (it) {
        if (it.proNo) it.prevProNo = it.proNo; it.proNo = nextPro();
        if (!(it.log || []).length) itemLog(it, (draft && draft.actor) || '회원', '상품등록 - ' + o.id + ' / 트래킹번호 : ' + (it.tracking || '없음') + ' / 색상 : ' + (it.color || '없음') + ' / 사이즈 : ' + (it.size || '없음') + ' / 수량 : ' + (+it.qty || 0) + ' / 합계 : ￥' + Math.round((+it.qty || 0) * (+it.price || 0) * 100) / 100);   // 아름 상품 로그 첫 줄
      });
      PW.save();
    }
    if (o && !(draft && draft.noStockSync)) { syncStock(o, (draft && draft.actor) || '회원'); stockStatus(o, (draft && draft.actor) || '회원'); PW.save(); }
    return id;
  };
  /* 고객(actor '회원')의 통째 저장 검사 → {ok, why, patch}. 바뀐 칸마다 PW.canEdit(주문, 칸, 'member') 를 본다(값이 그대로면 잠긴 칸이 들어 있어도 통과).
     · 고객이 넘길 수 있는 칸: receiver·items·addons·centerId·methodId·centerMemo·autoPay·dest·customs·taxInvoice·buyQuote·coupon·customerMemo (status·charges·rack 같은 칸은 거부)
     · 상품을 고칠 수 있는 상태여도 이미 도착한(입고예정이 아닌) 상품은 지우거나 고칠 수 없고, 입고·기록 칸(LOCKED)은 저장돼 있던 값으로 되돌려 넣는다. 재고에서 불러온 줄은 수량 변경·삭제 가능 */
  var MEMBER_KEYS = ['receiver', 'items', 'addons', 'centerId', 'methodId', 'centerMemo', 'autoPay', 'dest', 'customs', 'taxInvoice', 'buyQuote', 'coupon', 'customerMemo', 'senderId'];
  function canon(v) {
    if (v == null || v === '' || v === false) return '';
    if (Array.isArray(v)) { var a = v.map(canon); return a.length ? '[' + a.join(',') + ']' : ''; }
    if (typeof v === 'object') { var t = Object.keys(v).sort().map(function (k) { var c = canon(v[k]); return c === '' ? '' : k + ':' + c; }).filter(Boolean).join(','); return t ? '{' + t + '}' : ''; }
    return String(v).trim();
  }
  function rcvKeyOf(r) { r = r || {}; return [r.kind || 'person', r.nameKo, r.nameEn, PW.norm(r.phone), String(r.pccc || '').toUpperCase(), PW.norm(r.bizNo), r.zip, String(r.addr || [r.addr1, r.addrDet].filter(Boolean).join(' ')).replace(/[\s,]/g, ''), r.memo].map(function (x) { return String(x == null ? '' : x).trim(); }).join('|'); }
  function addonKeyOf(list) { return (list || []).map(function (a) { var c = a && a.code ? a.code : a, m = PW.addon(c) || {}; return c + (m.perQty ? ':' + Math.max(1, Math.floor(+(a && a.qty) || 1)) : ''); }).sort().join(','); }
  function custItemKey(it) { var c = {}; Object.keys(it || {}).forEach(function (k) { if (LOCKED.indexOf(k) < 0 && k !== 'barcode' && k !== 'barcodeFile') c[k] = it[k]; }); return canon(c); }
  function memberPatchGuard(o, patch) {
    var bad = Object.keys(patch).filter(function (k) { return MEMBER_KEYS.indexOf(k) < 0 && canon(patch[k]) !== canon(o[k]); })[0];
    if (bad) return fail('고객 화면에서 고칠 수 없는 칸입니다 (' + bad + ')');
    var ce;
    if (patch.receiver !== undefined && rcvKeyOf(patch.receiver) !== rcvKeyOf(o.receiver)) { ce = PW.canEdit(o, 'receiver', 'member'); if (!ce.ok) return ce; }
    if (patch.addons !== undefined && addonKeyOf(patch.addons) !== addonKeyOf(o.addons)) { ce = PW.canEdit(o, 'addons', 'member'); if (!ce.ok) return ce; }
    if ((patch.centerId !== undefined && patch.centerId !== o.centerId) || (patch.methodId !== undefined && patch.methodId !== o.methodId)) { ce = PW.canEdit(o, 'center', 'member'); if (!ce.ok) return ce; }
    if (patch.senderId !== undefined && String(patch.senderId || '') !== String(o.senderId || '')) {   // 운송장 발송자: 수취인과 같은 잠금 · 그 회원의 발송자만
      ce = PW.canEdit(o, 'receiver', 'member'); if (!ce.ok) return ce;
      if (patch.senderId && !(PW.senders ? PW.senders(o.memberId) : []).some(function (x) { return x.id === patch.senderId; })) return fail('발송자 정보를 찾지 못했습니다');
    }
    if (patch.autoPay !== undefined && !!patch.autoPay !== !!o.autoPay && ENDED.indexOf(o.status) >= 0) return fail('수정할 수 없는 상태입니다 (' + PW.STATUS(o.status) + ')');
    if (patch.items === undefined) return { ok: true, patch: patch };
    if (!Array.isArray(patch.items)) return fail('상품 정보가 올바르지 않습니다');
    var cur = o.items || [], next = patch.items;
    ce = PW.canEdit(o, 'items', 'member');
    if (!ce.ok) {   // 상품이 잠긴 상태: 줄 수와 고객이 적는 칸이 그대로여야 한다(바코드는 따로 검사)
      if (next.length !== cur.length || next.some(function (it, k) { return custItemKey(it) !== custItemKey(cur[k]); })) return ce;
      var keep = U().clone(next); keep.forEach(function (it, k) { LOCKED.forEach(function (key) { if (cur[k][key] === undefined) delete it[key]; else it[key] = U().clone(cur[k][key]); }); });
      var p1 = {}; Object.keys(patch).forEach(function (k) { p1[k] = patch[k]; }); p1.items = keep; return { ok: true, patch: p1 };
    }
    var out = U().clone(next); out.forEach(function (it) { if (it) delete it._kept; });   // 고객이 보낸 안쪽 표식은 버림(잠긴 칸 검사 건너뛰기 막음)
    var byPro = {}, noPro = !out.some(function (it) { return it && it.proNo; }), why = '';
    out.forEach(function (it) { if (it && it.proNo) byPro[it.proNo] = it; });
    cur.forEach(function (b, k) {
      if (why || !b.state || b.state === 'WAIT' || stockKey(b)) return;
      var q = b.proNo && byPro[b.proNo] ? byPro[b.proNo] : (noPro && next.length === cur.length ? out[k] : null);
      if (!q) { why = '이미 도착한 상품은 지울 수 없습니다 (' + (b.name || b.nameEn || '') + ')'; return; }
      if (custItemKey(q) !== custItemKey(b)) { why = '이미 도착한 상품은 고칠 수 없습니다 (' + (b.name || b.nameEn || '') + ')'; return; }
      LOCKED.forEach(function (key) { if (b[key] === undefined) delete q[key]; else q[key] = U().clone(b[key]); });
      q._kept = true;
    });
    if (why) return fail(why);
    var usedCur = [];
    out.forEach(function (it, k) {
      if (!it) return; if (it._kept) { delete it._kept; return; }
      if (it.state && it.state !== 'WAIT' && !stockKey(it)) why = why || '상품 입고상태는 고객 화면에서 바꿀 수 없습니다';
      /* 12/16 보안: 아직 안 온 줄·새 줄도 서버·센터 칸(착불비·입고 무게·관리자 메모 등)은 고객 값을 받지 않음 — 같은 줄이면 서버 값으로, 새 줄이면 지움 */
      var b = it.proNo != null ? cur.filter(function (c) { return c && c.proNo != null && String(c.proNo) === String(it.proNo); })[0] : (noPro && next.length === cur.length ? cur[k] : null);
      if (b && usedCur.indexOf(b) >= 0) b = null;
      if (b) usedCur.push(b);
      LOCKED.forEach(function (key) { if (key === 'state') return; if (!b || b[key] === undefined) delete it[key]; else it[key] = U().clone(b[key]); });
    });
    if (why) return fail(why);
    var p2 = {}; Object.keys(patch).forEach(function (k) { p2[k] = patch[k]; }); p2.items = out; return { ok: true, patch: p2 };
  }
  /* 신청서 수정: 센터가 하지 않는 운송방식으로는 바꾸지 않는다(돌려줌 null, 까닭 PW.updateOrder.why). 상품 줄이 바뀌면 재고를 차이만큼 차감·복원 */
  var baseUpdate = PW.updateOrder;
  PW.updateOrder = function (id, patch, actor) {
    var o = PW.order(id); patch = patch || {}; PW.updateOrder.why = '';
    if (o && ((patch.centerId !== undefined && patch.centerId !== o.centerId) || (patch.methodId !== undefined && patch.methodId !== o.methodId))) {
      var cm = PW.checkCenterMethod(patch.centerId !== undefined ? patch.centerId : o.centerId, patch.methodId !== undefined ? patch.methodId : o.methodId);
      if (!cm.ok) { PW.updateOrder.why = cm.why; return null; }
    }
    if (o && roleOf(actor || '회원') === 'member') {   // 고객 화면의 통째 저장: 잠긴 직출고 칸(예약번호·입고센터·픽업일 / 바코드)은 바뀌지 않게
      var od = o.dest || {}, lockWhy = '';
      var g = memberPatchGuard(o, patch); if (!g.ok) { PW.updateOrder.why = g.why; return null; }   // 4차(GPT 치명): 상품·수취인·부가서비스·센터·운송방식도 칸별로 PW.canEdit
      patch = g.patch; arguments[1] = patch;
      if (patch.dest && DEST_KEYS.concat(['domestic']).some(function (k) { return String(patch.dest[k] == null ? '' : patch.dest[k]) !== String(od[k] == null ? '' : od[k]); })) { var c1 = PW.canEdit(o, 'dest', 'member'); if (!c1.ok) lockWhy = c1.why; }
      if (!lockWhy && ((patch.dest && String(patch.dest.barcodeFile || '') !== String(od.barcodeFile || '')) || (patch.items && patch.items.some(function (it, k) { var b = o.items[k]; return b && String(it.barcode || '') !== String(b.barcode || ''); })))) { var c2 = PW.canEdit(o, 'barcode', 'member'); if (!c2.ok) lockWhy = c2.why; }
      if (lockWhy) { PW.updateOrder.why = lockWhy; return null; }
    }
    var r = baseUpdate.apply(PW, arguments);
    if (r) { fillPro(r); (r.items || []).forEach(function (it) { if (it.adminMemo !== undefined && it.adminMemo !== (it.memo || '')) it.adminMemo = it.memo || ''; }); syncStock(r, actor || '회원'); stockStatus(r, actor || '회원'); PW.save(); }
    return r;
  };
  PW.hooks.status.push(function (o, from, to, opt, actor) { syncStock(o, actor); if (to === 'REQ') stockStatus(o, actor); });   // 신청취소 복원, 되살리면 다시 차감, 접수 때 재고 줄만이면 바로 입고완료
  /* 반품완료 알림의 송장은 판매자에게 보낸 반품 운송장(4차 q5 F10: 원래 입고 송장이 나가던 것). 알림 틀의 #{트래킹} 자리에 들어간다 */
  PW.hooks.status.push(function (o, from, to, opt) { if (to === 'RET_DONE' && o.type === 'return' && opt && (o.returnInfo || {}).tracking) opt['트래킹'] = o.returnInfo.tracking; });
  /* 재고 상태 전이 검사(4차 q5 F1): 사람이 상태만 바꿔 입고 안 된 상품을 입고완료·사용가능으로 만들지 못하게. 입고스캔 → 랙 지정으로 상품이 입고완료가 되면 주문은 스스로 재고입고가 된다
     PW.checkStockMove(재고 주문, to) → {ok, why} — 화면이 select 를 그리기 전에 물어볼 수 있다. PW.setStatus 가 같은 검사를 한다(PW.hooks.guard) */
  PW.checkStockMove = function (o, to) {
    if (typeof o === 'string') o = PW.order(o);
    if (!o || o.type !== 'stock' || (to !== 'STOCK_IN' && to !== 'STOCK_READY')) return { ok: true };
    var l = live(o), wait = l.filter(function (i) { return i.state !== 'ARRIVED'; });
    if (!l.length) return fail('재고 상품이 없습니다');
    if (wait.length) return fail('입고(입고스캔 → 랙 지정)가 끝나지 않은 상품이 ' + wait.length + '개 있어 ' + PW.statusLabel(to) + '(으)로 넘길 수 없습니다 (' + o.id + ')');
    if (to === 'STOCK_READY' && PW.stockRemain(o) <= 0) return fail('남은 수량이 없는 재고는 사용가능으로 넘길 수 없습니다 (' + o.id + ')');
    return { ok: true };
  };
  PW.hooks.guard.push(function (o, to) { var r = PW.checkStockMove(o, to); return r.ok ? '' : r.why; });

  /* 그 센터에 쓰는 일반 랙이 한 칸이라도 있는지(없는 센터는 랙 없이 입고완료) */
  function rackCenter(o) { return (PW.db.racks || []).some(function (r) { return r.centerId === o.centerId && r.use !== false && (!r.kind || r.kind === '일반' || r.kind === '재고'); }); }
  /* 랙을 지정(등록·이동·자동 배정)해도 되는 주문인지 → {ok, why}. 나간 화물(출고완료·추가비용 결제대기/완료)·끝난 주문(신청취소·반품완료·환불완료·구매최종완료)·아직 아무것도 도착하지 않은 주문은 거부.
     PW.setRack·PW.moveRack·PW.rackBySize·PW.assignRackAuto 와 화면(모바일 랙 이동·랙 자동 배정·입고 목록 [랙지정])이 랙을 넣기 전에 부른다(4차 q4 표1-3 · q7 표1-4) */
  var RACK_GONE = ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'], RACK_END = ['CANCEL', 'RET_DONE', 'REFUND_DONE', 'BUY_FINAL', 'STOCK_OUT'];
  /* 5차: 랙을 더 넣지 않는 상태(출고됨·끝남)인지 — store.setup.js 의 rackBlock 이 목록을 따로 두지 않고 이것을 읽는다 */
  PW.RACK_CLOSED = RACK_GONE.concat(RACK_END);
  PW.rackClosed = function (o) { if (typeof o === 'string') o = PW.order(o); return !!o && PW.RACK_CLOSED.indexOf(o.status) >= 0; };
  PW.canRack = function (o) {
    if (typeof o === 'string') o = PW.order(o);
    if (!o) return fail('주문 없음');
    if (RACK_GONE.indexOf(o.status) >= 0) return fail('이미 출고된 주문에는 랙을 지정할 수 없습니다 (' + o.id + ' ' + PW.STATUS(o.status) + ')');
    if (RACK_END.indexOf(o.status) >= 0) return fail(PW.STATUS(o.status) + ' 주문에는 랙을 지정할 수 없습니다 (' + o.id + ')');
    if (!(o.items || []).some(function (i) { return i.state === 'ARRIVED' || i.state === 'PART' || i.state === 'CENTER' || i.state === 'ERR'; })) return fail('아직 입고되지 않은 주문입니다 (' + o.id + ' ' + PW.STATUS(o.status) + ')');
    return { ok: true };
  };
  /* ⑤ 상품별 입고상태 직접 바꾸기 (주문 상태 다시 계산). 비용 청구 뒤(결제대기 이후)에는 못 바꿈.
     입고완료로 바꿀 때 주문·상품에 랙이 없으면 {ok:false, needRack:true, why} — opt.rack(랙번호) 또는 opt.size('소'|'중'|'대')를 함께 주면 랙을 넣고 입고완료, opt.noRack:true 면 랙 없이(랙을 쓰지 않는 센터) */
  PW.setItemState = function (orderId, idx, state, actor, opt) {
    var o = PW.order(orderId), it = o && o.items[idx]; opt = opt || {};
    if (!it) return fail('상품 없음');
    if (!PW.ITEM_STATE[state]) return fail('없는 입고상태입니다');
    var pq = state === 'PART' && opt.qty != null && opt.qty !== '' ? Math.floor(+opt.qty) : null;   // 부분입고(수량): 들어온 수량
    if (pq != null && (!(pq >= 1) || pq >= (+it.qty || 0))) return fail('부분입고 수량은 1 ~ ' + Math.max(1, (+it.qty || 0) - 1) + ' 사이로 적어 주십시오');
    if (it.state === state) {
      if (pq != null && pq !== it.partQty) { var lk0 = PW.canEdit(o, 'state'); if (!lk0.ok) return lk0; var t0 = '부분입고 수량 ' + (it.partQty || '없음') + ' → ' + pq + ' (' + (it.name || it.nameEn || '') + ')'; it.partQty = pq; U().log(o, actor || '관리자', t0); itemLog(it, actor, t0); PW.save(); }
      return { ok: true };
    }
    var lk = PW.canEdit(o, 'state'); if (!lk.ok) return lk;
    if (state === 'ARRIVED' && !opt.noRack && !it.rack && !o.rack) {   // 4차 q4 표1-5: 랙 지정 저장 = 입고완료. 랙 없이 입고완료로 바꾸지 않는다(opt.rack 랙번호 | opt.size 크기 자동 배정 | opt.noRack 랙을 쓰지 않음)
      var rr = null, tgt = it.tracking ? { orderId: o.id, tracking: it.tracking } : { orderId: o.id }, was = { state: it.state, centerAt: it.centerAt };
      if ((opt.rack && PW.setRack) || (opt.size && PW.rackBySize)) {
        // 랙 함수는 아직 아무것도 도착하지 않은 주문을 거부하므로, 이 상품을 먼저 센터도착으로 두고 랙을 넣는다(랙 저장이 센터도착 상품을 입고완료로 넘김). 랙을 못 넣으면 되돌림
        if (it.state !== 'CENTER') { it.state = 'CENTER'; it.centerAt = it.centerAt || PW.now(); }
        rr = opt.rack ? PW.setRack(tgt, opt.rack, actor || '관리자') : PW.rackBySize(o.id, opt.size, actor || '관리자');
        if (!rr || rr.ok === false) { it.state = was.state; if (was.centerAt === undefined) delete it.centerAt; else it.centerAt = was.centerAt; PW.save(); return rr || fail('랙을 지정하지 못했습니다'); }
      } else if (rackCenter(o)) return { ok: false, needRack: true, why: '랙이 지정되지 않은 상품은 입고완료로 바꿀 수 없습니다. 랙지정으로 입고완료 처리하거나 랙(크기)을 함께 골라 주십시오' };
      if (it.state === 'ARRIVED') {   // 랙 저장이 이 상품을 입고완료로 넘긴 경우
        if (!it.rack) it.rack = o.rack || '';
        var t1 = '상품 입고상태 ' + PW.ITEM_STATE[was.state] + ' → ' + PW.ITEM_STATE.ARRIVED + ' (' + (it.name || it.nameEn || '') + ')'; U().log(o, actor || '관리자', t1); itemLog(it, actor, t1);
        PW.save(); return { ok: true, ware: PW.wareState(o), status: o.status, rack: o.rack || '' };
      }
      if (rr && it.state === 'CENTER') it.state = was.state;   // 랙은 들어갔는데 입고 확정이 안 된 경우(확장이 없을 때): 아래에서 손으로 입고완료
    }
    var from = it.state; it.state = state;
    if (state === 'ARRIVED' && !it.rack && o.rack) it.rack = o.rack;
    if (state === 'ARRIVED') { it.arrivedAt = it.arrivedAt || PW.now(); if (o.type === 'stock') { it.inAt = it.inAt || it.arrivedAt; if (it.remain == null) it.remain = +it.qty || 0; } }
    if (state === 'WAIT') { it.arrivedAt = ''; it.rack = ''; }   // 6차 v1 표1-2: 입고예정으로 되돌린 상품에 랙이 남지 않게
    if (state === 'PART') { if (pq != null) it.partQty = pq; } else if (it.partQty != null) delete it.partQty;
    var text = '상품 입고상태 ' + PW.ITEM_STATE[from] + ' → ' + PW.ITEM_STATE[state] + (state === 'PART' && pq != null ? ' ' + pq + '개' : '') + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text);
    recalc(o, actor || '관리자');
    var freed = ['ARRIVED', 'PART', 'CENTER', 'ERR'].indexOf(state) < 0 ? freeRackIfEmpty(o, actor || '관리자') : '';   // 들어와 있는 상품이 하나도 안 남으면 주문 랙을 빈 랙으로(입고스캔 삭제와 같은 규칙)
    PW.save(); return { ok: true, ware: PW.wareState(o), status: o.status, rackFreed: freed };
  };
  /* 상품 메모는 한 칸(item.memo). 예전에 상품전체 화면이 따로 쓰던 item.adminMemo 는 같은 값으로 맞춰 둔다(읽을 때는 PW.itemMemo) */
  PW.itemMemo = function (it) { return it ? String(it.memo != null && it.memo !== '' ? it.memo : it.adminMemo || '') : ''; };
  PW.setItemMemo = function (orderId, idx, memo, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var before = PW.itemMemo(it), v = String(memo == null ? '' : memo).trim();
    it.memo = v; it.adminMemo = v;
    if (before !== v) { var text = '상품 메모 ' + (before || '없음') + ' → ' + (v || '없음') + ' (' + (it.name || it.nameEn || '') + ')'; itemLog(it, actor, text); U().log(o, actor || '관리자', text); }
    PW.save(); return { ok: true };
  };
  PW.setItemField = function (orderId, idx, key, value, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var names = { shopOrderNo: '오더번호', barcode: '바코드번호', rack: '랙번호', code: '자체관리코드' };
    if (!names[key]) return fail('바꿀 수 없는 칸입니다');
    if (key === 'shopOrderNo' && !String(value || '').trim()) return fail('오더번호를 적어 주십시오');   // 빈 값으로 덮어 지우지 않음
    var before = it[key] || ''; it[key] = String(value || '').trim();
    var text = names[key] + ' ' + (before || '없음') + ' → ' + (it[key] || '없음') + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };
  /* 상품 줄 더하기·복사·삭제 (삭제: 1줄뿐이면 안 됨, 입고예정만) */
  PW.addItem = function (orderId, item, actor) {
    var o = PW.order(orderId); if (!o) return fail('주문 없음');
    var ce = PW.canEdit(o, 'items', roleOf(actor)); if (!ce.ok) return ce;
    var it = U().clone(item || {}); it.state = 'WAIT'; it.qty = Math.max(1, +it.qty || 1); it.price = +it.price || 0; if (it.tracking) it.tracking = PW.cleanTracking(it.tracking);
    if (!it.name && !it.nameEn) return fail('상품명을 적어 주십시오');
    if (it.tracking) { var hit = PW.findByTracking(it.tracking); if (hit) return fail(PW.dupTrackingWhy(o, hit)); }
    LOCKED.forEach(function (k) { if (k !== 'subTrackings') delete it[k]; }); it.state = 'WAIT'; it.subTrackings = []; it.proNo = nextPro();
    o.items.push(it); U().log(o, actor || '관리자', '상품 추가: ' + (it.name || it.nameEn) + ' (수량 ' + it.qty + ', 단가 ' + it.price + ')'); itemLog(it, actor, '상품 등록');
    U().linkNodata(o, it); recalc(o, actor || '관리자'); syncStock(o, actor); PW.save(); return { ok: true, index: o.items.length - 1 };
  };
  PW.copyItem = function (orderId, idx, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var ce = PW.canEdit(o, 'items', roleOf(actor)); if (!ce.ok) return ce;
    if (stockKey(it)) return fail('재고에서 불러온 상품은 복사할 수 없습니다. 재고불러오기로 수량을 정해 주십시오');
    if (o.type === 'return') return fail('반품 주문은 센터에 있는 상품만 담습니다. 상품 줄을 늘릴 수 없습니다');   // 9차(s9)   // 9차(s6): 복사하면 재고보다 많이 출고됨
    var c = U().clone(it); c.state = 'WAIT'; c.tracking = ''; c.subTrackings = []; c.arrivedSubs = []; c.arrivedAt = ''; c.inWeight = 0; c.cod = 0; c.rack = ''; c.photos = []; c.log = []; c.memo = ''; c.adminMemo = '';
    delete c.nodataId; delete c.ndTrk; delete c.ndNew; delete c.splitFrom; delete c.returnOrderId; c.prevProNo = it.proNo; c.proNo = nextPro();
    o.items.splice(idx + 1, 0, c); U().log(o, actor || '관리자', '상품 복사: ' + (it.name || it.nameEn)); if (['TEMP', 'REQ', 'IN_PROG', 'IN_DONE'].indexOf(o.status) >= 0) recalc(o, actor || '관리자'); /* 9차(s9): 오류입고·보류 상태는 복사로 접수신청에 되돌리지 않음 */ syncStock(o, actor); PW.save(); return { ok: true };
  };
  PW.removeItem = function (orderId, idx, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; if (!it) return fail('상품 없음');
    var ce = PW.canEdit(o, 'items', roleOf(actor)); if (!ce.ok) return ce;
    if (o.items.length < 2) return fail('상품이 한 줄뿐이면 지울 수 없습니다');
    if (it.state !== 'WAIT') return fail('입고예정인 상품만 지울 수 있습니다');
    o.items.splice(idx, 1); U().log(o, actor || '관리자', '상품 삭제: ' + (it.name || it.nameEn)); recalc(o, actor || '관리자'); syncStock(o, actor); PW.save(); return { ok: true };
  };

  /* 상품 줄 고치기(관리자·고객 공용). patch 는 바꿀 칸만: {name, nameEn, qty, price, color, size, url, img, category, hs, shop, shopOrderNo, tracking, carrier, memo,
     barcode, code, customsId, customsName, listOk, cnShip, sellerMsg, option, stockOrderId, stockIdx …}. 입고·기록 칸(LOCKED)은 못 바꾼다.
     바뀐 칸마다 "이전값 → 새값"을 주문로그·상품로그에 남긴다. 돌려줌 {ok, changed:[글]} */
  var LOCKED = ['centerAt', 'partQty', 'barcodeData', 'barcodeAt', 'cancelQty', 'canceledAt', 'state', 'arrivedAt', 'inWeight', 'cod', 'rack', 'log', 'proNo', 'prevProNo', 'subTrackings', 'arrivedSubs', 'subWeight', 'subCod', 'photos', 'returnOrderId', 'srcOrderId', 'remain', 'inAt',
    'nodataId', 'ndTrk', 'ndNew', 'stockShort', 'splitFrom', 'errReason', 'errMemo', 'errPhotos', 'errResolved', 'adminMemo'];
  var LABEL = { name: '상품명', nameEn: '영문 상품명', qty: '수량', price: '단가', color: '색상', size: '사이즈', url: '상품 URL', img: '이미지', category: '통관품목', hs: 'HS코드', shop: '쇼핑몰', shopOrderNo: '오더번호',
    tracking: '트래킹번호', carrier: '택배사', memo: '상품 메모', barcode: '바코드번호', code: '자체관리코드', customsId: '통관품목 번호', customsName: '통관품목명', listOk: '목록통관', cnShip: '현지 배송비',
    sellerMsg: '판매자 요청사항', option: '옵션', stockOrderId: '재고 주문', stockIdx: '재고 줄' };
  function show(v) { return v == null || v === '' ? '없음' : typeof v === 'object' ? JSON.stringify(v) : String(v); }
  PW.updateItem = function (orderId, idx, patch, actor) {
    var o = PW.order(orderId), it = o && o.items[idx]; patch = patch || {};
    if (!it) return fail('상품 없음');
    var role = roleOf(actor), ce = PW.canEdit(o, 'items', role); if (!ce.ok) return ce;
    if (role === 'member' && stockKey(it)) { var extra = Object.keys(patch).filter(function (k) { return ['qty', 'memo', 'category', 'customsId', 'customsName', 'stockOrderId', 'stockIdx'].indexOf(k) < 0 && LOCKED.indexOf(k) < 0 && show(patch[k]) !== show(it[k]); }); if (extra.length) return fail('재고에서 불러온 상품은 수량만 고칠 수 있습니다'); }
    else if (role === 'member' && it.state !== 'WAIT') return fail('이미 도착한 상품은 고칠 수 없습니다');
    var nm = patch.name !== undefined ? patch.name : it.name, en = patch.nameEn !== undefined ? patch.nameEn : it.nameEn;
    if (!String(nm || '').trim() && !String(en || '').trim()) return fail('상품명을 적어 주십시오');
    var trkChanged = false;
    if (patch.tracking !== undefined) {
      var trk = PW.cleanTracking(patch.tracking); patch = U().clone(patch); patch.tracking = trk;
      if (PW.norm(trk) !== PW.norm(it.tracking)) {
        if (it.state === 'ARRIVED' || it.state === 'PART' || it.state === 'CENTER') return fail(it.state === 'CENTER' ? '이미 센터에 도착한 상품은 송장번호를 바꿀 수 없습니다' : '이미 입고된 상품은 송장번호를 바꿀 수 없습니다');
        if (trk) { var hit = PW.findByTracking(trk); if (hit && hit.item !== it) return fail(PW.dupTrackingWhy(o, hit)); }
        trkChanged = true;
      }
    }
    var changed = [];
    Object.keys(patch).forEach(function (k) {
      if (LOCKED.indexOf(k) >= 0 || patch[k] === undefined) return;
      var v = patch[k];
      if (k === 'qty') v = Math.max(1, Math.floor(+v || 1)); else if (k === 'price' || k === 'cnShip') v = +v || 0; else if (typeof v === 'string') v = v.trim();
      if (show(it[k]) === show(v)) return;
      changed.push((LABEL[k] || k) + ' ' + show(it[k]) + ' → ' + show(v)); it[k] = v;
    });
    if (!changed.length) return { ok: true, changed: [] };
    if (patch.memo !== undefined) it.adminMemo = it.memo;
    if (trkChanged) delete it.ndTrk;
    var text = '상품 수정 (' + (it.name || it.nameEn || '') + '): ' + changed.join(', ');
    U().log(o, actor || '관리자', text); itemLog(it, actor, text);
    if (trkChanged && it.tracking) U().linkNodata(o, it);
    recalc(o, actor || '관리자'); syncStock(o, actor); PW.save(); return { ok: true, changed: changed };
  };
  /* 부가서비스 고치기. addons: [{code, qty}] 또는 ['INSPECT', …]. 없는 코드·같이 못 켜는 코드(설정의 not)는 거부. 바뀐 항목마다 "이전값 → 새값" 기록. 돌려줌 {ok, changed} */
  PW.setAddons = function (orderId, addons, actor) {
    var o = PW.order(orderId); if (!o) return fail('주문 없음');
    var ce = PW.canEdit(o, 'addons', roleOf(actor)); if (!ce.ok) return ce;
    var out = [], seen = {}, bad = '';
    (addons || []).forEach(function (a) {
      var code = typeof a === 'string' ? a : a && a.code, m = PW.addon(code);
      if (!m) { bad = bad || '없는 부가서비스입니다: ' + code; return; }
      if (seen[code]) return; seen[code] = 1;
      var x = typeof a === 'object' ? U().clone(a) : { code: code };
      if (m.perQty) x.qty = Math.max(1, Math.floor(+x.qty || 1));
      else {   // 5차: 수량 칸이 없는 항목이라도 고객이 신청한 수량(예: 기본검수×4)이 주문에 있으면 그대로 둔다(넘긴 값에 qty 가 없거나 같은 값일 때). 새로 넣는 수량은 받지 않음
        var was = (o.addons || []).filter(function (b) { return (b.code || b) === code; })[0], wq = was && +was.qty > 0 ? +was.qty : 0;
        if (wq && (x.qty == null || x.qty === '' || +x.qty === wq)) x.qty = wq; else delete x.qty;
      }
      out.push(x);
    });
    out.forEach(function (x) { var m = PW.addon(x.code); (m.not || []).forEach(function (n) { if (seen[n]) bad = bad || m.name + ' 와(과) ' + ((PW.addon(n) || {}).name || n) + ' 은(는) 함께 신청할 수 없습니다'; }); });
    if (bad) return fail(bad);
    function val(list, code) { var x = (list || []).filter(function (a) { return (a.code || a) === code; })[0]; return !x ? '없음' : x.qty ? x.qty + '개' : '신청'; }
    var codes = [], changed = [];
    (o.addons || []).concat(out).forEach(function (a) { var c = a.code || a; if (codes.indexOf(c) < 0) codes.push(c); });
    codes.forEach(function (c) { var b = val(o.addons, c), n = val(out, c); if (b !== n) changed.push(((PW.addon(c) || {}).name || c) + ' ' + b + ' → ' + n); });
    if (!changed.length) return { ok: true, changed: [] };
    o.addons = out; U().log(o, actor || '관리자', '부가서비스 변경: ' + changed.join(', ')); PW.save(); return { ok: true, changed: changed };
  };
  /* 고객에게 보여도 되는 진행 기록만(관리자 메모·랙·화물 운송장·나눔/묶음 같은 내부 기록은 뺌). 고객 배송 조회·주문 상세가 o.log 대신 이것을 쓴다 */
  function PUB_PACK() { var a = PW.statusLabel ? PW.statusLabel('PACK') : '입고완료', b = PW.STATUS_SUB && PW.STATUS_SUB.PACK; return a + (b ? '(' + b + ')' : ''); }
  PW.publicLog = function (o) {
    var names = Object.keys(S).map(function (k) { return S[k].name; });
    return ((o && o.log) || []).filter(function (l) {
      var t = String(l.text || '');
      if (l.internal) return false;
      if (/^(신청서 작성|신청서 수정|입고스캔 [^삭]|결제 |반품 신청|재고 신청|재고 배송 신청|합배송 신청|상품 추가|상품 삭제|상품 수정|송장번호 )/.test(t)) return true;
      return names.some(function (n) { return t.indexOf(n + ' → ') === 0; });   // 상태가 바뀐 기록
    }).map(function (l) {   // 입고스캔 줄의 창고 내부 글(랙번호·랙 지정 전·착불비)은 빼고 보여 줌(4차 q4 표1-16). 원본 기록은 그대로
      var t = String(l.text || '');
      if (t.indexOf('입고스캔 ') !== 0) {   // 6차 v3 표1-5: 상태가 바뀐 줄의 안쪽 이름(포장준비중)은 고객 화면 이름(입고완료(포장중))으로. 원본 기록은 그대로
        var pk = S.PACK && S.PACK.name; if (!pk || t.indexOf(pk) < 0) return l;
        var c = {}; Object.keys(l).forEach(function (k) { c[k] = l[k]; }); c.text = t.split(pk).join(PUB_PACK()); return c;
      }
      return { at: l.at, actor: l.actor, text: t.replace(/ · 랙 [^·]+/g, '').replace(/ \(랙 지정 전\)/g, '').replace(/ · 착불 ¥[\d.]+/g, '') };
    });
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
      var hit = PW.findByTracking(t); if (hit && hit.item !== it) { bad = bad || PW.dupTrackingWhy(o, hit) + ': ' + t; return; }
      out.push(t);
    });
    if (bad) return fail(bad);
    var same = (it.subTrackings || []).map(PW.norm).join(',') === out.map(PW.norm).join(',');
    if ((it.state === 'ARRIVED' || it.state === 'CENTER') && !same) return fail('이미 입고된 상품에는 Sub Tracking 을 더하거나 바꿀 수 없습니다');
    var before = (it.subTrackings || []).join(', '); it.subTrackings = out;
    var text = 'Sub Tracking ' + (before || '없음') + ' → ' + (out.join(', ') || '없음') + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };
  /* 그 상품 줄에 와야 하는 송장 전부(대표 + 서브) */
  PW.itemTrackings = function (it) { return [it.tracking].concat(it.subTrackings || []).filter(Boolean); };
  function afterArrive(o, it, actor) {
    if (o.type !== 'stock' || it.state !== 'ARRIVED') return;
    it.inAt = it.inAt || it.arrivedAt || PW.now(); if (it.remain == null) it.remain = +it.qty || 0;
    recalc(o, actor); PW.save();
  }
  var baseScan = PW.scanInbound;
  function scanFail(code, why) { return { kind: 'error', code: code, ok: false, why: why }; }
  /* 수량을 나눠(나눔) 같은 송장번호를 가진 줄이 다른 주문에도 있으면 그 줄도 같은 입고 상태로 맞춘다(무게·착불비는 처음 줄에만) */
  function twinsOf(it) {
    var n = PW.norm(it.tracking), out = []; if (!n) return out;
    PW.db.orders.forEach(function (o) { o.items.forEach(function (x) { if (x !== it && PW.norm(x.tracking) === n) out.push({ o: o, it: x }); }); });
    return out;
  }
  function syncTwins(it, actor) {
    twinsOf(it).forEach(function (t) {
      if (t.o.status === 'CANCEL' || t.it.state === it.state || t.it.state === 'ARRIVED' || ['WAIT', 'CENTER', 'PART'].indexOf(t.it.state) < 0) return;
      if (RECALC.indexOf(t.o.status) < 0 && t.o.status !== 'TEMP') return;
      t.it.state = it.state; t.it.arrivedAt = it.arrivedAt || ''; t.it.arrivedSubs = (it.arrivedSubs || []).slice(); t.it.rack = t.it.rack || it.rack || ''; if (!t.o.rack && t.it.rack) t.o.rack = t.it.rack;
      var text = '입고스캔 ' + it.tracking + ' (나눔으로 같은 송장을 가진 상품 함께 ' + PW.ITEM_STATE[it.state] + ')';
      U().log(t.o, actor, text); itemLog(t.it, actor, text);
      if (t.o.type === 'stock' && it.state === 'ARRIVED') { t.it.inAt = t.it.inAt || t.it.arrivedAt; if (t.it.remain == null) t.it.remain = +t.it.qty || 0; }
      recalc(t.o, actor);
    });
  }
  /* 입고스캔(작업자·관리자 공용). 돌려주는 kind: 'order' | 'dup' | 'nodata' | 'error'(처리하지 않음 — {ok:false, code:'rack'|'center', why})
     · 랙을 함께 주면: 없는 랙·쓰지 않는 랙·다른 센터 랙·이미 다른 화물이 들어 있는 랙은 거부하고, 처음 넣는 랙은 PW.setRack 으로 넣어 랙 기록(등록)을 남긴다
     · q.centerId 가 주문 센터와 다르면 거부(q.force 면 그대로 진행) */
  /* 아름 실측 입고 흐름: 스캔 = 상품 센터도착(주문 상태 그대로) → 랙 지정 저장 = 상품 입고완료, 모든 상품이 입고완료면 주문 입고완료.
     · q.rack(랙 직접 지정) 또는 q.size('소'|'중'|'대' — 빈 랙 자동 배정)를 함께 주면 스캔 한 번에 랙 지정까지 하므로 입고완료까지 간다
     · q.confirm:true 는 랙 없이 입고완료까지(랙을 쓰지 않는 센터·시험용)
     · 결과: center:true = 센터도착만 됨(랙 지정 필요), done:true = 주문이 입고완료 */
  PW.scanInbound = function (q) {
    q = q || {};
    var hit = PW.findByTracking(q.tracking), live = hit && hit.order.status !== 'CANCEL' ? hit : null, actor = q.worker || '작업자', n = PW.norm(q.tracking), viaSet = false;
    var dupe = PW.db.packages.some(function (p) { return PW.norm(p.tracking) === n; });
    if (!dupe && n) {
      if (live && q.centerId && live.order.centerId !== q.centerId && !q.force) return scanFail('center', ((PW.center(live.order.centerId) || {}).name || live.order.centerId) + ' 주문(' + live.order.id + ')의 화물입니다. 입고 센터를 확인해 주십시오');
      if (q.rack && PW.rackUse && PW.setRack) {
        var rack = (PW.db.racks || []).filter(function (r) { return r.code === q.rack; })[0];
        if (!rack) return scanFail('rack', '없는 랙입니다 (' + q.rack + ')');
        if (rack.use === false) return scanFail('rack', '사용을 중지한 랙입니다 (' + q.rack + ')');
        var cid = live ? live.order.centerId : (q.centerId || PW.db.settings.centers[0].id);
        if (rack.centerId && rack.centerId !== cid) return scanFail('rack', '다른 센터의 랙입니다 (' + q.rack + ')');
        var selfId = live ? live.order.id : '';
        if (PW.rackUse(q.rack).rows.some(function (r) { return (r.orderId || r.nodataId || r.stockId || '?') !== selfId; })) return scanFail('rack', '이미 다른 화물이 들어 있는 랙입니다 (' + q.rack + ')');
        viaSet = !live || !live.order.rack;
      }
    }
    var q2 = q; if (viaSet) { q2 = {}; Object.keys(q).forEach(function (k) { q2[k] = q[k]; }); q2.rack = ''; }
    var r;
    if (live && (live.item.subTrackings || []).length) r = scanSub(q2, live);
    else {
      r = baseScan(q2);
      if (r.kind === 'order' && !viaSet && q.rack && r.order.rack && r.order.rack !== q.rack && PW.rackLogAdd) PW.rackLogAdd({ rack: q.rack, kind: '등록', orderId: r.order.id, tracking: r.item.tracking || '', actor: actor });
      if (r.kind === 'order') { itemLog(r.item, actor, '입고스캔 ' + r.item.tracking + (q.cod ? ' · 착불 ¥' + q.cod : '') + (r.item.state === 'CENTER' ? ' · 센터도착' : '')); afterArrive(r.order, r.item, actor); }
    }
    if (viaSet && (r.kind === 'order' || r.kind === 'nodata')) {
      var sr = PW.setRack(r.kind === 'order' ? { orderId: r.order.id, tracking: q.tracking } : { nodataId: r.nodata.id }, q.rack, actor);   // 랙을 넣는 순간 그 송장의 상품이 입고완료(PW.confirmInbound)
      if (sr && sr.ok !== false) {
        PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === n) p.rack = q.rack; });
        if (r.kind === 'order' && !r.item.rack) r.item.rack = q.rack;
      } else r.rackWhy = (sr && sr.why) || '랙을 지정하지 못했습니다';
      PW.save();
    }
    if (!q.rack && q.size && PW.rackBySize && (r.kind === 'nodata' || (r.kind === 'order' && r.item.state === 'CENTER'))) {   // 크기만 고름 → 빈 랙 자동 배정(+ 입고완료)
      var bs = PW.rackBySize(q.tracking, q.size, actor);
      if (bs && bs.ok !== false) r.rack = bs.rack; else r.rackWhy = (bs && bs.why) || '랙을 지정하지 못했습니다';
    }
    if (r.kind === 'order') {
      syncTwins(r.item, actor); PW.save();
      r.center = r.item.state === 'CENTER'; r.done = r.order.status === 'IN_DONE' || r.order.status === 'STOCK_IN'; r.arrived = PW.arrived(r.order);
    }
    return r;
  };
  /* 입고 확정(아름: 랙지정 저장) — 센터도착 상품을 입고완료로. 모든 상품이 입고완료면 주문이 입고완료(재고는 재고입고)가 되고 입고완료 알림이 이때 나간다.
     opt: {tracking 그 송장의 상품만(없으면 주문의 센터도착 상품 전부), idx 상품 줄 번호, rack 넣은 랙} → {ok, count, done, status}
     PW.setRack·PW.rackBySize·PW.assignRackAuto 가 랙을 넣을 때 스스로 부르므로 화면은 랙 함수만 부르면 된다 */
  PW.confirmInbound = function (orderId, opt, actor) {
    var o = PW.order(orderId); opt = opt || {}; actor = actor || '작업자';
    if (!o) return fail('주문 없음');
    var tn = PW.norm(opt.tracking || '');
    var list = o.items.filter(function (it, k) {
      if (it.state !== 'CENTER') return false;
      if (opt.idx != null && opt.idx !== '' && +opt.idx !== k) return false;
      return !tn || PW.itemTrackings(it).concat(it.ndTracking || []).some(function (t) { return PW.norm(t) === tn; });
    });
    if (!list.length) return { ok: true, count: 0, done: o.status === 'IN_DONE' || o.status === 'STOCK_IN', status: o.status };
    list.forEach(function (it) {
      it.state = 'ARRIVED'; it.arrivedAt = PW.now(); it.centerAt = it.centerAt || it.arrivedAt; if (opt.rack && !it.rack) it.rack = opt.rack;
      if (o.type === 'stock') { it.inAt = it.inAt || it.arrivedAt; if (it.remain == null) it.remain = +it.qty || 0; }
      itemLog(it, actor, '입고완료' + (opt.rack ? ' · 랙 ' + opt.rack : '') + ' (' + (it.tracking || '') + ')');
    });
    U().log(o, actor, '입고완료 ' + list.map(function (it) { return it.tracking || it.name || ''; }).join(', ') + (opt.rack ? ' · 랙 ' + opt.rack : ''));
    if (o.status === 'TEMP') { var allT = o.items.every(function (i) { return DONE_ITEM.indexOf(i.state) >= 0; }); PW.setStatus(o.id, allT ? 'IN_DONE' : 'IN_PROG', actor, { system: true, noSave: true, notify: allT }); }
    else recalc(o, actor);
    list.forEach(function (it) { syncTwins(it, actor); });
    PW.save();
    return { ok: true, count: list.length, done: o.status === 'IN_DONE' || o.status === 'STOCK_IN', status: o.status };
  };
  /* 랙 지정을 기다리는(센터도착) 상품이 있는지 */
  PW.needRack = function (o) { return !!o && (o.items || []).some(function (i) { return i.state === 'CENTER'; }); };
  /* 서브 송장이 있는 줄: 대표·서브 송장이 전부 도착해야 입고완료 */
  function scanSub(q, hit) {
    var db = PW.db, o = hit.order, it = hit.item, actor = q.worker || '작업자', n = PW.norm(q.tracking);
    var dupe = db.packages.filter(function (p) { return PW.norm(p.tracking) === n; })[0];
    if (dupe) return { kind: 'dup', package: dupe, order: dupe.orderId ? PW.order(dupe.orderId) : null };
    var rec = { id: U().uid('k'), at: PW.now(), tracking: PW.cleanTracking(q.tracking), centerId: q.centerId || db.settings.centers[0].id, carrier: q.carrier || '',
      weight: +q.weight || 0, cod: +q.cod || 0, rack: q.rack || '', box: (q.box || '').toUpperCase(), memo: q.memo || '', photos: q.photos || [], worker: actor, orderId: o.id, memberId: o.memberId };
    db.packages.push(rec);
    it.arrivedSubs = it.arrivedSubs || []; it.arrivedSubs.push(rec.tracking);
    it.subWeight = (+it.subWeight || 0) + rec.weight; it.subCod = (+it.subCod || 0) + rec.cod;
    var need = PW.itemTrackings(it), got = need.filter(function (t) { return it.arrivedSubs.some(function (a) { return PW.norm(a) === PW.norm(t); }); }).length, all = got >= need.length;
    itemLog(it, actor, '입고스캔 ' + rec.tracking + ' (' + got + '/' + need.length + ')' + (rec.cod ? ' · 착불 ¥' + rec.cod : ''));
    if (all) {
      var keep = it.tracking; U().receive(o, it, rec, actor, !!(rec.rack || q.confirm)); it.tracking = keep; it.inWeight = Math.round(it.subWeight * 100) / 100; it.cod = it.subCod;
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
  /* 출고완료 주문도 반품을 신청할 수 있다(원 주문은 출고완료 그대로 두고 반품 주문만 새로 생김). 이미 반품 신청한 상품은 뺌 */
  PW.canReturn = function (o) {
    if (!o || o.type === 'return') return false;
    if (o.status === 'OUT_DONE') return (o.items || []).some(function (i) { return !i.returnOrderId; });
    return RETURNABLE.indexOf(o.status) >= 0;
  };
  /* 원 주문의 상품 줄 일부(또는 전부)로 새 반품 주문을 만든다. info: {reason, way, receiver{name, phone, zip, addr}, memo, tracking}
     일부만 반품하면 그 줄이 원 주문에서 빠지고, 전부 반품하면 원 주문은 신청취소(반품 전환)로 간다. 돌려줌 {ok, id} */
  PW.requestReturn = function (orderId, itemIdxs, info, actor) {
    var o = PW.order(orderId); info = info || {}; actor = actor || '회원';
    if (!o) return fail('주문 없음');
    if (!PW.canReturn(o)) return fail(PW.STATUS(o.status) + ' 주문은 반품을 신청할 수 없습니다');
    var shipped = o.status === 'OUT_DONE';
    var idxs = (itemIdxs || []).map(Number).filter(function (i, k, a) { return o.items[i] && a.indexOf(i) === k; });
    if (!idxs.length) return fail('반품할 상품을 골라 주십시오');
    if (shipped) { idxs = idxs.filter(function (i) { return !o.items[i].returnOrderId; }); if (!idxs.length) return fail('이미 반품을 신청한 상품입니다'); }
    if (!String(info.reason || '').trim()) return fail('반품 사유를 적어 주십시오');
    var rcv = info.receiver || {};   // 아름·고객 화면과 같게: 반품처 이름·연락처·주소는 꼭 받는다
    if (!String(rcv.name || '').trim() || !String(rcv.phone || '').trim() || !String(rcv.addr || '').trim()) return fail('반품처 이름·연락처·주소를 적어 주십시오');
    if (info.way && PW.RETURN_WAYS.indexOf(info.way) < 0) return fail('없는 반품 방법입니다');
    if (PW.openCharges(o).length) return fail('결제 안 된 비용 ' + PW.won(PW.due(o)) + ' 이 있어 반품을 신청할 수 없습니다. 결제하거나 청구를 취소한 뒤 신청해 주십시오');
    var all = !shipped && idxs.length >= o.items.length;
    var moved = o.items.filter(function (_, i) { return idxs.indexOf(i) >= 0; });
    var id = PW.createOrder({ type: 'return', memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: U().clone(o.receiver),
      items: U().clone(moved).map(function (it) { it.srcOrderId = o.id; delete it.returnOrderId; delete it.stockShort; return it; }), addons: [], centerMemo: info.memo || '', noStockSync: true, actor: actor }, true);
    var n = PW.order(id); n.status = 'RET_REQ'; n.prevOrderIds = [o.id]; n.rack = o.rack;
    n.returnInfo = { reason: info.reason || '', way: info.way || PW.RETURN_WAYS[3], receiver: U().clone(info.receiver || {}), memo: info.memo || '', labelFile: info.labelFile || '', srcTracking: info.tracking || '', carrier: '', tracking: '', sentAt: '' };
    n.log = []; U().log(n, actor, '반품 신청 (' + o.id + ' 에서 상품 ' + moved.length + '줄)' + (info.reason ? ' · ' + info.reason : ''));
    if (shipped) { // 출고한 주문: 원 주문·화물은 그대로 두고 어느 상품을 반품 신청했는지만 남김
      n.returnInfo.afterShip = true; moved.forEach(function (it) { it.returnOrderId = id; });
      o.returnOrderIds = (o.returnOrderIds || []).concat([id]);
      U().log(o, actor, '출고 뒤 반품 신청: 상품 ' + moved.length + '줄 → ' + id);
      PW.save(); return { ok: true, id: id };
    }
    moved.forEach(function (it) { // 대표 송장 + 서브 송장으로 들어온 화물 전부를 반품 주문으로
      var trks = PW.itemTrackings(it).map(PW.norm);
      PW.db.packages.forEach(function (p) { if (p.orderId === o.id && trks.indexOf(PW.norm(p.tracking)) >= 0) p.orderId = id; });
    });
    if (o.stockTaken) { // 반품으로 나간 재고 줄은 재고로 되돌리지 않고 이 주문의 차감 기록에서만 뺌
      var keepTaken = {}; if (!all) o.items.forEach(function (it, i) { var k = stockKey(it); if (k && idxs.indexOf(i) < 0) keepTaken[k] = (keepTaken[k] || 0) + Math.floor(+it.qty || 0); });
      Object.keys(keepTaken).forEach(function (k) { keepTaken[k] = Math.min(keepTaken[k], o.stockTaken[k] || 0); if (!keepTaken[k]) delete keepTaken[k]; });
      o.stockTaken = keepTaken;
    }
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
  /* 5차: 재고 반품신청을 수량 일부만(아름 fnStockReturn_M: 반품 수량 n 개만 반품으로 이동). PW.returnFromStock(stockOrderId, idx, qty, info, actor) → {ok, id, qty, remain}
     · 재고 줄의 남은 수량(remain)을 qty 만큼 줄이고 그 수량의 반품 주문(RET_REQ)을 새로 만든다. 재고 줄·화물·랙은 재고 주문에 그대로 남는다
     · qty 가 맡긴 수량 전부(쓴 적 없는 줄)이면 PW.requestReturn(줄 통째 이동)과 같은 길 → 결과에 moved:true
     · 사유·반품처 검사, 반품 가능한 재고 상태(입고·오류)는 PW.requestReturn 과 같다. 재고 사용 기록(stockUses)에 kind '반품' 한 줄 */
  PW.returnFromStock = function (stockOrderId, idx, qty, info, actor) {
    var o = PW.order(stockOrderId), it = o && o.items[+idx]; info = info || {}; actor = actor || '회원';
    if (!o || o.type !== 'stock' || !it) return fail('재고 상품 없음');
    if (!PW.canReturn(o)) return fail(PW.STATUS(o.status) + ' 재고는 반품을 신청할 수 없습니다');
    var have = it.remain != null ? Math.max(0, Math.floor(+it.remain || 0)) : Math.max(0, Math.floor(+it.qty || 0)), n = Math.floor(+qty || 0);
    if (!(n >= 1)) return fail('반품수량을 입력하십시오');
    if (n > have) return fail('반품할 수량이 현재 재고수량 보다 큽니다 (남은 ' + have + '개)');
    if (!String(info.reason || '').trim()) return fail('반품 사유를 적어 주십시오');
    var rcv = info.receiver || {};
    if (!String(rcv.name || '').trim() || !String(rcv.phone || '').trim() || !String(rcv.addr || '').trim()) return fail('반품처 이름·연락처·주소를 적어 주십시오');
    if (info.way && PW.RETURN_WAYS.indexOf(info.way) < 0) return fail('없는 반품 방법입니다');
    if (PW.openCharges(o).length) return fail('결제 안 된 비용 ' + PW.won(PW.due(o)) + ' 이 있어 반품을 신청할 수 없습니다. 결제하거나 청구를 취소한 뒤 신청해 주십시오');   // 6차 v4: 전량 반품(PW.requestReturn)과 같은 검사
    if (n === have && have === Math.floor(+it.qty || 0)) {   // 줄 전부: 예전 길 그대로(줄이 반품 주문으로 옮겨 감)
      var whole = PW.requestReturn(o.id, [+idx], info, actor); if (whole && whole.ok) { whole.qty = n; whole.remain = 0; whole.moved = true; } return whole;
    }
    var c = U().clone(it); c.qty = n; c.srcOrderId = o.id; c.srcStockIdx = +idx; c.log = [];
    ['remain', 'returnOrderId', 'stockShort', 'proState', 'stockOrderId', 'stockIdx', 'returnQty'].forEach(function (k) { delete c[k]; });
    var id = PW.createOrder({ type: 'return', memberId: o.memberId, centerId: o.centerId, methodId: o.methodId, receiver: U().clone(o.receiver), items: [c], addons: [], centerMemo: info.memo || '', noStockSync: true, actor: actor }, true);
    var r = PW.order(id); if (!r) return fail('반품 주문을 만들지 못했습니다');
    r.status = 'RET_REQ'; r.prevOrderIds = [o.id]; r.rack = it.rack || o.rack || '';
    r.returnInfo = { reason: info.reason || '', way: info.way || PW.RETURN_WAYS[3], receiver: U().clone(rcv), memo: info.memo || '', labelFile: info.labelFile || '', srcTracking: info.tracking || '', carrier: '', tracking: '', sentAt: '', fromStock: true, stockOrderId: o.id, stockIdx: +idx, qty: n };
    r.log = []; U().log(r, actor, '반품 신청 (재고 ' + (o.stockNo || o.id) + ' 에서 ' + (it.name || it.nameEn || '') + ' ' + n + '개)' + (info.reason ? ' · ' + info.reason : ''));
    it.remain = have - n; it.returnQty = (+it.returnQty || 0) + n;
    var text = '재고 반품 신청: ' + (it.name || it.nameEn || '') + ' ' + n + '개 → ' + id + ' (남은 수량 ' + have + ' → ' + it.remain + ')';
    U().log(o, actor, text); itemLog(it, actor, text);
    PW.db.stockUses = PW.db.stockUses || [];
    PW.db.stockUses.push({ id: U().uid('su'), at: PW.now(), stockOrderId: o.id, orderId: id, memberId: o.memberId, lines: [{ idx: +idx, name: it.name || it.nameEn || '', barcode: it.barcode || '', qty: n, remain: it.remain }], actor: actor, kind: '반품' });
    /* 6차 v4: 반품을 받는 재고 상태는 입고완료(STOCK_IN)·오류입고(STOCK_ERR)뿐이라 예전 조건(STOCK_READY)은 걸리지 않았다. 남은 수량이 0 이면 재고소진으로(전이표에 없는 길이라 force) */
    if (PW.stockRemain(o) <= 0 && o.status !== 'STOCK_OUT') PW.setStatus(o.id, 'STOCK_OUT', actor, { system: true, force: true, noSave: true, notify: false, memo: '재고 반품으로 남은 수량 0' });
    PW.save(); return { ok: true, id: id, qty: n, remain: it.remain, status: o.status };
  };
  /* 반품 정보(방법·반품처) 고치기 */
  PW.setReturnInfo = function (orderId, patch, actor) {
    var o = PW.order(orderId); if (!o || o.type !== 'return') return fail('반품 주문이 아닙니다');
    var ce = PW.canEdit(o, 'returnInfo', roleOf(actor)); if (!ce.ok) return ce;
    if (roleOf(actor) === 'member') { var keys = ['reason', 'way', 'receiver', 'memo', 'labelFile'], extra = Object.keys(patch || {}).filter(function (k) { return keys.indexOf(k) < 0; })[0]; if (extra) return fail('고객 화면에서 고칠 수 없는 칸입니다 (' + extra + ')'); }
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
    var done = PW.setStatus(o.id, 'RET_DONE', actor || '관리자');
    /* 6차 v1 표1-5: 재고에서 일부만 떼어 낸 반품 주문은 재고 랙번호를 빌려 달고 있다(랙은 재고 주문 것) → 화물이 나간 뒤에는 번호를 비운다. 재고 주문·랙 사용은 건드리지 않음 */
    if (done && done.ok && (o.returnInfo || {}).fromStock && o.rack) { var rk = o.rack; o.rack = ''; o.items.forEach(function (i) { if (i.rack === rk) i.rack = ''; }); PW.save(); }
    return done;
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
    if (o.type === 'return') return fail('반품 주문에서는 오류무시·반품신청을 할 수 없습니다');   // 4차 q8 표1-1(치명): 반품 주문이 오류무시 상태로 넘어가던 것
    var errIdx = []; o.items.forEach(function (i, k) { if (i.state === 'ERR') errIdx.push(k); });
    if (o.status !== 'ERR_IN' && o.status !== 'STOCK_ERR' && !errIdx.length) return fail('오류입고 상품이 없습니다');
    if (o.status === 'ERR_IGN') return fail('이미 오류무시로 처리한 주문입니다');
    // info.idxs: 고른 상품(없으면 오류입고 상품 전부). 오류입고 상태의 상품만 고를 수 있다(아름)
    var pick = info.idxs && info.idxs.length ? info.idxs.map(Number).filter(function (k) { return errIdx.indexOf(k) >= 0; }) : errIdx.slice();
    if (info.idxs && info.idxs.length && !pick.length) return fail('오류입고 상태의 상품만 선택할 수 있습니다');
    if (choice === 'ignore') {
      if (!pick.length) return fail('오류무시할 상품을 선택하십시오');
      pick.forEach(function (k) { var i = o.items[k]; i.state = 'ARRIVED'; i.arrivedAt = i.arrivedAt || PW.now(); i.errResolved = '그대로 진행'; });
      if (o.type === 'stock') { U().log(o, '회원', '오류 무시하고 진행' + (info.memo ? ' · ' + info.memo : '')); recalc(o, '회원'); PW.save(); return { ok: true }; }
      // 아름: 고객이 무시를 고르면 주문이 「오류무시」 상태로 가서 관리자 상태판에 뜬다(고객 화면의 수정 단추는 모두 잠기고 관리자가 이어서 처리)
      return PW.setStatus(o.id, 'ERR_IGN', '회원', { system: true, notify: false, memo: '고객이 오류 무시하고 진행을 고름' + (info.memo ? ' · ' + info.memo : '') });
    }
    if (choice === 'return') {
      if (!pick.length) pick = o.items.map(function (_, k) { return k; });
      return PW.requestReturn(orderId, pick, info, '회원');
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
    // 구매대행 품절 안내(알림 틀 BUY_SOLDOUT) — 알림 확장이 있을 때만
    if (PW.sendNotice) { try { PW.sendNotice(o.memberId, 'BUY_SOLDOUT', { '상품명': o.items.map(function (i) { return i.name || i.nameEn || ''; }).filter(Boolean).join(', '), '금액': PW.won(sum), amount: sum }, { orderId: o.id, by: actor }); } catch (e) { console.error(e); } }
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
    o.stockNo = nextStockNo(o);
    PW.save(); return { ok: true, id: id, stockNo: o.stockNo };
  };
  /* 재고번호(아름 꼴 S + 연도 2자리 + 일련 5자리, 예 S2600001 — 4차 q5 D6). 주문번호(o.id)는 그대로 두고 화면에 보이는 번호로 o.stockNo 를 따로 둔다. PW.stockNo(재고 주문) */
  function nextStockNo(o) { var q = PW.db.seq; q.stock = (q.stock || 0) + 1; return 'S' + String(o.created || PW.now()).slice(2, 4) + String(q.stock).padStart(5, '0'); }
  PW.stockNo = function (o) { if (typeof o === 'string') o = PW.order(o); return o && o.type === 'stock' ? o.stockNo || o.id : ''; };
  /* 재고 상품상태(아름 재고 목록의 둘째 select: 검수전·검수완료·재고소진 — 재고상태와 따로 바꿈, 4차 q5 D3).
     PW.stockProState(재고 주문, 상품) → 'WAIT'|'DONE'|'OUT' (손으로 정한 값 it.proState 가 없으면: 남은 수량 0 = 재고소진, 사용가능·재고소진 재고 = 검수완료, 그 밖 = 검수전)
     PW.setStockProState(orderId, idx, state, actor) → {ok, why} (기록 남김). 글자는 PW.STOCK_PRO_STATE */
  PW.STOCK_PRO_STATE = { WAIT: '검수전', DONE: '검수완료', OUT: '재고소진' };
  PW.stockProState = function (o, it) {
    if (!o || !it) return 'WAIT';
    if (it.proState && PW.STOCK_PRO_STATE[it.proState]) return it.proState;
    if (it.state === 'ARRIVED' && (+it.remain || 0) <= 0) return 'OUT';
    return o.status === 'STOCK_READY' || o.status === 'STOCK_OUT' ? 'DONE' : 'WAIT';
  };
  PW.setStockProState = function (orderId, idx, state, actor) {
    var o = PW.order(orderId), it = o && o.items[+idx];
    if (!o || o.type !== 'stock' || !it) return fail('재고 상품 없음');
    if (!PW.STOCK_PRO_STATE[state]) return fail('없는 상품상태입니다');
    if (state !== 'WAIT' && it.state !== 'ARRIVED') return fail('입고완료된 재고 상품만 ' + PW.STOCK_PRO_STATE[state] + '(으)로 바꿀 수 있습니다');
    var before = PW.stockProState(o, it); if (before === state) return { ok: true, same: true };
    it.proState = state; var text = '상품상태 ' + PW.STOCK_PRO_STATE[before] + ' → ' + PW.STOCK_PRO_STATE[state] + ' (' + (it.name || it.nameEn || '') + ')';
    U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };
  PW.stockRemain = function (o) { return o.items.reduce(function (s, i) { return s + (+i.remain || 0); }, 0); };
  PW.stockOrders = function (memberId) { return PW.db.orders.filter(function (o) { return o.type === 'stock' && (!memberId || o.memberId === memberId); }); };
  PW.stockUses = function (stockOrderId) { return (PW.db.stockUses || []).filter(function (u) { return !stockOrderId || u.stockOrderId === stockOrderId; }); };
  /* 재고에서 배송 신청: lines [{idx, qty}], opt {receiver, methodId, dest, addons, centerMemo, autoPay} → 새 배송 주문(입고완료에서 시작) {ok, id} */
  PW.shipFromStock = function (stockOrderId, lines, opt, actor) {
    var s = PW.order(stockOrderId); opt = opt || {}; actor = actor || '회원';
    if (!s || s.type !== 'stock') return fail('재고 주문이 아닙니다');
    if (s.status !== 'STOCK_READY') return fail('재고등록(사용가능) 상태의 재고만 배송 신청할 수 있습니다');
    if (roleOf(actor) === 'member' && !opt.memberId) return fail('회원 정보가 없어 재고 배송을 신청할 수 없습니다');   // 4차(GPT 재발): 고객 호출은 opt.memberId(로그인 회원)가 꼭 있어야 한다. 관리자(actor 가 '회원'이 아님)는 없어도 됨
    if (opt.memberId && opt.memberId !== s.memberId) return fail('내 재고만 배송 신청할 수 있습니다');
    var sumBy = {}, seq = [];
    (lines || []).forEach(function (l) { var i = +l.idx, q = Math.floor(+l.qty || 0); if (!(q > 0)) return; if (sumBy[i] == null) { sumBy[i] = 0; seq.push(i); } sumBy[i] += q; });   // 같은 줄을 두 번 넘기면 합쳐서 검사·차감
    lines = seq.map(function (i) { return { idx: i, qty: sumBy[i] }; });
    if (!lines.length) return fail('보낼 수량을 적어 주십시오');
    for (var k = 0; k < lines.length; k++) {
      var src = s.items[lines[k].idx];
      if (!src) return fail('상품 없음');
      if (src.state !== 'ARRIVED') return fail((src.name || src.nameEn || '재고 상품') + ' 은(는) 아직 입고되지 않았습니다 (' + (PW.ITEM_STATE[src.state] || src.state) + ')');   // 4차 q5 F1
      if (lines[k].qty > (+src.remain || 0)) return fail((src.name || src.nameEn) + ' 남은 수량은 ' + (+src.remain || 0) + '개입니다');
    }
    var m = PW.member(s.memberId) || {};
    var receiver = opt.receiver || { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '' };
    var items = lines.map(function (l) {
      var c = U().clone(s.items[l.idx]); c.qty = l.qty; c.state = 'ARRIVED'; c.arrivedAt = c.inAt || c.arrivedAt || PW.now(); c.srcTracking = c.tracking || ''; c.tracking = ''; c.subTrackings = []; c.arrivedSubs = [];
      c.stockOrderId = s.id; c.stockIdx = l.idx; delete c.remain; c.log = []; return c;
    });
    var id = PW.createOrder({ type: 'delivery', memberId: s.memberId, centerId: s.centerId, methodId: opt.methodId || s.methodId, receiver: receiver, items: items,
      addons: opt.addons || [], centerMemo: opt.centerMemo || '', autoPay: !!opt.autoPay, dest: opt.dest || null, noStockSync: true, actor: actor }, true);
    var n = PW.order(id); n.status = 'IN_DONE'; n.stockOrderId = s.id; n.prevOrderIds = [s.id]; n.rack = s.rack || (items[0] || {}).rack || '';
    n.stockTaken = {}; lines.forEach(function (l) { n.stockTaken[s.id + '|' + l.idx] = l.qty; });   // 아래에서 바로 차감하므로 차감해 둔 수량으로 적어 둠(취소하면 복원)
    n.log = []; U().log(n, actor, '재고 배송 신청 (재고 ' + s.id + ')');
    var used = [];
    lines.forEach(function (l) { var it = s.items[l.idx]; it.remain = (+it.remain || 0) - l.qty; used.push({ idx: l.idx, name: it.name || it.nameEn || '', barcode: it.barcode || '', qty: l.qty, remain: it.remain }); });
    PW.db.stockUses = PW.db.stockUses || [];
    PW.db.stockUses.push({ id: U().uid('su'), at: PW.now(), stockOrderId: s.id, orderId: id, memberId: s.memberId, lines: used, actor: actor });
    U().log(s, actor, '재고 배송 ' + used.map(function (u) { return u.name + ' ' + u.qty + '개'; }).join(', ') + ' → ' + id);
    if (PW.stockRemain(s) <= 0) PW.setStatus(s.id, 'STOCK_OUT', actor, { system: true, noSave: true, notify: false });
    PW.save(); return { ok: true, id: id };
  };
  /* 재고에서 만든 배송 주문(o.stockOrderId) 취소: 신청취소로 옮기고 차감해 둔 재고를 되돌린다(4차 q5 F7 — 입고완료 주문은 select 에 신청취소가 없어 되돌릴 길이 없었음).
     PW.cancelStockShip(orderId, actor, memo) → {ok, why, restored:[{stockOrderId, idx, qty}]}. 결제된 비용이 있거나 포장·결제 뒤(결제대기 이후)면 거부. 결제 전 청구는 함께 취소. 고객(actor '회원')도 부를 수 있다 */
  PW.cancelStockShip = function (orderId, actor, memo) {
    var o = PW.order(orderId); actor = actor || '관리자';
    if (!o || !o.stockOrderId || o.type === 'stock') return fail('재고에서 만든 배송 주문이 아닙니다');
    if (o.status === 'CANCEL') return fail('이미 신청취소된 주문입니다');
    if (['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'PACK', 'NOT_ARRIVED', 'PAY_WAIT'].indexOf(o.status) < 0) return fail(PW.STATUS(o.status) + ' 주문은 재고 배송 신청을 취소할 수 없습니다');
    if ((o.charges || []).some(function (c) { return c.state === 'PAID' || c.paidPart > 0; })) return fail('결제된 비용이 있어 취소할 수 없습니다. 결제를 취소한 뒤 다시 해 주십시오');
    var restored = Object.keys(o.stockTaken || {}).map(function (k) { var p = k.split('|'); return { stockOrderId: p[0], idx: +p[1], qty: o.stockTaken[k] }; });
    var r = PW.setStatus(o.id, 'CANCEL', actor, { force: true, notify: roleOf(actor) === 'member' ? false : undefined, memo: '재고 배송 신청 취소' + (memo ? ' · ' + memo : '') });   // 6차 v1 표1-4: 관리자가 취소하면 고객에게 상태 알림(고객이 스스로 취소한 것은 알림 없음)
    if (!r || !r.ok) return r || fail('취소하지 못했습니다');
    return { ok: true, restored: restored };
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
  /* 돌려주는 칸: items·waitItemsOnly·receiver·cancel(예전 그대로) + 직출고 destInfo(예약번호·입고센터·픽업일)·barcode(상품별 바코드)·destDocs(동봉/부착 문서), 잠긴 까닭 destWhy·barcodeWhy·docsWhy */
  PW.canCustomerEdit = function (o) {
    var st = o && o.status, r;
    if (st === 'TEMP' || st === 'REQ') r = { items: true, waitItemsOnly: false, receiver: true, cancel: true };
    else if (st === 'IN_PROG' || st === 'NOT_ARRIVED') r = { items: true, waitItemsOnly: true, receiver: true, cancel: false };   // 입고예정 상품만 수정·삭제, 상품 추가·수취인 수정은 됨(아름 실측)
    else if (st === 'IN_DONE') r = { items: false, waitItemsOnly: false, receiver: !billed(o), cancel: false };
    else r = { items: false, waitItemsOnly: false, receiver: false, cancel: false };
    if (o && (st === 'BUY_QUOTE' || st === 'BUY_PAY_WAIT') && !(o.charges || []).some(function (c) { return c.state === 'PAID' || c.paidPart > 0; })) r.cancel = true;   // 구매 견적·결제대기는 고객이 취소할 수 있음(아름: 주문삭제가 열려 있음 — 4차 q8 표1-14). 취소 뒤 삭제
    if (o) {   // 화면 잠금과 저장 규칙을 한 기준으로(4차 GPT): 수취인은 PW.canEdit 결과 그대로(구매대행은 배송비 청구 전까지 됨), 상품은 PW.canEdit 가 막으면 화면도 막음
      r.receiver = PW.canEdit(o, 'receiver', 'member').ok;
      if (r.items && !PW.canEdit(o, 'items', 'member').ok) { r.items = false; r.waitItemsOnly = false; }
    }
    if (o) {
      var a = PW.canEdit(o, 'dest', 'member'), b = PW.canEdit(o, 'barcode', 'member'), c = PW.canEdit(o, 'docs', 'member');
      r.destInfo = a.ok; r.barcode = b.ok; r.destDocs = c.ok; r.destWhy = a.ok ? '' : a.why; r.barcodeWhy = b.ok ? '' : b.why; r.docsWhy = c.ok ? '' : c.why;
    }
    return r;
  };

  /* ================= 직출고(쿠팡·네이버) 문서 잠금 · 국내 배송 방식 · 박스 기준 =================
     잠금 시점(네오티 실측): 예약번호·입고센터·픽업일 = 결제완료부터 / 상품별 바코드 = 입고완료부터(관리자는 출고 전까지 교체 가능) / 동봉·부착 문서 = 출고완료 뒤에도 올리고 지울 수 있음
     PW.canEdit(o, 'dest'|'barcode'|'docs', 'admin'|'member') → {ok, why} */
  var DEST_KEYS = ['bookingNo', 'centerName', 'bookingDate'];
  var DEST_NAME = { bookingNo: '예약번호', centerName: '입고센터', bookingDate: '픽업일(입고 예약일)', domestic: '국내 배송 방식', memo: '메모', pallet: '파렛트', labelReq: '박스 라벨', contact: '담당자·연락처', addr: '주소' };
  var DOC_KEYS = { docsInside: '동봉 문서', docsAttach: '부착 문서' };
  PW.DOMESTIC = { MILKRUN: '밀크런·N배송 수거', PARCEL: '택배', TRUCK: '트럭·용달' };
  PW.domesticLabel = function (code) { return PW.DOMESTIC[code] || ''; };
  /* 박스 기준(국내 배송 방식별). 직접 보내기 택배: 세 변 합 2500mm 미만·30kg 미만 / 밀크런 택배: 1600mm 미만·20kg 미만. 트럭·용달·정하지 않음은 기준 없음.
     PW.checkBoxLimit(order[, boxes]) → {ok, code, name, limit:{sum(mm), weight(kg)}|null, over:[{no, sum(mm), weight, why}], undecided, why} — 칸이 없는 예전 주문도 {ok:true}
     쿠팡·네이버 직출고인데 방식이 비어 있으면 undecided:true 이고 밀크런 기준으로 본다. 배송비용을 저장할 때 넘긴 사실은 주문에 o.boxOver 로 남는다(store.js PW.boxOverText) */
  PW.BOX_LIMIT = { PARCEL: { sum: 2500, weight: 30, name: '직접 보내기 택배' }, MILKRUN: { sum: 1600, weight: 20, name: '밀크런 택배' } };
  PW.checkBoxLimit = function (o, boxes) {
    var d = (o && o.dest) || {}, code = d.type && d.type !== 'HOME' ? d.domestic || '' : '', over = [];
    var undecided = !code && (d.type === 'ROCKET' || d.type === 'NAVER');   // 쿠팡·네이버 직출고인데 국내 배송 방식이 없음 → 가장 엄격한 기준(밀크런 택배)으로 확인하고 undecided 로 알림(4차 q4 표1-1)
    var lim = PW.BOX_LIMIT[undecided ? 'MILKRUN' : code] || null;
    if (lim) (boxes || (o && o.boxes) || []).forEach(function (b, i) {
      var sum = Math.round(((+b.l || 0) + (+b.wd || 0) + (+b.h || 0)) * 10), w = +b.w || 0, why = [];   // 박스 치수는 cm 로 적으므로 mm 로 바꿔 견줌
      if (sum >= lim.sum) why.push('세 변 합 ' + sum + 'mm (기준 ' + lim.sum + 'mm 미만)');
      if (w >= lim.weight) why.push('무게 ' + w + 'kg (기준 ' + lim.weight + 'kg 미만)');
      if (why.length) over.push({ no: i + 1, sum: sum, weight: w, why: why.join(', ') });
    });
    return { ok: !over.length, code: code, name: lim ? lim.name + (undecided ? ' — 국내 배송 방식 미정' : '') : PW.domesticLabel(code), limit: lim ? { sum: lim.sum, weight: lim.weight } : null, over: over,
      undecided: undecided, why: undecided ? '국내 배송 방식이 정해지지 않아 가장 엄격한 기준(밀크런 택배)으로 확인했습니다. 국내 배송 방식을 먼저 골라 주십시오' : '' };
  };
  function destOf(o) { return o && o.dest && o.dest.type && o.dest.type !== 'HOME' ? o.dest : null; }
  /* 받을 곳 정보 고치기. patch: {bookingNo, centerName, bookingDate(픽업일), domestic, memo, pallet, labelReq, contact, addr} → {ok, why, changed[]} */
  PW.setDestInfo = function (orderId, patch, actor) {
    var o = PW.order(orderId), d = destOf(o); patch = patch || {};
    if (!o) return fail('주문 없음'); if (!d) return fail('직출고(쿠팡·네이버·3PL) 주문이 아닙니다');
    var keys = Object.keys(patch).filter(function (k) { return DEST_NAME[k] && String(d[k] == null ? '' : d[k]) !== String(patch[k] == null ? '' : patch[k]); });
    if (!keys.length) return { ok: true, changed: [] };
    if (keys.some(function (k) { return k !== 'memo'; })) { var ce = PW.canEdit(o, 'dest', roleOf(actor)); if (!ce.ok) return ce; }
    if (patch.domestic !== undefined && patch.domestic !== '' && !PW.DOMESTIC[patch.domestic]) return fail('없는 국내 배송 방식입니다');
    var txt = function (k, v) { return k === 'domestic' ? (PW.domesticLabel(v) || '없음') : v === true ? '신청함' : v === false || v == null || v === '' ? '없음' : String(v); };
    var diff = keys.map(function (k) { var b = d[k]; d[k] = typeof patch[k] === 'string' ? patch[k].trim() : patch[k]; return DEST_NAME[k] + ' ' + txt(k, b) + ' → ' + txt(k, d[k]); });
    U().log(o, actor || '관리자', '받을 곳 정보 수정 / ' + diff.join(' / ')); PW.save(); return { ok: true, changed: keys };
  };
  /* 동봉·부착 문서 올리기/지우기. key: 'docsInside' | 'docsAttach', file: {name, data(dataURL)} | 파일 이름 글자 | null(지움). 이름은 dest[key](고객 화면이 읽는 칸), 내용은 dest.files[key] */
  PW.setDestDoc = function (orderId, key, file, actor) {
    var o = PW.order(orderId), d = destOf(o);
    if (!o) return fail('주문 없음'); if (!d) return fail('직출고(쿠팡·네이버·3PL) 주문이 아닙니다'); if (!DOC_KEYS[key]) return fail('없는 문서 종류입니다');
    var ce = PW.canEdit(o, 'docs', roleOf(actor)); if (!ce.ok) return ce;
    var name = file && typeof file === 'object' ? String(file.name || '파일') : String(file || ''), before = d[key] === true ? '등록됨' : d[key] || '';
    d.files = d.files || {};
    if (name) { d[key] = name; if (file && file.data) d.files[key] = { name: name, data: file.data, at: PW.now(), by: actor || '관리자' }; else delete d.files[key]; }
    else { d[key] = ''; delete d.files[key]; }
    U().log(o, actor || '관리자', DOC_KEYS[key] + (name ? ' 등록 / ' + name + (before ? ' (이전 ' + before + ')' : '') : ' 삭제 / ' + (before || '없음'))); PW.save(); return { ok: true, name: name };
  };
  /* 상품별 바코드. patch: {barcode 바코드 번호, file: {name, data} | null(파일 지움)} — 입고완료부터 고객은 잠김, 관리자는 출고 전까지 교체 가능 */
  PW.setItemBarcode = function (orderId, idx, patch, actor) {
    var o = PW.order(orderId), it = o && o.items[+idx]; patch = patch || {};
    if (!it) return fail('상품 없음');
    var ce = PW.canEdit(o, 'barcode', roleOf(actor)); if (!ce.ok) return ce;
    var diff = [], nm = it.name || it.nameEn || '';
    if (patch.barcode !== undefined && String(patch.barcode || '').trim() !== (it.barcode || '')) { diff.push('바코드번호 ' + (it.barcode || '없음') + ' → ' + (String(patch.barcode || '').trim() || '없음')); it.barcode = String(patch.barcode || '').trim(); }
    if (patch.file !== undefined) {
      var bf = it.barcodeFile || '';
      if (patch.file) { it.barcodeFile = String(patch.file.name || patch.file || '파일'); if (patch.file.data) it.barcodeData = patch.file.data; else delete it.barcodeData; it.barcodeAt = PW.now(); diff.push('바코드 파일 ' + (bf ? '교체 ' + bf + ' → ' : '등록 ') + it.barcodeFile); }
      else if (bf) { it.barcodeFile = ''; delete it.barcodeData; diff.push('바코드 파일 삭제 ' + bf); }
    }
    if (!diff.length) return { ok: true, same: true };
    var text = diff.join(' / ') + ' (' + nm + ')'; U().log(o, actor || '관리자', text); itemLog(it, actor, text); PW.save(); return { ok: true };
  };

  /* ================= 수취인 저장(공용) ================= */
  var RCV_NAME = { kind: '구분', nameKo: '수취인', nameEn: '영문 이름', phone: '연락처', phone2: '연락처2', pccc: '개인통관고유부호', bizNo: '사업자번호', zip: '우편번호', addr: '주소', addr1: '주소', addrDet: '상세주소', addr2: '상세주소', memo: '배송 요청사항', email: '이메일' };
  PW.setReceiver = function (orderId, receiver, actor) {
    var o = PW.order(orderId); receiver = receiver || {};
    if (!o) return fail('주문 없음');
    var ce = PW.canEdit(o, 'receiver', roleOf(actor)); if (!ce.ok) return ce;
    var cur = o.receiver || {}, n = U().clone(cur), diff = [];
    Object.keys(receiver).forEach(function (k) { var v = receiver[k]; if (typeof v === 'string') v = v.trim(); if (String(cur[k] == null ? '' : cur[k]) !== String(v == null ? '' : v)) { if (RCV_NAME[k]) diff.push(RCV_NAME[k] + ' : ' + (cur[k] == null || cur[k] === '' ? '없음' : cur[k]) + ' → ' + (v == null || v === '' ? '없음' : v)); n[k] = v; } });
    if (receiver.addr1 !== undefined || receiver.addrDet !== undefined) n.addr = [n.addr1 || '', n.addrDet || ''].filter(Boolean).join(' ');   // 주소·상세주소를 나눠 받으면 한 줄 주소도 맞춤
    else if (receiver.addr !== undefined && cur.addr1 != null) { n.addr1 = n.addr; n.addrDet = receiver.addr2 !== undefined ? n.addr2 || '' : ''; }
    if (!diff.length) return { ok: true, same: true };
    if (String(cur.pccc || '') !== String(n.pccc || '') || String(cur.nameKo || '') !== String(n.nameKo || '')) { delete n.pcccWhy; delete n.pcccBad; if (receiver.pcccChecked === undefined) { n.pcccChecked = false; delete n.pcccReal; } }   // 5차: 부호·이름이 바뀌면 지난 불일치 까닭은 지움(다시 확인해야 함)
    o.receiver = n; U().log(o, actor || '관리자', '수취인 정보 수정 / ' + diff.join(' / ')); PW.save(); return { ok: true, changed: diff.length };
  };

  /* 5차: 개인통관고유부호 확인 결과를 수취인 자료에 남김(화면이 receiver 칸을 직접 쓰지 않게).
     PW.setPcccResult(orderId, {ok, real, why}, actor) → {ok}. 칸: receiver.pcccChecked(일치 여부) · pcccReal(관세청에 실제로 물었는지) · pcccBad(불일치) · pcccWhy(불일치 까닭 — 아름 목록의 「불일치[우편번호틀림]」 대괄호 글) · pcccAt
     PW.pcccView(o) → {kind:'개인'|'사업자'|'외국인', state:''|'유효'|'불일치', why, text:'개인/불일치[까닭]'} — 목록·주문보기·고객 화면이 같은 글을 쓰게 */
  PW.setPcccResult = function (orderId, res, actor) {
    var o = PW.order(orderId), r = o && o.receiver; res = res || {};
    if (!o || !r) return fail('주문 없음');
    r.pcccChecked = !!res.ok; r.pcccReal = !!res.real; r.pcccAt = PW.now();
    if (res.ok) { delete r.pcccBad; delete r.pcccWhy; } else { r.pcccBad = true; r.pcccWhy = String(res.why || '').trim(); }
    U().log(o, actor || '관리자', '개인통관고유부호 확인 : ' + (res.ok ? (res.real ? '유효' : '형식만 확인') : '불일치') + (res.why ? ' (' + res.why + ')' : ''));
    PW.save(); return { ok: true };
  };
  PW.pcccView = function (o) {
    var r = (o && o.receiver) || {}, kind = r.kind === 'biz' ? '사업자' : r.kind === 'foreign' ? '외국인' : '개인', state = '', why = '';
    if (kind === '개인' && r.pccc) {
      if (!/^P[0-9]{12}$/i.test(String(r.pccc).trim())) { state = '불일치'; why = r.pcccWhy || '형식틀림'; }
      else if (r.pcccBad || (r.pcccReal === true && r.pcccChecked === false)) { state = '불일치'; why = r.pcccWhy || ''; }   // 관세청 조회 결과가 다름. 형식만 확인(pcccReal false)은 유효
      else state = '유효';
    }
    return { kind: kind, state: state, why: why, text: kind + (state ? '/' + state + (state === '불일치' && why ? '[' + why + ']' : '') : '') };
  };

  /* ================= 구매대행: 상품취소 · 배송전환 ================= */
  /* 상품취소(아름 fnProSoldOut). PW.cancelBuyItem(orderId, idx, who, {qty, memo}) → {ok, amount(예치금으로 돌려준 금액), canceled(주문까지 취소됐는지)}
     · 결제된 구매비용이 있으면 취소 수량만큼의 상품금액 + 구매수수료 몫을 예치금으로 환불(장부 REFUND, 비용 건 refunded 에 누적). 미결제 견적이면 그만큼 견적 금액을 줄임
     · 수량 전부면 그 상품은 품절(배송), 일부면 수량만 줄임. 남은 상품이 없으면 남은 구매비용까지 돌려주고 주문은 신청취소
     · 예전 꼴 PW.cancelBuyItem(orderId, idx, qty, actor) 도 받음 */
  var BUY_CANCELABLE = ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE', 'REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'NOT_ARRIVED'];
  function goodsLeft(ch) { var g = 0, hit = false; (ch.lines || []).forEach(function (l) { if (['PRO', 'FEE', 'BUY_PRO', 'BUY_FEE'].indexOf(l.code) >= 0) { g += +l.amount || 0; hit = true; } }); return Math.max(0, (hit ? g : ch.amount) - (ch.refundedGoods || 0)); }   // 비용 팝업이 저장하는 줄 코드(BUY_PRO·BUY_FEE)도 읽음
  /* 5차: 환불액 가운데 구매수수료 몫(비용 건 줄의 상품금액 : 수수료 비율대로). 줄 구분이 없는 비용 건은 0 */
  function feePart(ch, amt) { var pro = 0, fee = 0; (ch.lines || []).forEach(function (l) { if (l.code === 'PRO' || l.code === 'BUY_PRO') pro += +l.amount || 0; else if (l.code === 'FEE' || l.code === 'BUY_FEE') fee += +l.amount || 0; }); return pro + fee > 0 && fee > 0 ? Math.min(amt, Math.round(amt * fee / (pro + fee))) : 0; }
  /* 결제 건에 환불액을 연결(4차 q3 표1-1 · GPT): 비용 건의 살아 있는 결제 기록(payments)에 refunded(누적)·refunds[{at, amount, why, by}] 를 남긴다(늦게 낸 결제부터).
     결제내역·입금확인·세무정산·고객 결제내역은 PW.payNet(결제 기록) = 받은 돈 − 돌려준 돈 으로 센다. PW.payRefunded(결제 기록) = 돌려준 돈 */
  function refundOnPays(ch, amount, why, actor) {
    var left = amount;
    PW.db.payments.filter(function (p) { return p.chargeId === ch.id && p.state !== 'CANCEL'; }).reverse().forEach(function (p) {
      if (left <= 0) return; var part = Math.min(left, (+p.amount || 0) - (+p.refunded || 0)); if (part <= 0) return;
      p.refunded = (+p.refunded || 0) + part; (p.refunds = p.refunds || []).push({ at: PW.now(), amount: part, why: why, by: actor || '관리자' }); left -= part;
    });
    return amount - left;
  }
  PW.payRefunded = function (p) { return p ? +p.refunded || 0 : 0; };
  PW.payNet = function (p) { return p ? Math.max(0, (+p.amount || 0) - (+p.refunded || 0)) : 0; };
  /* 비용 건 하나의 순결제액(결제완료 건: 금액 − 상품취소 환불) */
  PW.chargeNet = function (ch) { return ch ? Math.max(0, (+ch.amount || 0) - (+ch.refunded || 0)) : 0; };
  PW.cancelBuyItem = function (orderId, idx, who, opt) {
    if (typeof who === 'number') { opt = { qty: who, actor: typeof opt === 'string' ? opt : '' }; who = opt.actor; }
    opt = opt || {}; var actor = who || opt.actor || '관리자', o = PW.order(orderId), it = o && o.items[+idx];
    if (!o || o.type !== 'buy') return fail('구매대행 주문이 아닙니다');
    if (!it) return fail('상품 없음');
    if (BUY_CANCELABLE.indexOf(o.status) < 0) return fail(PW.STATUS(o.status) + ' 주문은 상품취소를 할 수 없습니다');
    if ((o.charges || []).some(function (c) { return c.type !== 'BUY'; })) return fail('배송비용이 청구된 주문은 상품취소를 할 수 없습니다. 청구를 취소한 뒤 다시 해 주십시오');
    if (it.state === 'SOLDOUT' || it.state === 'DISCARD') return fail('이미 취소(품절)된 상품입니다');
    var have = Math.max(0, Math.floor(+it.qty || 0)), q = opt.qty == null || opt.qty === '' ? have : Math.floor(+opt.qty);
    if (!(q >= 1) || q > have) return fail('취소할 수량을 확인해 주십시오 (1 ~ ' + have + ')');
    var liveItems = o.items.filter(function (i) { return i.state !== 'SOLDOUT' && i.state !== 'DISCARD'; });
    var total = liveItems.reduce(function (s, i) { return s + (+i.price || 0) * (+i.qty || 0); }, 0), part = (+it.price || 0) * q, ratio = total > 0 ? part / total : 0;
    var last = q === have && liveItems.length === 1, m = PW.member(o.memberId), refund = 0, nm = it.name || it.nameEn || '';
    (o.charges || []).filter(function (c) { return c.type === 'BUY'; }).forEach(function (c) {
      if (c.state === 'PAID') {
        var rest = c.amount - (c.refunded || 0), gl0 = goodsLeft(c), amt = last ? rest : Math.min(rest, Math.round(gl0 * ratio));
        if (amt > 0 && m) {
          U().ledger(m, 'REFUND', amt, o.id, '구매대행 상품취소 · ' + nm + ' ' + q + '개'); c.refunded = (c.refunded || 0) + amt; c.refundedGoods = (c.refundedGoods || 0) + (last ? goodsLeft(c) : amt); refund += amt;
          var lg = PW.db.ledger[PW.db.ledger.length - 1], fPart = feePart(c, Math.min(amt, gl0));
          if (lg) { lg.chargeId = c.id; lg.sub = 'BUY_ITEM_CANCEL'; lg.kindName = '구매상품 환불'; lg.parts = [{ name: '상품 구매비용 환불', amount: amt - fPart }].concat(fPart > 0 ? [{ name: '구매수수료 환불', amount: fPart }] : []); }   // 5차: 아름 예치금사용내역 글(두 줄)
          refundOnPays(c, amt, '구매대행 상품취소 · ' + nm + ' ' + q + '개', actor);
        }
      } else if (c.state === 'WAIT' && !last) {
        var cut = Math.min(c.amount, Math.round(goodsLeft(c) * ratio));
        if (cut > 0) { c.amount -= cut; c.refundedGoods = (c.refundedGoods || 0) + cut; c.lines = (c.lines || []).concat([{ code: 'CANCEL', name: '상품취소 (' + nm + ' ' + q + '개)', qty: 1, amount: -cut }]); }
      }
    });
    if (q === have) { it.state = 'SOLDOUT'; it.cancelQty = (it.cancelQty || 0) + q; it.canceledAt = PW.now(); }
    else { it.qty = have - q; it.cancelQty = (it.cancelQty || 0) + q; }
    var text = '상품취소 ' + nm + ' ' + q + '개' + (q === have ? ' (품절(배송))' : ' (남은 수량 ' + it.qty + ')') + (refund ? ' · 예치금 환불 ' + PW.won(refund) : '') + (opt.memo ? ' · ' + opt.memo : '');
    U().log(o, actor, text); itemLog(it, actor, text);
    if (U().refreshFees) U().refreshFees(o);
    var canceled = false;
    if (last) {
      o.charges.filter(function (c) { return c.type === 'BUY' && c.state === 'WAIT'; }).forEach(function (c) { PW.cancelCharge(o.id, c.id, actor, '상품 전체 취소'); });
      PW.setStatus(o.id, 'CANCEL', actor, { force: true, system: true, noSave: true, notify: false, memo: '구매대행 상품 전체 취소' }); canceled = true;
    } else recalc(o, actor);
    PW.save();
    if (PW.sendNotice && opt.notify !== false) { try { PW.sendNotice(o.memberId, 'BUY_SOLDOUT', { '상품명': nm, '금액': PW.won(refund), amount: refund }, { orderId: o.id, by: actor, sms: opt.sms === false ? false : undefined }); } catch (e) { console.error(e); } }
    return { ok: true, amount: refund, canceled: canceled, qty: q };
  };
  /* 구매완료 주문 여러 건을 한 번에 배송대행(입고 단계)으로 넘김(네오티·아름 [배송전환]). 살아 있는 상품마다 트래킹번호가 있어야 한다.
     PW.buyToShip(ids, who) → {ok, count, done, ids[], fails[까닭 글], skipped[{id, why}]} */
  PW.buyToShip = function (ids, who) {
    var actor = who || '관리자', done = [], skipped = [];
    (Array.isArray(ids) ? ids : [ids]).filter(function (x, k, a) { return x && a.indexOf(x) === k; }).forEach(function (id) {
      var o = PW.order(id), why = '';
      if (!o) why = '주문 없음';
      else if (o.type !== 'buy') why = '구매대행 주문이 아닙니다';
      else if (o.status !== 'BUY_DONE') why = PW.STATUS(o.status) + ' 주문은 배송전환을 할 수 없습니다 (구매완료 주문만)';
      else if (PW.due(o) > 0) why = '결제 안 된 비용 ' + PW.won(PW.due(o)) + ' 이 있습니다';
      else { var l = live(o); if (!l.length) why = '보낼 상품이 없습니다'; else if (l.some(function (i) { return !String(i.tracking || '').trim() && i.state === 'WAIT'; })) why = '트래킹번호가 없는 상품이 있습니다'; }
      if (why) { skipped.push({ id: id, why: why }); return; }
      var all = o.items.every(function (i) { return DONE_ITEM.indexOf(i.state) >= 0; });
      var r = PW.setStatus(o.id, all ? 'IN_DONE' : 'IN_PROG', actor, { system: true, noSave: true, notify: all, memo: '배송전환(구매대행 → 배송대행)' });
      if (r && r.ok === false) { skipped.push({ id: id, why: r.why }); return; }
      o.buyToShipAt = PW.now(); done.push(o.id);
    });
    if (done.length) PW.save();
    return { ok: done.length > 0, count: done.length, done: done.length, ids: done, skipped: skipped, fails: skipped.map(function (s) { return s.id + ' ' + s.why; }), why: done.length ? '' : (skipped[0] ? skipped[0].why : '배송전환할 주문을 골라 주십시오') };
  };


  /* ================= 합배송 신청(고객) ================= */
  PW.requestMerge = function (ids, memberId) {
    var list = (ids || []).map(PW.order).filter(Boolean);
    if (list.length < 2) return fail('두 건 이상 골라 주십시오');
    if (list.some(function (o) { return o.memberId !== memberId; })) return fail('내 주문만 합배송을 신청할 수 있습니다');
    var a = list[0];
    if (list.some(function (o) { return o.centerId !== a.centerId || o.methodId !== a.methodId; })) return fail('같은 센터·운송방식 주문만 합배송할 수 있습니다');
    if (list.some(function (o) { return PW.MERGE_STATES.indexOf(o.status) < 0 || (o.charges || []).length; })) return fail('원본 주문정보가 묶음 가능한 상태가 아닙니다. 접수신청·입고처리중 주문끼리만 묶을 수 있습니다');
    if (PW.sameDelivery && !PW.sameDelivery(list)) return fail('받는 사람 또는 받을 곳이 다른 주문은 묶을 수 없습니다');
    var req = { ids: list.map(function (o) { return o.id; }), at: PW.now() };
    list.forEach(function (o) { o.mergeReq = U().clone(req); U().log(o, '회원', '합배송 신청: ' + req.ids.join(', ')); });
    PW.save(); return { ok: true, ids: req.ids };
  };
  PW.cancelMerge = function (ids) {
    var n = 0; (ids || []).forEach(function (id) { var o = PW.order(id); if (o && o.mergeReq) { (o.mergeReq.ids || []).concat([id]).forEach(function (x) { var y = PW.order(x); if (y && y.mergeReq) { delete y.mergeReq; U().log(y, '회원', '합배송 신청 취소'); n++; } }); } });
    if (n) PW.save(); return { ok: true, count: n };
  };
  var baseMerge = PW.mergeOrders;
  PW.mergeOrders = function (ids, actor, opt) {
    var taken = {}, any = false;
    (ids || []).map(PW.order).filter(Boolean).forEach(function (o) { Object.keys(o.stockTaken || {}).forEach(function (k) { taken[k] = (taken[k] || 0) + o.stockTaken[k]; any = true; }); });
    var r = baseMerge(ids, actor, opt);
    if (r && r.ok) {
      var n = PW.order(r.id); if (n) { delete n.mergeReq; if (any) n.stockTaken = taken; }   // 재고 줄은 이미 차감돼 있으므로 차감 기록만 옮김
      PW.db.orders.forEach(function (o) { if (o.mergeReq && (o.mergeReq.ids || []).some(function (x) { return ids.indexOf(x) >= 0; })) delete o.mergeReq; }); PW.save();
    }
    return r;
  };
  var baseSplit = PW.splitOrder;
  PW.splitOrder = function (orderId, itemIdxs, actor) {
    var r = baseSplit.apply(PW, arguments), o = PW.order(orderId), n = r && r.ok && PW.order(r.id);
    if (n && o && o.stockTaken) { // 재고 줄 차감 기록을 두 주문에 나눔(재고 수량은 그대로)
      var wn = stockWant(n), a = {}, b = {};
      Object.keys(o.stockTaken).forEach(function (k) { var t = Math.min(o.stockTaken[k], wn[k] || 0); if (t) b[k] = t; if (o.stockTaken[k] - t) a[k] = o.stockTaken[k] - t; });
      o.stockTaken = a; n.stockTaken = b; PW.save();
    }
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
  /* 주문 삭제 — 아름 규칙: 입고완료된 건(도착한 상품·입고 화물)이 있으면 못 지운다("신청취소로 이동시키십시오").
     지울 수 있는 상태: 임시저장·접수신청·입고처리중·입고완료·오류입고·미도착·중국창고 임시보류·신청취소·구매 견적요청·반품신청(출고 뒤 반품만)·재고신청.
     고객(actor '회원')은 임시저장·신청취소만. 청구된 비용이 있으면 못 지운다 */
  var DELETABLE = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN', 'NOT_ARRIVED', 'CN_HOLD', 'CANCEL', 'BUY_QUOTE', 'RET_REQ', 'STOCK_REQ'];
  PW.deleteOrder = function (id, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    var st = o.status, soft = st === 'TEMP' || st === 'CANCEL';
    if (roleOf(actor) === 'member' && !soft && !(st === 'BUY_QUOTE' && !(o.charges || []).length)) return fail('임시저장·신청취소 주문만 지울 수 있습니다 (' + o.id + ' ' + PW.STATUS(st) + ')');   // 구매 견적요청(청구 전)은 고객도 삭제(아름)
    if (DELETABLE.indexOf(st) < 0) return fail(PW.STATUS(st) + ' 주문은 삭제할 수 없습니다 (' + o.id + ')');
    if ((o.charges || []).some(function (c) { return c.state === 'PAID'; })) return fail('결제된 비용이 있는 주문은 지울 수 없습니다 (' + o.id + ')');
    if ((o.charges || []).some(function (c) { return c.state === 'WAIT'; })) return fail('청구된 비용이 있는 주문은 지울 수 없습니다. 청구를 취소한 뒤 삭제해 주십시오 (' + o.id + ')');
    var afterShip = o.type === 'return' && (o.returnInfo || {}).afterShip;
    if (!soft && !afterShip) {
      var arrived = o.items.some(function (i) { return ['ARRIVED', 'PART', 'CENTER', 'ERR'].indexOf(i.state) >= 0; }) || PW.db.packages.some(function (p) { return p.orderId === o.id; });
      if (arrived) return fail('입고완료된 건이 있는 경우 삭제할 수 없습니다. 신청취소로 이동시키십시오 (' + o.id + ')');
    }
    U().log(o, actor || '관리자', '주문 삭제'); o.deletedAt = PW.now(); o.deletedBy = actor || '관리자';
    syncStock(o, actor);   // 차감해 둔 재고가 남아 있으면 복원
    if (afterShip) (o.prevOrderIds || []).forEach(function (pid) { var src = PW.order(pid); if (!src) return; src.items.forEach(function (i) { if (i.returnOrderId === o.id) delete i.returnOrderId; }); src.returnOrderIds = (src.returnOrderIds || []).filter(function (x) { return x !== o.id; }); });
    PW.db.orders.forEach(function (x) { if (x !== o && x.mergeReq && (x.mergeReq.ids || []).indexOf(o.id) >= 0) { x.mergeReq.ids = x.mergeReq.ids.filter(function (y) { return y !== o.id; }); if (x.mergeReq.ids.length < 2) delete x.mergeReq; } });
    PW.db.nodata.forEach(function (n) { if (n.claim && n.claim.orderId === o.id) delete n.claim.orderId; });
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
    if (ENDED.indexOf(o.status) >= 0) return fail('수정할 수 없는 상태입니다 (' + PW.STATUS(o.status) + ')');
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
  /* 입금요청: 결제 안 된 비용이 있는 주문의 회원에게 알림을 남김 → {ok:true, amount} | 알림이 안 나갔으면 {ok:false, sent:false, amount, why}(같은 알림 10분 안·알림 끔·수신 거부) */
  PW.requestPayNotice = function (id, actor) {
    var o = PW.order(id); if (!o) return fail('주문 없음');
    var due = PW.due(o); if (due <= 0) return fail('결제할 비용이 없는 주문입니다 (' + o.id + ')');
    var text = '[포스트윙] 주문 ' + o.id + ' 결제 ' + PW.won(due) + ' 을 기다립니다. 마이페이지에서 결제해 주십시오.';
    // 알림 확장(store.notify.js)이 있으면 그 문구 틀(PAY_ASK 입금요청)로 보내고, 끄기·수신 거부·같은 알림 되풀이(10분) 판단도 그쪽에 맡긴다. 확장이 없을 때만 장부에 직접 남김
    var sent = true, skipped = '';
    if (PW.sendNotice) { try { var r = PW.sendNotice(o.memberId, 'PAY_ASK', { '금액': PW.won(due), amount: due }, { orderId: o.id, by: actor || '관리자', noSave: true }); sent = !!(r && (r.ok || r.notice)); skipped = (r && r.why) || ''; } catch (e) { sent = false; } }
    else PW.db.notices.push({ id: U().uid('n'), at: PW.now(), memberId: o.memberId, orderId: o.id, tpl: 'PAY_REQ', text: text, read: false });
    if (!sent) { PW.save(); return { ok: false, amount: due, sent: false, why: '입금요청 알림을 보내지 않았습니다 (' + o.id + '): ' + (skipped || '알림 끔·수신 거부·방금 보낸 알림') }; }   // 4차 q1 표1-3: 안 나갔으면 '됨'이 아님
    U().log(o, actor || '관리자', '입금요청 알림 ' + PW.won(due)); PW.save(); return { ok: true, amount: due };
  };

  /* ================= 노데이터 뒤처리 · 주문 문의 · 입고스캔 삭제 (관리자 화면 파일에 있던 것을 공용으로) ================= */
  var REOPEN = ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED', 'ERR_IN'];   // 입고 단계 주문(포장·결제 전)
  function recalcIn(o, actor) { // 입고 단계 주문의 상태를 상품 입고상태에 맞게 다시 맞춤
    if (REOPEN.indexOf(o.status) < 0) return;
    var it = o.items, to;
    if (o.status === 'ERR_IN' && it.some(function (x) { return x.state === 'ERR'; })) return;
    if (it.length && it.every(function (x) { return x.state === 'ARRIVED' || x.state === 'DISCARD' || x.state === 'SOLDOUT'; }) && it.some(function (x) { return x.state === 'ARRIVED'; })) to = 'IN_DONE';
    else if (it.some(function (x) { return x.state === 'ARRIVED' || x.state === 'PART' || x.state === 'ERR'; })) to = 'IN_PROG';   // 센터도착(스캔만)은 주문 상태를 움직이지 않음
    else to = o.status === 'TEMP' ? 'TEMP' : 'REQ';
    if (to !== o.status) PW.setStatus(o.id, to, actor, { force: true, system: true, noSave: true, notify: to === 'IN_DONE' });
  }
  function ndGet(id) { return PW.db.nodata.filter(function (x) { return x.id === id; })[0]; }
  /* 매칭완료 → 최종완료 표시(finalAt) */
  PW.finishNodata = function (id, actor) {
    var n = ndGet(id); if (!n || n.state !== 'MATCHED') return fail('매칭완료인 노데이터만 최종완료로 넘길 수 있습니다');
    n.finalAt = PW.now(); if (n.orderId) { var o = PW.order(n.orderId); if (o) U().log(o, actor || '관리자', '노데이터 ' + n.tracking + ' 최종완료'); } PW.save(); return { ok: true };
  };
  /* 매칭 해제: 붙였던 상품은 입고예정으로, 화물은 다시 미매칭으로.
     어느 상품에 붙였는지는 상품의 nodataId 로 찾는다(송장이 다른 상품에 매칭한 건도 되돌림). 예전 자료는 송장 → 입고 시각 순으로 찾는다 */
  PW.unmatchNodata = function (id, actor) {
    var n = ndGet(id); if (!n || n.state !== 'MATCHED' || n.finalAt) return fail('매칭완료 상태만 해제할 수 있습니다');
    var o = PW.order(n.orderId), ndFreed = '';
    if (o) {
      if (REOPEN.indexOf(o.status) < 0 || (o.charges || []).length) return fail('포장·결제가 진행된 주문은 매칭을 풀 수 없습니다');
      var hits = o.items.filter(function (x) { return x.nodataId === n.id; });
      if (!hits.length) hits = o.items.filter(function (x) { return !x.nodataId && PW.norm(x.tracking) === PW.norm(n.tracking); }).slice(0, 1);
      if (!hits.length) hits = o.items.filter(function (x) { return !x.nodataId && x.state === 'ARRIVED' && x.arrivedAt === n.at; }).slice(0, 1);
      if (!hits.length && o.items.some(function (x) { return x.state === 'ARRIVED'; })) return fail('이 화물을 어느 상품에 매칭했는지 찾지 못했습니다. 상품 입고상태를 직접 입고예정으로 바꾼 뒤 다시 해제해 주십시오');
      hits.forEach(function (x) {
        if (x.ndNew || x.name === '(노데이터 연결 화물)') { o.items.splice(o.items.indexOf(x), 1); return; }
        x.state = 'WAIT'; x.arrivedAt = ''; x.inWeight = 0; x.cod = 0; x.rack = ''; delete x.nodataId;
        if (x.ndTrk) { x.tracking = ''; delete x.ndTrk; }
        itemLog(x, actor, '노데이터 ' + n.tracking + ' 매칭 해제 → 입고예정');
      });
      if (o.rack && o.rack === n.rack && !o.items.some(function (y) { return y.state === 'ARRIVED' || y.state === 'PART'; })) o.rack = '';
      U().log(o, actor || '관리자', '노데이터 ' + n.tracking + ' 매칭 해제 (상품은 입고예정으로)'); recalcIn(o, actor || '관리자');
      ndFreed = freeRackIfEmpty(o, actor || '관리자');   // 6차 v1 표1-1: 매칭 뒤 랙지정한 주문은 o.rack 이 노데이터 랙과 달라 위 줄에 안 걸렸음 → 입고된 상품이 안 남으면 랙을 빈 랙으로
    }
    var backTo = n.ownerChangedFrom || '';   // 소유 회원을 바꿔 연결했던 화물은 원래 사서함 주인에게 되돌림(4차 q5 F4)
    if (backTo) { n.memberId = backTo; delete n.ownerChangedFrom; }
    PW.db.packages.forEach(function (p) { if (PW.norm(p.tracking) === PW.norm(n.tracking)) { p.orderId = null; if (backTo) p.memberId = backTo; } });
    n.state = 'OPEN'; n.orderId = null; PW.save(); return { ok: true, ownerBack: backTo, rackFreed: ndFreed || '' };
  };
  /* [신청대로 매칭] — 고객이 「내 화물입니다」로 신청했거나 자동 매칭이 남긴 신청(n.claim {memberId, orderId})대로 붙인다(4차 q5 F3·F9).
     PW.acceptNodataClaim(nodataId, actor, opt) → {ok, orderId, index, ownerChanged} | 거부 {ok:false, why, …}
     · 화물의 사서함 주인(n.memberId)이 신청 회원과 다르면 {otherMember:true, ownerId, ownerName, claimName} — 관리자가 소유 회원 변경을 확인한 뒤 opt.ownerOk:true 로 다시 부른다
     · 붙일 상품: opt.itemIndex 가 있으면 그 줄. 없으면 송장이 같은 입고예정 상품 → 송장이 빈 입고예정 상품(하나뿐일 때) → 입고예정 상품이 하나뿐이면 그 상품.
       고른 상품의 신청서 송장이 도착 송장과 다르면 {diffTracking:true, itemIndex} — opt.diffOk:true 로 다시. 입고예정 상품이 여럿이면 {needItem:true, items:[줄 번호]}.
       입고예정 상품이 하나도 없을 때만 「(노데이터 연결 화물)」 줄을 새로 만든다 */
  PW.acceptNodataClaim = function (id, actor, opt) {
    var n = ndGet(id), c = n && n.claim; opt = opt || {}; actor = actor || '관리자';
    if (!n || n.state !== 'OPEN') return fail('미매칭 노데이터만 신청대로 매칭할 수 있습니다');
    if (!c || !c.memberId) return fail('신청이 없는 화물입니다');
    var o = c.orderId && PW.order(c.orderId), who = function (mid) { return (PW.member(mid) || {}).name || mid || ''; };
    if (!o) return { ok: false, needOrder: true, why: '신청에 주문이 지정되지 않았습니다. [매칭]에서 주문을 골라 주십시오' };
    if (o.memberId !== c.memberId) return fail('신청한 회원(' + who(c.memberId) + ')의 주문이 아닙니다 (' + o.id + ')');
    var other = !!(n.memberId && n.memberId !== c.memberId);
    if (other && !opt.ownerOk) return { ok: false, otherMember: true, ownerId: n.memberId, ownerName: who(n.memberId), claimName: who(c.memberId),
      why: '이 화물은 ' + who(n.memberId) + ' 님 사서함으로 들어왔습니다. ' + who(c.memberId) + ' 님의 신청대로 넘기려면 소유 회원 변경을 확인해야 합니다' };
    var idx = opt.itemIndex == null || opt.itemIndex === '' ? null : +opt.itemIndex;
    if (idx == null) {
      var tn = PW.norm(n.tracking), same = -1, blank = [], wait = [];
      o.items.forEach(function (it, k) { if (it.state !== 'WAIT') return; wait.push(k); if (PW.norm(it.tracking) === tn) same = k; else if (!it.tracking) blank.push(k); });
      idx = same >= 0 ? same : blank.length === 1 ? blank[0] : wait.length === 1 ? wait[0] : wait.length ? null : -1;
      if (idx == null) return { ok: false, needItem: true, items: wait, why: '어느 상품에 붙일지 골라 주십시오 (' + o.id + ' 입고예정 상품 ' + wait.length + '개)' };
    }
    var it0 = idx >= 0 ? o.items[idx] : null;
    if (idx >= 0 && !it0) return fail('상품 없음');
    if (it0 && it0.tracking && PW.norm(it0.tracking) !== PW.norm(n.tracking) && !opt.diffOk) return { ok: false, diffTracking: true, itemIndex: idx,
      why: '신청서 송장(' + it0.tracking + ')과 도착한 화물의 송장(' + n.tracking + ')이 다릅니다. 이 상품(' + (it0.name || it0.nameEn || '') + ')에 붙이려면 확인해 주십시오' };
    if (!PW.matchNodata(n.id, o.id, idx, actor, { force: other })) return fail(PW.matchNodata.why || '매칭하지 못했습니다');
    n.claimDone = { memberId: c.memberId, orderId: o.id, at: PW.now(), by: actor }; n.claim = null;
    PW.save(); return { ok: true, orderId: o.id, index: idx >= 0 ? idx : o.items.length - 1, ownerChanged: other };
  };
  PW.deleteNodata = function (id) {
    var n = ndGet(id); if (!n) return fail('노데이터 없음');
    if (n.state === 'MATCHED') return fail('매칭완료 건은 지울 수 없습니다. 매칭해제 뒤에 처리해 주십시오');
    PW.db.nodata = PW.db.nodata.filter(function (x) { return x !== n; });
    PW.db.packages = PW.db.packages.filter(function (p) { return !(PW.norm(p.tracking) === PW.norm(n.tracking) && !p.orderId); });
    PW.save(); return { ok: true };
  };
  /* 미매칭 노데이터 전체를 훑어 같은 송장이 들어 있는 주문 상품에 붙임. 다른 회원 사서함으로 온 화물은 붙이지 않고 신청(claim)으로만 남김. 돌려줌: 붙인 건수 */
  PW.autoMatchNodata = function (actor) {
    var cnt = 0;
    PW.db.nodata.slice().forEach(function (n) {
      if (n.state !== 'OPEN') return;
      var hit = PW.findByTracking(n.tracking);
      if (!hit || hit.order.status === 'CANCEL' || hit.item.state === 'ARRIVED' || hit.item.state === 'CENTER') return;
      if (n.memberId && n.memberId !== hit.order.memberId) { n.claim = n.claim || { memberId: hit.order.memberId, orderId: hit.order.id, at: PW.now() }; return; }
      if (PW.matchNodata(n.id, hit.order.id, hit.index, actor || '자동 매칭')) cnt++;
    });
    PW.save(); return cnt;
  };
  /* days 일 넘은 노데이터 지움. onlyDone 이면 끝난 것(매칭완료·폐기)만. 돌려줌: 지운 건수 */
  PW.purgeNodata = function (days, onlyDone) {
    var limit = Date.now() - days * 864e5, cnt = 0;
    PW.db.nodata = PW.db.nodata.filter(function (n) {
      var old = new Date(n.at.replace(' ', 'T')).getTime() < limit, done = n.state === 'MATCHED' || n.state === 'DISCARD';
      if (old && (!onlyDone || done)) { cnt++; return false; } return true;
    });
    PW.save(); return cnt;
  };
  PW.deleteChat = function (chatId) { PW.db.chats = PW.db.chats.filter(function (c) { return c.id !== chatId; }); PW.save(); };
  PW.markChatsRead = function (orderId) { var n = 0; PW.db.chats.forEach(function (c) { if (c.orderId === orderId && c.from === 'member' && !c.read) { c.read = true; n++; } }); if (n) PW.save(); return n; };
  /* 주문에 들어와 있는(입고완료·부분입고·센터도착·오류) 상품이 하나도 안 남았으면 주문 랙을 풀어 빈 랙으로 돌린다(랙 기록 '초기화' 한 줄). 돌려줌: 푼 랙번호 또는 '' */
  function freeRackIfEmpty(o, actor) {
    var from = o.rack || ''; if (!from) return '';
    if (o.items.some(function (i) { return ['ARRIVED', 'PART', 'CENTER', 'ERR'].indexOf(i.state) >= 0; })) return '';
    if (PW.clearRack) { try { PW.clearRack({ orderId: o.id }, actor); } catch (e) { console.error(e); } }
    if (o.rack) { o.rack = ''; if (PW.rackLogAdd) PW.rackLogAdd({ rack: from, kind: '초기화', orderId: o.id, actor: actor }); }
    o.items.forEach(function (i) { if (i.rack === from) i.rack = ''; });
    return from;
  }
  PW.freeRackIfEmpty = function (orderId, actor) { var o = PW.order(orderId); if (!o) return fail('주문 없음'); var r = freeRackIfEmpty(o, actor || '관리자'); if (r) PW.save(); return { ok: true, rack: r }; };
  /* 입고스캔 기록 지우기(잘못 찍은 것): 화물 기록을 지우고 상품을 입고예정으로 돌림. 비용을 책정한 주문은 안 됨.
     그 주문에 입고된 상품이 하나도 안 남으면 주문 랙도 풀린다(4차 q2 표1-1) → {ok, rackFreed} */
  PW.deleteScan = function (tracking, actor) {
    var db = PW.db, n = PW.norm(tracking), p = db.packages.filter(function (x) { return PW.norm(x.tracking) === n; })[0];
    if (!p) return fail('입고 기록이 없는 트래킹번호입니다');
    var o = p.orderId && PW.order(p.orderId), rack0 = o ? o.rack || '' : '';
    if (o && (o.charges.length || ['REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN'].indexOf(o.status) < 0)) return fail(PW.STATUS(o.status) + ' 주문의 입고 기록은 지울 수 없습니다');
    db.packages = db.packages.filter(function (x) { return x !== p; }); db.nodata = db.nodata.filter(function (x) { return !(PW.norm(x.tracking) === n && x.state !== 'MATCHED'); });
    if (o) {
      o.items.forEach(function (i) { if (PW.norm(i.tracking) === n || (i.subTrackings || []).some(function (s) { return PW.norm(s) === n; })) { i.state = 'WAIT'; i.arrivedAt = ''; i.inWeight = 0; i.cod = 0; i.rack = ''; i.arrivedSubs = []; } });
      U().log(o, actor || '관리자', '입고스캔 삭제 / 트래킹번호 : ' + p.tracking);
      recalcIn(o, actor || '관리자'); freeRackIfEmpty(o, actor || '관리자');
    }
    db.orders.forEach(function (x) { // 나눔으로 같은 송장을 가진 다른 주문의 줄
      if (x === o || x.charges.length || ['REQ', 'IN_PROG', 'IN_DONE', 'ERR_IN'].indexOf(x.status) < 0) return;
      var hitAny = false;
      x.items.forEach(function (i) { if (i.state !== 'WAIT' && PW.norm(i.tracking) === n) { i.state = 'WAIT'; i.arrivedAt = ''; i.inWeight = 0; i.cod = 0; i.rack = ''; i.arrivedSubs = []; hitAny = true; } });
      if (hitAny) { U().log(x, actor || '관리자', '입고스캔 삭제 / 트래킹번호 : ' + p.tracking + ' (나눔으로 같은 송장)'); recalcIn(x, actor || '관리자'); freeRackIfEmpty(x, actor || '관리자'); }
    });
    PW.save(); return { ok: true, rackFreed: !!(o && rack0 && !o.rack) ? rack0 : '' };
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
      clock = ago(2, 13, 30); PW.shipFromStock(s3.id, [{ idx: 0, qty: 50 }, { idx: 1, qty: 20 }], { memberId: 'm3', methodId: 'SEA', dest: { type: 'ROCKET', centerName: '동탄1센터', bookingDate: '', memo: '재고에서 출고' } }, '회원');
      void s2;

      // 구매대행: 결제대기 / 결제완료 / 구매완료 / 구매최종완료
      var buy = function (memberId, days, name, en, qty, price) { return mk(memberId, days, 'SEA', [['', name, en, qty, price, 'Taobao', '', '생활용품', '', '', 'https://item.taobao.com/item.htm?id=000000']], [], { type: 'buy' }); };
      var quote = function (id, days, cny) { clock = ago(days, 16, 0); var fx = db.settings.fx.CNY, p = Math.round(cny * fx), fee = Math.round(p * 0.08);
        PW.addCharge(id, { type: 'BUY', amount: p + fee + 1950, lines: [{ code: 'BUY_PRO', name: '상품 구매비용 ¥' + cny, qty: 1, amount: p, cny: cny }, { code: 'BUY_FEE', name: '구매 수수료 ¥' + Math.round(cny * 8) / 100, qty: 1, amount: fee, cny: Math.round(cny * 8) / 100, pct: 8 }, { code: 'BUY_LOCAL', name: '현지배송비 ¥10', qty: 1, amount: 1950, cny: 10 }], memo: '환율 ¥1 = ₩' + fx, actor: '관리자' }); };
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
    try { if (typeof localStorage !== 'undefined' && !PW._fresh) localStorage.setItem('pw_v2', JSON.stringify(db)); /* 처음 자료는 확장이 다 채운 뒤 store.js 가 한 번에 저장 */ } catch (e) { /* 저장 못 해도 화면은 뜬다 */ }
  }
  PW.ensure(function (db) {
    db.stockUses = db.stockUses || []; db.deleted = db.deleted || [];
    db.orders.forEach(function (o) { o.items.forEach(function (it) { if (!it.subTrackings) it.subTrackings = []; }); });
  });
  /* 9차(s8): 새 주문 상품 줄에도 처음부터 subTrackings 를 둠(불러올 때 채우면 서버 재시작 뒤 자료 지문이 바뀌어 저장이 거부됨) */
  (function () { var base = PW.createOrder; PW.createOrder = function () { var id = base.apply(PW, arguments), o = id && PW.order(id); if (o && o.items) o.items.forEach(function (it) { if (!it.subTrackings) it.subTrackings = []; }); return id; }; })();
  PW.ensure(function (db) {
    // 상품 줄 일련번호: 번호 없는 줄에 주문 등록 순으로 매김(이미 있는 번호는 그대로)
    var maxPro = db.seq.pro || 0, miss = [];
    db.orders.concat(db.merged || [], db.deleted || []).forEach(function (o) { (o.items || []).forEach(function (it) { if (it.proNo > maxPro) maxPro = it.proNo; }); });
    db.orders.forEach(function (o) { o.items.forEach(function (it) { if (!it.proNo) miss.push([o, it]); }); });
    miss.sort(function (a, b) { return String(a[0].created).localeCompare(String(b[0].created)); }).forEach(function (m) { m[1].proNo = ++maxPro; });
    db.seq.pro = maxPro;
    // 상품 메모 한 칸으로: 따로 저장돼 있던 adminMemo 를 memo 로 합침
    db.orders.forEach(function (o) { o.items.forEach(function (it) {
      if (it.adminMemo === undefined || it.adminMemo === (it.memo || '')) return;
      it.memo = it.memo ? (it.adminMemo ? it.memo + ' / ' + it.adminMemo : it.memo) : it.adminMemo; it.adminMemo = it.memo;
    }); });
    // 예전 자료: 수량 나눔으로 같은 송장을 가진 줄 가운데 한쪽만 입고 처리된 것을 맞춤(입고예정에 영영 남던 줄)
    if (!db.twinFix) {
      db.twinFix = true;
      try { db.orders.forEach(function (o) { o.items.forEach(function (it) { if (it.state === 'ARRIVED' && it.tracking) syncTwins(it, '시스템'); }); }); } catch (e) { console.error(e); }
    }
    // 노데이터 매칭 상품 표시(nodataId): 예전 자료는 송장이 같은 상품에 채움
    db.nodata.forEach(function (n) {
      if (n.state !== 'MATCHED' || !n.orderId) return; var o = PW.order(n.orderId); if (!o || o.items.some(function (x) { return x.nodataId === n.id; })) return;
      var x = o.items.filter(function (y) { return !y.nodataId && PW.norm(y.tracking) === PW.norm(n.tracking); })[0] || o.items.filter(function (y) { return !y.nodataId && y.state === 'ARRIVED' && y.arrivedAt === n.at; })[0];
      if (x) x.nodataId = n.id;
    });
    // 예전 자료: 재고 줄이 있는데 차감 기록(stockTaken)이 없는 주문 — 재고 배송(shipFromStock)으로 만든 것은 이미 차감됐으므로 기록만, 신청서로 불러온 것은 지금 차감
    db.orders.forEach(function (o) {
      if (o.stockTaken !== undefined || (o.type !== 'delivery' && o.type !== 'buy') || !o.items.some(function (it) { return stockKey(it); })) return;
      if (o.stockOrderId) o.stockTaken = stockWant(o); else { try { syncStock(o, '시스템'); } catch (e) { o.stockTaken = {}; } }
    });
    // 재고번호(o.stockNo): 번호 없는 재고 주문에 등록 순으로 매김
    db.orders.concat(db.deleted || []).filter(function (o) { return o.type === 'stock' && !o.stockNo; }).sort(function (a, b) { return String(a.created).localeCompare(String(b.created)) || String(a.id).localeCompare(String(b.id)); })
      .forEach(function (o) { db.seq.stock = (db.seq.stock || 0) + 1; o.stockNo = 'S' + String(o.created || '').slice(2, 4) + String(db.seq.stock).padStart(5, '0'); });
    // 예전 시험 자료의 구매비용 줄 코드(PRO·FEE·CN)를 비용 팝업이 읽는 코드로(4차 q2 표1-12: 팝업을 열어 그대로 저장하면 현지배송비가 빠지던 것)
    if (!db.buyLineFix) {
      db.buyLineFix = true; var MAP = { PRO: 'BUY_PRO', FEE: 'BUY_FEE', CN: 'BUY_LOCAL' };
      db.orders.concat(db.merged || [], db.deleted || []).forEach(function (o) { (o.charges || []).forEach(function (c) {
        if (c.type !== 'BUY') return; var fx = +c.fx || +db.settings.fx.CNY || 0;
        (c.lines || []).forEach(function (l) { if (!MAP[l.code]) return; l.code = MAP[l.code]; if (l.cny == null && fx > 0) l.cny = Math.round((+l.amount || 0) / fx * 100) / 100; if (l.code === 'BUY_FEE' && l.pct == null) { var m = /(\d+(?:\.\d+)?)\s*%/.exec(l.name || ''); if (m) l.pct = +m[1]; } });
      }); });
    }
    if (!db.stockTempFix) { db.stockTempFix = true; db.orders.forEach(function (o) { if (o.status === 'TEMP' && hasStockLine(o)) { try { syncStock(o, '시스템'); } catch (e) { console.error(e); } } }); }
    if (!db.seedOrder2) { try { seed2(db); } catch (e) { console.error(e); db.seedOrder2 = true; } }
  });
  /* 샘플 주문 실사 예시(대표 지시 12/6, 주문 현황 '실사 촬영' 칸): 입고된 샘플 상품마다 택배 박스 사진 2~5장 — 한 번만, 사진이 빈 줄만.
     서버(vm, document 없음)와 실제 가입 회원(id 가 m+숫자 아님)의 주문은 건드리지 않음. 입고예정 상품은 비워 둠('없음' 표시 확인용) */
  PW.ensure(function (db) {
    if (db._boxPhoto1 || db.seedOrder2 !== true || typeof document === 'undefined') return;
    var n = 0, BOX = 'https://postwing.co.kr/img/sample/box';
    db.orders.forEach(function (o) {
      if (!/^m\d+$/.test(o.memberId || '')) return;
      (o.items || []).forEach(function (it) {
        if (!it.state || it.state === 'WAIT' || (it.photos || []).length) return;
        var k = 2 + (n % 4), s = n % 5; it.photos = []; n++;
        for (var j = 0; j < k; j++) it.photos.push(BOX + (((s + j) % 5) + 1) + '.svg');
      });
    });
    if (n) { db._boxPhoto1 = true; PW.save(); }   // 처음 자료를 만드는 도중(주문 0건)에는 표시하지 않고 다음 차례에 채움
  });
  /* 샘플 화물의 옛 가짜 실사 그림('실사 사진(가짜)' 글자 svg)은 박스 사진 뒤에 섞여 어색해서 뺌(프론트 요청 12/6) — 한 번만, 브라우저 샘플 자료만 */
  PW.ensure(function (db) {
    if (db._fakePhoto1 || !db._boxPhoto1 || typeof document === 'undefined') return;
    var FAKE = encodeURIComponent('실사 사진(가짜)'), cut = 0;
    (db.packages || []).forEach(function (p) {
      if (!/^m\d+$/.test(p.memberId || '') || !(p.photos || []).length) return;
      var keep = p.photos.filter(function (u) { return !(typeof u === 'string' && u.indexOf('data:image/svg+xml') === 0 && u.indexOf(FAKE) > 0); });
      cut += p.photos.length - keep.length; p.photos = keep;
    });
    db._fakePhoto1 = true; PW.save(); void cut;
  });
  /* 예시 회원 test2(이준호)의 출고완료 예시 주문 1건(대표님이 출고완료 운송장 표시를 보시려 함, 12/6) — 한 번만, 브라우저 샘플 자료만. PW2600001 과 같은 흐름 */
  PW.ensure(function (db) {
    if (db._m2OutDone1 || !db._boxPhoto1 || typeof document === 'undefined') return;
    var m = PW.member('m2'); if (!m || m.loginId !== 'test2') { db._m2OutDone1 = true; return; }
    var realSave = PW.save, realNow = PW.now, clock = null, ago = U().ago, id = null, BOX = 'https://postwing.co.kr/img/sample/box';
    PW.save = function () {}; PW.now = function () { return clock || realNow(); };
    try {
      clock = ago(8, 9, 30);
      id = PW.createOrder({ type: 'delivery', memberId: 'm2', centerId: 'WH', methodId: 'SEA', autoPay: false, centerMemo: '',
        receiver: { kind: m.kind, nameKo: m.name, nameEn: m.nameEn, phone: m.phone, pccc: m.pccc, bizNo: m.bizNo, zip: m.zip, addr: m.addr, memo: '부재 시 문 앞' },
        items: [{ shop: 'Taobao', shopOrderNo: '', tracking: 'YT5520466120', carrier: '圆通(YTO)', name: '블루투스 스피커', nameEn: 'Bluetooth speaker', category: '전자기기', hs: '', qty: 1, price: 159, color: '블랙', size: '', url: '', img: '' },
          { shop: 'Taobao', shopOrderNo: '', tracking: 'YT5520466121', carrier: '圆通(YTO)', name: '데스크 매트', nameEn: 'Desk mat', category: '생활용품', hs: '', qty: 2, price: 32, color: '그레이', size: '80x40', url: '', img: '' }],
        addons: [] }, true);
      if (id) {
        clock = ago(7, 14, 10); PW.scanInbound({ tracking: 'YT5520466120', weight: 1.1, rack: 'A-006', worker: '王芳', carrier: '圆通(YTO)', photos: [BOX + '1.svg', BOX + '3.svg', BOX + '4.svg'] });
        clock = ago(7, 14, 20); PW.scanInbound({ tracking: 'YT5520466121', weight: 0.9, rack: 'A-006', worker: '王芳', carrier: '圆通(YTO)', photos: [BOX + '2.svg', BOX + '5.svg'] });
        clock = ago(6, 10, 0); PW.startPack(id, '王芳'); PW.addCharge(id, { type: 'SHIP', boxes: [{ w: 2.2, l: 45, wd: 35, h: 20 }], actor: '王芳' });
        clock = ago(5, 11, 0); PW.pay(id, { method: 'bank', actor: '관리자', depositor: '이준호' });
        clock = ago(4, 16, 0); PW.scanOut(id, { krTracking: '684021955302', krCarrier: 'CJ대한통운', worker: '李强' }); PW.shipOut(id, '관리자');
      }
    } catch (e) { console.error(e); } finally { PW.save = realSave; PW.now = realNow; }
    db._m2OutDone1 = id || true; PW.save();
  });
  /* 예시 주문 상품의 쇼핑몰 오더번호(타오바오식 19자리 예시 숫자, 12/6) — 임시저장(TEMP) 뺀 예시 주문의 빈 칸만, 한 번만, 브라우저 샘플 자료만 */
  PW.ensure(function (db) {
    if (db._shopOrderNo1 || !db._m2OutDone1 || typeof document === 'undefined') return;
    var n = 0;
    db.orders.forEach(function (o) {
      if (o.status === 'TEMP' || !/^m\d+$/.test(o.memberId || '')) return;
      (o.items || []).forEach(function (it) { if (!it.shopOrderNo) { it.shopOrderNo = '338921' + String(4507712638841 + n * 104729); n++; } });
    });
    db._shopOrderNo1 = true; PW.save();
  });
  /* test2 출고완료 예시 첫 상품: 긴 옵션명·실사 6장(대표 지시 12/6 — 긴 글자·사진 4장 넘을 때 화면 확인용) — 한 번만, 브라우저 샘플 자료만 */
  PW.ensure(function (db) {
    if (db._m2Long1 || typeof db._m2OutDone1 !== 'string' || typeof document === 'undefined') return;
    var o = PW.order(db._m2OutDone1), it = o && o.items[0], BOX = 'https://postwing.co.kr/img/sample/box';
    if (it && o.memberId === 'm2') {
      it.color = '红色,黑色 / 빨강, 파랑색 혼합 2세트'; it.size = '大号 L (가로 30cm)';
      var pk = db.packages.filter(function (p) { return p.orderId === o.id && PW.norm(p.tracking) === PW.norm(it.tracking); })[0];
      var six = [1, 2, 3, 4, 5, 1].map(function (k) { return BOX + k + '.svg'; });
      if (pk) { pk.photos = six; it.photos = []; } else it.photos = six;
    }
    db._m2Long1 = true; PW.save();
  });
})(typeof window !== 'undefined' ? window : globalThis);
