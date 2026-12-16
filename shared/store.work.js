/* 포스트윙 공용 확장 — 작업(7차 d1_admin): 경쟁 솔루션 대조(tools/out/qa/r7/g2_네오티.md)에서 빠진 기능의 자료·규칙
   store.js 가 PW.EXT 로 불러온다(node 에서는 따로 require).
   주문에 얹는 칸
     o.packing = { boxes:[{no, items:[{idx, qty}], w, l, wd, h}], pallets:[{no, boxes:[박스 no…], l, wd, h, w, label}], at, by, stale }
       — 박스별 상품 담기·파렛트. 배송비(SHIP) 청구가 있으면 o.boxes(store.js 의 박스 저장, [{w,l,wd,h}])와 박스 수가 같아야 하고,
         그때 o.boxes[i] 에 no·items 를 덧붙인다(기존 칸은 그대로 — 꼴을 깨지 않는 확장).
     it.errKind / it.errHist = [{at, by, kind, memo}]  — 실사 오류 표준 8종과 상품별 오류 기록(it.errReason 은 그대로 종류 이름)
   회원에 얹는 칸
     m.senders = [{id, name, phone, zip, addr, always, at}]  — 운송장 발송자(셀러 상호) · always 하나만 상시 적용
     m.favHs   = [{id(통관품목 id), at}]                     — 자주 쓰는 HS·통관품목(최대 20)
   비용 건에 얹는 칸
     c.pointUsed, c.pointAfterCoupon — 포인트 결제 사용(쿠폰처럼 금액을 줄임) */
