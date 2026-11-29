/* 주문 상세: order.html?id=주문번호 (아름 구성: 주문정보 → 받을 곳 → 받는 사람 정보 → 상품정보 → 금액정보 → 결제정보 → 부가서비스 → 주문 문의 → 진행 기록) */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  var id = UI.qs('id') || '', view = $('#view');
  var S = PW.db.settings;

  var DEST = MY.DEST;
  var PAY_NAME = { deposit: '예치금', bank: '무통장입금', card: '카드결제' };
  var ROCKET_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED'];
  var BUY_OPEN = ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'];
  var GUIDE = {
    ERR_IN: ['err', '입고한 상품에 확인할 점이 있습니다. 아래에서 내용을 보고 오류무시 또는 반품신청을 골라 주십시오.'],
    STOCK_ERR: ['err', '재고로 맡긴 상품에 확인할 점이 있습니다.'],
    NOT_ARRIVED: ['warn', '상품이 아직 센터에 도착하지 않았습니다. 트래킹번호가 맞는지 확인해 주십시오.'],
    HOLD: ['warn', '출고를 잠시 멈췄습니다. 까닭은 아래 주문 문의에 남겨 드립니다.'],
    ERR_IGN: ['', '확인을 마쳤습니다. 곧 입고 처리를 이어 갑니다.'],
    CANCEL: ['', '취소한 신청입니다.'],
    BUY_QUOTE: ['', '구매 견적을 내는 중입니다. 견적이 나오면 결제할 금액이 결제정보에 표시됩니다.'],
    BUY_PAY_WAIT: ['warn', '견적이 나왔습니다. 결제하면 바로 구매를 시작합니다.'],
    BUY_PAID: ['', '결제를 확인했습니다. 상품을 구매하는 중입니다.'],
    BUY_DONE: ['', '구매를 마쳤습니다. 상품이 센터에 도착하면 배송 단계로 넘어갑니다.'],
    RET_REQ: ['', '반품 신청을 받았습니다. 반품 비용을 확인하는 중입니다.'],
    RET_PAY_WAIT: ['warn', '반품 비용이 나왔습니다. 결제하면 반품을 보냅니다.'],
    RET_PAID: ['', '결제를 확인했습니다. 반품을 보내는 중입니다.'],
    RET_DONE: ['', '반품을 보냈습니다. 판매자 환불을 기다립니다.'],
    REFUND_DONE: ['', '환불까지 끝났습니다.']
  };

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function itemName(it) { return it.name || it.nameEn || '상품'; }
  function rights(o) { return PW.canCustomerEdit ? PW.canCustomerEdit(o) : { items: ['TEMP', 'REQ'].indexOf(o.status) >= 0, waitItemsOnly: false, receiver: ['TEMP', 'REQ', 'IN_PROG'].indexOf(o.status) >= 0, cancel: ['TEMP', 'REQ'].indexOf(o.status) >= 0 }; }
  function canItem(o, it) { var r = rights(o); return r.items && (!r.waitItemsOnly || it.state === 'WAIT'); }
  function sec(title, body, btn, attr) { return '<section class="panel is-flat"' + (attr || '') + '><h2 class="panel__title"><span>' + title + '</span>' + (btn || '') + '</h2>' + body + '</section>'; }
  function kv(rows) {
    return '<dl class="kv">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd' + (r[2] ? ' class="is-wide"' : '') + '>' + (r[1] || '') + '</dd>'; }).join('') + '</dl>';
  }
  function dl(rows) { return '<dl class="dl">' + rows.filter(function (r) { return r[1]; }).map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl>'; }
  function tbtn(act, icon, text) { return '<button type="button" class="btn btn--xs" data-act="' + act + '"><i class="ph ' + icon + '" aria-hidden="true"></i> ' + text + '</button>'; }

  /* ---------- 진행 막대 ---------- */
  function reasonText(o) {
    var r = '';
    if (o.status === 'HOLD') r = o.holdReason || '';
    else if (o.status === 'CANCEL') r = o.cancelReason || '';
    return r ? ' 사유: ' + r : '';
  }
  function progress(o) {
    var st = o.status === 'EXTRA_WAIT' || o.status === 'EXTRA_PAID' ? 'OUT_DONE' : o.status;
    var at = PW.FLOW.indexOf(st), html = '';
    if (at >= 0) {
      html = '<div class="panel">' + '<ol class="prog" aria-label="진행 단계">' + PW.FLOW.map(function (c, i) {
        return '<li class="' + (i < at ? 'is-done' : i === at ? 'is-now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + E(PW.STATUS(c)) + '</span></li>';
      }).join('') + '</ol></div>';
      if (o.status === 'EXTRA_WAIT') html += '<div class="note note--warn" style="margin-top:12px"><i class="ph ph-warning" aria-hidden="true"></i><span>출고 뒤 추가비용이 생겼습니다. 아래 결제정보에서 내역을 보고 결제해 주십시오.</span></div>';
    } else {
      var g = GUIDE[o.status] || ['', PW.STATUS(o.status) + ' 상태입니다.'];
      html = '<div class="note' + (g[0] ? ' note--' + g[0] : '') + '"><i class="ph ph-info" aria-hidden="true"></i><span>' + E(g[1]) + E(reasonText(o)) + '</span></div>';
    }
    if (o.mergeReq) html += '<div class="note" style="margin-top:12px"><i class="ph ph-stack" aria-hidden="true"></i><span>묶음 신청 중입니다 (' + E((o.mergeReq.ids || []).join(', ')) + ').</span></div>';
    return html;
  }
  /* 오류입고: 사유와 고를 것 */
  function secError(o) {
    if (o.status !== 'ERR_IN' && o.status !== 'STOCK_ERR') return '';
    var errs = o.items.filter(function (it) { return it.state === 'ERR'; });
    return '<div class="errbox" id="err"><b class="red">오류입고</b> 아래 상품에 오류가 있습니다.<ul>' + errs.map(function (it) {
      return '<li><b>' + E(itemName(it)) + '</b> : ' + E(it.errReason || '사유 확인 중') + (it.errMemo ? ' (' + E(it.errMemo) + ')' : '') + ((it.errPhotos || []).length ? ' <button type="button" class="btn btn--xs btn--gray" data-errphoto="' + o.items.indexOf(it) + '">오류 사진 ' + it.errPhotos.length + '장</button>' : '') + '</li>';
    }).join('') + '</ul><div class="item__btns" style="justify-content:flex-start"><button type="button" class="btn btn--sm" data-act="errIgnore">오류무시 (그대로 진행)</button><button type="button" class="btn btn--sm btn--danger" data-act="errReturn">반품신청</button></div></div>';
  }

  /* ---------- 구역 ---------- */
  function secInfo(o) {
    var r = rights(o), canCenter = r.items && !r.waitItemsOnly && o.type !== 'buy' && o.type !== 'stock';
    var kr = o.krTracking ? E(o.krCarrier) + ' : <a class="blue" href="track.html?q=' + encodeURIComponent(o.id) + '"><b>' + E(o.krTracking) + '</b></a>' + (o.shippedAt ? ' <small style="color:var(--mute)">출고 ' + E(o.shippedAt) + '</small>' : '') : '';
    return sec('주문정보', kv([
      ['주문번호', '<b>' + E(o.id) + '</b>'],
      ['진행상태', E(PW.STATUS(o.status)) + ' (상품 : ' + E(MY.wareState(o)) + ')'],
      ['센터/운송방식', E(MY.centerName(o)) + ' / ' + E(MY.methodName(o))],
      ['신청구분', E(PW.orderKind ? PW.orderKind(o) : '배송대행') + ' (예치금결제 : ' + (o.autoPay ? '자동결제' : '수동결제') + ')'],
      ['운송장번호', kr, true]
    ]), canCenter ? tbtn('center', 'ph-pencil-simple', '센터 수정') : '');
  }
  function yes(v) { return v === true ? '신청함' : v === false || v == null ? '' : E(v); }
  function canEditRocket(o) { var t = (o.dest || {}).type; return (t === 'ROCKET' && ROCKET_OPEN.indexOf(o.status) >= 0) || (o.type === 'buy' && !!t && t !== 'HOME' && BUY_OPEN.indexOf(o.status) >= 0); }
  function secDest(o) {
    if (o.type === 'stock' || o.type === 'return') return '';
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
      ['메모', E(d.memo)]
    ]);
    if (edit) {
      body += '<div class="pad"><div class="form-grid">' +
        (buyEdit ? '<div class="f"><label for="rkCenter">물류센터</label><input type="text" id="rkCenter" data-keep="rkCenter" maxlength="60" value="' + E(d.centerName) + '"></div>' : '') +
        (rocket ? '<div class="f"><label for="rkNo">입고 예약번호</label><input type="text" id="rkNo" data-keep="rkNo" value="' + E(d.bookingNo) + '"><small>쿠팡 윙에서 입고를 예약하고 받은 번호</small></div>' : '') +
        '<div class="f"><label for="rkDate">입고 예약일</label><input type="date" id="rkDate" data-keep="rkDate" value="' + E(d.bookingDate) + '"></div>' +
        (rocket ? o.items.map(function (it, i) {
          return '<div class="f"><label for="rkBar' + i + '">' + E(itemName(it)) + ' 바코드</label><input type="text" id="rkBar' + i + '" data-keep="rkBar' + i + '" data-bar="' + i + '" value="' + E(it.barcode) + '" placeholder="쿠팡 상품 바코드"></div>';
        }).join('') : '') + '</div>' +
        '<div class="actions" style="margin-top:12px"><button type="button" class="btn btn--sm" id="rkSave">' + (rocket ? '쿠팡 입고 정보 저장' : '받을 곳 저장') + '</button></div></div>';
    } else if (rocket) {
      if (bar.length) body += dl(bar.map(function (it) { return [E(itemName(it)) + ' 바코드', E(it.barcode)]; }));
      if (o.status !== 'CANCEL') body += '<div class="pad"><div class="note"><i class="ph ph-info" aria-hidden="true"></i><span>입고완료 뒤에는 예약번호·예약일·바코드를 여기서 바꿀 수 없습니다. 바꿔야 하면 아래 주문 문의로 요청해 주십시오.</span></div></div>';
    }
    return sec('받을 곳', body);
  }
  function secReceiver(o) {
    var r = o.receiver || {}, biz = r.kind === 'biz';
    var body = kv([
      ['이름', E(r.nameKo) + (r.nameEn ? ' / ' + E(r.nameEn) : ''), true],
      ['개인통관 정보', (biz ? '사업자 : ' : '개인 : ') + E(biz ? r.bizNo : r.pccc)],
      ['연락처', E(r.phone)],
      ['주소', E((r.zip ? '(' + r.zip + ') ' : '') + (r.addr || '')), true],
      ['배송 요청사항', E(r.memo), true]
    ]);
    if (o.type === 'return' && o.returnInfo) {
      var ri = o.returnInfo, rr = ri.receiver || {};
      body += kv([['반품 사유', E(ri.reason), true], ['반품 방법', E(ri.way)], ['반품 송장', E([ri.carrier, ri.tracking].filter(Boolean).join(' : '))], ['반품 받는 곳', E([rr.name, rr.phone, rr.zip ? '(' + rr.zip + ')' : '', rr.addr].filter(Boolean).join(' ')), true]]);
    }
    return sec('받는 사람 정보', body, rights(o).receiver ? tbtn('receiver', 'ph-pencil-simple', '수취인 수정') : '');
  }
  function ctmsItem(it) {
    var c = it.category || '', n = it.customsItem || '';
    return c || n ? '[' + (it.listOk === false ? '일반통관' : '목록통관') + '] ' + E([c, n].filter(Boolean).join(', ')) : '';
  }
  function secItems(o) {
    var r = rights(o);
    var body = o.items.map(function (it, i) {
      var mine = canItem(o, it), ph = MY.photosOf(o, it);
      var btns = (mine ? '<button type="button" class="btn btn--xs" data-item="edit|' + i + '"><i class="ph ph-pencil-simple" aria-hidden="true"></i>수정</button><button type="button" class="btn btn--xs btn--danger" data-item="del|' + i + '"><i class="ph ph-trash" aria-hidden="true"></i>삭제</button>' : '') +
        (r.items ? '<button type="button" class="btn btn--xs btn--gray" data-item="copy|' + i + '"><i class="ph ph-copy" aria-hidden="true"></i>복사</button><button type="button" class="btn btn--xs btn--green" data-item="sub|' + i + '">Sub Tracking 등록</button>' : '') +
        (ph.length ? '<button type="button" class="btn btn--xs btn--gray" data-item="photo|' + i + '">실사보기 ' + ph.length + '</button>' : '');
      var trk = it.tracking ? E(it.tracking) + (it.carrier ? ' <small style="color:var(--mute)">' + E(it.carrier) + '</small>' : '')
        : (mine && o.type !== 'buy' && it.state === 'WAIT') ? '<span class="with-btn" style="max-width:320px"><input class="input" type="text" data-trk="' + i + '" data-keep="trk' + i + '" placeholder="트래킹번호" aria-label="' + E(itemName(it)) + ' 트래킹번호"><button type="button" class="btn btn--xs" data-trk-save="' + i + '">저장</button></span>' : '';
      if ((it.subTrackings || []).length) trk += '<br><small>Sub Tracking : ' + E(it.subTrackings.join(', ')) + '</small>';
      var sum = (+it.qty || 0) * (+it.price || 0);
      var st = '(' + E(PW.ITEM_STATE[it.state] || it.state) + ')' + (it.state === 'ERR' && it.errReason ? ' <span class="red">' + E(it.errReason) + '</span>' : '');
      return '<div class="item"><div class="item__side"><div class="item__no">상품번호 <b>' + E(MY.itemNo(o, i)) + '</b></div>' +
        '<div class="item__img">' + (it.img ? '<img src="' + E(it.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</div><div class="item__btns">' + btns + '</div></div>' +
        kv([
          ['트래킹번호', trk, true],
          ['오더번호', E(it.shopOrderNo), true],
          ['쇼핑몰 URL', E(it.url || it.shop), true],
          ['상품명', '<span class="blue">' + E(itemName(it)) + (it.nameEn && it.name && it.name !== it.nameEn ? ' (' + E(it.nameEn) + ')' : '') + '</span>', true],
          ['통관품목', ctmsItem(it)],
          ['단가 * 수량', '¥' + MY.fix2(it.price) + ' * ' + E(it.qty) + ' = <span class="red">¥' + MY.fix2(sum) + '</span>'],
          ['색상/사이즈', E([it.color, it.size].filter(Boolean).join(' / '))],
          ['입고상태', st],
          ['상품메모', E(it.memo) + (it.barcode ? (it.memo ? ' · ' : '') + '바코드 ' + E(it.barcode) : ''), true]
        ]) + '</div>';
    }).join('');
    return sec('상품정보', body, r.items && o.type !== 'return' ? '<button type="button" class="btn btn--xs btn--line" data-act="addItem"><i class="ph ph-plus-square" aria-hidden="true"></i> 상품 추가</button>' : '', ' id="items"');
  }
  function secMoney(o) {
    var y = MY.sumYuan(o), u = MY.usd(y), lim = (S.customs || {}).listLimitUsd || 150;
    var list = u <= lim && o.items.every(function (it) { return it.listOk !== false; });
    return sec('금액정보', kv([['트래킹수', MY.trkCount(o) + '개'], ['총 수량', String(MY.sumQty(o))], ['총금액', '¥' + MY.fix2(y) + ' ( USD ' + MY.fix2(u) + ' )'], ['통관구분', list ? '목록통관' : '일반통관']]));
  }
  function secPay(o) {
    var list = (o.charges || []).filter(function (c) { return c.state === 'WAIT' || c.state === 'PAID'; }), due = PW.due(o), wm = MY.waitMap(PW.me());
    if (!list.length && o.type !== 'buy') return '';
    var body = !list.length ? '<p style="color:var(--mute)">견적을 준비 중입니다. 견적이 나오면 구매비용이 여기에 표시됩니다.</p>' : '<div class="paytxt">' + list.map(function (c) {
      var st = c.state === 'PAID' ? '결제완료 · ' + (PAY_NAME[c.method] || c.method) + ' · ' + c.paidAt : wm[o.id] ? '입금대기중' : '미입금';
      return '<b class="h">' + E(MY.chargeName(c)) + ' - 총 결제 금액 : <span class="' + (c.state === 'PAID' ? '' : 'red') + '">' + UI.won(c.amount) + '</span> (' + E(st) + ')' + (c.type === 'BUY' ? ' <small style="font-weight:500;color:var(--mute)">결제대행 수수료 0% (오픈 특가)</small>' : '') + '</b>' +
        MY.chargeRows(o, c).map(function (r) { return '<span>- ' + r[0] + ' : ' + r[1] + '</span>'; }).join('');
    }).join('') + '</div>';
    if (due > 0) body += '<div class="actions" style="margin-top:14px;justify-content:flex-start"><a class="btn btn--sm" href="pay.html?id=' + encodeURIComponent(o.id) + '" id="goPay">결제하기 ' + UI.won(due) + '</a></div>';
    if (list.length) {
      var t = o.taxInvoice || {};
      body += '<div style="margin-top:14px;padding-top:12px;border-top:1px solid color-mix(in srgb,var(--ink) 12%,#fff)"><label class="check"><input type="checkbox" id="taxReq"' + (t.req ? ' checked' : '') + (t.done ? ' disabled' : '') + '><span>세금계산서 발행 요청' + (t.done ? ' (발행 완료 ' + E(t.doneAt || '') + ')' : '') + '</span></label>' +
        (t.req && !t.done ? '<div class="with-btn" style="max-width:420px;margin-top:8px"><input class="input" type="email" id="taxEmail" data-keep="taxEmail" value="' + E(t.email || PW.me().taxEmail || PW.me().email) + '" placeholder="세금계산서 받을 이메일" aria-label="세금계산서 받을 이메일"><button type="button" class="btn btn--xs" id="taxSave">저장</button></div>' : '') + '</div>';
    }
    return '<section class="panel" id="pay"><h2 class="panel__title"><span>결제정보</span></h2>' + body + '</section>';
  }
  function addonForm(o, on) {
    var picked = {}; (o.addons || []).forEach(function (a) { picked[a.code] = a; });
    var dis = on ? '' : ' disabled';
    var list = S.addons.filter(function (a) { return a.pick || picked[a.code]; });
    return '<dl class="opt">' +
      '<dt>예치금 결제</dt><dd><label><input type="radio" name="ap' + (on ? 'E' : '') + '" value="1"' + (o.autoPay ? ' checked' : '') + dis + '> 자동결제</label><label><input type="radio" name="ap' + (on ? 'E' : '') + '" value="0"' + (o.autoPay ? '' : ' checked') + dis + '> 수동결제</label></dd>' +
      '<dt>부가서비스</dt><dd>' + list.map(function (a) {
        var p = picked[a.code];
        return '<label><input type="checkbox" data-addon="' + E(a.code) + '"' + (p ? ' checked' : '') + dis + '> ' + E(a.name) + ' (' + UI.won(a.price) + ')' +
          (a.perQty ? (on ? ' <input type="number" min="1" value="' + (p ? Math.max(1, +p.qty || 1) : 1) + '" data-addon-qty="' + E(a.code) + '" aria-label="' + E(a.name) + ' 수량">' : (p ? ' × ' + Math.max(1, +p.qty || 1) : '')) : '') + '</label>';
      }).join('') + '</dd>' +
      '<dt>물류 요청사항</dt><dd>' + (on ? '<textarea id="adMemo" maxlength="500">' + E(o.centerMemo) + '</textarea>' : E(o.centerMemo)) + '</dd></dl>';
  }
  function secAddons(o) {
    if (o.type === 'return' || o.type === 'stock') return '';
    return sec('부가서비스', addonForm(o, false), rights(o).items ? tbtn('addons', 'ph-pencil-simple', '부가서비스 수정') : '');
  }
  function secLog(o) {
    var l = (o.log || []).slice().reverse();
    if (!l.length) return '';
    return '<section class="panel"><h2 class="panel__title"><span>진행 기록</span></h2><ol class="logs">' + l.map(function (x) { return '<li><time>' + E(x.at) + '</time><span>' + E(x.text) + '</span></li>'; }).join('') + '</ol></section>';
  }
  function secChat(o) {
    var list = PW.chats(o.id);
    return '<section class="panel" id="chat"><h2 class="panel__title"><span>주문 문의</span></h2>' +
      (list.length ? '<div class="chat">' + list.map(function (c) {
        var mine = c.from === 'member';
        return '<div class="chat__msg' + (mine ? ' is-me' : '') + '">' + E(c.text).replace(/\n/g, '<br>') + '<small>' + (mine ? '나' : '관리') + ' · ' + E(c.at) + '</small></div>';
      }).join('') + '</div>' : '') +
      '<div class="form-grid"><div class="f f--12"><textarea id="chatText" data-keep="chat" aria-label="주문 문의 내용" placeholder="예: 포장할 때 완충재를 넉넉히 넣어 주세요"></textarea></div></div>' +
      '<div class="actions" style="margin-top:10px;justify-content:center"><button type="button" class="btn btn--sm" id="chatSend">주문문의 등록</button></div></section>';
  }
  function footButtons(o) {
    var r = rights(o), b = ['<a class="btn btn--ink" href="mypage.html">목록으로</a>'];
    if (o.status === 'TEMP') b.push('<a class="btn btn--line" href="' + (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + encodeURIComponent(o.id) + '">이어 쓰기</a>', '<button type="button" class="btn" data-act="submit">접수신청</button>');
    if (o.status === 'CANCEL' && o.type !== 'buy' && PW.canMove(o, 'REQ') && !o.returnOrderId) b.push('<button type="button" class="btn" data-act="again">다시 신청</button>');
    if (o.type !== 'return' && o.type !== 'stock') b.push('<button type="button" class="btn btn--line" data-act="copyOrder">주문복사</button>');
    if (MY.canBundle(o) && o.status !== 'TEMP') b.push('<button type="button" class="btn btn--line" data-act="bundle">' + (o.mergeReq ? '묶음 신청 중' : '묶음') + '</button>');
    if (PW.canReturn && PW.canReturn(o) && o.status !== 'ERR_IN' && PW.arrived(o) > 0) b.push('<button type="button" class="btn btn--line" data-act="return">반품신청</button>');
    if (o.status === 'TEMP' || o.status === 'CANCEL') { if (!(o.charges || []).some(function (c) { return c.state === 'PAID'; })) b.push('<button type="button" class="btn btn--danger" data-act="delete">주문삭제</button>'); }
    else if (r.cancel && PW.canMove(o, 'CANCEL')) b.push('<button type="button" class="btn btn--danger" data-act="cancel">신청취소</button>');
    return '<div class="foot-btns">' + b.join('') + '</div>';
  }

  /* ---------- 그리기 ---------- */
  function render() {
    var me = PW.me(); if (!me) return;
    var o = PW.order(id);
    if (!o || o.memberId !== me.id) {
      view.innerHTML = '<div class="my-title"><h1>주문 신청 현황</h1></div><div class="panel empty"><b>주문을 찾을 수 없습니다</b>주문번호가 틀렸거나 지운 주문입니다.<br><a class="btn btn--sm" href="mypage.html">목록으로</a></div>';
      return;
    }
    var keep = {}, act = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.keep : '';
    $$('[data-keep]', view).forEach(function (i) { keep[i.dataset.keep] = i.value; });
    document.title = o.id + ' 주문 상세 | 포스트윙';
    view.innerHTML = '<div class="my-title"><h1>주문 신청 현황</h1></div>' + progress(o) + '<div style="height:14px"></div>' + secError(o) +
      secInfo(o) + secDest(o) + secReceiver(o) + secItems(o) + secMoney(o) + secPay(o) + secAddons(o) + secChat(o) + secLog(o) + footButtons(o);
    Object.keys(keep).forEach(function (k) { var i = $('[data-keep="' + k + '"]', view); if (i && keep[k]) i.value = keep[k]; });
    if (act) { var f = $('[data-keep="' + act + '"]', view); if (f) f.focus(); }
  }

  /* ---------- 팝업들 ---------- */
  function fld(idv, label, val, opt) {
    opt = opt || {};
    return '<div class="f ' + (opt.w || '') + '"><label for="' + idv + '">' + label + (opt.req ? ' <span class="req">*</span>' : '') + '</label>' +
      (opt.html || '<input type="' + (opt.type || 'text') + '" id="' + idv + '" value="' + E(val == null ? '' : val) + '"' + (opt.attr ? ' ' + opt.attr : '') + '>') + (opt.help ? '<small>' + opt.help + '</small>' : '') + '</div>';
  }
  function need(m, sel, msg, test) { var i = $(sel, m), v = i.value.trim(), bad = !v ? msg : (test && !test(v) ? msg : ''); UI.fieldError(i, bad); return !bad; }
  function foot(okId, okText) { return '<div class="actions" style="justify-content:center;margin-top:16px"><button type="button" class="btn btn--sm" id="' + okId + '">' + okText + '</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div>'; }

  function popCenter(o) {
    var cs = (PW.centerList ? PW.centerList() : S.centers).filter(function (c) { return c.use !== false && c.use !== 'N'; });
    var m = UI.modal('센터 수정', '<div class="form-grid">' +
      fld('pcCenter', '센터', '', { req: 1, html: '<select id="pcCenter">' + cs.map(function (c) { return '<option value="' + E(c.id) + '"' + (c.id === o.centerId ? ' selected' : '') + '>' + E(c.name) + '</option>'; }).join('') + '</select>' }) +
      fld('pcMethod', '운송방식', '', { req: 1, html: '<select id="pcMethod"></select>' }) + '</div>' + foot('pcSave', '저장'));
    function methods() {
      var c = $('#pcCenter', m).value, list = Object.keys(PW.METHODS).filter(function (k) { return PW.rate(c, k); });
      $('#pcMethod', m).innerHTML = list.map(function (k) { return '<option value="' + k + '"' + (k === o.methodId ? ' selected' : '') + '>' + E(PW.METHODS[k].name) + '</option>'; }).join('');
    }
    methods(); $('#pcCenter', m).addEventListener('change', methods);
    $('#pcSave', m).addEventListener('click', function () {
      var c = $('#pcCenter', m).value, me = $('#pcMethod', m).value; if (!c || !me) { UI.toast('센터와 운송방식을 골라 주십시오'); return; }
      PW.updateOrder(o.id, { centerId: c, methodId: me }, '회원'); m.close(); UI.toast('센터를 수정했습니다');
    });
  }
  function popReceiver(o) {
    var r = o.receiver || {}, me = PW.me(), book = me.addrBook || [];
    var m = UI.modal('수취인 수정', '<div class="form-grid">' +
      (book.length ? fld('prBook', '주소록에서 불러오기', '', { w: 'f--12', html: '<select id="prBook"><option value="">= 나의 주소록</option>' + book.map(function (a) { return '<option value="' + E(a.id) + '">' + E((a.label ? a.label + ' · ' : '') + a.name + ' · ' + a.addr) + '</option>'; }).join('') + '</select>' }) : '') +
      fld('prKind', '통관 구분', '', { req: 1, html: '<select id="prKind"><option value="person"' + (r.kind === 'biz' ? '' : ' selected') + '>개인</option><option value="biz"' + (r.kind === 'biz' ? ' selected' : '') + '>사업자</option></select>' }) +
      fld('prNo', '개인통관고유부호 / 사업자등록번호', r.kind === 'biz' ? r.bizNo : r.pccc, { req: 1 }) +
      fld('prKo', '이름(한글)', r.nameKo, { req: 1 }) + fld('prEn', '이름(영문)', r.nameEn, { req: 1 }) +
      fld('prPhone', '연락처', r.phone, { req: 1, type: 'tel' }) + fld('prZip', '우편번호', r.zip, { req: 1, attr: 'maxlength="5" inputmode="numeric"' }) +
      fld('prAddr', '주소', r.addr, { req: 1, w: 'f--12' }) + fld('prMemo', '배송 요청사항', r.memo, { w: 'f--12' }) + '</div>' + foot('prSave', '저장'));
    var bk = $('#prBook', m);
    if (bk) bk.addEventListener('change', function () {
      var a = book.filter(function (x) { return x.id === bk.value; })[0]; if (!a) return;
      $('#prKo', m).value = a.name || ''; $('#prPhone', m).value = a.phone || ''; $('#prZip', m).value = a.zip || ''; $('#prAddr', m).value = a.addr || ''; if (a.memo) $('#prMemo', m).value = a.memo;
    });
    $('#prSave', m).addEventListener('click', function () {
      var biz = $('#prKind', m).value === 'biz', ok = true;
      [need(m, '#prKo', '이름을 적어 주십시오'), need(m, '#prEn', '영문 이름을 영문자로 적어 주십시오', function (v) { return /^[A-Za-z][A-Za-z0-9 .,'&-]*$/.test(v); }),
        need(m, '#prNo', biz ? '사업자등록번호 10자리를 적어 주십시오' : '개인통관고유부호는 P와 숫자 12자리입니다', function (v) { return biz ? v.replace(/\D/g, '').length === 10 : /^P\d{12}$/i.test(v); }),
        need(m, '#prPhone', '연락처를 숫자 9~11자리로 적어 주십시오', function (v) { var d = v.replace(/\D/g, ''); return d.length >= 9 && d.length <= 11; }),
        need(m, '#prZip', '우편번호는 숫자 5자리입니다', function (v) { return /^\d{5}$/.test(v); }), need(m, '#prAddr', '주소를 적어 주십시오')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var n = clone(r); n.kind = biz ? 'biz' : 'person'; n.nameKo = $('#prKo', m).value.trim(); n.nameEn = $('#prEn', m).value.trim().toUpperCase(); n.phone = $('#prPhone', m).value.trim();
      n.zip = $('#prZip', m).value.trim(); n.addr = $('#prAddr', m).value.trim(); n.memo = $('#prMemo', m).value.trim();
      if (biz) n.bizNo = $('#prNo', m).value.trim(); else n.pccc = $('#prNo', m).value.trim().toUpperCase();
      PW.updateOrder(o.id, { receiver: n }, '회원'); m.close(); UI.toast('수취인을 수정했습니다');
    });
  }
  function popItem(o, idx) {
    var isNew = idx == null, it = isNew ? {} : o.items[idx];
    var ci = (S.customsItems || []).filter(function (c) { return c.use !== false; });
    var cur = it.customsItem ? it.category + '|' + it.customsItem : '';
    var cats = ci.length ? '<select id="piCat"><option value="">= 통관품목 선택</option>' + ci.map(function (c) { var v = c.cat + '|' + c.name; return '<option value="' + E(v) + '"' + (v === cur ? ' selected' : '') + '>[' + (c.listOk === false ? '일반통관' : '목록통관') + '] ' + E(c.cat) + '> ' + E(c.name) + '</option>'; }).join('') + '</select>'
      : '<select id="piCat"><option value="">= 통관품목 선택</option>' + S.categories.map(function (c) { return '<option value="' + E(c) + '|"' + (c === it.category ? ' selected' : '') + '>' + E(c) + '</option>'; }).join('') + '</select>';
    var m = UI.modal(isNew ? '상품등록' : '상품 수정', (isNew ? '' : '<p class="pop-h">상품No. ' + E(MY.itemNo(o, idx)) + '</p>') + '<div class="form-grid">' +
      (o.type === 'buy' ? '' : fld('piTrk', '트래킹번호', it.tracking, { help: '아직 없으면 비워 두고 나중에 주문 신청 현황에서 넣을 수 있습니다', attr: it.state && it.state !== 'WAIT' ? 'disabled' : '' })) +
      fld('piOrd', '오더번호', it.shopOrderNo) + fld('piUrl', '쇼핑몰 URL', it.url || it.shop, { w: 'f--12' }) +
      fld('piName', '상품명(영문)', it.nameEn || it.name, { req: 1 }) + fld('piCat', '통관품목', '', { req: 1, html: cats }) +
      fld('piPrice', '단가(위안)', it.price, { req: 1, type: 'number', attr: 'min="0" step="0.01"' }) + fld('piQty', '수량', it.qty || 1, { req: 1, type: 'number', attr: 'min="1" step="1"' }) +
      fld('piColor', '색상', it.color, { req: 1 }) + fld('piSize', '사이즈', it.size, { req: 1 }) +
      fld('piImg', '이미지 주소', it.img, { w: 'f--12' }) + fld('piMemo', '상품메모', it.memo, { w: 'f--12' }) + '</div>' + foot('piSave', isNew ? '등록' : '저장'));
    if (cur && !$('#piCat', m).value && it.category) { var op = $$('#piCat option', m).filter(function (x) { return x.value.split('|')[0] === it.category; })[0]; if (op) op.selected = true; }
    $('#piSave', m).addEventListener('click', function () {
      var ok = true;
      [need(m, '#piName', '상품명을 영문으로 적어 주십시오'), need(m, '#piCat', '통관품목을 골라 주십시오'), need(m, '#piPrice', '단가를 0보다 크게 적어 주십시오', function (v) { return +v > 0; }),
        need(m, '#piQty', '수량을 1 이상으로 적어 주십시오', function (v) { return +v >= 1 && Math.floor(+v) === +v; }), need(m, '#piColor', '색상을 적어 주십시오'), need(m, '#piSize', '사이즈를 적어 주십시오')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var cat = $('#piCat', m).value.split('|'), def = ci.filter(function (c) { return c.cat === cat[0] && c.name === cat[1]; })[0] || {};
      var trk = $('#piTrk', m) ? $('#piTrk', m).value.trim() : '';
      var patch = { shopOrderNo: $('#piOrd', m).value.trim(), url: $('#piUrl', m).value.trim(), nameEn: $('#piName', m).value.trim(), name: $('#piName', m).value.trim(), category: cat[0], customsItem: cat[1] || '', hs: def.hs || it.hs || '', listOk: def.listOk !== false,
        price: +$('#piPrice', m).value, qty: +$('#piQty', m).value, color: $('#piColor', m).value.trim(), size: $('#piSize', m).value.trim(), img: $('#piImg', m).value.trim(), memo: $('#piMemo', m).value.trim() };
      var r;
      if (isNew) {
        patch.tracking = trk; patch.shop = patch.url;
        r = PW.addItem(o.id, patch, '회원');
        if (!r.ok) { UI.toast('등록하지 못했습니다. ' + (r.why || '')); return; }
        m.close(); UI.toast('상품을 추가했습니다'); return;
      }
      if ($('#piTrk', m) && !$('#piTrk', m).disabled && trk !== (it.tracking || '')) {
        r = PW.setItemTracking(o.id, idx, trk, '회원');
        if (!r.ok) { UI.fieldError($('#piTrk', m), r.why || '트래킹번호를 저장하지 못했습니다'); return; }
      }
      var items = clone(PW.order(o.id).items); Object.keys(patch).forEach(function (k) { items[idx][k] = patch[k]; });
      PW.updateOrder(o.id, { items: items }, '회원'); m.close(); UI.toast('상품을 수정했습니다');
    });
  }
  function popSub(o, idx) {
    var it = o.items[idx], list = (it.subTrackings || []).slice(); if (!list.length) list.push('');
    var m = UI.modal('Sub Tracking 등록', '<p style="font-size:13px;color:var(--mute);margin-bottom:10px">' + E(itemName(it)) + ' · 대표 트래킹번호 ' + E(it.tracking || '없음') + '<br>한 상품이 여러 박스로 나뉘어 올 때 나머지 트래킹번호를 적습니다.</p><div class="sub-rows" id="psRows"></div>' +
      '<div class="actions" style="justify-content:flex-start;margin-top:8px"><button type="button" class="btn btn--xs btn--line" id="psAdd">+ 추가</button></div>' + foot('psSave', '저장'));
    function row(v) { return '<div><input type="text" value="' + E(v) + '" placeholder="Sub Tracking 번호" aria-label="Sub Tracking 번호"><button type="button" class="btn btn--xs btn--gray" data-rm>삭제</button></div>'; }
    $('#psRows', m).innerHTML = list.map(row).join('');
    $('#psAdd', m).addEventListener('click', function () { $('#psRows', m).insertAdjacentHTML('beforeend', row('')); });
    $('#psRows', m).addEventListener('click', function (e) { var b = e.target.closest('[data-rm]'); if (b) b.parentNode.remove(); });
    $('#psSave', m).addEventListener('click', function () {
      var r = PW.setSubTrackings(o.id, idx, $$('#psRows input', m).map(function (i) { return i.value.trim(); }).filter(Boolean), '회원');
      if (!r.ok) { UI.toast('저장하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('Sub Tracking 을 저장했습니다');
    });
  }
  function popAddons(o) {
    var m = UI.modal('부가서비스 수정', addonForm(o, true) + foot('paSave', '저장'));
    $('#paSave', m).addEventListener('click', function () {
      var addons = $$('[data-addon]:checked', m).map(function (c) { var q = $('[data-addon-qty="' + c.dataset.addon + '"]', m); return { code: c.dataset.addon, qty: q ? Math.max(1, Math.floor(+q.value || 1)) : 1 }; });
      var auto = $('input[name=apE]:checked', m).value === '1';
      PW.updateOrder(o.id, { addons: addons, centerMemo: $('#adMemo', m).value.trim() }, '회원');
      if (auto !== !!o.autoPay) { if (PW.setAutoPay) PW.setAutoPay(o.id, auto, '회원'); else PW.updateOrder(o.id, { autoPay: auto }, '회원'); }
      m.close(); UI.toast('부가서비스를 수정했습니다');
    });
  }
  /* 반품신청: errOnly 면 오류입고 상품만(오류입고 주문) */
  function popReturn(o, errOnly) {
    var me = PW.me(), ways = PW.RETURN_WAYS || ['센터택배이용'];
    var m = UI.modal('반품신청', '<p class="pop-h">반품할 상품</p><div class="pick-items">' + o.items.map(function (it, i) {
      var err = it.state === 'ERR', can = errOnly ? err : true;
      return '<label><input type="checkbox" data-ri="' + i + '"' + (errOnly && err ? ' checked' : '') + (can ? '' : ' disabled') + '> ' + E(itemName(it)) + ' · ' + E(it.qty) + '개 (' + E(PW.ITEM_STATE[it.state] || it.state) + ')</label>';
    }).join('') + '</div>' + (errOnly ? '<p style="font-size:12.5px;color:var(--mute);margin-top:6px">정상 상품을 반품하려면 주문 문의로 알려 주십시오.</p>' : '') +
      '<div class="form-grid" style="margin-top:14px">' + fld('rtReason', '반품 사유', '', { req: 1, w: 'f--12' }) +
      fld('rtWay', '반품 방법', '', { html: '<select id="rtWay">' + ways.map(function (w, i) { return '<option' + (i === ways.length - 1 ? ' selected' : '') + '>' + E(w) + '</option>'; }).join('') + '</select>' }) + fld('rtTrk', '반품접수번호 / 판매자 안내 번호', '') +
      fld('rtName', '수취인명 (판매자)', '', { req: 1 }) + fld('rtPhone', '연락처', '', { req: 1, type: 'tel' }) + fld('rtZip', '우편번호', '') + fld('rtAddr', '주소 (중국 반품지)', '', { req: 1 }) +
      fld('rtMemo', '요청사항', '', { w: 'f--12' }) + '</div>' + foot('rtGo', '반품신청'));
    $('#rtGo', m).addEventListener('click', function () {
      var idxs = $$('[data-ri]:checked', m).map(function (c) { return +c.dataset.ri; }), ok = true;
      if (!idxs.length) { UI.toast('반품할 상품을 골라 주십시오'); return; }
      [need(m, '#rtReason', '반품 사유를 적어 주십시오'), need(m, '#rtName', '반품 받을 판매자 이름을 적어 주십시오'), need(m, '#rtPhone', '연락처를 적어 주십시오'), need(m, '#rtAddr', '반품 받을 주소를 적어 주십시오')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var info = { reason: $('#rtReason', m).value.trim(), way: $('#rtWay', m).value, tracking: $('#rtTrk', m).value.trim(), memo: $('#rtMemo', m).value.trim(),
        receiver: { name: $('#rtName', m).value.trim(), phone: $('#rtPhone', m).value.trim(), zip: $('#rtZip', m).value.trim(), addr: $('#rtAddr', m).value.trim() } };
      var r = PW.requestReturn(o.id, idxs, info, '회원');
      if (!r.ok) { UI.toast('반품을 신청하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('반품을 신청했습니다 (' + r.id + ')');
      setTimeout(function () { location.href = 'order.html?id=' + encodeURIComponent(r.id); }, 700);
    });
  }
  function ask(title, text, okText, danger, fn) {
    var m = UI.modal(title, '<p>' + text + '</p><div class="actions"><button type="button" class="btn btn--sm btn--line" data-close>닫기</button><button type="button" class="btn btn--sm' + (danger ? ' btn--danger' : '') + '" id="askOk">' + okText + '</button></div>');
    $('#askOk', m).addEventListener('click', function () { m.close(); fn(); });
  }

  /* ---------- 움직임 ---------- */
  function saveTrk(o, idx) {
    var input = $('[data-trk="' + idx + '"]'), v = input.value.trim();
    if (!v) { UI.toast('트래킹번호를 적어 주십시오'); input.focus(); return; }
    var r = PW.setItemTracking(o.id, idx, v, '회원');
    if (!r.ok) { UI.toast(r.why || '저장하지 못했습니다'); input.focus(); return; }
    UI.toast('트래킹번호를 저장했습니다' + (r.linked ? ' · 먼저 도착한 화물과 연결했습니다' : ''));
  }
  function saveRocket(o) {
    if (!canEditRocket(o)) { UI.toast('입고완료 뒤에는 주문 문의로 요청해 주십시오'); return; }
    var dest = clone(o.dest), items = clone(o.items);
    if ($('#rkNo')) dest.bookingNo = $('#rkNo').value.trim();
    if ($('#rkCenter')) dest.centerName = $('#rkCenter').value.trim();
    dest.bookingDate = $('#rkDate').value;
    $$('[data-bar]', view).forEach(function (i) { if (items[+i.dataset.bar]) items[+i.dataset.bar].barcode = i.value.trim(); });
    PW.updateOrder(o.id, { dest: dest, items: items }, '회원');
    UI.toast(dest.type === 'ROCKET' ? '쿠팡 입고 정보를 저장했습니다' : '받을 곳을 저장했습니다');
  }
  function saveTax(o, req) {
    var em = $('#taxEmail'), email = em ? em.value.trim() : ((o.taxInvoice || {}).email || PW.me().taxEmail || PW.me().email || '');
    if (req && em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { UI.toast('세금계산서 받을 이메일을 확인해 주십시오'); em.focus(); return; }
    PW.updateOrder(o.id, { taxInvoice: { req: req, email: email, done: false, doneAt: '' } }, '회원');
    UI.toast(req ? '세금계산서 발행을 요청했습니다' : '세금계산서 요청을 취소했습니다');
  }
  var ACT = {
    center: popCenter, receiver: popReceiver, addons: popAddons, addItem: function (o) { popItem(o, null); },
    bundle: function (o) { MY.bundle(o); },
    'return': function (o) { popReturn(o, false); },
    errReturn: function (o) { popReturn(o, true); },
    errIgnore: function (o) {
      ask('오류무시', '오류를 무시하고 그대로 진행하시겠습니까? 오류가 있던 상품도 그대로 입고 처리됩니다.', '그대로 진행', false, function () {
        var r = PW.customerResolveError(o.id, 'ignore', {}); UI.toast(r.ok ? '그대로 진행합니다' : '처리하지 못했습니다. ' + (r.why || ''));
      });
    },
    submit: function (o) { ask('접수신청', '접수신청 하시겠습니까?', '접수신청', false, function () { var r = PW.setStatus(o.id, 'REQ', '회원'); UI.toast(r.ok ? '접수신청했습니다' : '접수하지 못했습니다. ' + (r.why || '')); }); },
    again: function (o) { var r = PW.setStatus(o.id, 'REQ', '회원'); UI.toast(r.ok ? '다시 접수신청했습니다' : '다시 신청하지 못했습니다. ' + (r.why || '')); },
    cancel: function (o) {
      ask('신청취소', E(o.id) + ' 건을 신청취소 하시겠습니까? 이미 센터로 보낸 상품이 있으면 주문 문의로 먼저 알려 주십시오.', '신청취소', true, function () {
        var r = PW.setStatus(o.id, 'CANCEL', '회원'); UI.toast(r.ok ? '신청을 취소했습니다' : '취소하지 못했습니다. ' + (r.why || ''));
      });
    },
    'delete': function (o) {
      ask('주문삭제', E(o.id) + ' 건을 삭제하시겠습니까? 삭제한 주문은 목록에서 사라집니다.', '주문삭제', true, function () {
        var r = PW.deleteOrder ? PW.deleteOrder(o.id, '회원') : { ok: false, why: '' };
        if (!r.ok) { UI.toast('삭제하지 못했습니다. ' + (r.why || '')); return; }
        UI.toast('주문을 삭제했습니다'); setTimeout(function () { location.href = 'mypage.html'; }, 600);
      });
    },
    copyOrder: function (o) {
      try { sessionStorage.setItem('pw_apply_copy', o.id); } catch (e) { /* 저장소를 못 쓰면 주소의 copy 값만으로 넘어감 */ }
      location.href = (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?copy=' + encodeURIComponent(o.id);
    }
  };
  view.addEventListener('click', function (e) {
    var o = PW.order(id); if (!o || o.memberId !== PW.me().id) return;
    var t = e.target, x;
    if ((x = t.closest('[data-act]'))) { if (ACT[x.dataset.act]) ACT[x.dataset.act](o); }
    else if ((x = t.closest('[data-item]'))) {
      var p = x.dataset.item.split('|'), i = +p[1], it = o.items[i], r;
      if (p[0] === 'edit') popItem(o, i);
      else if (p[0] === 'sub') popSub(o, i);
      else if (p[0] === 'photo') UI.modal(itemName(it) + ' 실사보기', '<div class="pop-photos">' + MY.photosOf(o, it).map(function (s) { return '<img src="' + E(s) + '" alt="실사 사진">'; }).join('') + '</div>');
      else if (p[0] === 'copy') { r = PW.copyItem(o.id, i, '회원'); UI.toast(r.ok ? '상품을 복사했습니다. 트래킹번호는 비워 두었습니다' : '복사하지 못했습니다. ' + (r.why || '')); }
      else if (p[0] === 'del') ask('상품 삭제', E(itemName(it)) + ' 상품을 삭제하시겠습니까?', '삭제', true, function () { var d = PW.removeItem(o.id, i, '회원'); UI.toast(d.ok ? '상품을 삭제했습니다' : '삭제하지 못했습니다. ' + (d.why || '')); });
    }
    else if ((x = t.closest('[data-errphoto]'))) UI.modal('오류 사진', '<div class="pop-photos">' + (o.items[+x.dataset.errphoto].errPhotos || []).map(function (s) { return '<img src="' + E(s) + '" alt="오류 사진">'; }).join('') + '</div>');
    else if ((x = t.closest('[data-trk-save]'))) saveTrk(o, +x.dataset.trkSave);
    else if (t.closest('#rkSave')) saveRocket(o);
    else if (t.closest('#taxSave')) saveTax(o, true);
    else if (t.closest('#chatSend')) {
      var box = $('#chatText'), text = box.value.trim();
      if (!text) { UI.fieldError(box, '문의할 내용을 적어 주십시오'); box.focus(); return; }
      box.value = ''; PW.addChat(o.id, 'member', text); UI.toast('주문 문의를 등록했습니다');
    }
  });
  view.addEventListener('change', function (e) {
    if (e.target.id !== 'taxReq') return;
    var o = PW.order(id); if (o) saveTax(o, e.target.checked);
  });
  view.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('[data-trk]')) { var o = PW.order(id); if (o) saveTrk(o, +e.target.dataset.trk); }
  });
  PW.on(render);
  render();
  if (location.hash) { var h = document.getElementById(location.hash.slice(1)); if (h) h.scrollIntoView(); }
})();
