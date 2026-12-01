/* 마이페이지 > 주문 신청 현황 (아름 구성: 상태 건수판 6묶음 → 검색 → 목록) */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  MY.head('#top', '주문 신청 현황');

  /* 건수판: [묶음 이름, 아이콘, [[열쇠, 이름], …]]. 열쇠는 상태 코드 또는 OLD30 · STOCK_ALL · STOCK_SHIP */
  var BOARD = [
    ['구매대행', 'ph-shopping-cart', [['BUY_QUOTE', '구매견적'], ['BUY_PAY_WAIT', '결제대기'], ['BUY_PAID', '결제완료'], ['BUY_DONE', '구매완료'], ['BUY_FINAL', '구매최종완료']]],
    ['배송대행', 'ph-truck', [['TEMP', '임시저장'], ['REQ', '접수신청']]],
    ['입/출고', 'ph-sign-out', [['IN_PROG', '입고처리중'], ['IN_DONE', '입고완료'], ['PACK', '포장준비중'], ['PAY_WAIT', '결제대기'], ['PAID', '결제완료'], ['OUT_READY', '출고대기'], ['OUT_DONE', '출고완료'], ['EXTRA_WAIT', '추가비용 결제대기'], ['EXTRA_PAID', '추가비용 결제완료'], ['OLD30', '출고완료 30일 후']]],
    ['오류', 'ph-x-circle', [['ERR_IN', '오류입고'], ['ERR_IGN', '오류무시'], ['HOLD', '출고보류'], ['CANCEL', '신청취소'], ['NOT_ARRIVED', '미도착'], ['CN_HOLD', '중국창고 임시보류']]],
    ['반품관리', 'ph-arrows-clockwise', [['RET_REQ', '반품신청'], ['RET_PAY_WAIT', '결제대기'], ['RET_PAID', '결제완료'], ['RET_DONE', '반품완료'], ['REFUND_DONE', '환불완료']]],
    ['재고관리', 'ph-package', [['STOCK_ALL', '재고전체내역'], ['STOCK_REQ', '재고신청'], ['STOCK_ERR', '오류입고'], ['STOCK_IN', '입고완료'], ['STOCK_READY', '사용가능'], ['STOCK_OUT', '재고소진'], ['STOCK_SHIP', '재고배송내역']]]
  ];
  BOARD.forEach(function (g) { g[2] = g[2].filter(function (r) { return PW.STATUS_TABLE[r[0]] || /^(OLD30|STOCK_ALL|STOCK_SHIP)$/.test(r[0]); }); });
  /* 상태 글자는 관리자와 같은 공용 이름표(MY.stLabel)로 맞춤. 위 표의 이름은 공용 이름표가 없을 때만 쓰임 */
  BOARD.forEach(function (g) { g[2].forEach(function (r) { if (r[0] === 'OLD30') r[1] = '출고완료 30일후'; else if (PW.STATUS_TABLE[r[0]]) r[1] = MY.stLabel(r[0]); }); });
  var TRK_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED'];
  var state = '', showOld = false, openRows = {}, openGroup = {}, crit = {};
  var qs = UI.qs('s'); if (qs && BOARD.some(function (g) { return g[2].some(function (r) { return r[0] === qs; }); })) state = qs;

  /* ---------- 검색 칸 채우기 ---------- */
  var TYPES = PW.ORDER_TYPE || { delivery: '배송대행', buy: '구매대행' };
  $('#sType').insertAdjacentHTML('beforeend', Object.keys(TYPES).map(function (k) { return '<option value="' + E(k) + '">' + E(TYPES[k]) + '</option>'; }).join(''));
  $('#sState').insertAdjacentHTML('beforeend', BOARD.map(function (g) {
    return '<optgroup label="' + E(g[0]) + '">' + g[2].map(function (r) { return '<option value="' + r[0] + '">' + E(r[1]) + '</option>'; }).join('') + '</optgroup>';
  }).join(''));
  $('#dest').insertAdjacentHTML('beforeend', Object.keys(MY.DEST).map(function (k) { return '<option value="' + k + '">' + E(MY.DEST[k]) + '</option>'; }).join(''));
  $('#sState').value = state;

  function days(o) { var at = o.shippedAt || o.updated || o.created; return (Date.now() - new Date(at.replace(' ', 'T')).getTime()) / 864e5; }
  function isOld30(o) { return o.status === 'OUT_DONE' && days(o) > 30; }
  function inState(key, o) {
    if (key === 'OLD30') return isOld30(o);
    if (key === 'OUT_DONE') return o.status === 'OUT_DONE' && !isOld30(o);
    if (key === 'STOCK_ALL') return o.type === 'stock';
    if (key === 'STOCK_SHIP') return o.type !== 'stock' && o.items.some(function (i) { return i.stockOrderId; });
    return o.status === key;
  }
  function typeOf(o) { return o.type || 'delivery'; }
  function kind(o) { return PW.orderKind ? PW.orderKind(o) : (o.type === 'buy' ? '구매대행' : '배송대행'); }
  function orderUrl(o) { return 'order.html?id=' + encodeURIComponent(o.id); }
  function ctmsText(o) { var r = o.receiver || {}; return r.kind === 'biz' ? '사업자' : '개인'; }
  function noTracking(o) { return o.type !== 'buy' && TRK_OPEN.indexOf(o.status) >= 0 && o.items.some(function (i) { return !i.tracking && i.state === 'WAIT'; }); }

  function readCrit() {
    crit = { type: $('#sType').value, auto: $('#sAuto').value, from: $('#from').value, to: $('#to').value, id: $('#qId').value.trim(), trk: $('#qTrk').value.trim(),
      name: $('#qName').value.trim(), item: $('#qItem').value.trim().toLowerCase(), kr: $('#qKr').value.trim(), no: $('#qNo').value.trim(), dest: $('#dest').value };
  }
  function has(a, b) { return PW.norm(a).indexOf(PW.norm(b)) >= 0; }
  function searched(list) {
    var c = crit;
    return list.filter(function (o) {
      var day = o.created.slice(0, 10);
      if (c.type && typeOf(o) !== c.type) return false;
      if (c.auto && (o.autoPay ? '1' : '2') !== c.auto) return false;
      if (c.from && day < c.from) return false;
      if (c.to && day > c.to) return false;
      if (c.dest && MY.destType(o) !== c.dest) return false;
      if (c.id && !has(o.id, c.id)) return false;
      if (c.kr && !has(o.krTracking, c.kr)) return false;
      if (c.name && ((o.receiver || {}).nameKo + ' ' + ((o.receiver || {}).nameEn || '')).toLowerCase().indexOf(c.name.toLowerCase()) < 0) return false;
      if (c.trk && !o.items.some(function (i) { return (PW.itemTrackings ? PW.itemTrackings(i) : [i.tracking]).some(function (t) { return has(t, c.trk); }); })) return false;
      if (c.item && !o.items.some(function (i) { return ((i.name || '') + ' ' + (i.nameEn || '')).toLowerCase().indexOf(c.item) >= 0; })) return false;
      if (c.no && !o.items.some(function (i, k) { return has(MY.itemNo(o, k), c.no) || has(i.code, c.no); })) return false;
      return true;
    });
  }

  /* ---------- 건수판 ---------- */
  function renderBoard(all) {
    $('#board').innerHTML = BOARD.map(function (g, gi) {
      var hot = g[2].some(function (r) { return r[0] === state; });
      return '<div class="board__g' + (openGroup[gi] || hot ? ' is-open' : '') + '"><button type="button" class="board__h" data-group="' + gi + '"><i class="ph ' + g[1] + '" aria-hidden="true"></i>' + E(g[0]) + '<i class="ph ph-caret-down" aria-hidden="true"></i></button>' +
        g[2].map(function (r) {
          var n = all.filter(function (o) { return inState(r[0], o); }).length;
          return '<button type="button" class="board__r" data-state="' + r[0] + '" aria-pressed="' + (r[0] === state) + '"><span>' + E(r[1]) + '</span><b>' + n + '</b></button>';
        }).join('') + '</div>';
    }).join('');
  }

  /* ---------- 지금 할 일 (건수판 아래 작은 줄) ---------- */
  function reasonOf(o) {
    var r = '';
    if (o.status === 'ERR_IN') r = o.items.filter(function (it) { return it.state === 'ERR' && it.errReason; }).map(function (it) { return MY.itemName(it) + ': ' + it.errReason; }).join(' / ');
    else if (o.status === 'HOLD') r = o.holdReason || '';
    else if (o.status === 'CANCEL') r = o.cancelReason || '';
    return r ? ' · 사유: ' + E(r) : '';
  }
  function renderTodo(all) {
    var rows = [];
    all.forEach(function (o) {
      var due = PW.due(o), id = E(o.id);
      if (due > 0) rows.push('<span><b>' + UI.won(due) + '</b> 미결제 · ' + id + '</span><a class="btn btn--xs" href="pay.html?id=' + encodeURIComponent(o.id) + '">결제하기</a>');
      else if (['ERR_IN', 'NOT_ARRIVED', 'HOLD'].indexOf(o.status) >= 0) rows.push('<span><b>' + E(MY.stLabel(o.status, o)) + '</b> · ' + id + reasonOf(o) + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">' + (o.status === 'ERR_IN' ? '오류확인' : '주문보기') + '</a>');
      else if (o.status === 'CANCEL' && o.cancelReason && !PW.isOld(o)) rows.push('<span><b>신청취소</b> · ' + id + reasonOf(o) + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">주문보기</a>');
      else if (noTracking(o)) rows.push('<span>트래킹번호 미입력 · ' + id + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">주문보기</a>');
    });
    var box = $('#todo'); box.hidden = !rows.length;
    box.innerHTML = rows.map(function (r) { return '<div>' + r + '</div>'; }).join('');
  }

  /* ---------- 목록 ---------- */
  function chargeBadges(o, wm) {
    return (o.charges || []).filter(function (c) { return c.state === 'WAIT' || c.state === 'PAID'; }).map(function (c) {
      var st = c.state === 'PAID' ? '결제완료' : wm[o.id] ? '입금대기중' : '미입금';
      return '<button type="button" class="badge" data-charge="' + E(o.id) + '|' + E(c.id) + '">' + E(MY.chargeName(c)) + ' (' + (c.state === 'PAID' ? st : '<em>' + st + '</em>') + ') ' + UI.won(c.amount) + '</button>';
    }).join('');
  }
  function rowButtons(o) {
    var b = [], id = E(o.id), enc = encodeURIComponent(o.id);
    /* 견적(비용 청구)이 나오기 전: 임시저장·접수신청 건은 목록에서 바로 수정·삭제 */
    var rt = PW.canCustomerEdit ? PW.canCustomerEdit(o) : {}, billed = (o.charges || []).some(function (c) { return c.state === 'WAIT' || c.state === 'PAID'; });
    if (rt.cancel && !billed && o.type !== 'stock' && o.type !== 'return') {
      b.push('<a class="btn btn--xs is-edit" href="' + (o.status === 'TEMP' ? (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + enc : orderUrl(o)) + '"><i class="ph ph-pencil-simple" aria-hidden="true"></i> 수정</a>');
      b.push('<button type="button" class="btn btn--xs is-edit" data-del="' + id + '"><i class="ph ph-trash" aria-hidden="true"></i> 삭제</button>');
    }
    if (PW.chats(o.id).length) b.push('<a class="btn btn--xs" href="' + orderUrl(o) + '#chat">주문문의확인</a>');
    if (PW.due(o) > 0) b.push('<a class="btn btn--xs is-pay" href="pay.html?id=' + enc + '"><i class="ph ph-credit-card" aria-hidden="true"></i> 결제하기</a>');
    if (o.type !== 'buy' && o.type !== 'stock' && o.type !== 'return') b.push('<a class="btn btn--xs" href="customs.html?q=' + encodeURIComponent(o.krTracking || '') + '"><i class="ph ph-cube" aria-hidden="true"></i> 통관조회</a>');
    b.push('<a class="btn btn--xs" href="' + orderUrl(o) + '"><i class="ph ph-eye" aria-hidden="true"></i> 주문보기</a>');
    if (o.status === 'ERR_IN' || o.status === 'STOCK_ERR') b.push('<a class="btn btn--xs is-err" href="' + orderUrl(o) + '#err">오류확인</a>');
    if (o.status !== 'TEMP') b.push('<button type="button" class="btn btn--xs" data-photos="' + id + '"><i class="ph ph-camera" aria-hidden="true"></i> 실사보기</button>');
    if (o.type !== 'stock' && o.type !== 'return') b.push('<a class="btn btn--xs is-copy" href="' + (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?copy=' + enc + '"><i class="ph ph-copy" aria-hidden="true"></i> 복사</a>');
    if (MY.canBundle(o) || o.mergeReq) b.push('<button type="button" class="btn btn--xs" data-bundle="' + id + '">' + (o.mergeReq ? '묶음 신청 중' : '묶음') + '</button>');
    return b.join('');
  }
  function moreRows(o) {
    var edit = PW.canCustomerEdit ? PW.canCustomerEdit(o) : { items: TRK_OPEN.indexOf(o.status) >= 0 };
    return '<div class="orow__more"><table><thead><tr><th>번호</th><th>상품 이미지</th><th>상품명</th><th>트래킹번호<br>오더번호</th><th>색상<br>사이즈</th><th>단가(¥) × 수량 (합계)</th><th>입고상태</th></tr></thead><tbody>' + o.items.map(function (it, i) {
      var can = edit.items && it.state === 'WAIT' && o.type !== 'buy';
      var subs = (it.subTrackings || []).length ? '<br><small>Sub : ' + E(it.subTrackings.join(', ')) + '</small>' : '';
      var im = PW.safeUrl ? PW.safeUrl(it.img, 'img') : it.img;
      var sum = (+it.qty || 0) * (+it.price || 0);
      return '<tr><td>' + (i + 1) + '<br><small>' + E(MY.itemNo(o, i)) + '</small></td>' +
        '<td class="orow__pic">' + (im ? '<a href="' + E(im) + '" target="_blank" rel="noopener noreferrer"><img src="' + E(im) + '" alt="' + E(MY.itemName(it)) + '" loading="lazy"></a>' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</td>' +
        '<td>' + E(MY.itemName(it)) + (it.nameEn && it.name && it.nameEn !== it.name ? '<br><small>' + E(it.nameEn) + '</small>' : '') + '</td>' +
        '<td>' + (can ? '<span class="inl"><input type="text" value="' + E(it.tracking) + '" placeholder="트래킹번호" aria-label="트래킹번호" data-k="trk"><button type="button" class="btn btn--xs" data-save="trk|' + E(o.id) + '|' + i + '">저장</button></span>' : E(it.tracking)) + subs + '<br>' +
        (can ? '<span class="inl"><input type="text" value="' + E(it.shopOrderNo) + '" placeholder="오더번호" aria-label="오더번호" data-k="ord"><button type="button" class="btn btn--xs" data-save="ord|' + E(o.id) + '|' + i + '">저장</button></span>' : E(it.shopOrderNo)) + '</td>' +
        '<td>' + E(it.color || '-') + '<br>' + E(it.size || '-') + '</td>' +
        '<td>' + MY.fix2(it.price) + ' × ' + E(it.qty) + ' (' + MY.fix2(sum) + ')</td><td><b class="orow__ist">' + E(PW.ITEM_STATE[it.state] || it.state) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  var lastRows = [];
  function renderList(all, rows, nOld) {
    lastRows = rows;
    $('#total').textContent = 'Total : ' + rows.length;
    $('#bulkReq').hidden = !rows.some(function (o) { return o.status === 'TEMP'; });
    var tail = nOld && !state ? '<div style="text-align:center;margin-top:14px"><button type="button" class="btn btn--sm btn--line" data-old>' + (showOld ? '지난 주문 접기' : '지난 주문 ' + nOld + '건 보기') + '</button></div>' : '';
    if (!all.length) { $('#list').innerHTML = '<div class="panel empty"><b>아직 신청한 건이 없습니다</b>배송대행을 신청하면 입고부터 출고까지 여기에 표시됩니다.<br><a class="btn btn--sm" href="apply.html">배송대행 신청</a></div>'; return; }
    if (!rows.length) { $('#list').innerHTML = '<div class="olist"><div class="empty"><b>검색된 주문이 없습니다</b>상태나 검색 조건을 바꿔 보십시오.<br><button type="button" class="btn btn--sm btn--line" data-reset>조건 지우기</button></div></div>' + tail; return; }
    var wm = MY.waitMap(PW.me());
    $('#list').innerHTML = '<div class="olist"><div class="olist__h"><span>주문정보</span><span>등록일<br>처리일</span><span>상품가격</span><span>상품명</span><span>결제금액 / 운송장번호</span><span>상태</span></div>' + rows.map(function (o) {
      var first = o.items[0] || {}, r = o.receiver || {}, d = o.dest || {}, dt = MY.destType(o);
      var destSub = [d.centerName, d.bookingDate ? '입고예약 ' + d.bookingDate : ''].filter(Boolean).join(' · ');
      var day = function (v) { return E(String(v || '').slice(0, 10).replace(/-/g, '.')); };
      var price = '¥' + MY.fix2(MY.sumYuan(o)), pays = chargeBadges(o, wm);
      return '<div class="orow" data-row="' + E(o.id) + '">' +
        '<div class="oc oc-info"><div>' + (o.status === 'TEMP' ? '<input type="checkbox" data-pick="' + E(o.id) + '" aria-label="' + E(o.id) + ' 고르기"> ' : '') +
        '<a class="orow__id" href="' + orderUrl(o) + '">' + E(o.id) + '</a> <span class="oc-mute">| ' + E(MY.centerName(o)) + '(' + E(MY.methodName(o)) + ')</span></div>' +
        '<div><b>' + E(kind(o)) + '</b> <span class="oc-mute">| ' + E(MY.DEST[dt]) + (destSub ? ' · ' + E(destSub) : '') + '</span></div>' +
        '<div>' + E(r.nameKo || '') + ' <span class="oc-mute">· ' + ctmsText(o) + ' · ' + (o.autoPay ? '자동결제' : '수동결제') + '</span></div>' +
        ((o.prevOrderIds || []).length ? '<div class="oc-mute">이전 주문번호 : ' + E(o.prevOrderIds.join(', ')) + '</div>' : '') +
        '<div class="oc-m oc-mute">' + day(o.created) + ' 등록 · ' + price + '</div>' +
        '<button type="button" class="btn btn--xs orow__show" data-open="' + E(o.id) + '" aria-expanded="' + !!openRows[o.id] + '">' + (openRows[o.id] ? '상품접기' : '상품보기') + '</button></div>' +
        '<div class="oc oc-date">' + day(o.created) + '<br>' + day(o.updated || o.created) + '</div>' +
        '<div class="oc oc-price">' + price + '<small>' + MY.sumQty(o) + ' 개</small></div>' +
        '<div class="oc oc-name">' + E(MY.itemName(first)) + (o.items.length > 1 ? '<small>외 ' + (o.items.length - 1) + '건</small>' : '') + '</div>' +
        '<div class="oc oc-pay">' + (pays || '<span class="oc-mute">청구 전</span>') +
        (o.krTracking ? '<a class="orow__trk" href="track.html?q=' + encodeURIComponent(o.id) + '">' + E(o.krTracking) + '</a>' : '') + '</div>' +
        '<div class="oc oc-state"><b class="oc-st">' + E(isOld30(o) ? '출고완료 30일후' : MY.stLabel(o.status, o)) + '</b><small>' + E(MY.wareState(o)) + '</small>' +
        '<div class="orow__btns">' + rowButtons(o) + '</div></div>' +
        (openRows[o.id] ? moreRows(o) : '') + '</div>';
    }).join('') + '</div>' + tail;
  }

  function current() {
    var me = PW.me(), all = PW.myOrders(me.id);
    var base = state ? all.filter(function (o) { return inState(state, o); }) : (showOld ? all : all.filter(function (o) { return !PW.isOld(o); }));
    var nOld = state ? 0 : searched(all).length - searched(all.filter(function (o) { return !PW.isOld(o); })).length;
    return { all: all, rows: searched(base), nOld: nOld };
  }
  function render() {
    if (!PW.me()) return;
    var keep = {}; $$('.inl input', $('#list')).forEach(function (i) { var b = i.nextElementSibling; if (b) keep[b.dataset.save] = i.value; });
    var picks = $$('[data-pick]:checked', $('#list')).map(function (c) { return c.dataset.pick; });
    var c = current();
    renderBoard(c.all); renderTodo(c.all); renderList(c.all, c.rows, c.nOld);
    Object.keys(keep).forEach(function (k) { var b = $('[data-save="' + k + '"]', $('#list')); if (b && document.activeElement !== b.previousElementSibling) b.previousElementSibling.value = keep[k]; });
    picks.forEach(function (id) { var x = $('[data-pick="' + id + '"]', $('#list')); if (x) x.checked = true; });
  }

  /* ---------- CSV 다운로드 (지금 보이는 목록 그대로) ---------- */
  function csv() {
    var head = ['No', '신청구분', '주문번호', '센터', '운송방식', '출고구분', '수취인', '받을 곳', '총 수량', '총금액(위안)', '미결제(원)', '운송장번호', '입고상태', '주문상태', '처리일', '등록일'];
    var lines = [head].concat(lastRows.map(function (o, i) {
      return [i + 1, kind(o), o.id, MY.centerName(o), MY.methodName(o), o.autoPay ? '자동결제' : '수동결제', (o.receiver || {}).nameKo || '', MY.DEST[MY.destType(o)], MY.sumQty(o), MY.fix2(MY.sumYuan(o)), PW.due(o), o.krTracking || '', MY.wareState(o), isOld30(o) ? '출고완료 30일후' : MY.stLabel(o.status, o), o.updated || '', o.created];
    }));
    var text = '﻿' + lines.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = '주문신청현황_' + PW.today() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    UI.toast(lastRows.length + '건을 내려받았습니다');
  }

  /* ---------- 트래킹 관리 팝업: 입고예정 상품에 트래킹번호를 한꺼번에 ---------- */
  function trkModal() {
    var me = PW.me(), rows = [];
    PW.myOrders(me.id).forEach(function (o) {
      if (o.type === 'buy' || TRK_OPEN.indexOf(o.status) < 0) return;
      o.items.forEach(function (it, i) { if (it.state === 'WAIT') rows.push({ o: o, it: it, i: i }); });
    });
    UI.modal('트래킹 관리', !rows.length ? '<div class="empty"><b>트래킹번호를 넣을 상품이 없습니다</b>입고예정 상품이 있으면 여기에 나옵니다.</div>'
      : '<div class="trk-wrap"><table class="trk-tbl"><thead><tr><th>상품번호</th><th>상품명</th><th>수량</th><th>상품상태</th><th>트래킹번호</th></tr></thead><tbody>' + rows.map(function (r) {
        return '<tr><td>' + E(MY.itemNo(r.o, r.i)) + '</td><td>' + E(MY.itemName(r.it)) + '</td><td>' + E(r.it.qty) + '</td><td>' + E(PW.ITEM_STATE[r.it.state]) + '</td>' +
          '<td><span class="inl"><input type="text" value="' + E(r.it.tracking) + '" placeholder="트래킹번호" aria-label="트래킹번호"><button type="button" class="btn btn--xs" data-save="trk|' + E(r.o.id) + '|' + r.i + '">트래킹저장</button></span></td></tr>';
      }).join('') + '</tbody></table></div>').addEventListener('click', onSave);
  }
  function onSave(e) {
    var b = e.target.closest('[data-save]'); if (!b) return;
    var p = b.dataset.save.split('|'), input = b.previousElementSibling, v = input.value.trim(), r;
    if (p[0] === 'trk') r = PW.setItemTracking(p[1], +p[2], v, '회원');
    else r = PW.setItemField(p[1], +p[2], 'shopOrderNo', v, '회원');
    UI.toast(r.ok ? (p[0] === 'trk' ? '트래킹번호를 저장했습니다' : '오더번호를 저장했습니다') + (r.linked ? ' · 먼저 도착한 화물과 연결했습니다' : '') : '저장하지 못했습니다. ' + (r.why || ''));
  }

  /* ---------- 움직임 ---------- */
  $('#board').addEventListener('click', function (e) {
    var g = e.target.closest('[data-group]'), s = e.target.closest('[data-state]');
    if (g) { openGroup[g.dataset.group] = !g.parentNode.classList.contains('is-open'); g.parentNode.classList.toggle('is-open'); return; }
    if (!s) return;
    state = state === s.dataset.state ? '' : s.dataset.state; $('#sState').value = state; render();
  });
  $('#search').addEventListener('submit', function () { state = $('#sState').value; readCrit(); render(); });
  $('#sState').addEventListener('change', function () { state = $('#sState').value; readCrit(); render(); });
  $('#openAll').addEventListener('click', function () {
    var anyClosed = lastRows.some(function (o) { return !openRows[o.id]; });
    openRows = {}; if (anyClosed) lastRows.forEach(function (o) { openRows[o.id] = true; });
    $('#openAll').textContent = anyClosed ? '상품 전체 접기' : '상품 전체 펼치기'; render();
  });
  $('#csv').addEventListener('click', csv);
  $('#trkAll').addEventListener('click', trkModal);
  $('#bulkReq').addEventListener('click', function () {
    var ids = $$('[data-pick]:checked', $('#list')).map(function (c) { return c.dataset.pick; });
    if (!ids.length) { UI.toast('접수신청할 주문 건을 선택하십시오'); return; }
    var m = UI.modal('접수신청', '<p>고른 ' + ids.length + '건을 접수신청 하시겠습니까?</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm" id="bulkGo">접수신청</button></div>');
    $('#bulkGo', m).addEventListener('click', function () {
      var ok = 0, bad = []; ids.forEach(function (id) { var r = PW.setStatus(id, 'REQ', '회원'); if (r.ok) ok++; else bad.push(id + ' ' + (r.why || '')); });
      m.close(); UI.toast(bad.length ? ids.length + '건 가운데 ' + bad.length + '건을 접수하지 못했습니다. ' + bad[0] : ok + '건을 접수신청했습니다');
    });
  });
  $('#list').addEventListener('click', function (e) {
    var t = e.target, x;
    if (t.closest('[data-old]')) { showOld = !showOld; render(); }
    else if (t.closest('[data-reset]')) { $('#search').reset(); state = ''; readCrit(); render(); }
    else if ((x = t.closest('[data-open]'))) { openRows[x.dataset.open] = !openRows[x.dataset.open]; render(); }
    else if ((x = t.closest('[data-charge]'))) { var p = x.dataset.charge.split('|'), o = PW.order(p[0]); var c = o && o.charges.filter(function (y) { return y.id === p[1]; })[0]; if (c) MY.chargeDetail(o, c); }
    else if ((x = t.closest('[data-photos]'))) MY.photos(PW.order(x.dataset.photos));
    else if ((x = t.closest('[data-del]'))) {
      var od = PW.order(x.dataset.del); if (!od) return;
      if (!window.confirm(od.id + ' 건을 삭제하시겠습니까? 삭제한 주문은 목록에서 사라집니다.')) return;
      var rr = { ok: true };
      if (od.status !== 'TEMP' && od.status !== 'CANCEL') rr = PW.setStatus(od.id, 'CANCEL', '회원');   // 접수신청 건은 먼저 신청취소한 뒤 지운다
      if (rr.ok) rr = PW.deleteOrder(od.id, '회원');
      UI.toast(rr.ok ? '주문을 삭제했습니다' : '삭제하지 못했습니다. ' + (rr.why || '')); render();
    }
    else if ((x = t.closest('[data-bundle]'))) MY.bundle(PW.order(x.dataset.bundle));
    else onSave(e);
  });
  $('#list').addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.matches('.inl input')) e.target.nextElementSibling.click(); });
  readCrit();
  PW.on(render);
  render();
})();
