/* 주문 상세: order.html?id=주문번호 */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  var id = UI.qs('id') || '', view = $('#view');

  var DEST = { ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송', '3PL': '3PL·자사 창고', HOME: '직접 수령(택배)' };
  var ITEM_CHIP = { WAIT: 'mute', ARRIVED: 'done', ERR: 'err', DISCARD: 'mute' };
  var PAY_NAME = { deposit: '예치금', bank: '무통장', card: '카드' };
  var TRK_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED'];
  var ROCKET_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED'];   // 입고완료 전까지만 쿠팡 입고 정보를 고침
  var BUY_OPEN = ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'];   // 구매대행은 구매 뒤에도 받을 곳을 고칠 수 있음
  var GUIDE = {
    ERR_IN: ['err', '입고한 상품에 확인할 점이 있습니다. 아래 주문 문의에서 내용을 보고 답을 남겨 주십시오.'],
    NOT_ARRIVED: ['warn', '상품이 아직 센터에 도착하지 않았습니다. 송장번호가 맞는지 확인해 주십시오.'],
    HOLD: ['warn', '출고를 잠시 멈췄습니다. 까닭은 아래 주문 문의에 남겨 드립니다.'],
    ERR_IGN: ['', '확인을 마쳤습니다. 곧 입고 처리를 이어 갑니다.'],
    CANCEL: ['', '취소한 신청입니다.'],
    BUY_QUOTE: ['', '구매 견적을 내는 중입니다. 견적이 나오면 결제할 금액이 여기에 표시됩니다.'],
    BUY_PAY_WAIT: ['warn', '견적이 나왔습니다. 결제하면 바로 구매를 시작합니다.'],
    BUY_PAID: ['', '결제를 확인했습니다. 상품을 구매하는 중입니다.'],
    BUY_DONE: ['', '구매를 마쳤습니다. 상품이 센터에 도착하면 배송 단계로 넘어갑니다.'],
    RET_REQ: ['', '반품 신청을 받았습니다. 반품 비용을 확인하는 중입니다.'],
    RET_PAY_WAIT: ['warn', '반품 비용이 나왔습니다. 결제하면 반품을 보냅니다.'],
    RET_PAID: ['', '결제를 확인했습니다. 반품을 보내는 중입니다.'],
    RET_DONE: ['', '반품을 보냈습니다. 판매자 환불을 기다립니다.'],
    REFUND_DONE: ['', '환불까지 끝났습니다.']
  };

  function itemName(it) { return it.name || it.nameEn || '상품'; }
  function canEditTrk(o, it) { return o.type !== 'buy' && !it.tracking && it.state === 'WAIT' && TRK_OPEN.indexOf(o.status) >= 0; }
  function photosOf(o, it) {
    var list = (it.photos || []).slice();
    PW.db.packages.forEach(function (p) { if (p.orderId === o.id && it.tracking && PW.norm(p.tracking) === PW.norm(it.tracking)) list = list.concat(p.photos || []); });
    return list;
  }
  function panel(title, body, small) { return '<section class="panel"><h2 class="panel__title"><span>' + title + '</span>' + (small ? '<small>' + small + '</small>' : '') + '</h2>' + body + '</section>'; }
  function dl(rows) { return '<dl class="dl">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>'; }

  /* ---------- 머리·진행 ---------- */
  function progress(o) {
    var st = o.status === 'EXTRA_WAIT' || o.status === 'EXTRA_PAID' ? 'OUT_DONE' : o.status;
    var at = PW.FLOW.indexOf(st), html = '';
    if (at >= 0) {
      html = '<div class="panel"><ol class="prog" aria-label="진행 단계">' + PW.FLOW.map(function (c, i) {
        return '<li class="' + (i < at ? 'is-done' : i === at ? 'is-now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + E(PW.STATUS(c)) + '</span></li>';
      }).join('') + '</ol></div>';
      if (o.status === 'EXTRA_WAIT') html += '<div class="note note--warn" style="margin-top:12px"><i class="ph ph-warning" aria-hidden="true"></i><span>출고 뒤 추가비용이 생겼습니다. 아래 비용에서 내역을 보고 결제해 주십시오.</span></div>';
    } else {
      var g = GUIDE[o.status] || ['', PW.STATUS(o.status) + ' 상태입니다.'];
      html = '<div class="note' + (g[0] ? ' note--' + g[0] : '') + '"><i class="ph ph-info" aria-hidden="true"></i><span>' + E(g[1]) + reasonText(o) + '</span></div>';
    }
    return html;
  }
  function reasonText(o) {
    var r = '';
    if (o.status === 'ERR_IN') r = o.items.filter(function (it) { return it.state === 'ERR' && it.errReason; }).map(function (it) { return itemName(it) + ': ' + it.errReason; }).join(' / ');
    else if (o.status === 'HOLD') r = o.holdReason || '';
    else if (o.status === 'CANCEL') r = o.cancelReason || '';
    return r ? ' 사유: ' + r : '';
  }
  function headButtons(o) {
    var b = [];
    if (o.status === 'TEMP') b.push('<a class="btn btn--sm" href="' + (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + encodeURIComponent(o.id) + '">이어 쓰기</a>');
    if (o.status === 'CANCEL' && o.type !== 'buy' && PW.canMove(o, 'REQ')) b.push('<button type="button" class="btn btn--sm" data-act="again">다시 신청</button>');
    if ((o.status === 'TEMP' || o.status === 'REQ') && PW.canMove(o, 'CANCEL')) b.push('<button type="button" class="btn btn--sm btn--danger" data-act="cancel">신청 취소</button>');
    return b.join('');
  }

  /* ---------- 구역 ---------- */
  function yes(v) { return v === true ? '신청함' : v === false || v == null ? '' : E(v); }
  function canEditRocket(o) { var t = (o.dest || {}).type; return (t === 'ROCKET' && ROCKET_OPEN.indexOf(o.status) >= 0) || (o.type === 'buy' && !!t && t !== 'HOME' && BUY_OPEN.indexOf(o.status) >= 0); }
  function secDest(o) {
    var d = o.dest || {}, type = d.type || 'HOME', edit = canEditRocket(o), rocket = type === 'ROCKET', buyEdit = edit && o.type === 'buy';
    var bar = o.items.filter(function (it) { return it.barcode; });
    var body = dl([
      ['받는 방식', E(DEST[type] || DEST.HOME)],
      ['물류센터', buyEdit ? '' : E(d.centerName)],
      ['입고 예약번호', edit ? '' : E(d.bookingNo)],
      ['입고 예약일', edit ? '' : E(d.bookingDate)],
      ['바코드 파일', E(d.barcodeFile)],
      ['동봉 문서', yes(d.docsInside)],
      ['부착 문서', yes(d.docsAttach)],
      ['파렛트', yes(d.pallet)],
      ['박스 라벨', d.labelReq ? '박스마다 쿠팡 입고 라벨 부착' : ''],
      ['보내는 센터', E((PW.center(o.centerId) || {}).name) + ' · ' + E((PW.METHODS[o.methodId] || {}).name)],
      ['메모', E(d.memo)]
    ]);
    if (edit) {
      body += '<div class="form-grid" style="margin-top:20px">' +
        (buyEdit ? '<div class="f"><label for="rkCenter">물류센터</label><input type="text" id="rkCenter" data-keep="rkCenter" maxlength="60" value="' + E(d.centerName) + '"></div>' : '') +
        (rocket ? '<div class="f"><label for="rkNo">입고 예약번호</label><input type="text" id="rkNo" data-keep="rkNo" value="' + E(d.bookingNo) + '"><small>쿠팡 윙에서 입고를 예약하고 받은 번호</small></div>' : '') +
        '<div class="f"><label for="rkDate">입고 예약일</label><input type="date" id="rkDate" data-keep="rkDate" value="' + E(d.bookingDate) + '"></div>' +
        (rocket ? o.items.map(function (it, i) {
          return '<div class="f"><label for="rkBar' + i + '">' + E(itemName(it)) + ' 바코드</label><input type="text" id="rkBar' + i + '" data-keep="rkBar' + i + '" data-bar="' + i + '" value="' + E(it.barcode) + '" placeholder="쿠팡 상품 바코드"></div>';
        }).join('') : '') + '</div>' +
        '<div class="actions" style="margin-top:14px"><button type="button" class="btn btn--sm" id="rkSave">' + (rocket ? '쿠팡 입고 정보 저장' : '받을 곳 저장') + '</button></div>';
    } else if (rocket) {
      if (bar.length) body += '<div style="margin-top:18px">' + dl(bar.map(function (it) { return [E(itemName(it)) + ' 바코드', E(it.barcode)]; })) + '</div>';
      if (o.status !== 'CANCEL') body += '<div class="note" style="margin-top:16px"><i class="ph ph-info" aria-hidden="true"></i><span>입고완료 뒤에는 예약번호·예약일·바코드를 여기서 바꿀 수 없습니다. 바꿔야 하면 아래 주문 문의로 요청해 주십시오.</span></div>';
    }
    return panel('받을 곳', body);
  }
  function secReceiver(o) {
    var r = o.receiver || {};
    return panel('받는 사람·통관', dl([
      ['이름', E(r.nameKo) + (r.nameEn ? ' <span class="cell-sub" style="display:inline">' + E(r.nameEn) + '</span>' : '')],
      ['연락처', E(r.phone)],
      [r.kind === 'biz' ? '사업자등록번호' : '통관부호', E(r.kind === 'biz' ? r.bizNo : r.pccc)],
      ['주소', E((r.zip ? '(' + r.zip + ') ' : '') + (r.addr || ''))],
      ['배송 요청', E(r.memo)]
    ]));
  }
  function secItems(o) {
    var qty = 0, sum = 0;
    var rows = o.items.map(function (it, i) {
      qty += +it.qty || 0; sum += (+it.qty || 0) * (+it.price || 0);
      var trk = it.tracking ? E(it.tracking) + (it.carrier ? '<span class="cell-sub">' + E(it.carrier) + '</span>' : '')
        : canEditTrk(o, it) ? '<span class="trk-edit"><input type="text" data-trk="' + i + '" data-keep="trk' + i + '" placeholder="송장번호" aria-label="' + E(itemName(it)) + ' 송장번호"><button type="button" class="btn btn--xs" data-trk-save="' + i + '">저장</button></span>'
        : '<span class="cell-sub">' + (o.type === 'buy' ? '구매 뒤 등록' : '없음') + '</span>';
      var ph = photosOf(o, it);
      return '<tr><td data-th="송장번호"><div>' + trk + '</div></td>' +
        '<td data-th="상품명"><div>' + E(itemName(it)) + (it.color || it.size ? '<span class="cell-sub">' + E([it.color, it.size].filter(Boolean).join(' / ')) + '</span>' : '') + '</div></td>' +
        '<td data-th="수량" class="num">' + E(it.qty) + '</td>' +
        '<td data-th="단가" class="num">' + UI.yuan(it.price) + '</td>' +
        '<td data-th="입고 상태"><span class="chip chip--' + (ITEM_CHIP[it.state] || 'mute') + '">' + E(PW.ITEM_STATE[it.state] || it.state) + '</span></td>' +
        '<td data-th="' + (ph.length ? '실사 사진' : '') + '">' + (ph.length ? '<button type="button" class="btn btn--xs btn--line" data-photo="' + i + '">사진 ' + ph.length + '장</button>' : '') + '</td></tr>';
    }).join('');
    return '<section class="panel"><h2 class="panel__title"><span>상품</span><small>' + o.items.length + '줄 · ' + qty + '개 · ' + UI.yuan(sum) + '</small></h2>' +
      '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>송장번호</th><th>상품명</th><th class="num">수량</th><th class="num">단가</th><th>입고 상태</th><th>실사 사진</th></tr></thead><tbody>' + rows + '</tbody></table></div></section>';
  }
  function secAddons(o) {
    var rows = (o.addons || []).map(function (a) {
      var m = PW.addon(a.code); if (!m) return '';
      var q = m.perQty ? Math.max(1, +a.qty || 1) : 1;
      return '<div><dt>' + E(m.name) + (m.perQty ? ' × ' + q : '') + '</dt><dd>' + UI.won(m.price * q) + '</dd></div>';
    }).join('');
    if (!rows && !o.centerMemo && !o.autoPay) return '';
    return panel('부가서비스', (rows ? '<dl class="sum">' + rows + '</dl>' : '') +
      ((o.centerMemo || o.autoPay) ? '<div style="margin-top:' + (rows ? '18px' : '0') + '">' + dl([['센터 요청', E(o.centerMemo)], ['결제 방식', o.autoPay ? '예치금 자동 결제' : '']]) + '</div>' : ''));
  }
  function secBoxes(o) {
    if (!o.boxes || !o.boxes.length) return '';
    var ship = (o.charges || []).filter(function (c) { return c.type === 'SHIP' && c.calc; }).pop();
    var real = 0, vol = 0;
    var rows = o.boxes.map(function (b, i) {
      var v = Math.round(PW.volWeight(b) * 100) / 100; real += +b.w || 0; vol += v;
      return '<tr><td data-th="박스">' + (i + 1) + '번</td><td data-th="크기">' + E(b.l) + ' × ' + E(b.wd) + ' × ' + E(b.h) + ' cm</td><td data-th="실무게" class="num">' + E(b.w) + ' kg</td><td data-th="부피무게" class="num">' + v + ' kg</td></tr>';
    }).join('');
    return panel('박스·무게', '<div class="table-wrap"><table class="table table--cards"><thead><tr><th>박스</th><th>크기</th><th class="num">실무게</th><th class="num">부피무게</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<dl class="sum" style="margin-top:16px"><div><dt>실무게 합</dt><dd>' + Math.round(real * 100) / 100 + ' kg</dd></div><div><dt>부피무게 합</dt><dd>' + Math.round(vol * 100) / 100 + ' kg</dd></div>' +
      (ship ? '<div class="sum__total"><dt>적용무게</dt><dd>' + ship.calc.applyW + ' ' + E(ship.calc.unit) + '</dd></div>' : '') + '</dl>');
  }
  function chargeLines(c) {
    var rows = [];
    if (c.calc) rows.push(['배송비 (적용 ' + c.calc.applyW + ' ' + c.calc.unit + ')', c.calc.ship]);
    (c.lines || []).forEach(function (l) { rows.push([l.name + (l.qty > 1 ? ' × ' + l.qty : ''), l.amount]); });
    if (c.memo) rows.push([c.memo, null]);
    if (!rows.length) return '';
    return '<details><summary>계산 내역</summary><dl class="sum">' + rows.map(function (r) { return '<div><dt>' + E(r[0]) + '</dt><dd>' + (r[1] == null ? '' : UI.won(r[1])) + '</dd></div>'; }).join('') + '</dl></details>';
  }
  function secQuote(o) {
    if (o.type !== 'buy') return '';
    var q = (o.charges || []).filter(function (c) { return c.type === 'BUY'; }).pop();
    if (!q) return panel('견적 내역', '<p style="color:var(--mute);font-size:15px">견적을 준비 중입니다.</p>');
    var rows = (q.lines || []).map(function (l) { return '<div><dt>' + E(l.name) + (l.qty > 1 ? ' × ' + E(l.qty) : '') + '</dt><dd>' + UI.won(l.amount) + '</dd></div>'; }).join('');
    return panel('견적 내역', (rows ? '<dl class="sum">' + rows + '<div class="sum__total"><dt>견적 합계</dt><dd>' + UI.won(q.amount) + '</dd></div></dl>' : '<p style="color:var(--mute);font-size:15px">견적 합계 ' + UI.won(q.amount) + '</p>') + (q.memo ? '<p style="margin-top:12px;font-size:14px;color:var(--mute)">' + E(q.memo) + '</p>' : ''));
  }
  function secCharges(o) {
    var list = o.charges || [], due = PW.due(o);
    if (!list.length && o.type === 'buy') return '';
    if (!list.length) return panel('비용', '<p style="color:var(--mute);font-size:15px">' + (o.type === 'buy' ? '견적이 나오면 구매비용이 표시됩니다.' : '센터에서 무게를 잰 뒤 배송비가 표시됩니다.') + '</p>');
    var body = list.map(function (c) {
      var paid = c.state === 'PAID';
      return '<div class="charge"><div class="charge__head"><span>' + E(PW.CHARGE_TYPE[c.type] || c.type) + '</span><span>' + UI.won(c.amount) + '</span></div>' +
        '<div class="charge__state">' + (paid ? '결제완료 · ' + E(PAY_NAME[c.method] || c.method) + ' · ' + E(c.paidAt) : '<span class="chip chip--wait">결제대기</span>') +
        (c.type === 'BUY' ? ' · 결제대행 수수료 0% (오픈 특가)' : '') + '</div>' + (c.type === 'BUY' ? '' : chargeLines(c)) + '</div>';
    }).join('');
    if (due > 0) body += '<dl class="sum"><div class="sum__total"><dt>결제할 금액</dt><dd>' + UI.won(due) + '</dd></div></dl>' +
      '<a class="btn btn--block" style="margin-top:16px" href="pay.html?id=' + encodeURIComponent(o.id) + '" id="goPay">결제하기</a>';
    return panel('비용', body);
  }
  function secKr(o) {
    if (!o.krCarrier && !o.krTracking) return '';
    return panel('국내 택배', dl([['택배사', E(o.krCarrier)], ['운송장 번호', '<b>' + E(o.krTracking) + '</b>'], ['출고일', E(o.shippedAt)]]) +
      '<a class="btn btn--sm btn--line btn--block" style="margin-top:16px" href="track.html?q=' + encodeURIComponent(o.id) + '">배송 조회</a>');
  }
  function secLog(o) {
    var l = (o.log || []).slice().reverse();
    if (!l.length) return '';
    return panel('진행 기록', '<ol class="logs">' + l.map(function (x) { return '<li><time>' + E(x.at) + '</time><span>' + E(x.text) + '</span></li>'; }).join('') + '</ol>');
  }
  function secChat(o) {
    var list = PW.chats(o.id);
    return '<section class="panel" id="chat"><h2 class="panel__title"><span>주문 문의</span></h2>' +
      (list.length ? '<div class="chat">' + list.map(function (c) {
        var mine = c.from === 'member';
        return '<div class="chat__msg' + (mine ? ' is-me' : '') + '">' + E(c.text).replace(/\n/g, '<br>') + '<small>' + (mine ? '나' : '포스트윙') + ' · ' + E(c.at) + '</small></div>';
      }).join('') + '</div>' : '') +
      '<div class="form-grid"><div class="f f--12"><label for="chatText">이 주문에 대해 물어보기</label><textarea id="chatText" data-keep="chat" placeholder="예: 포장할 때 완충재를 넉넉히 넣어 주세요"></textarea></div></div>' +
      '<div class="actions" style="margin-top:12px"><button type="button" class="btn btn--sm" id="chatSend">문의 남기기</button></div></section>';
  }

  /* ---------- 그리기 ---------- */
  function render() {
    var me = PW.me(); if (!me) return;
    var o = PW.order(id);
    if (!o || o.memberId !== me.id) {
      view.innerHTML = '<div class="panel empty"><b>주문을 찾을 수 없습니다</b>주문번호가 틀렸거나 다른 회원의 주문입니다.<br><a class="btn btn--sm" href="mypage.html">신청 현황으로</a></div>';
      return;
    }
    // 쓰던 글은 다시 그려도 남김
    var keep = {};
    $$('[data-keep]', view).forEach(function (i) { keep[i.dataset.keep] = i.value; });
    document.title = o.id + ' 주문 상세 | 포스트윙';
    view.innerHTML =
      '<nav class="crumb" aria-label="위치"><a href="mypage.html">신청 현황</a><span aria-hidden="true">/</span><span>' + E(o.id) + '</span></nav>' +
      '<div class="page__head"><div><h1 class="page__title od-title"><span>' + E(o.id) + '</span>' + UI.chip(o.status) + '</h1>' +
      '<p class="page__desc">' + (o.type === 'buy' ? '구매대행' : '배송대행') + ' · ' + E(o.created) + ' 신청</p></div>' +
      '<div class="actions" style="margin:0">' + headButtons(o) + '</div></div>' +
      progress(o) +
      '<div class="detail"><aside>' + secQuote(o) + secCharges(o) + secKr(o) + '</aside>' +
      '<div class="detail__main">' + secDest(o) + secReceiver(o) + secItems(o) + secAddons(o) + secBoxes(o) + secChat(o) + secLog(o) + '</div></div>';
    Object.keys(keep).forEach(function (k) { var i = $('[data-keep="' + k + '"]', view); if (i) i.value = keep[k]; });
  }

  /* ---------- 움직임 ---------- */
  function cancel(o) {
    var m = UI.modal('신청을 취소할까요?', '<p>' + E(o.id) + ' 건이 신청취소로 바뀝니다.' + (o.status === 'REQ' ? ' 이미 센터로 보낸 상품이 있으면 주문 문의로 먼저 알려 주십시오.' : '') + '</p>' +
      '<div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>그대로 두기</button><button type="button" class="btn btn--sm btn--danger" id="doCancel">신청 취소</button></div>');
    $('#doCancel', m).addEventListener('click', function () {
      var r = PW.setStatus(o.id, 'CANCEL', '회원'); m.close();
      UI.toast(r.ok ? '신청을 취소했습니다' : '취소하지 못했습니다. ' + (r.why || ''));
    });
  }
  function saveTrk(o, idx) {
    var input = $('[data-trk="' + idx + '"]'), v = input.value.trim();
    if (!v) { UI.toast('송장번호를 적어 주십시오'); input.focus(); return; }
    var hit = PW.findByTracking(v);
    if (hit) { UI.toast('이미 ' + hit.order.id + ' 건에 등록한 송장번호입니다'); input.focus(); return; }
    var items = JSON.parse(JSON.stringify(o.items)); items[idx].tracking = v;
    input.value = '';
    PW.updateOrder(o.id, { items: items }, '회원');
    UI.toast('송장번호를 저장했습니다');
  }
  function saveRocket(o) {
    if (!canEditRocket(o)) { UI.toast('입고완료 뒤에는 주문 문의로 요청해 주십시오'); return; }
    var dest = JSON.parse(JSON.stringify(o.dest)), items = JSON.parse(JSON.stringify(o.items));
    if ($('#rkNo')) dest.bookingNo = $('#rkNo').value.trim();
    if ($('#rkCenter')) dest.centerName = $('#rkCenter').value.trim();
    dest.bookingDate = $('#rkDate').value;
    $$('[data-bar]', view).forEach(function (i) { if (items[+i.dataset.bar]) items[+i.dataset.bar].barcode = i.value.trim(); });
    PW.updateOrder(o.id, { dest: dest, items: items }, '회원');
    UI.toast(dest.type === 'ROCKET' ? '쿠팡 입고 정보를 저장했습니다' : '받을 곳을 저장했습니다');
  }
  function showPhotos(o, idx) {
    var it = o.items[idx];
    UI.modal(itemName(it) + ' 실사 사진', '<div class="photos">' + photosOf(o, it).map(function (src) { return '<img src="' + E(src) + '" alt="' + E(itemName(it)) + ' 실사">'; }).join('') + '</div>');
  }
  view.addEventListener('click', function (e) {
    var o = PW.order(id); if (!o || o.memberId !== PW.me().id) return;
    var t = e.target, act = t.closest('[data-act]'), ts = t.closest('[data-trk-save]'), ph = t.closest('[data-photo]');
    if (act && act.dataset.act === 'cancel') cancel(o);
    else if (act && act.dataset.act === 'again') { var r = PW.setStatus(o.id, 'REQ', '회원'); UI.toast(r.ok ? '다시 접수 신청했습니다' : '다시 신청하지 못했습니다. ' + (r.why || '')); }
    else if (ts) saveTrk(o, +ts.dataset.trkSave);
    else if (ph) showPhotos(o, +ph.dataset.photo);
    else if (t.closest('#rkSave')) saveRocket(o);
    else if (t.closest('#chatSend')) {
      var box = $('#chatText'), text = box.value.trim();
      if (!text) { UI.fieldError(box, '문의할 내용을 적어 주십시오'); box.focus(); return; }
      box.value = '';
      PW.addChat(o.id, 'member', text);
      UI.toast('문의를 남겼습니다');
    }
  });
  view.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('[data-trk]')) { var o = PW.order(id); if (o) saveTrk(o, +e.target.dataset.trk); }
  });
  PW.on(render);
  render();
})();
