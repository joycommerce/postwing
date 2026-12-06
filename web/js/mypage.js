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
  var allOpen = (function () { try { return localStorage.getItem('pw_openall') === '1'; } catch (e) { return false; } })();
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
  function isOld30(o) { return (PW.isArchived && PW.isArchived(o)) || (o.status === 'OUT_DONE' && days(o) > (PW.HIDE_DAYS || 30)); }
  /* 오류입고는 상품 단위: 주문 상태가 오류입고가 아니어도 오류입고 상품이 있으면 건수판·할 일·[오류확인]에 잡는다(아름: 오류입고 탭·[오류확인]) */
  var ERR_OPEN = ['REQ', 'IN_PROG', 'NOT_ARRIVED', 'IN_DONE', 'ERR_IN', 'CN_HOLD', 'BUY_DONE'];
  function hasErr(o) { return o.type !== 'return' && o.type !== 'stock' && ERR_OPEN.indexOf(o.status) >= 0 && (o.status === 'ERR_IN' || o.items.some(function (i) { return i.state === 'ERR'; })); }
  function inState(key, o) {
    if (key === 'ERR_IN') return hasErr(o);
    if (key === 'OLD30') return isOld30(o);
    if (key === 'OUT_DONE') return o.status === 'OUT_DONE' && !isOld30(o);
    if (key === 'STOCK_ALL') return o.type === 'stock';
    if (key === 'STOCK_SHIP') return o.type !== 'stock' && o.items.some(function (i) { return i.stockOrderId; });
    return o.status === key;
  }
  function typeOf(o) { return o.type || 'delivery'; }
  function kind(o) { return PW.orderKind ? PW.orderKind(o) : (o.type === 'buy' ? '구매대행' : '배송대행'); }
  function orderUrl(o) { return 'order.html?id=' + encodeURIComponent(o.id); }
  function ctmsText(o) { if (PW.pcccView) { var pv = PW.pcccView(o); return pv.kind + (pv.state ? '(' + pv.state + (pv.state === '불일치' && pv.why ? '[' + pv.why + ']' : '') + ')' : ''); } var r = o.receiver || {}; return r.kind === 'biz' ? '사업자' : r.kind === 'foreign' ? '외국인' : '개인' + (r.pcccChecked === true ? '(유효)' : r.pcccBad ? '(불일치)' : ''); }
  function noTracking(o) { return o.type !== 'buy' && TRK_OPEN.indexOf(o.status) >= 0 && o.items.some(function (i) { return !i.tracking && i.state === 'WAIT'; }); }

  function readCrit() {
    var key = $('#qKey').value, qv = $('#qVal').value.trim();
    ['qId', 'qTrk', 'qName', 'qItem', 'qKr', 'qNo'].forEach(function (k) { $('#' + k).value = k === key ? qv : ''; });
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
    if (hasErr(o)) r = o.items.filter(function (it) { return it.state === 'ERR' && it.errReason; }).map(function (it) { return MY.itemName(it) + ': ' + it.errReason; }).join(' / ');
    else if (o.status === 'HOLD') r = o.holdReason || '';
    else if (o.status === 'CANCEL') r = o.cancelReason || '';
    return r ? ' · 사유: ' + E(r) : '';
  }
  function renderTodo(all) {
    var rows = [];
    all.forEach(function (o) {
      var due = PW.due(o), id = E(o.id);
      if (due > 0) rows.push('<span><b>' + UI.won(due) + '</b> 미결제 · ' + id + '</span><a class="btn btn--xs" href="pay.html?id=' + encodeURIComponent(o.id) + '">결제하기</a>');
      else if (hasErr(o)) rows.push('<span><b>오류입고</b> · ' + id + reasonOf(o) + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '#err">오류확인</a>');
      else if (['NOT_ARRIVED', 'HOLD'].indexOf(o.status) >= 0) rows.push('<span><b>' + E(MY.stLabel(o.status, o)) + '</b> · ' + id + reasonOf(o) + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">주문보기</a>');
      else if (o.status === 'CANCEL' && o.cancelReason && !PW.isOld(o)) rows.push('<span><b>신청취소</b> · ' + id + reasonOf(o) + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">주문보기</a>');
      else if (noTracking(o)) rows.push('<span>트래킹번호 미입력 · ' + id + '</span><a class="btn btn--xs btn--line" href="' + orderUrl(o) + '">주문보기</a>');
    });
    var box = $('#todo'); box.hidden = !rows.length;
    box.innerHTML = rows.map(function (r) { return '<div>' + r + '</div>'; }).join('');
  }

  /* ---------- 목록 ---------- */
  function chargeBadges(o, wm) {
    return (o.charges || []).filter(function (c) { return c.state === 'WAIT' || c.state === 'PAID'; }).map(function (c) {
      var st = c.state === 'PAID' ? '완료' : wm[o.id] ? '입금대기중' : '미입금';
      return '<button type="button" class="badge" data-charge="' + E(o.id) + '|' + E(c.id) + '">' + E(c.type === 'SHIP' ? '배송비용' : MY.chargeName(c)) + '(' + st + ')<br>' + UI.won(c.amount) + '</button>';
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
    /* 통관/배송조회: 센터에서 출고한 뒤(출고완료·출고일·국내 운송장)에만 */
    if (o.type !== 'buy' && o.type !== 'stock' && o.type !== 'return' && (o.shippedAt || o.krTracking || ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID'].indexOf(o.status) >= 0)) b.push('<a class="btn btn--xs" data-pop="pwcustoms" href="customs.html?pop=1' + (o.krTracking ? '&q=' + encodeURIComponent(o.krTracking) : '') + '"><i class="ph ph-cube" aria-hidden="true"></i> 통관/배송조회</a>');
    b.push('<a class="btn btn--xs" href="' + orderUrl(o) + '"><i class="ph ph-eye" aria-hidden="true"></i> 주문보기</a>');
    if (hasErr(o) || o.status === 'STOCK_ERR') b.push('<a class="btn btn--xs is-err" href="' + orderUrl(o) + '#err">오류확인</a>');
    if (MY.hasPack && MY.hasPack(o)) b.push('<button type="button" class="btn btn--xs" data-packinfo="' + id + '"><i class="ph ph-package" aria-hidden="true"></i> 포장정보</button><button type="button" class="btn btn--xs" data-packdown="' + id + '"><i class="ph ph-download-simple" aria-hidden="true"></i> 포장정보다운</button>');
    if (o.type !== 'stock' && o.type !== 'return') b.push('<a class="btn btn--xs is-copy" href="' + (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?copy=' + enc + '"><i class="ph ph-copy" aria-hidden="true"></i> 복사</a>');
    if (MY.canBundle(o) || o.mergeReq) b.push('<button type="button" class="btn btn--xs" data-bundle="' + id + '">' + (o.mergeReq ? '묶음 신청 중' : '묶음') + '</button>');
    return b.join('');
  }
  function moreRows(o) {
    var edit = PW.canCustomerEdit ? PW.canCustomerEdit(o) : { items: TRK_OPEN.indexOf(o.status) >= 0 };
    /* 실사 사진: 상품 줄마다 바로 보임(누르면 크게 · 좌우 넘김) — 실사보기 단추 대신 */
    function shots(l) { l = (l || []).filter(Boolean); return l.length ? '<div class="om-shots">' + l.map(function (u) { return '<a class="pw-zoom" href="' + E(u) + '"><img src="' + E(u) + '" alt="실사 사진" loading="lazy"></a>'; }).join('') + '</div>' : '<span class="om-none">없음</span>'; }
    return '<div class="orow__more"><table><thead><tr><th class="om-no">번호</th><th class="om-img">상품 이미지</th><th>상품명</th><th class="om-cs">색상<br>사이즈</th><th class="om-shot">실사 촬영</th><th>트래킹번호<br>오더번호</th><th class="om-pr">단가(¥) × 수량 (합계)</th><th class="om-st">입고상태</th></tr></thead><tbody>' + o.items.map(function (it, i) {
      var can = edit.items && it.state === 'WAIT' && o.type !== 'buy';
      var subs = (it.subTrackings || []).length ? '<br><small>Sub : ' + E(it.subTrackings.join(', ')) + '</small>' : '';
      var im = PW.safeUrl ? PW.safeUrl(it.img, 'img') : it.img;
      var sum = (+it.qty || 0) * (+it.price || 0);
      return '<tr><td data-th="번호">' + (i + 1) + '<br><small>' + E(MY.itemNo(o, i)) + '</small></td>' +
        '<td class="orow__pic" data-th="상품 이미지">' + (im ? '<a class="pw-zoom" href="' + E(im) + '"><img src="' + E(im) + '" alt="' + E(MY.itemName(it)) + '" loading="lazy"></a>' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</td>' +
        '<td data-th="상품명">' + E(MY.itemName(it)) + (it.nameEn && it.name && it.nameEn !== it.name ? '<br><small>' + E(it.nameEn) + '</small>' : '') + '</td>' +
        '<td data-th="색상 / 사이즈">' + E(it.color || '-') + '<br>' + E(it.size || '-') + '</td>' +
        '<td class="om-shot" data-th="실사 촬영">' + shots(MY.photosOf ? MY.photosOf(o, it) : []) + '</td>' +
        '<td data-th="트래킹번호 / 오더번호">' + (can ? '<span class="inl"><input type="text" value="' + E(it.tracking) + '" placeholder="트래킹번호" aria-label="트래킹번호" data-k="trk"><button type="button" class="btn btn--xs" data-save="trk|' + E(o.id) + '|' + i + '">저장</button></span>' : it.tracking ? '<button type="button" class="trkcopy" data-copytrk="' + E(it.tracking) + '" title="누르면 트래킹번호를 복사합니다">' + E(it.tracking) + ' <i class="ph ph-copy" aria-hidden="true"></i></button>' : '') + subs +
        (can ? ' <a class="btn btn--xs btn--line" style="margin-top:4px" href="' + orderUrl(o) + '&sub=' + i + '#items">트래킹추가</a>' : '') + '<br>' +
        (can ? '<span class="inl"><input type="text" value="' + E(it.shopOrderNo) + '" placeholder="오더번호" aria-label="오더번호" data-k="ord"><button type="button" class="btn btn--xs" data-save="ord|' + E(o.id) + '|' + i + '">저장</button></span>' : (it.shopOrderNo ? E(it.shopOrderNo) : '<span class="oc-mute">-</span>')) + '</td>' +
        '<td data-th="단가(¥) × 수량 (합계)">' + MY.fix2(it.price) + ' × ' + E(it.qty) + ' (' + MY.fix2(sum) + ')</td><td data-th="입고상태"><b class="orow__ist">' + E(shipped(o) ? '출고완료' : (PW.ITEM_STATE[it.state] || it.state)) + '</b></td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  /* 센터에서 내보낸 주문: 상품 줄 상태는 '출고완료', 상태 칸 아랫줄은 출고일 */
  function shipped(o) { return !!o.shippedAt || ['OUT_DONE', 'EXTRA_WAIT', 'EXTRA_PAID', 'OUT_OLD'].indexOf(o.status) >= 0; }
  function thumb(it) { var im = PW.safeUrl ? PW.safeUrl(it.img, 'img') : it.img; return '<span class="orow__thumb">' + (im ? '<img src="' + E(im) + '" alt="" loading="lazy">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</span>'; }
  var lastRows = [];
  function renderList(all, rows, nOld) {
    lastRows = rows;
    /* 「상품 전체 펼치기」를 고르면 그 뒤로도 펼친 채로(이 브라우저에 기억). 하나씩 접은 건 접힌 채로 둔다 */
    if (allOpen) rows.forEach(function (o) { if (openRows[o.id] === undefined) openRows[o.id] = true; });
    $('#total').textContent = 'Total : ' + rows.length;
    var anyTemp = rows.some(function (o) { return o.status === 'TEMP'; });
    $('#bulkReq').hidden = !anyTemp; if ($('#pickAllBox')) $('#pickAllBox').hidden = true;
    var tail = nOld && !state ? '<div style="text-align:center;margin-top:14px"><button type="button" class="btn btn--sm btn--line" data-old>' + (showOld ? '지난 주문 접기' : '지난 주문 ' + nOld + '건 보기') + '</button></div>' : '';
    if (!all.length) { $('#list').innerHTML = '<div class="panel empty"><b>아직 신청한 건이 없습니다</b>배송대행을 신청하면 입고부터 출고까지 여기에 표시됩니다.<br><a class="btn btn--sm" href="apply.html">배송대행 신청</a></div>'; return; }
    if (!rows.length) { $('#list').innerHTML = '<div class="olist"><div class="empty"><b>검색된 주문이 없습니다</b>상태나 검색 조건을 바꿔 보십시오.<br><button type="button" class="btn btn--sm btn--line" data-reset>조건 지우기</button></div></div>' + tail; return; }
    var wm = MY.waitMap(PW.me());
    $('#list').innerHTML = '<div class="olist"><div class="olist__h"><span><label class="opick-all"><input type="checkbox" id="pickHead" aria-label="보이는 주문 전체 고르기"> 주문정보</label></span><span>등록일<br>처리일</span><span>상품가격</span><span>상품명</span><span>결제금액 / 운송장번호</span><span>상태</span><span aria-hidden="true"></span></div>' + rows.map(function (o) {
      var first = o.items[0] || {}, r = o.receiver || {}, d = o.dest || {}, dt = MY.destType(o);
      var destSub = [d.centerName, d.bookingDate ? '입고예약 ' + d.bookingDate : ''].filter(Boolean).join(' · ');
      var day = function (v) { return E(String(v || '').slice(0, 10).replace(/-/g, '.')); };
      var price = '¥' + MY.fix2(MY.sumYuan(o)), pays = chargeBadges(o, wm);
      return '<div class="orow" data-row="' + E(o.id) + '">' +
        '<div class="oc oc-info"><div>' + '<input type="checkbox" class="opick" data-pick="' + E(o.id) + '" aria-label="' + E(o.id) + ' 고르기"> ' +
        '<a class="orow__id" href="' + orderUrl(o) + '">' + E(o.id) + '</a> <span class="oc-mute">| ' + E(MY.centerName(o).replace(/ *센터$/, '')) + '(' + E(MY.methodName(o)) + ')</span></div>' +
        '<div><b>' + E(kind(o)) + '</b> <span class="oc-mute">| ' + E(MY.DEST[dt]) + (destSub ? ' · ' + E(destSub) : '') + '</span></div>' +
        '<div>' + E(r.nameKo || '') + ' <span class="oc-mute">· ' + ctmsText(o) + ' · ' + (o.autoPay ? '자동결제' : '수동결제') + '</span></div>' +
        ((o.prevOrderIds || []).length ? '<div class="oc-mute">이전 주문번호 : ' + E(o.prevOrderIds.join(', ')) + '</div>' : '') +
        '<div class="oc-m oc-mute">' + day(o.created) + ' 등록 · ' + price + '</div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button type="button" class="btn btn--xs orow__show" data-open="' + E(o.id) + '" aria-expanded="' + !!openRows[o.id] + '">' + (openRows[o.id] ? '상품·실사 접기' : '상품·실사 보기') + '</button>' +
        ((o.photos || []).length ? '<button type="button" class="btn btn--xs orow__show" data-photos="' + E(o.id) + '"><i class="ph ph-camera" aria-hidden="true"></i> 실사보기</button>' : '') + '</div></div>' +
        '<div class="oc oc-date">' + day(o.created) + '<br>' + day(o.updated || o.created) + '</div>' +
        '<div class="oc oc-price">' + price + '<small>' + MY.sumQty(o) + ' 개</small></div>' +
        '<div class="oc oc-name">' + thumb(first) + '<span>' + E(MY.itemName(first)) + (o.items.length > 1 ? '<small>외 ' + (o.items.length - 1) + '건</small>' : '') + '</span></div>' +
        '<div class="oc oc-pay">' + (pays || '<span class="oc-mute">청구 전</span>') +
        (o.krTracking ? (function () { var u = window.PWTrack && PWTrack.url(o.krCarrier, o.krTracking); return u ? '<a class="orow__trk" href="' + E(u) + '" data-pop="pwtrk" title="택배 운송장 조회 (새 창)">' + E(o.krTracking) + '</a>' : '<a class="orow__trk" href="track.html?q=' + encodeURIComponent(o.id) + '" title="배송 조회">' + E(o.krTracking) + '</a>'; })() : '') +
        ((o.subTrackings || []).length ? '<small>서브운송장 ' + o.subTrackings.map(function (t) { return '<a class="orow__trk" style="font-size:12.5px" href="track.html?q=' + encodeURIComponent(t) + '">' + E(t) + '</a>'; }).join(', ') + '</small>' : '') +
        (o.type === 'return' && o.returnInfo && o.returnInfo.tracking ? '<small>반품 운송장 <b>' + E([o.returnInfo.carrier, o.returnInfo.tracking].filter(Boolean).join(' ')) + '</b></small>' : '') + '</div>' +
        '<div class="oc oc-state"><b class="oc-st">' + E(isOld30(o) ? '출고완료 30일후' : MY.stLabel(o.status, o)) + '</b><small>' + (shipped(o) && o.shippedAt ? day(o.shippedAt) + ' 출고' : E(MY.wareState(o))) + '</small></div>' +
        '<div class="oc oc-act"><div class="orow__btns">' + rowButtons(o) + '</div></div>' +
        (openRows[o.id] ? moreRows(o) : '') + '</div>';
    }).join('') + '</div>' + tail;
  }

  function current() {
    var me = PW.me(), all = PW.myOrders(me.id);
    var base = state ? all.filter(function (o) { return inState(state, o); }) : (showOld ? all : all.filter(function (o) { return !isOld30(o); }));   // 30일후 칸으로 간 주문만 기본 목록에서 뺌(관리자와 같은 자리)
    var nOld = state ? 0 : searched(all).length - searched(all.filter(function (o) { return !isOld30(o); })).length;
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
    var pk = $$('[data-pick]:checked', $('#list')).map(function (c) { return c.dataset.pick; });
    var src = pk.length ? lastRows.filter(function (o) { return pk.indexOf(o.id) >= 0; }) : lastRows;
    var lines = [head].concat(src.map(function (o, i) {
      return [i + 1, kind(o), o.id, MY.centerName(o), MY.methodName(o), o.autoPay ? '자동결제' : '수동결제', (o.receiver || {}).nameKo || '', MY.DEST[MY.destType(o)], MY.sumQty(o), MY.fix2(MY.sumYuan(o)), PW.due(o), o.krTracking || '', MY.wareState(o), isOld30(o) ? '출고완료 30일후' : MY.stLabel(o.status, o), o.updated || '', o.created];
    }));
    var text = '﻿' + lines.map(function (r) { return r.map(function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = '주문신청현황_' + PW.today() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    UI.toast(lastRows.length + '건을 내려받았습니다');
  }

  /* ---------- 트래킹 관리 팝업: 입고예정 상품에 트래킹번호를 한꺼번에 ---------- */
  /* 아름 「트래킹관리」: 상품 단위 목록(상품번호·주문번호·상품명·통관품목·수량·단가합·상품상태·트래킹) + 검색(페이지 건수·기간·상품입고상태·주문번호·쇼핑몰오더No·트래킹유무). 입고예정 상품만 칸이 열린다 */
  function trkModal() {
    var me = PW.me(), all = [], f = { n: 10, page: 1, st: '', id: '', ord: '', has: '', from: '', to: '' };
    PW.myOrders(me.id).forEach(function (o) {
      if (o.type === 'buy' || o.type === 'return' || o.status === 'CANCEL' || isOld30(o)) return;
      o.items.forEach(function (it, i) { all.push({ o: o, it: it, i: i }); });
    });
    var IS = PW.ITEM_STATE || {}, stKeys = ['WAIT', 'CENTER', 'ARRIVED', 'PART', 'ERR'].filter(function (k) { return IS[k]; });
    var m = UI.modal('트래킹 관리', '<form class="trk-f" id="trkF" onsubmit="return false">' +
      '<select id="tfN" aria-label="페이지 건수"><option value="10">10건</option><option value="20">20건</option><option value="50">50건</option></select>' +
      '<input type="date" id="tfFrom" aria-label="시작일" title="신청일 시작"><input type="date" id="tfTo" aria-label="종료일" title="신청일 끝">' +
      '<select id="tfSt" aria-label="상품입고상태"><option value="">= 상품입고상태</option>' + stKeys.map(function (k) { return '<option value="' + k + '">' + E(IS[k]) + '</option>'; }).join('') + '</select>' +
      '<input type="text" id="tfId" placeholder="주문번호" aria-label="주문번호"><input type="text" id="tfOrd" placeholder="쇼핑몰오더No" aria-label="쇼핑몰오더No">' +
      '<select id="tfHas" aria-label="트래킹유무"><option value="">= 트래킹유무</option><option value="Y">트래킹 있음</option><option value="N">트래킹 없음</option></select>' +
      '<button type="submit" class="btn btn--xs">검색</button></form><div id="trkBody"></div>');
    (function () { var bx = m.classList && m.classList.contains('modal__box') ? m : (m.querySelector && m.querySelector('.modal__box')) || (m.closest && m.closest('.modal__box')); if (bx) bx.style.width = 'min(1100px, 100%)'; })();   /* 표가 가로로 밀리지 않게 넓게 */
    function list() {
      return all.filter(function (r) {
        var d = r.o.created.slice(0, 10);
        if (f.st && r.it.state !== f.st) return false;
        if (f.id && !has(r.o.id, f.id)) return false;
        if (f.ord && !has(r.it.shopOrderNo, f.ord)) return false;
        if (f.has === 'Y' && !r.it.tracking) return false;
        if (f.has === 'N' && r.it.tracking) return false;
        if (f.from && d < f.from) return false;
        if (f.to && d > f.to) return false;
        return true;
      });
    }
    function draw() {
      var l = list(), pages = Math.max(1, Math.ceil(l.length / f.n)); if (f.page > pages) f.page = pages;
      var part = l.slice((f.page - 1) * f.n, f.page * f.n);
      $('#trkBody', m).innerHTML = !l.length ? '<div class="empty"><b>검색된 상품이 없습니다</b>검색 조건을 바꿔 보십시오.</div>'
        : '<p style="font-size:13px;margin:8px 0">Total : ' + l.length + '</p><div class="trk-wrap"><table class="trk-tbl"><thead><tr><th>상품번호</th><th>주문번호 / 쇼핑몰</th><th>상품명</th><th>통관품목</th><th>수량</th><th>단가합(¥)</th><th>상품상태</th><th>트래킹번호</th></tr></thead><tbody>' + part.map(function (r) {
          var it = r.it, open = it.state === 'WAIT' && TRK_OPEN.indexOf(r.o.status) >= 0;
          return '<tr><td data-th="상품번호">' + E(MY.itemNo(r.o, r.i)) + '</td><td data-th="주문번호"><a href="' + orderUrl(r.o) + '">' + E(r.o.id) + '</a>' + (it.shop || it.url ? '<br><small>' + E(String(it.shop || it.url).replace(/^https?:\/\//i, '').split('/')[0]) + '</small>' : '') + '</td>' +
            '<td data-th="상품명">' + E(MY.itemName(it)) + '</td><td data-th="통관품목">' + E(it.customsName || it.customsItem || it.category || '') + '</td><td data-th="수량">' + E(it.qty) + '</td><td data-th="단가합(¥)">' + MY.fix2((+it.qty || 0) * (+it.price || 0)) + '</td><td data-th="상품상태">' + E(IS[it.state] || it.state) + '</td>' +
            '<td data-th="트래킹번호">' + (open ? '<span class="inl"><input type="text" value="' + E(it.tracking) + '" placeholder="트래킹번호" aria-label="트래킹번호"><button type="button" class="btn btn--xs" data-save="trk|' + E(r.o.id) + '|' + r.i + '">트래킹저장</button></span>' : E(it.tracking || '')) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (pages > 1 ? '<div class="trk-pg">' + Array.apply(null, { length: pages }).map(function (_, k) { return '<button type="button" class="btn btn--xs' + (k + 1 === f.page ? '' : ' btn--line') + '" data-pg="' + (k + 1) + '">' + (k + 1) + '</button>'; }).join('') + '</div>' : '');
    }
    $('#trkF', m).addEventListener('submit', function () {
      f.n = +$('#tfN', m).value || 10; f.st = $('#tfSt', m).value; f.id = $('#tfId', m).value.trim(); f.ord = $('#tfOrd', m).value.trim(); f.has = $('#tfHas', m).value; f.from = $('#tfFrom', m).value; f.to = $('#tfTo', m).value; f.page = 1; draw();
    });
    $('#tfN', m).addEventListener('change', function () { f.n = +$('#tfN', m).value || 10; f.page = 1; draw(); });
    m.addEventListener('click', function (e) { var p = e.target.closest('[data-pg]'); if (p) { f.page = +p.dataset.pg; draw(); return; } onSave(e); });
    draw();
  }
  function onSave(e) {
    var b = e.target.closest('[data-save]'); if (!b) return;
    var p = b.dataset.save.split('|'), input = b.previousElementSibling, v = input.value.trim(), r;
    if (p[0] === 'trk' && !v) { UI.toast('트래킹번호를 입력하십시오.'); input.focus(); return; }
    if (p[0] === 'trk') r = PW.setItemTracking(p[1], +p[2], v, '회원');
    else r = PW.setItemField(p[1], +p[2], 'shopOrderNo', v, '회원');
    UI.toast(r.ok ? (p[0] === 'trk' ? '트래킹번호를 저장했습니다' : '오더번호를 저장했습니다') + (r.linked ? ' · 먼저 도착한 화물과 연결했습니다' : '') : '저장하지 못했습니다. ' + (r.why || ''));
  }

  var STOCK_FLOW = { STOCK_ALL: 'all', STOCK_REQ: 'REQ', STOCK_ERR: 'ERR', STOCK_IN: 'IN', STOCK_READY: 'READY', STOCK_OUT: 'OUT', STOCK_SHIP: 'USE' };
  /* ---------- 움직임 ---------- */
  $('#board').addEventListener('click', function (e) {
    var g = e.target.closest('[data-group]'), s = e.target.closest('[data-state]');
    if (g) { openGroup[g.dataset.group] = !g.parentNode.classList.contains('is-open'); g.parentNode.classList.toggle('is-open'); return; }
    if (!s) return;
    /* 재고관리 칸은 재고 화면의 재고 카드 목록으로(재고번호·남은 수량·상품상태/재고상태·수정·삭제) — 아름 마이 2-16 */
    if (STOCK_FLOW[s.dataset.state]) { location.href = 'stock.html?flow=' + STOCK_FLOW[s.dataset.state] + '#list'; return; }
    state = state === s.dataset.state ? '' : s.dataset.state; $('#sState').value = state; render();
  });
  /* 기간 단추: 오늘·1주일·1개월·3개월·전체 → 시작일·종료일을 채우고 바로 찾기 */
  function ymd(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  UI.$$('.srch__days button').forEach(function (b) {
    b.addEventListener('click', function () {
      var n = b.dataset.days, now = new Date();
      $('#from').value = n === 'all' ? '' : ymd(new Date(now.getTime() - (+n) * 864e5)); $('#to').value = n === 'all' ? '' : ymd(now);
      UI.$$('.srch__days button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      readCrit(); render();
    });
  });
  ['#from', '#to'].forEach(function (q) { $(q).addEventListener('change', function () { UI.$$('.srch__days button').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); }); });
  $('#search').addEventListener('submit', function () { state = $('#sState').value; readCrit(); render(); });
  $('#sState').addEventListener('change', function () { state = $('#sState').value; readCrit(); render(); });
  function openAllLabel() { $('#openAll').textContent = allOpen ? '상품 전체 접기' : '상품 전체 펼치기'; $('#openAll').setAttribute('aria-pressed', String(allOpen)); }
  $('#openAll').addEventListener('click', function () {
    allOpen = !allOpen; try { localStorage.setItem('pw_openall', allOpen ? '1' : '0'); } catch (e) {}
    openRows = {}; if (allOpen) lastRows.forEach(function (o) { openRows[o.id] = true; });
    openAllLabel(); render();
  });
  openAllLabel();
  $('#csv').addEventListener('click', csv);
  $('#trkAll').addEventListener('click', trkModal);
  function pickInfo() {
    var all = $$('[data-pick]', $('#list')), on = all.filter(function (c) { return c.checked; }).length, h = $('#pickHead');
    if (h) { h.checked = !!all.length && on === all.length; h.indeterminate = on > 0 && on < all.length; }
    $('#csv').textContent = on ? '선택 ' + on + '건 다운로드' : '다운로드';
  }
  $('#list').addEventListener('change', function (e) {
    if (e.target.id === 'pickHead') { var v = e.target.checked; $$('[data-pick]', $('#list')).forEach(function (c) { c.checked = v; }); }
    if (e.target.id === 'pickHead' || e.target.hasAttribute('data-pick')) pickInfo();
  });
  if ($('#pickAll')) $('#pickAll').addEventListener('change', function () { var on = $('#pickAll').checked; $$('[data-pick]', $('#list')).forEach(function (c) { c.checked = on; }); });
  $('#bulkReq').addEventListener('click', function () {
    var ids = $$('[data-pick]:checked', $('#list')).map(function (c) { return c.dataset.pick; }).filter(function (id) { var o = PW.order(id); return o && o.status === 'TEMP'; });
    if (!ids.length) { UI.toast('접수신청할 임시저장 주문을 선택하십시오'); return; }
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
    else if ((x = t.closest('[data-packinfo]'))) MY.packModal(PW.order(x.dataset.packinfo));
    else if ((x = t.closest('[data-packdown]'))) MY.packDown(PW.order(x.dataset.packdown));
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