(function (root) {
  'use strict';
  var PW = root.PW; if (!PW) return;
  var U = function () { return PW._; };
  var fail = function (why) { return { ok: false, why: why }; };
  var r2 = function (x) { return Math.round((+x || 0) * 100) / 100; };
  var int0 = function (x) { var n = Math.floor(+x); return isFinite(n) && n > 0 ? n : 0; };

  PW.ensure(function (db) {
    (db.members || []).forEach(function (m) { if (!m.senders) m.senders = []; if (!m.favHs) m.favHs = []; });
  });

  /* =========================================================
     1. 오늘 할 일(관리자 첫 화면) — 건수 모음. 0 건인 칸도 돌려주고 숨김은 화면이 정한다
     PW.todoCounts() → [{key, group, label, tip(마우스 설명), n, go:{id, params}}]
     ========================================================= */
  PW.todoCounts = function () {
    var db = PW.db, today = PW.today(), act = PW.activeOrders ? PW.activeOrders() : db.orders;
    var st = function (list) { return act.filter(function (o) { return list.indexOf(o.status) >= 0; }).length; };
    var waitItems = 0; act.forEach(function (o) { if (['REQ', 'IN_PROG'].indexOf(o.status) >= 0) waitItems += (o.items || []).filter(function (i) { return i.state === 'WAIT'; }).length; });
    var arrivedToday = (db.packages || []).filter(function (p) { return String(p.at || '').slice(0, 10) === today; }).length;
    var rackWait = PW.needRack ? act.filter(function (o) { return PW.needRack(o); }).length : 0;
    var inq = PW.openInquiries ? PW.openInquiries().length : 0;
    var dep = (db.depositReqs || []).filter(function (r) { return r.state === 'WAIT'; }).length;
    var nd = (db.nodata || []).filter(function (n) { return n.state === 'OPEN'; }).length;
    var o = function (state) { return { id: 'order/all', params: { state: state } }; };
    return [
      { key: 'inWait', group: '입고', label: '입고 예정', tip: '접수된 주문 가운데 아직 아무것도 도착하지 않은 주문(송장 ' + waitItems + '개)', n: act.filter(function (o) { return o.status === 'REQ' && PW.wareState(o) === '입고예정'; }).length, go: { id: 'order/all', params: { state: 'REQ', ware: 'WAIT' } } },   // 12/16: 카드 숫자와 눌러서 나오는 목록 건수를 같은 기준(주문 건수)으로
      { key: 'inToday', group: '입고', label: '오늘 도착', tip: '오늘 입고 스캔한 송장 수', n: arrivedToday, go: { id: 'rack/log', params: { from: today, to: today } } },
      { key: 'rackWait', group: '입고', label: '랙 지정 대기', tip: '센터에 도착했고 랙을 아직 정하지 않은 주문', n: rackWait, go: o('IN_PROG') },
      { key: 'errIn', group: '오류', label: '오류입고', n: st(['ERR_IN']), go: o('ERR_IN') },
      { key: 'notArr', group: '오류', label: '미도착', n: st(['NOT_ARRIVED']), go: o('NOT_ARRIVED') },
      { key: 'nodata', group: '오류', label: '노데이터', n: nd, go: { id: 'order/nodata', params: {} } },
      { key: 'hold', group: '오류', label: '출고보류', n: st(['HOLD']), go: o('HOLD') },
      { key: 'inDone', group: '포장·출고', label: '포장 기다림', tip: '입고완료 주문', n: st(['IN_DONE']), go: o('IN_DONE') },
      { key: 'pack', group: '포장·출고', label: '포장중', n: st(['PACK']), go: o('PACK') },
      { key: 'outWait', group: '포장·출고', label: '출고할 것', tip: '결제완료 주문', n: st(['PAID']), go: o('PAID') },
      { key: 'outReady', group: '포장·출고', label: '출고대기', tip: '출고대기 주문', n: st(['OUT_READY']), go: o('OUT_READY') },
      { key: 'payWait', group: '돈', label: '결제대기', n: st(['PAY_WAIT']), go: o('PAY_WAIT') },
      { key: 'extraWait', group: '돈', label: '추가비용 결제대기', n: st(['EXTRA_WAIT']), go: o('EXTRA_WAIT') },
      { key: 'depWait', group: '돈', label: '입금 확인 대기', n: dep, go: { id: 'order/pay', params: { st: 'WAITBANK' } } },
      { key: 'buyQuote', group: '구매·반품', label: '구매견적', n: st(['BUY_QUOTE']), go: o('BUY_QUOTE') },
      { key: 'buyPaid', group: '구매·반품', label: '구매할 것', tip: '구매대행 결제완료 주문', n: st(['BUY_PAID']), go: o('BUY_PAID') },
      { key: 'retReq', group: '구매·반품', label: '반품신청', n: st(['RET_REQ']), go: o('RET_REQ') },
      { key: 'retPaid', group: '구매·반품', label: '반품할 것', tip: '반품 결제완료 주문', n: st(['RET_PAID']), go: o('RET_PAID') },
      { key: 'stockReq', group: '구매·반품', label: '재고신청', n: st(['STOCK_REQ']), go: o('STOCK_REQ') },
      { key: 'inquiry', group: '문의', label: '1:1문의 미답변', n: inq, go: { id: 'member/inquiry', params: {} } }
    ];
  };

  /* =========================================================
     2. 포장작업 — 박스별 상품 담기 · 박스 치수·무게·CBM · 파렛트
     ========================================================= */
  PW.PACK_STATES = ['IN_DONE', 'PACK', 'PAY_WAIT', 'PAID', 'OUT_READY', 'ERR_IGN', 'IN_PROG'];
  var shipCharged = function (o) { return (o.charges || []).some(function (c) { return c.type === 'SHIP' && (c.state === 'WAIT' || c.state === 'PAID'); }); };
  PW.boxMark = function (o, no) { return (o && o.id ? o.id : o) + '-' + no; };   // 박스 마킹번호(주문번호-박스번호)
  PW.palletMark = function (o, no) { return (o && o.id ? o.id : o) + '-P' + no; };
  /* 지금 포장 명세(없으면 o.boxes 로 만든 것). 배송비가 청구되어 박스 수가 같으면 치수·무게는 청구한 박스(o.boxes) 값을 쓴다 */
  PW.packOf = function (o) {
    if (typeof o === 'string') o = PW.order(o); if (!o) return { boxes: [], pallets: [], saved: false };
    var ob = o.boxes || [], pk = o.packing, out;
    if (pk && (pk.boxes || []).length) {
      var same = ob.length === pk.boxes.length;
      out = { saved: true, at: pk.at || '', by: pk.by || '', stale: !!pk.stale || (shipCharged(o) && !same),
        boxes: pk.boxes.map(function (b, i) { var src = same ? ob[i] : b; return { no: b.no || i + 1, items: (b.items || []).map(function (x) { return { idx: +x.idx, qty: +x.qty || 0 }; }), w: +src.w || 0, l: +src.l || 0, wd: +src.wd || 0, h: +src.h || 0 }; }),
        pallets: (pk.pallets || []).map(function (p, i) { return { no: p.no || i + 1, boxes: (p.boxes || []).slice(), l: +p.l || 0, wd: +p.wd || 0, h: +p.h || 0, w: +p.w || 0, label: p.label || '' }; }) };
    } else {
      out = { saved: false, at: '', by: '', stale: false, pallets: [],
        boxes: ob.map(function (b, i) { return { no: b.no || i + 1, items: (b.items || (ob.length === 1 ? o.items.map(function (it, k) { return { idx: k, qty: +it.qty || 0 }; }) : [])).map(function (x) { return { idx: +x.idx, qty: +x.qty || 0 }; }), w: +b.w || 0, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0 }; }) };
    }
    return out;
  };
  /* 상품 줄 idx 가 박스에 담긴 수량 합 */
  PW.packedQty = function (pk, idx) { return (pk.boxes || []).reduce(function (s, b) { return s + (b.items || []).filter(function (x) { return +x.idx === +idx; }).reduce(function (a, x) { return a + (+x.qty || 0); }, 0); }, 0); };
  /* 검사만: {ok, why, warn:[…]} — 담은 수량이 신청 수량을 넘거나, 박스 번호가 겹치거나, 파렛트에 없는 박스가 있으면 거부 */
  PW.checkPacking = function (o, pk) {
    if (typeof o === 'string') o = PW.order(o); if (!o) return fail('주문 없음');
    var boxes = (pk && pk.boxes) || [], pallets = (pk && pk.pallets) || [], warn = [];
    if (!boxes.length) return fail('박스를 한 개 이상 만들어 주십시오');
    if (boxes.length > 200) return fail('박스는 200개까지입니다');
    var nos = {}, bad = '';
    boxes.forEach(function (b, i) {
      var no = int0(b.no) || i + 1; if (nos[no]) bad = bad || ('박스 번호 ' + no + ' 이(가) 겹칩니다'); nos[no] = 1;
      ['w', 'l', 'wd', 'h'].forEach(function (k) { if (+b[k] < 0) bad = bad || (no + '번 박스의 무게·치수는 0 이상으로 적어 주십시오'); });
      (b.items || []).forEach(function (x) { if (!o.items[+x.idx]) bad = bad || (no + '번 박스에 없는 상품 줄이 있습니다'); if (!(+x.qty >= 0) || Math.floor(+x.qty) !== +x.qty) bad = bad || (no + '번 박스의 수량은 0 이상의 정수로 적어 주십시오'); });
    });
    if (bad) return fail(bad);
    o.items.forEach(function (it, i) {
      var q = PW.packedQty({ boxes: boxes }, i), want = +it.qty || 0;
      if (q > want) bad = bad || ((it.name || it.nameEn || (i + 1) + '번 상품') + ' 담은 수량 ' + q + '개가 신청 수량 ' + want + '개보다 많습니다');
      else if (q < want && it.state !== 'DISCARD') warn.push((it.name || it.nameEn || (i + 1) + '번 상품') + ' ' + (want - q) + '개 덜 담음');
    });
    if (bad) return fail(bad);
    var inPal = {};
    pallets.forEach(function (p, i) {
      var pn = int0(p.no) || i + 1;
      ['w', 'l', 'wd', 'h'].forEach(function (k) { if (+p[k] < 0) bad = bad || ('파렛트 ' + pn + '의 무게·치수는 0 이상으로 적어 주십시오'); });
      (p.boxes || []).forEach(function (bn) { bn = +bn; if (!nos[bn]) bad = bad || ('파렛트 ' + pn + '에 없는 박스(' + bn + '번)가 있습니다'); if (inPal[bn]) bad = bad || (bn + '번 박스가 파렛트 두 곳에 들어 있습니다'); inPal[bn] = pn; });
    });
    if (bad) return fail(bad);
    if (pallets.length) { var loose = Object.keys(nos).filter(function (n) { return !inPal[n]; }); if (loose.length) warn.push('파렛트에 안 실은 박스: ' + loose.join(', ')); }
    return { ok: true, warn: warn };
  };
  /* 저장: PW.savePacking(orderId, {boxes, pallets}, actor) → {ok, why, warn, dimsLocked}
     - 배송비가 청구(결제대기·결제완료)된 주문은 박스 수를 바꿀 수 없고, 치수·무게는 청구한 값 그대로(배송비용에서 다시 잼)
     - 입고완료 주문은 포장중으로 넘김. 상태판의 「포장중」 */
  PW.savePacking = function (orderId, pk, actor) {
    var o = PW.order(orderId); if (!o) return fail('주문 없음');
    if (o.type === 'stock') return fail('재고 주문은 포장작업을 하지 않습니다');
    if (PW.PACK_STATES.indexOf(o.status) < 0) return fail(PW.STATUS(o.status) + ' 주문은 포장작업을 할 수 없습니다');
    var c = PW.checkPacking(o, pk); if (!c.ok) return c;
    var boxes = pk.boxes.map(function (b, i) { return { no: int0(b.no) || i + 1, items: (b.items || []).filter(function (x) { return +x.qty > 0; }).map(function (x) { return { idx: +x.idx, qty: +x.qty }; }), w: r2(b.w), l: r2(b.l), wd: r2(b.wd), h: r2(b.h) }; });
    var charged = shipCharged(o), locked = false;
    if (charged) {
      if ((o.boxes || []).length !== boxes.length) return fail('배송비가 청구된 주문은 박스 수(' + (o.boxes || []).length + '개)를 바꿀 수 없습니다. 배송비용을 리셋한 뒤 다시 담아 주십시오');
      boxes.forEach(function (b, i) { var x = o.boxes[i]; if (['w', 'l', 'wd', 'h'].some(function (k) { return r2(b[k]) && r2(b[k]) !== r2(x[k]); })) locked = true; b.w = +x.w || 0; b.l = +x.l || 0; b.wd = +x.wd || 0; b.h = +x.h || 0; });
    }
    var pallets = (pk.pallets || []).map(function (p, i) { return { no: int0(p.no) || i + 1, boxes: (p.boxes || []).map(Number), l: r2(p.l), wd: r2(p.wd), h: r2(p.h), w: r2(p.w), label: String(p.label || '') }; });
    o.packing = { boxes: boxes, pallets: pallets, at: PW.now(), by: actor || '관리자', stale: false };
    if (charged) o.boxes.forEach(function (b, i) { b.no = boxes[i].no; b.items = boxes[i].items.map(function (x) { return { idx: x.idx, qty: x.qty }; }); });
    else if (boxes.length) o.boxCount = boxes.length;
    U().log(o, actor || '관리자', '포장작업 저장 / 박스 ' + boxes.length + '개' + (pallets.length ? ' · 파렛트 ' + pallets.length + '개' : '') + ' / ' + boxes.map(function (b) { return '#' + b.no + ' ' + b.items.reduce(function (s, x) { return s + x.qty; }, 0) + '개'; }).join(', '));
    if (o.status === 'IN_DONE') PW.setStatus(o.id, 'PACK', actor || '관리자', { noSave: true, notify: false });
    PW.save(); return { ok: true, warn: c.warn, dimsLocked: locked, boxes: boxes.length, pallets: pallets.length };
  };
  /* 박스·파렛트 합계: {boxN, palletN, qty, w, cbm} (파렛트 치수가 있으면 파렛트 CBM 합, 없으면 박스 CBM 합) */
  PW.packSum = function (pk) {
    var s = { boxN: (pk.boxes || []).length, palletN: (pk.pallets || []).length, qty: 0, w: 0, cbm: 0, palletCbm: 0 };
    (pk.boxes || []).forEach(function (b) { s.qty += (b.items || []).reduce(function (a, x) { return a + (+x.qty || 0); }, 0); s.w += +b.w || 0; s.cbm += PW.cbm(b); });
    (pk.pallets || []).forEach(function (p) { s.palletCbm += PW.cbm(p); });
    s.w = r2(s.w); s.cbm = Math.round(s.cbm * 1000) / 1000; s.palletCbm = Math.round(s.palletCbm * 1000) / 1000; return s;
  };
  /* 배송비(SHIP) 청구 때 o.boxes 를 새로 쓰므로, 포장 명세가 있으면 박스 번호·담은 상품을 다시 붙인다(박스 수가 다르면 명세를 「다시 담기 필요」로) */
  var baseAddCharge = PW.addCharge;
  PW.addCharge = function (orderId, c) {
    var o = PW.order(orderId), ptBack = [];
    if (o && c && c.type === 'SHIP') (o.charges || []).forEach(function (x) { if (x.type === 'SHIP' && x.state === 'WAIT' && x.pointUsed > 0) ptBack.push(x); });
    ptBack.forEach(function (x) { refundPoint(o, x, c.actor || '관리자', '운임 재청구'); });
    var r = baseAddCharge.apply(this, arguments);
    o = PW.order(orderId);
    if (o && c && c.type === 'SHIP' && o.packing && (o.packing.boxes || []).length && r && r.ok !== false) {
      var pk = o.packing, ob = o.boxes || [];
      if (ob.length === pk.boxes.length) { ob.forEach(function (b, i) { b.no = pk.boxes[i].no; b.items = (pk.boxes[i].items || []).map(function (x) { return { idx: x.idx, qty: x.qty }; }); pk.boxes[i].w = +b.w || 0; pk.boxes[i].l = +b.l || 0; pk.boxes[i].wd = +b.wd || 0; pk.boxes[i].h = +b.h || 0; }); pk.stale = false; }
      else { pk.stale = true; U().log(o, c.actor || '관리자', '포장 명세 다시 담기 필요 (포장 ' + pk.boxes.length + '박스 · 배송비 ' + ob.length + '박스)'); }
      PW.save();
    }
    return r;
  };
  /* 포장명세(인보이스) 엑셀 줄 — 중·한 병기. 같은 박스의 상품이 여러 줄이어도 박스번호 칸을 매 줄 채운다(네오티 샘플의 칸 밀림 버그를 고친 꼴)
     PW.packingRows(orderIds) → [[머리글…], [줄…], …] */
  PW.PACKING_HEAD = ['주문번호 订单号', '사서함 会员号', '파렛트 托盘', '파렛트 부피 托盘体积(cm)', '파렛트 CBM 托盘方数', '박스번호 箱号', '품번 小码', '영문명 英文名', '중문명 中文名', '한글명 韩文名', '색상/사이즈 颜色/尺码', '바코드 条码', '수량 数量', '박스 부피 体积(cm)', 'CBM 方数', '중량 重量(kg)', '상품 링크 链接', '이미지 링크 图片链接'];
  var cItem = function (it) { var l = (PW.db.settings || {}).customsItems || []; return (it.customsId && l.filter(function (c) { return c.id === it.customsId; })[0]) || (it.hs && l.filter(function (c) { return c.hs === it.hs; })[0]) || null; };
  PW.packingRows = function (orderIds) {
    var rows = [PW.PACKING_HEAD.slice()], dim = function (b) { return (+b.l || 0) + '*' + (+b.wd || 0) + '*' + (+b.h || 0); };
    (orderIds || []).map(function (id) { return typeof id === 'string' ? PW.order(id) : id; }).filter(Boolean).forEach(function (o) {
      var pk = PW.packOf(o), m = PW.member(o.memberId) || {};
      var palOf = function (no) { return (pk.pallets || []).filter(function (p) { return (p.boxes || []).indexOf(+no) >= 0; })[0]; };
      var boxes = pk.boxes.length ? pk.boxes : [{ no: 1, items: o.items.map(function (it, k) { return { idx: k, qty: +it.qty || 0 }; }), w: 0, l: 0, wd: 0, h: 0 }];
      boxes.forEach(function (b) {
        var p = palOf(b.no), lines = (b.items || []).length ? b.items : [{ idx: -1, qty: 0 }];
        lines.forEach(function (x) {
          var it = o.items[x.idx] || {}, ci = cItem(it) || {};
          rows.push([o.id, m.box || '', p ? PW.palletMark(o, p.no) : '', p ? dim(p) : '', p ? Math.round(PW.cbm(p) * 1000) / 1000 : '', PW.boxMark(o, b.no), it.proNo ? String(it.proNo) : (x.idx >= 0 ? o.id + '-' + (x.idx + 1) : ''),
            it.nameEn || '', it.nameCn || ci.nameCn || '', it.name || ci.name || '', [it.color, it.size].filter(Boolean).join(' / '), it.barcode || '', x.qty || 0, dim(b), Math.round(PW.cbm(b) * 1000) / 1000, +b.w || 0, it.url || '', it.img || '']);
        });
      });
    });
    return rows;
  };

  /* =========================================================
     2-1. 위해 매니페스트 · 인보이스/패킹(매니·인패킹) — 아름·네오티 엑셀 양식의 칸 자리·글자 그대로(정답지: 「위해 매니페스트 양식」 시트, INVOICE·PACKING·PACKING PRO 시트)
     상태는 바꾸지 않는다(아름 fnExcelDown 과 같음). 돌려주는 시트 = {name, rows:[[칸…]…], merges:['A1:Y1', …]} — 관리자 ADM.xlsxBook 에 그대로 넣는다
     표시(마크): 회원 단위로 묶음. 회원에 m.mark 가 있으면 그것, 없으면 사서함번호(m.box), 그것도 없으면 아이디
     opt = { shipDate:'YYYY-MM-DD'(선적예정일, 기본 오늘), departDate:'YYYY-MM-DD'(광주출발날짜, 없으면 빈칸), shipper:'글'(없으면 설정 company.shipperEn, 그것도 없으면 빈칸) }
     ========================================================= */
  var INP = {
    r2: function (x) { return Math.round((+x || 0) * 100) / 100; },
    comma: function (n, dec) { var s = (+n || 0).toFixed(dec || 0), p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ','); return p.join('.'); },
    md: function (d) { d = String(d || ''); return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(5, 7) + '월' + d.slice(8, 10) + '일' : ''; },
    wday: function (d, zh) { d = String(d || ''); if (!/^\d{4}-\d{2}-\d{2}/.test(d)) return ''; var k = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))).getUTCDay(); return zh ? '星期' + '日一二三四五六'.charAt(k) : '일월화수목금토'.charAt(k) + '요일'; }
  };
  PW.markOf = function (m) { m = m || {}; return String(m.mark || m.box || m.loginId || m.id || '').trim(); };
  /* 주문 묶음 → 회원(마크)별 [{mark, member, orders:[…]}] — 넘겨준 순서대로 */
  var inpGroups = function (orderIds) {
    var by = {}, out = [];
    (orderIds || []).map(function (id) { return typeof id === 'string' ? PW.order(id) : id; }).filter(Boolean).forEach(function (o) {
      var m = PW.member(o.memberId) || { id: o.memberId }, k = m.id || o.memberId || '';
      if (!by[k]) { by[k] = { mark: PW.markOf(m), member: m, orders: [] }; out.push(by[k]); }
      if (by[k].orders.indexOf(o) < 0) by[k].orders.push(o);
    });
    return out;
  };
  /* 주문의 박스(포장 명세 → 없으면 o.boxes → 없으면 상품 전체를 담은 박스 1개). 담은 상품이 하나도 없으면 첫 박스에 상품 전체를 담은 것으로 본다 */
  var inpBoxes = function (o) {
    var pk = PW.packOf(o), live = function (i) { var it = o.items[i]; return it && it.state !== 'DISCARD'; };
    var all = o.items.map(function (it, k) { return { idx: k, qty: +it.qty || 0 }; }).filter(function (x) { return live(x.idx) && x.qty > 0; });
    var boxes = (pk.boxes.length ? pk.boxes : [{ no: 1, items: [], w: 0, l: 0, wd: 0, h: 0 }]).map(function (b) { return { no: b.no, w: +b.w || 0, l: +b.l || 0, wd: +b.wd || 0, h: +b.h || 0, items: (b.items || []).filter(function (x) { return live(x.idx) && +x.qty > 0; }) }; });
    if (!boxes.some(function (b) { return b.items.length; })) boxes[0].items = all;
    return { boxes: boxes, pallets: pk.pallets || [] };
  };
  var inpItem = function (o, idx) {
    var it = o.items[idx] || {}, ci = cItem(it) || {};
    return { code: it.proNo ? String(it.proNo) : o.id + '-' + (idx + 1), line: o.id + '-' + (idx + 1), en: it.nameEn || ci.nameEn || '', cn: it.nameCn || ci.nameCn || '', ko: it.name || ci.name || '',
      hs: String(it.hs || ci.hs || '').replace(/\D/g, ''), price: +it.price || 0, url: it.url || '', img: it.img || '' };
  };
  /* 회원(마크) 하나의 합계: 박스 수·무게·CBM(박스마다 소수 둘째 자리로 반올림한 값의 합 — PACKING PRO 의 方数 합과 같게)·파렛트 수 */
  var inpSum = function (g) {
    var s = { ct: 0, kg: 0, cbm: 0, pallet: 0, pcs: 0, amt: 0 };
    g.orders.forEach(function (o) {
      var b = inpBoxes(o); s.pallet += b.pallets.length;
      b.boxes.forEach(function (x) { s.ct++; s.kg += x.w; s.cbm += INP.r2(PW.cbm(x)); x.items.forEach(function (y) { s.pcs += +y.qty || 0; s.amt += (+y.qty || 0) * ((o.items[y.idx] || {}).price || 0); }); });
    });
    s.kg = INP.r2(s.kg); s.cbm = INP.r2(s.cbm); s.amt = INP.r2(s.amt); return s;
  };
  PW.MANIFEST_WH_HEAD = ['광주출발날짜', 'SHIPPER', 'CONSIGNEE', '표시', '빠레트', '颜色', '배송 업체', 'C/T', 'KG', 'CBM', '내용물 (연락처)', '中文品名', '결재방식', '담당자 연락처', '청구금액(해운비)', '청구금액 (비엘비)', '청구금액 (CO)', '추가금액', 'BAF', '주소', '运单号件数', '发货地', '出货星期', '发货方抬头', '收货方地址'];
  var inpShipper = function (opt) { return opt && opt.shipper != null && String(opt.shipper).trim() !== '' ? String(opt.shipper).trim() : String(((PW.db.settings || {}).company || {}).shipperEn || '').trim(); };
  var consigneeOf = function (m) { return String(m.bizNameEn || m.nameEn || m.bizName || m.name || '').trim(); };
  var enAddrOf = function (m) { return String(m.bizAddrEn || m.addrEn || '').trim(); };
  /* 위해 매니페스트(시트 1장, 25칸 A~Y). 1줄 제목 · 2줄 선적예정일·요일 · 3줄 머리글 · 마크마다 1줄 · 맨 아래 TOTAL(빠레트·C/T·KG·CBM 합)
     채우는 칸: 광주출발날짜(opt.departDate, 첫 줄에만·아래로 합침) · SHIPPER(opt.shipper 또는 설정, 첫 줄·합침) · CONSIGNEE(회원 영문 상호 → 영문 이름) · 표시(마크)
       · 빠레트(파렛트 수, 0 이면 빈칸) · C/T(박스 수) · KG(박스 무게 합) · CBM(박스 CBM 합) · 내용물(한글 품명) · 中文品名 · 담당자 연락처(담당자 휴대폰 → 회원 전화)
       · 주소(회원 우편번호·주소) · 出货星期(선적예정일의 요일, 첫 줄·합침) · 收货方地址(회원 영문 사업자 주소 → 영문 주소)
     빈칸으로 두는 칸과 까닭:
       颜色·배송 업체 — 위해 창고가 짐에 붙이는 색 표시·국내 배송 업체를 정하는 자료가 우리 주문에 없음
       결재방식 — 정답지는 「한국」(한국 쪽 결제)인데 우리 자료에 결제 지역을 가르는 칸이 없음
       청구금액(해운비)·(비엘비)·(CO)·추가금액·BAF — 선사·포워더가 매기는 금액이라 출고 전에는 정해지지 않음(포스트윙 고객 청구액과 다름)
       运单号件数·发货地·发货方抬头 — 선사 운송장 번호·발송지·발송인 명의는 선적 때 정해짐(정답지도 빈칸) */
  PW.shipManifestRows = function (orderIds, opt) {
    opt = opt || {}; var shipDate = opt.shipDate || PW.today(), groups = inpGroups(orderIds), N = PW.MANIFEST_WH_HEAD.length;
    var blank = function () { var r = []; for (var i = 0; i < N; i++) r.push(''); return r; };
    var t1 = blank(); t1[0] = 'M  A  N  I  F  E  S  T';
    var t2 = blank(); t2[0] = '선적예정일:'; t2[1] = INP.md(shipDate); t2[2] = INP.wday(shipDate);
    var rows = [t1, t2, PW.MANIFEST_WH_HEAD.slice()], tot = { pallet: 0, ct: 0, kg: 0, cbm: 0 };
    groups.forEach(function (g, gi) {
      var s = inpSum(g), m = g.member, ko = [], cn = [];
      g.orders.forEach(function (o) { o.items.forEach(function (it, i) { if (it.state === 'DISCARD') return; var x = inpItem(o, i); if (x.ko && ko.indexOf(x.ko) < 0) ko.push(x.ko); if (x.cn && cn.indexOf(x.cn) < 0) cn.push(x.cn); }); });
      var r = blank();
      if (gi === 0) { r[0] = INP.md(opt.departDate); r[1] = inpShipper(opt); r[22] = INP.wday(shipDate, true); }
      r[2] = consigneeOf(m); r[3] = g.mark; r[4] = s.pallet || ''; r[7] = s.ct; r[8] = s.kg || ''; r[9] = s.cbm || '';
      r[10] = ko.join(', '); r[11] = cn.join(', '); r[13] = String(m.managerPhone || m.phone || '').trim();
      r[19] = [m.zip ? '(' + m.zip + ')' : '', m.addr || ''].filter(Boolean).join(' '); r[24] = enAddrOf(m);
      rows.push(r); tot.pallet += s.pallet; tot.ct += s.ct; tot.kg += s.kg; tot.cbm += s.cbm;
    });
    var t = blank(); t[0] = 'TOTAL'; t[4] = tot.pallet; t[7] = tot.ct; t[8] = INP.r2(tot.kg); t[9] = INP.r2(tot.cbm); rows.push(t);
    var merges = ['A1:Y1', 'M2:Y2'], n = groups.length;
    if (n > 1) ['A', 'B', 'U', 'V', 'W'].forEach(function (c) { merges.push(c + '4:' + c + (3 + n)); });
    /* 서류 서식(관리자 ADM.xlsxBook 이 읽음): 제목·머리글·표 테두리, 가로 인쇄 한 쪽 폭 */
    return { name: '위해 매니페스트 양식', rows: rows, merges: merges, title: ['A1'], head: ['A3:Y3'], border: ['A3:Y' + rows.length], print: { landscape: true, fitWidth: true }, marks: groups.map(function (g) { return g.mark; }), total: { pallet: tot.pallet, ct: tot.ct, kg: INP.r2(tot.kg), cbm: INP.r2(tot.cbm) } };
  };
  /* 인보이스·패킹(마크마다 엑셀 1개, 시트 3장 INVOICE · PACKING · PACKING PRO) → [{mark, memberId, orderIds, invoice, packing, pro, total}]
     INVOICE·PACKING 위쪽 서식(1~19줄)은 정답지 자리 그대로: ① Shipper(opt·설정) ⑧ 선적예정일 + 주문번호 ② 회원 영문 상호·사업자번호 / 영문 주소 / 전화·이메일
       ③ SAME AS ABOVE ④ Port of loading(주문 센터 주소) ⑤ INCHON,KOREA ⑦ Sailing on or about(G16, 선적예정일)
     품목 줄(20줄부터): 주문 상품 줄마다 Mark · 품번(小码) · 영문 품명 · HS CODE · 인증보유 · 수량 「N PCS」 · 단가 「x(￥)」 · 금액 「y(￥)」(PACKING 은 수량까지)
       — 수량은 박스에 담은 수량 합(포장 명세가 없으면 신청 수량)
     그 아래 TOTAL 줄, 한 줄 띄고 비용 줄(이 마크 주문에 청구된 국제 배송비용과 그 부가서비스 줄, 금액 「n(￦)」)
     PACKING PRO: 박스마다 箱号(주문번호-박스번호)·小码·品番(주문번호-상품줄)·英文名·中文名·数量·体积(cm 「L * W * H」)·方数(CBM)·重量(kg)·链接·이미지 링크.
       같은 박스의 둘째 상품 줄부터 箱号·体积·方数·重量 칸을 비우고 위 칸과 합침. 맨 아래 数量·方数·重量 합
     빈칸으로 두는 칸과 까닭: 인증보유(KC 등 인증 보유 여부 자료 없음) · ⑨ L/C · ⑩ L/C issuing bank · ⑪ Remarks · ⑥ Carrier(선적 때 정해짐, 정답지도 빈칸) · Shipper(설정이 없으면) */
  PW.INVOICE_HEAD = ['⑫ Mark and numbers', '⑬ Description of Goods', 'HS CODE', '인증보유', '⑭ Quantity', '⑮ unit-prics', '⑯ Amount'];
  PW.PACKING_PRO_HEAD = ['箱号(화물)', '小码(품번)', '品番(품번)', '英文名(영문명)', '中文名(중문명)', '数量(수량)', '体积(부피 cm)', '方数(CBM)', '重量(중량 kg)', '链接(URL)', '链接(URL)'];
  PW.inPackBooks = function (orderIds, opt) {
    opt = opt || {}; var shipDate = opt.shipDate || PW.today(), shipper = inpShipper(opt);
    return inpGroups(orderIds).map(function (g) {
      var m = g.member, s = inpSum(g), lines = [], fees = [], feeBy = {}, ports = [];
      var addFee = function (name, amt) { name = String(name || '').trim(); if (!name) return; if (!(name in feeBy)) { feeBy[name] = fees.length; fees.push([name, 0]); } fees[feeBy[name]][1] += Math.round(+amt || 0); };
      g.orders.forEach(function (o) {
        var c = PW.center ? PW.center(o.centerId) : null; if (c && c.addr && ports.indexOf(c.addr) < 0) ports.push(c.addr);
        var q = {}; inpBoxes(o).boxes.forEach(function (b) { b.items.forEach(function (x) { q[x.idx] = (q[x.idx] || 0) + (+x.qty || 0); }); });
        o.items.forEach(function (it, i) { if (q[i] > 0) { var x = inpItem(o, i); x.qty = q[i]; lines.push(x); } });
        (o.charges || []).forEach(function (ch) { if (ch.type !== 'SHIP' || (ch.state !== 'WAIT' && ch.state !== 'PAID')) return; addFee('배송비용', ch.calc ? ch.calc.ship : ch.amount); (ch.lines || []).forEach(function (l) { addFee(l.name, l.amount); }); });
      });
      var make = function (kind) {
        var inv = kind === 'INVOICE', rows = [], merges = [], L = function () { return ['', '', '', '', '', '', '', '', '', '', '', '']; }, put = function (r, c, v) { while (rows.length < r) rows.push(L()); rows[r - 1]['ABCDEFGHIJKL'.indexOf(c)] = v; };
        put(1, 'A', inv ? 'COMMERCIAL INVOICE' : 'PACKING LIST');
        put(2, 'A', '① Shipper / Exporter'); put(2, 'G', '⑧ No. & date of invoice');
        put(3, 'A', shipper); put(3, 'G', inv ? shipDate + '   ' + g.orders.map(function (o) { return o.id; }).join(', ') : shipDate);
        put(4, 'G', '⑨ No. & date of L/C');
        put(6, 'A', '② For account & risk of Messers'); put(6, 'G', '⑩ L/C issuing bank');
        put(7, 'A', [consigneeOf(m), m.bizNo || ''].filter(Boolean).join(' '));
        put(8, 'A', enAddrOf(m));
        put(9, 'G', '⑪ Remarks');
        put(10, 'A', [String(m.managerPhone || m.phone || '').replace(/\D/g, ''), m.email || ''].filter(Boolean).join('   '));
        put(11, 'A', '③ Notify party'); put(12, 'A', 'SAME AS ABOVE');
        put(13, 'A', '④ Port of loading'); put(13, 'D', '⑤ Final destination');
        put(14, 'A', ports.join(' / ')); put(14, 'D', 'INCHON,KOREA');
        put(15, 'A', '⑥ Carrier'); put(15, 'D', '⑦ Sailing on or about');
        put(16, 'G', shipDate);
        put(17, 'A', '⑫ Mark and numbers'); put(17, 'D', '⑬ Description of Goods'); put(17, 'G', 'HS CODE');
        if (inv) { put(17, 'H', '인증보유'); put(17, 'I', '⑭ Quantity'); put(17, 'J', '⑮ unit-prics'); put(17, 'K', '⑯ Amount'); }
        else { put(17, 'H', '⑭ Quantity'); put(17, 'I', '⑮ Gross-Weight'); put(17, 'K', '⑯ Measurement'); }
        put(18, 'A', 'of PKGS'); put(18, 'D', String(s.pcs));
        if (inv) { put(18, 'I', String(s.ct)); put(18, 'K', INP.comma(s.amt, 2)); } else { put(18, 'H', String(s.ct)); put(18, 'I', s.kg); put(18, 'K', s.cbm); }
        put(19, 'A', '');
        merges.push('A2:F2', 'A3:F3', 'G3:L3', 'G4:L4', 'A5:F5', 'G5:L5', 'G6:L6', 'A7:F7', 'G7:L7', 'A8:F8', 'G8:L8', 'A9:F9', 'G9:L9', 'A10:F10', 'G10:L10', 'A11:F11', 'G12:L12', 'A13:C13', 'A14:C14', 'D14:F14', 'G14:L14', 'A15:C15', 'A16:F16', 'G16:I16', 'J16:L16', 'D17:F17', 'K17:L17', 'A18:C18', 'D18:F18', 'B19:K19');
        if (!inv) merges.push('I17:J17', 'I18:J18');
        var r = 20;
        lines.forEach(function (x) {
          put(r, 'B', g.mark); put(r, 'C', x.code); put(r, 'D', x.en); put(r, 'G', x.hs);
          if (inv) { put(r, 'I', x.qty + ' PCS'); put(r, 'J', INP.r2(x.price) + '(￥)'); put(r, 'K', INP.r2(x.qty * x.price) + '(￥)'); } else put(r, 'H', x.qty + ' PCS');
          merges.push('D' + r + ':F' + r, 'K' + r + ':L' + r); if (!inv) merges.push('I' + r + ':J' + r); r++;
        });
        put(r, 'B', 'TOTAL'); put(r, 'C', s.ct + ' CTNS');
        if (inv) { put(r, 'I', s.pcs + ' PCS'); put(r, 'K', INP.comma(s.amt, 2) + '(￥)'); } else { put(r, 'H', s.pcs + ' PCS'); put(r, 'I', s.kg + ' kg'); put(r, 'K', s.cbm + ' CBM'); }
        merges.push('D' + r + ':F' + r); r += 2;
        fees.forEach(function (f) { put(r, 'B', f[0]); put(r, 'F', INP.comma(f[1]) + '(￦)'); merges.push('B' + r + ':E' + r, 'F' + r + ':H' + r, 'I' + r + ':L' + r); r++; });
        merges.push('A1:L1', 'A6:F6');   // 제목을 표 가운데에 · ② 칸이 좁아 네 줄로 접히지 않게(정답지는 둘 다 한 칸)
        return { name: kind, rows: rows, merges: merges, title: ['A1'], head: ['A17:L17'], border: ['A2:L' + rows.length], heights: { 3: 30, 7: 30, 8: 30, 14: 36 }, print: { fitWidth: true } };
      };
      var pro = [PW.PACKING_PRO_HEAD.slice()], pm = [], tq = 0, tc = 0, tw = 0;
      g.orders.forEach(function (o) {
        inpBoxes(o).boxes.forEach(function (b) {
          var start = pro.length + 1, cbm = INP.r2(PW.cbm(b)); tc += cbm; tw += b.w;
          (b.items.length ? b.items : [{ idx: -1, qty: 0 }]).forEach(function (y, k) {
            var x = y.idx >= 0 ? inpItem(o, y.idx) : { code: '', line: '', en: '', cn: '', url: '', img: '' }; tq += +y.qty || 0;
            pro.push([k ? '' : PW.boxMark(o, b.no), x.code, x.line, x.en, x.cn, +y.qty || 0, k ? '' : b.l + ' * ' + b.wd + ' * ' + b.h, k ? '' : cbm, k ? '' : INP.r2(b.w), x.url, x.img]);
          });
          var end = pro.length; if (end > start) ['A', 'G', 'H', 'I'].forEach(function (c) { pm.push(c + start + ':' + c + end); });
        });
      });
      pro.push(['', '', '', '', '', tq, '', INP.r2(tc), INP.r2(tw), '', '']);
      return { mark: g.mark, memberId: g.member.id || '', orderIds: g.orders.map(function (o) { return o.id; }), invoice: make('INVOICE'), packing: make('PACKING'), pro: { name: 'PACKING PRO', rows: pro, merges: pm, head: ['A1:K1'], border: ['A1:K' + pro.length], print: { landscape: true, fitWidth: true } },
        total: { ct: s.ct, pcs: s.pcs, kg: s.kg, cbm: s.cbm, amt: s.amt } };
    });
  };

  /* =========================================================
     3. 실사 오류 표준 8종 + 상품별 오류 기록 (네오티 실사등록 TrkPhoto_W 오류내용 이름 그대로)
     ========================================================= */
  PW.ERR_KINDS = ['수량오류', '색상오류', '상품/부품부족', '파손오류', '트래킹번호중복', '제품불일치', '포장불량', '사이즈오류'];
  PW.ERR_KINDS_ZH = { '수량오류': '数量错误', '색상오류': '颜色错误', '상품/부품부족': '商品/配件不足', '파손오류': '破损', '트래킹번호중복': '单号重复', '제품불일치': '货不对板', '포장불량': '包装不良', '사이즈오류': '尺码错误' };
  /* 옛 글자(작업자 화면 4종 등) → 표준 이름 */
  PW.ERR_KIND_OLD = { '파손': '파손오류', '수량 부족': '수량오류', '수량부족': '수량오류', '다른 상품': '제품불일치', '기타 이상': '' };
  PW.errKindOf = function (s) { s = String(s || '').trim(); if (PW.ERR_KINDS.indexOf(s) >= 0) return s; return Object.prototype.hasOwnProperty.call(PW.ERR_KIND_OLD, s) ? PW.ERR_KIND_OLD[s] : ''; };
  /* PW.markItemError(orderId, idx, {kind, memo, photos, worker, moveOrder, notify}) → {ok, why}
     kind 는 8종 중 하나(필수, 옛 글자는 바꿔 받음). 기록은 it.errHist 에 쌓이고, 오류 표시 자체는 공용 PW.markError 그대로 */
  PW.markItemError = function (orderId, idx, q) {
    q = q || {}; var o = PW.order(orderId), it = o && o.items[+idx];
    if (!it) return fail('상품 없음');
    var kind = PW.errKindOf(q.kind);
    if (!kind) return fail('오류 종류를 골라 주십시오 (' + PW.ERR_KINDS.join('·') + ')');
    var memo = String(q.memo || '').trim();
    var r = PW.markError(o.id, +idx, { reason: kind, memo: memo, photos: q.photos, worker: q.worker, moveOrder: q.moveOrder, notify: q.notify });
    if (!r || r.ok === false) return r;
    o = PW.order(orderId); it = o.items[+idx];
    it.errKind = kind; it.errHist = (it.errHist || []).concat([{ at: PW.now(), by: q.worker || '관리자', kind: kind, memo: memo }]);
    PW.save(); return { ok: true, kind: kind };
  };
  /* 오류 기록 모음(관리자 「오류 기록」 표): [{orderId, idx, name, at, by, kind, memo, state}] 최근 것부터 */
  PW.errorHistory = function (filter) {
    filter = filter || {}; var out = [];
    PW.db.orders.forEach(function (o) { (o.items || []).forEach(function (it, i) {
      var h = it.errHist || []; if (!h.length && it.errReason) h = [{ at: it.arrivedAt || o.updated || '', by: '', kind: PW.errKindOf(it.errReason) || it.errReason, memo: it.errMemo || '' }];
      h.forEach(function (x) { if (filter.kind && x.kind !== filter.kind) return; out.push({ orderId: o.id, idx: i, name: it.name || it.nameEn || '', tracking: it.tracking || '', memberId: o.memberId, at: x.at, by: x.by, kind: x.kind, memo: x.memo, state: it.state, resolved: it.errResolved || '' }); });
    }); });
    return out.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  };

  /* =========================================================
     4. 회원별 운송장 발송자(셀러 상호) — 상시 적용 하나
     ========================================================= */
  var memberOf = function (id) { return PW.member(id); };
  PW.senders = function (memberId) { var m = memberOf(memberId); return m ? (m.senders || []) : []; };
  PW.saveSender = function (memberId, s, actor) {
    var m = memberOf(memberId); if (!m) return fail('회원 없음'); s = s || {};
    var name = String(s.name || '').trim(), phone = String(s.phone || '').trim(), addr = String(s.addr || '').trim(), zip = String(s.zip || '').trim();
    if (!name) return fail('발송자 이름(상호)을 적어 주십시오');
    if (!/^[0-9\-+ ]{8,20}$/.test(phone)) return fail('발송자 연락처를 숫자로 적어 주십시오');
    if (!addr) return fail('발송자 주소를 적어 주십시오');
    if (zip && !/^\d{5}$/.test(zip)) return fail('우편번호는 숫자 5자리입니다');
    m.senders = m.senders || [];
    var row = s.id ? m.senders.filter(function (x) { return x.id === s.id; })[0] : null;
    if (s.id && !row) return fail('발송자 정보를 찾지 못했습니다');
    if (!row) { if (m.senders.length >= 10) return fail('발송자는 10개까지 등록할 수 있습니다'); row = { id: U().uid('snd'), at: PW.now() }; m.senders.push(row); }
    row.name = name; row.phone = phone; row.zip = zip; row.addr = addr; row.by = actor || '관리자';
    if (s.always) m.senders.forEach(function (x) { x.always = x === row; }); else if (s.always === false) row.always = false;
    PW.save(); return { ok: true, id: row.id };
  };
  PW.setSenderAlways = function (memberId, senderId) {
    var m = memberOf(memberId); if (!m) return fail('회원 없음');
    if (senderId && !(m.senders || []).some(function (x) { return x.id === senderId; })) return fail('발송자 정보를 찾지 못했습니다');
    (m.senders || []).forEach(function (x) { x.always = !!senderId && x.id === senderId; }); PW.save(); return { ok: true };
  };
  PW.delSender = function (memberId, senderId) {
    var m = memberOf(memberId); if (!m) return fail('회원 없음'); var n = (m.senders || []).length;
    m.senders = (m.senders || []).filter(function (x) { return x.id !== senderId; }); if (m.senders.length === n) return fail('발송자 정보를 찾지 못했습니다');
    PW.save(); return { ok: true };
  };
  /* 운송장에 찍을 발송자: 주문에 고른 발송자(o.senderId) → 회원의 상시 적용 → 없으면 null(회사 기본) */
  PW.senderFor = function (o) {
    if (typeof o === 'string') o = PW.order(o); var m = o && memberOf(o.memberId); if (!m) return null;
    var l = m.senders || [];
    return (o.senderId && l.filter(function (x) { return x.id === o.senderId; })[0]) || l.filter(function (x) { return x.always; })[0] || null;
  };

  /* =========================================================
     5. 자주 쓰는 HS·통관품목(회원별, 최대 20)
     ========================================================= */
  PW.FAV_HS_MAX = 20;
  var customsItem = function (id) { return ((PW.db.settings || {}).customsItems || []).filter(function (c) { return c.id === id; })[0]; };
  PW.favHs = function (memberId) { var m = memberOf(memberId); return m ? (m.favHs || []).map(function (f) { var c = customsItem(f.id); return c ? { id: c.id, at: f.at, cat: c.cat, name: c.name, nameEn: c.nameEn, nameCn: c.nameCn, hs: c.hs, listOk: c.listOk } : null; }).filter(Boolean) : []; };
  PW.addFavHs = function (memberId, customsId) {
    var m = memberOf(memberId); if (!m) return fail('회원 없음');
    var c = customsItem(customsId); if (!c) return fail('품목을 골라 주십시오');
    m.favHs = m.favHs || [];
    if (m.favHs.some(function (f) { return f.id === customsId; })) return fail('이미 등록한 품목입니다');
    if (m.favHs.length >= PW.FAV_HS_MAX) return fail('자주 쓰는 품목은 ' + PW.FAV_HS_MAX + '개까지 등록할 수 있습니다');
    m.favHs.push({ id: customsId, at: PW.now() }); PW.save(); return { ok: true };
  };
  PW.delFavHs = function (memberId, ids) {
    var m = memberOf(memberId); if (!m) return fail('회원 없음'); ids = [].concat(ids || []);
    if (!ids.length) return fail('삭제할 품목을 선택하십시오.');
    m.favHs = (m.favHs || []).filter(function (f) { return ids.indexOf(f.id) < 0; }); PW.save(); return { ok: true };
  };

  /* =========================================================
     6. 재고 엑셀 대량등록(관리자) — 한 줄 = 상품 한 줄. 같은 회원·센터·묶음번호 줄은 재고 신청 한 건으로
     ========================================================= */
  PW.STOCK_XLS_HEAD = ['사서함번호', '센터', '상품명', '영문상품명', '바코드번호', '수량', '단가(¥)', '트래킹번호', '택배사', '색상', '사이즈', '통관품목(이름 또는 HS)', '묶음번호', '센터 요청사항'];
  PW.stockBulkCheck = function (rows) {
    var S = PW.db.settings || {}, centers = S.centers || [], items = S.customsItems || [], lines = [], groups = {};
    (rows || []).forEach(function (r, i) {
      r = (r || []).map(function (v) { return String(v == null ? '' : v).trim(); });
      if (!r.some(Boolean)) return;
      var why = [], m = PW.memberByBox(r[0]) || PW.db.members.filter(function (x) { return x.loginId === r[0]; })[0];
      if (!m) why.push('사서함번호(또는 아이디) 「' + r[0] + '」 회원이 없습니다');
      var c = centers.filter(function (x) { return x.id === r[1] || x.name === r[1] || x.name.replace(/\s*센터$/, '') === r[1] || x.code === r[1]; })[0] || (!r[1] ? centers[0] : null);
      if (!c) why.push('센터 「' + r[1] + '」 가 없습니다');
      if (!r[2] && !r[3]) why.push('상품명을 적어 주십시오');
      var qty = +r[5]; if (!(qty >= 1) || Math.floor(qty) !== qty) why.push('수량은 1 이상의 정수로 적어 주십시오');
      var price = r[6] === '' ? 0 : +r[6]; if (!(price >= 0)) why.push('단가는 0 이상 숫자로 적어 주십시오');
      var ci = r[11] ? items.filter(function (x) { return x.name === r[11] || x.hs === r[11] || (x.cat + '> ' + x.name) === r[11]; })[0] : null;
      if (r[11] && !ci) why.push('통관품목 「' + r[11] + '」 을(를) 찾지 못했습니다');
      var key = (m ? m.id : '?') + '|' + (c ? c.id : '?') + '|' + (r[12] || '');
      var line = { row: i + 1, ok: !why.length, why: why.join(' / '), key: key, memberId: m ? m.id : '', box: m ? m.box : r[0], member: m ? m.name : '', centerId: c ? c.id : '', center: c ? c.name : r[1], memo: r[13] || '',
        item: { name: r[2] || r[3], nameEn: r[3] || r[2], barcode: r[4], qty: qty, price: price, tracking: r[7], carrier: r[8], color: r[9], size: r[10], category: ci ? ci.name : '', hs: ci ? ci.hs : '', customsId: ci ? ci.id : '' } };
      lines.push(line); if (line.ok) groups[key] = 1;
    });
    var bad = lines.filter(function (l) { return !l.ok; }).length;
    return { ok: lines.length > 0 && !bad, lines: lines, bad: bad, groups: Object.keys(groups).length, why: !lines.length ? '등록할 줄이 없습니다' : bad ? bad + '줄에 고칠 것이 있습니다' : '' };
  };
  PW.stockBulkRegister = function (rows, actor) {
    var chk = PW.stockBulkCheck(rows); if (!chk.ok) return { ok: false, why: chk.why, check: chk };
    var by = {}, order = [];
    chk.lines.forEach(function (l) { if (!by[l.key]) { by[l.key] = { memberId: l.memberId, centerId: l.centerId, memo: [], items: [] }; order.push(l.key); } by[l.key].items.push(l.item); if (l.memo) by[l.key].memo.push(l.memo); });
    var made = [];
    order.forEach(function (k) { var g = by[k], r = PW.requestStock({ memberId: g.memberId, centerId: g.centerId, items: g.items, memo: g.memo.filter(function (v, i, a) { return a.indexOf(v) === i; }).join(' / '), actor: actor || '관리자' });
      if (r && r.ok) { var o = PW.order(r.id); if (o) { U().log(o, actor || '관리자', '재고 엑셀 대량등록 (' + g.items.length + '줄)'); } made.push({ id: r.id, stockNo: r.stockNo, lines: g.items.length }); } });
    PW.save(); return { ok: true, made: made, count: made.length, lines: chk.lines.length };
  };

  /* =========================================================
     7. 포인트를 결제에 쓰기(공용 함수만 — 화면은 고객 화면 몫)
     PW.usePoint(memberId, orderId, chargeId, point, actor) → {ok, used, amount, free}
     PW.unusePoint(orderId, chargeId, actor) → {ok, amount}
     규칙: 결제 전(WAIT)·일부 결제 안 된 비용만 · 한 비용 건에 한 번(바꾸려면 되돌린 뒤 다시) · 비용 금액·보유 포인트를 넘지 못함 · PW.POINT_MIN 이상
           비용 취소(리셋)·운임 재청구 때 쓴 포인트는 돌려줌
     ========================================================= */
  PW.POINT_MIN = 1;
  PW.pointUsable = function (memberId, orderId, chargeId) {
    var m = memberOf(memberId), o = PW.order(orderId), ch = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
    if (!m || !o || !ch || o.memberId !== m.id || ch.state !== 'WAIT' || ch.paidPart > 0 || ch.pointUsed > 0) return 0;
    return Math.max(0, Math.min(m.point || 0, ch.amount || 0));
  };
  function refundPoint(o, ch, actor, why) {
    var m = memberOf(o.memberId), pt = +ch.pointUsed || 0; if (!m || !(pt > 0)) return 0;
    m.point = (m.point || 0) + pt;
    PW.db.points.push({ id: U().uid('pt'), at: PW.now(), memberId: m.id, amount: pt, balance: m.point, memo: '결제 사용 포인트 돌려줌 · ' + why + ' (' + o.id + ' ' + (PW.CHARGE_TYPE[ch.type] || ch.type) + ')', by: actor || '시스템', orderId: o.id, chargeId: ch.id, kind: 'USE_BACK' });
    U().log(o, actor || '시스템', (PW.CHARGE_TYPE[ch.type] || ch.type) + ' 포인트 사용 ' + pt + 'P 돌려줌 (' + why + ')');
    ch.pointUsed = 0; delete ch.pointAfterCoupon; return pt;
  }
  PW.usePoint = function (memberId, orderId, chargeId, point, actor) {
    var m = memberOf(memberId), o = PW.order(orderId); point = Math.floor(+point || 0);
    if (!m) return fail('회원 없음');
    if (!o || o.memberId !== m.id) return fail('주문 없음');
    var ch = (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
    if (!ch) return fail('비용 건이 없습니다');
    if (ch.state !== 'WAIT') return fail('결제 전인 비용에만 포인트를 쓸 수 있습니다');
    if (ch.paidPart > 0) return fail('일부 결제된 비용에는 포인트를 쓸 수 없습니다');
    if (ch.pointUsed > 0) return fail('이미 포인트를 쓴 비용입니다. 되돌린 뒤 다시 적용해 주십시오');
    if (!(point >= PW.POINT_MIN)) return fail('사용할 포인트를 ' + PW.POINT_MIN + 'P 이상 적어 주십시오');
    if (point > (m.point || 0)) return fail('포인트가 모자랍니다 (현재 ' + (m.point || 0) + 'P)');
    if (point > ch.amount) return fail('비용 금액(' + PW.won(ch.amount) + ')보다 많이 쓸 수 없습니다');
    m.point = (m.point || 0) - point;
    PW.db.points.push({ id: U().uid('pt'), at: PW.now(), memberId: m.id, amount: -point, balance: m.point, memo: '결제 사용 (' + o.id + ' ' + (PW.CHARGE_TYPE[ch.type] || ch.type) + ')', by: actor || '회원', orderId: o.id, chargeId: ch.id, kind: 'USE' });
    var before = ch.amount; ch.pointUsed = point; ch.pointAfterCoupon = !!ch.couponId; ch.amount = before - point;
    U().refreshFees(o);
    U().log(o, actor || '회원', (PW.CHARGE_TYPE[ch.type] || ch.type) + ' 포인트 사용 ' + point + 'P ' + PW.won(before) + ' → ' + PW.won(ch.amount));
    PW.save(); return { ok: true, used: point, amount: ch.amount, free: ch.amount === 0, point: m.point };
  };
  PW.unusePoint = function (orderId, chargeId, actor) {
    var o = PW.order(orderId), ch = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
    if (!ch || !(ch.pointUsed > 0)) return fail('포인트를 쓴 비용이 아닙니다');
    if (ch.state !== 'WAIT') return fail('결제 전인 비용만 포인트 사용을 되돌릴 수 있습니다');
    if (ch.paidPart > 0) return fail('일부 결제된 비용은 포인트 사용을 되돌릴 수 없습니다');
    var pt = ch.pointUsed; ch.amount = ch.amount + pt; refundPoint(o, ch, actor || '회원', '사용 취소');
    U().refreshFees(o); PW.save(); return { ok: true, amount: ch.amount, back: pt };
  };
  /* 쿠폰 되돌리기는 금액을 쿠폰 전 값(origAmount)으로 되돌린다 → 쿠폰 뒤에 쓴 포인트는 다시 빼 준다 */
  if (PW.unuseCoupon) {
    var baseUnuse = PW.unuseCoupon;
    PW.unuseCoupon = function (orderId, chargeId) {
      var r = baseUnuse.apply(this, arguments), o = PW.order(orderId), ch = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0];
      if (r && r.ok && ch) { ch.pointAfterCoupon = false; r.amount = ch.amount; }   // 9차(s4): 포인트를 뺀 금액은 기본 unuseCoupon 이 이미 계산(origAmount = 할인 전)
      return r;
    };
  }
  /* 비용 취소(리셋) 때 쓴 포인트를 돌려줌 */
  var baseCancelCharge = PW.cancelCharge;
  PW.cancelCharge = function (orderId, chargeId, actor, memo) {
    var o = PW.order(orderId), ch = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0], pt = ch && ch.state === 'WAIT' ? +ch.pointUsed || 0 : 0;
    var r = baseCancelCharge.apply(this, arguments);
    if (pt > 0 && r && r.ok !== false) { o = PW.order(orderId); var c2 = o && (o.charges || []).filter(function (x) { return x.id === chargeId; })[0]; if (o) { refundPoint(o, c2 || ch, actor || '관리자', '비용 취소'); PW.save(); } }
    return r;
  };
})(typeof window !== 'undefined' ? window : globalThis);
