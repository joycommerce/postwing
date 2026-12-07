/* 주문 상세: order.html?id=주문번호 (아름 구성: 주문정보 → 받을 곳 → 받는 사람 정보 → 상품정보 → 금액정보 → 결제정보 → 부가서비스 → 주문 문의 → 진행 기록) */
(function () {
  'use strict';
  if (!PW.me()) return;
  var E = UI.esc, $ = UI.$, $$ = UI.$$;
  var id = UI.qs('id') || '', view = $('#view');
  var S = PW.db.settings;

  var DEST = MY.DEST;
  var PAY_NAME = { deposit: '예치금', bank: '무통장입금', card: '카드결제' };
  /* 쿠팡 로켓그로스 문서 잠금(네오티 실측): 예약번호·물류센터·예약일은 결제완료부터, 상품 바코드는 입고완료부터 잠기고 동봉·부착 문서는 출고완료 뒤에도 올리고 지울 수 있다 */
  var INFO_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'IN_DONE', 'PACK', 'PAY_WAIT', 'ERR_IN', 'ERR_IGN', 'CN_HOLD', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'];
  var BAR_OPEN = ['TEMP', 'REQ', 'IN_PROG', 'NOT_ARRIVED', 'CN_HOLD', 'BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'];
  var BUY_OPEN = ['BUY_QUOTE', 'BUY_PAY_WAIT', 'BUY_PAID', 'BUY_DONE'];
  var GUIDE = {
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
  /* 재고에서 불러온 줄의 재고번호: 재고 목록·관리자와 같은 번호(PW.stockNo), 재고 신청서에 상품이 여러 줄이면 -줄번호 */
  function stockNoOf(it) { var so = PW.order(it.stockOrderId), no = (so && PW.stockNo && PW.stockNo(so)) || it.stockOrderId; return no + (so && so.items.length > 1 && it.stockIdx != null ? '-' + (+it.stockIdx + 1) : ''); }
  /* 고객이 고칠 수 있는 범위: 공용 규칙 PW.canEdit(주문, 항목, 'member') 를 그대로 따른다(없으면 PW.canCustomerEdit) */
  function rights(o) {
    var c = PW.canCustomerEdit ? PW.canCustomerEdit(o) : { items: false, receiver: false, cancel: false };
    function can(what, dflt) { return PW.canEdit ? PW.canEdit(o, what, 'member').ok : !!dflt; }
    return { items: can('items', c.items), receiver: can('receiver', c.receiver), addons: can('addons', c.items) && o.status !== 'IN_DONE' && o.status !== 'ERR_IN', center: can('center', o.status === 'TEMP'), cancel: !!c.cancel };
  }
  function canItem(o, it) { return rights(o).items && it.state === 'WAIT'; }   // 수정·삭제·Sub Tracking 은 입고예정 상품만
  /* 오류무시·반품신청을 고를 수 있는 상품: 반품 주문·재고 주문·끝난 주문에서는 없음(아름: 반품 뒤에는 수취인 수정·주문문의만) */
  var ERR_OPEN = ['REQ', 'IN_PROG', 'NOT_ARRIVED', 'IN_DONE', 'ERR_IN', 'CN_HOLD', 'BUY_DONE', 'STOCK_REQ', 'STOCK_IN', 'STOCK_ERR'];
  function errItems(o) { return o.type === 'return' || ERR_OPEN.indexOf(o.status) < 0 ? [] : o.items.filter(function (it) { return it.state === 'ERR'; }); }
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
        return '<li class="' + (i < at ? 'is-done' : i === at ? 'is-now' : '') + '"' + (i === at ? ' aria-current="step"' : '') + '><span>' + E(MY.stLabel(c)) + '</span></li>';
      }).join('') + '</ol></div>';
      if (o.status === 'EXTRA_WAIT') html += '<div class="note note--warn" style="margin-top:12px"><i class="ph ph-warning" aria-hidden="true"></i><span>출고 뒤 추가비용이 생겼습니다. 아래 결제정보에서 내역을 보고 결제해 주십시오.</span></div>';
    } else if (o.status !== 'ERR_IN' && o.status !== 'STOCK_ERR') {   // 오류입고는 아래 오류 상자가 안내
      var g = GUIDE[o.status] || ['', MY.stLabel(o.status, o) + ' 상태입니다.'];
      html = '<div class="note' + (g[0] ? ' note--' + g[0] : '') + '"><i class="ph ph-info" aria-hidden="true"></i><span>' + E(g[1]) + E(reasonText(o)) + '</span></div>';
    }
    if (o.mergeReq) html += '<div class="note" style="margin-top:12px"><i class="ph ph-stack" aria-hidden="true"></i><span>묶음 신청 중입니다 (' + E((o.mergeReq.ids || []).join(', ')) + ').</span></div>';
    return html;
  }
  /* 오류입고는 상품 단위: 위에는 몇 개인지만 알리고, 사유와 [오류무시]·[반품신청]은 상품 줄에 둔다 */
  function secError(o) {
    var n = errItems(o).length;
    if (!n) return '';
    return '<div class="errbox" id="err"><b class="red">오류입고</b> 상품 ' + n + '개에 확인할 점이 있습니다. <a class="blue" href="#items">상품정보</a>에서 상품마다 사유를 보고 오류무시 또는 반품신청을 골라 주십시오.</div>';
  }

  /* ---------- 구역 ---------- */
  function secInfo(o) {
    var canCenter = rights(o).center && o.type !== 'stock' && o.type !== 'return';
    var kr = o.krTracking ? E(PW.krCarrierName ? PW.krCarrierName(o.krCarrier) : o.krCarrier) + ' : <a class="blue" href="track.html?q=' + encodeURIComponent(o.id) + '"><b>' + E(o.krTracking) + '</b></a>' + (o.shippedAt ? ' <small style="color:var(--mute)">출고 ' + E(o.shippedAt) + '</small>' : '') : '';
    return sec('주문정보', kv([
      ['주문번호', '<b>' + E(o.id) + '</b>'],
      ['진행상태', E(MY.stLabel(o.status, o)) + (o.type === 'return' ? '' : ' (상품 : ' + E(MY.wareDetail(o)) + ')')],
      ['센터/운송방식', E(MY.centerName(o)) + ' / ' + E(MY.methodName(o))],
      ['신청구분', E(PW.orderKind ? PW.orderKind(o) : '배송대행') + ' (예치금결제 : ' + (o.autoPay ? '자동결제' : '수동결제') + ')'],
      ['운송장번호', kr, true],
      ['서브 운송장번호', E((o.subTrackings || []).join(', ')), true],
      ['화물 운송장', (o.cargoTrackings || []).length ? E(o.cargoCarrier || '화물택배') + ' : <b>' + E(o.cargoTrackings.map(function (x) { return x && x.no ? x.no : x; }).join(', ')) + '</b>' + (+o.cargoFare ? ' <small style="color:var(--mute)">운임 ' + UI.won(o.cargoFare) + ' (받으실 때 내는 착불)</small>' : '') : '', true]
    ]), canCenter ? tbtn('center', 'ph-pencil-simple', '센터 수정') : '');
  }
  function yes(v) { return v === true ? '신청함' : v === false || v == null ? '' : E(v); }
  function isRocket(o) { return (o.dest || {}).type === 'ROCKET' && o.status !== 'CANCEL' && o.type !== 'stock' && o.type !== 'return'; }
  /* 잠금: 공용 PW.canCustomerEdit 에 destInfo·barcode·destDocs 칸이 생기면 그것을 따르고, 없으면 주문 상태로 판단 */
  function destLock(o) {
    var c = (PW.canCustomerEdit && PW.canCustomerEdit(o)) || {}, st = o.status;
    function pick(v, dflt) { return v == null ? dflt : !!v; }
    return { info: pick(c.destInfo, INFO_OPEN.indexOf(st) >= 0), bar: pick(c.barcode, BAR_OPEN.indexOf(st) >= 0), docs: pick(c.destDocs, st !== 'CANCEL'), why: c.destWhy || '' };
  }
  /* 네이버 N배송·3PL 받을 곳(물류센터·입고 예약일·국내 배송 방식): 배송대행·구매대행 모두 공용 잠금(결제완료부터 잠김)을 따른다 */
  function canEditBuyDest(o) { var t = (o.dest || {}).type; return o.type !== 'stock' && o.type !== 'return' && !!t && t !== 'HOME' && t !== 'ROCKET' && o.status !== 'CANCEL' && destLock(o).info; }
  /* 국내 배송 방식(밀크런·N배송 수거 / 택배 / 트럭·용달)과 박스 기준 */
  function boxLimitOf(code) { var l = (PW.BOX_LIMIT || {})[code]; return l ? '박스 세 변 합 ' + l.sum.toLocaleString('ko-KR') + 'mm · ' + l.weight + 'kg 미만' : ''; }
  function boxRule() {
    var B = PW.BOX_LIMIT || {}, m = B.MILKRUN, p = B.PARCEL, t = [];
    if (m) t.push('밀크런은 박스 세 변 합 ' + m.sum.toLocaleString('ko-KR') + 'mm · ' + m.weight + 'kg 미만');
    if (p) t.push('직접 보내기(택배)는 ' + p.sum.toLocaleString('ko-KR') + 'mm · ' + p.weight + 'kg 미만');
    return t.join(', ');
  }
  function domSelect(d) {
    var D = PW.DOMESTIC || {};
    return '<div class="f"><label for="rkDom">국내 배송 방식</label><select id="rkDom"><option value="">= 국내 배송 방식 선택</option>' + Object.keys(D).map(function (k) { return '<option value="' + k + '"' + (d.domestic === k ? ' selected' : '') + '>' + E(D[k]) + '</option>'; }).join('') + '</select><small>' + E(boxRule()) + '</small></div>';
  }
  function domRow(d) { var n = PW.domesticLabel ? PW.domesticLabel(d.domestic) : ''; return ['국내 배송 방식', n ? E(n) + (boxLimitOf(d.domestic) ? ' <small style="color:var(--mute)">' + E(boxLimitOf(d.domestic)) + '</small>' : '') : '']; }
  function boxWarn(o) {
    var saved = PW.boxOverText ? PW.boxOverText(o) : '';
    if (saved) return '<div class="note note--warn" id="boxOver" style="margin-top:12px"><i class="ph ph-warning" aria-hidden="true"></i><span>' + E(saved) + '</span></div>';
    var c = PW.checkBoxLimit ? PW.checkBoxLimit(o) : null;
    if (!c || c.ok || !c.over.length) return '';
    return '<div class="note note--warn" id="boxOver" style="margin-top:12px"><i class="ph ph-warning" aria-hidden="true"></i><span>' + E(c.name) + ' 박스 기준을 넘은 박스가 ' + c.over.length + '개 있습니다. ' + c.over.map(function (x) { return '#' + x.no + ' ' + E(x.why); }).join(' / ') + '. 국내 배송 방식을 바꾸거나 주문 문의로 알려 주십시오.</span></div>';
  }
  function fileName(v) { return v === true ? '등록됨' : v ? String(v) : ''; }
  function docRow(d, k, label) {
    return '<div class="f"><label for="rkDoc_' + k + '">' + label + '</label>' +
      (d[k] ? '<span class="with-btn" style="margin-bottom:6px"><span style="flex:1;min-width:0;overflow-wrap:anywhere;font-size:13.5px">' + E(fileName(d[k])) + '</span><button type="button" class="btn btn--xs btn--gray" data-docdel="' + k + '">삭제</button></span>' : '') +
      '<input type="file" id="rkDoc_' + k + '" data-doc="' + k + '" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.zip" aria-label="' + label + ' 파일 고르기" style="font-size:13px;max-width:100%"></div>';
  }
  function secDest(o) {
    if (o.type === 'stock' || o.type === 'return') return '';
    var d = o.dest || {}, type = d.type || 'HOME', body;
    if (!isRocket(o)) {
      var buyEdit = canEditBuyDest(o), bar = o.items.filter(function (it) { return it.barcode; });
      body = dl([
        ['받는 방식', E(DEST[type] || DEST.HOME)],
        ['물류센터', buyEdit ? '' : E(d.centerName)],
        ['입고 예약번호', E(d.bookingNo)],
        ['입고 예약일', buyEdit ? '' : E(d.bookingDate)],
        buyEdit || type === 'HOME' ? ['', ''] : domRow(d),
        ['바코드 파일', E(fileName(d.barcodeFile))],
        ['동봉 문서', E(fileName(d.docsInside))],
        ['부착 문서', E(fileName(d.docsAttach))],
        ['파렛트', yes(d.pallet)],
        ['박스 라벨', d.labelReq ? '박스마다 쿠팡 입고 라벨 부착' : ''],
        ['메모', E(d.memo)]
      ].concat(bar.map(function (it) { return [E(itemName(it)) + ' 바코드', E(it.barcode)]; })));
      if (buyEdit) body += '<div class="pad"><div class="form-grid">' +
        '<div class="f"><label for="rkCenter">물류센터</label><input type="text" id="rkCenter" data-keep="rkCenter" maxlength="60" value="' + E(d.centerName) + '"></div>' +
        '<div class="f"><label for="rkDate">입고 예약일</label><input type="date" id="rkDate" data-keep="rkDate" value="' + E(d.bookingDate) + '"></div>' + domSelect(d) + '</div>' +
        '<div class="actions" style="margin-top:12px"><button type="button" class="btn btn--sm" id="rkSave">받을 곳 저장</button></div></div>';
      else if (type !== 'HOME' && o.status !== 'CANCEL' && !destLock(o).info) body += '<div class="pad"><div class="note" id="rkLock"><i class="ph ph-lock" aria-hidden="true"></i><span>' + E(destLock(o).why || '결제완료 뒤에는 물류센터·입고 예약일·국내 배송 방식을 바꿀 수 없습니다. 바꿔야 하면 아래 주문 문의로 요청해 주십시오.') + '</span></div></div>';
      if (type !== 'HOME') body += boxWarn(o);
      return sec('받을 곳', body);
    }
    /* 쿠팡 로켓그로스: 열린 칸은 입력, 잠긴 칸은 값만 보이고 까닭 한 줄 */
    var L = destLock(o), rows = [['받는 방식', E(DEST[type])]];
    if (!L.info) rows.push(['물류센터', E(d.centerName)], ['입고 예약번호', E(d.bookingNo)], ['입고 예약일', E(d.bookingDate)], domRow(d));
    rows.push(['파렛트', yes(d.pallet)], ['박스 라벨', d.labelReq ? '박스마다 쿠팡 입고 라벨 부착' : ''], ['메모', E(d.memo)]);
    if (!L.bar) { rows.push(['바코드 라벨 파일', E(fileName(d.barcodeFile))]); o.items.forEach(function (it) { if (it.barcode) rows.push([E(itemName(it)) + ' 바코드', E(it.barcode)]); }); }
    if (!L.docs) rows.push(['동봉 문서', E(fileName(d.docsInside))], ['부착 문서', E(fileName(d.docsAttach))]);
    body = dl(rows);
    var f = '';
    if (L.info) {
      var names = (S.coupangCenters || []).filter(function (c) { return c && (typeof c === 'string' || c.use !== false); }).map(function (c) { return typeof c === 'string' ? c : c.name; }).filter(Boolean);
      if (d.centerName && names.indexOf(d.centerName) < 0) names.unshift(d.centerName);
      f += '<div class="f"><label for="rkCenter">쿠팡 물류센터</label><select id="rkCenter"><option value="">= 물류센터 선택</option>' + names.map(function (n) { return '<option' + (n === d.centerName ? ' selected' : '') + '>' + E(n) + '</option>'; }).join('') + '</select></div>' +
        '<div class="f"><label for="rkNo">입고 예약번호</label><input type="text" id="rkNo" data-keep="rkNo" maxlength="30" value="' + E(d.bookingNo) + '"><small>쿠팡 윙에서 입고를 예약하고 받은 번호</small></div>' +
        '<div class="f"><label for="rkDate">입고 예약일</label><input type="date" id="rkDate" data-keep="rkDate" value="' + E(d.bookingDate) + '"></div>' + domSelect(d);
    }
    if (L.bar) f += o.items.map(function (it, i) {
      return '<div class="f"><label for="rkBar' + i + '">' + E(itemName(it)) + ' 바코드</label><input type="text" id="rkBar' + i + '" data-keep="rkBar' + i + '" data-bar="' + i + '" maxlength="40" value="' + E(it.barcode) + '" placeholder="쿠팡 상품 바코드"></div>';
    }).join('') + docRow(d, 'barcodeFile', '상품 바코드 라벨 파일');
    var lock = !L.info ? '결제완료 뒤에는 예약번호·물류센터·예약일과 상품 바코드를 바꿀 수 없습니다. 바꿔야 하면 아래 주문 문의로 요청해 주십시오.'
      : !L.bar ? '입고완료 뒤에는 상품 바코드를 바꿀 수 없습니다. 바꿔야 하면 아래 주문 문의로 요청해 주십시오.' : '';
    body += '<div class="pad">' +
      (f ? '<div class="form-grid">' + f + '</div><div class="actions" style="margin:12px 0 0"><button type="button" class="btn btn--sm" id="rkSave">쿠팡 입고 정보 저장</button></div>' : '') +
      (lock ? '<div class="note" id="rkLock"' + (f ? ' style="margin-top:12px"' : '') + '><i class="ph ph-lock" aria-hidden="true"></i><span>' + lock + '</span></div>' : '') +
      (L.docs ? '<div class="form-grid" id="rkDocs" style="margin-top:14px">' + docRow(d, 'docsInside', '동봉 문서') + docRow(d, 'docsAttach', '부착 문서') +
        '<div class="f f--12"><small>파일을 고르면 바로 저장합니다. 동봉·부착 문서는 출고완료 뒤에도 올리거나 지울 수 있습니다.</small></div></div>' : '') + '</div>' + boxWarn(o);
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
    var canRet = o.type === 'return' && PW.canEdit && PW.setReturnInfo && PW.canEdit(o, 'returnInfo', 'member').ok;
    return sec('받는 사람 정보', body, canRet ? tbtn('retAddr', 'ph-pencil-simple', '수취인 수정') : rights(o).receiver && o.type !== 'return' ? tbtn('receiver', 'ph-pencil-simple', '수취인 수정') : '');
  }
  function ctmsItem(it) {
    var c = it.category || '', n = it.customsName || it.customsItem || '';
    return c || n ? '[' + (it.listOk === false ? '일반통관' : '목록통관') + '] ' + E([c, n].filter(Boolean).join(', ')) : '';
  }
  var errSel = {};   // 오류무시할 상품 체크(다시 그려도 유지): {주문번호:줄번호: true}
  function secItems(o) {
    var r = rights(o), errs = errItems(o);
    var body = o.items.map(function (it, i) {
      var mine = canItem(o, it), ph = MY.photosOf(o, it), isErr = errs.indexOf(it) >= 0;
      var btns = (mine ? '<button type="button" class="btn btn--xs" data-item="edit|' + i + '"><i class="ph ph-pencil-simple" aria-hidden="true"></i>수정</button><button type="button" class="btn btn--xs btn--danger" data-item="del|' + i + '"><i class="ph ph-trash" aria-hidden="true"></i>삭제</button>' : '') +
        (r.items && !it.stockOrderId ? '<button type="button" class="btn btn--xs btn--gray" data-item="copy|' + i + '"><i class="ph ph-copy" aria-hidden="true"></i>복사</button>' : '') +
        (mine && o.type !== 'buy' ? '<button type="button" class="btn btn--xs btn--green" data-item="sub|' + i + '">Sub Tracking 등록</button>' : '') +   // 입고된 상품 줄에는 등록·수정·삭제 단추를 두지 않음
        (isErr ? '<label class="check" style="font-size:12.5px"><input type="checkbox" data-errck="' + i + '"' + (errSel[o.id + ':' + i] ? ' checked' : '') + '><span>선택</span></label><button type="button" class="btn btn--xs" data-item="errIgnore|' + i + '">오류무시</button><button type="button" class="btn btn--xs btn--danger" data-item="errReturn|' + i + '">반품신청</button>' : '') +
        (ph.length ? '<button type="button" class="btn btn--xs btn--gray" data-item="photo|' + i + '">실사보기 ' + ph.length + '</button>' : '');
      var trk = it.tracking ? '<button type="button" class="trkcopy" data-copytrk="' + E(it.tracking) + '" title="누르면 트래킹번호를 복사합니다">' + E(it.tracking) + ' <i class="ph ph-copy" aria-hidden="true"></i></button>' + (it.carrier ? ' <small style="color:var(--mute)">' + E(it.carrier) + '</small>' : '')
        : (mine && o.type !== 'buy' && it.state === 'WAIT') ? '<span class="with-btn" style="max-width:320px"><input class="input" type="text" data-trk="' + i + '" data-keep="trk' + i + '" placeholder="트래킹번호" aria-label="' + E(itemName(it)) + ' 트래킹번호"><button type="button" class="btn btn--xs" data-trk-save="' + i + '">저장</button></span>' : '';
      if ((it.subTrackings || []).length) trk += '<br><small>Sub Tracking : ' + E(it.subTrackings.join(', ')) + '</small>';
      var sum = (+it.qty || 0) * (+it.price || 0);
      var st = '(' + E(PW.ITEM_STATE[it.state] || it.state) + ')' + (it.state === 'ERR' ? ' <span class="red">' + E(it.errReason || '사유 확인 중') + '</span>' + (it.errMemo ? ' ' + E(it.errMemo) : '') +
        ((it.errPhotos || []).length ? ' <button type="button" class="btn btn--xs btn--gray" data-errphoto="' + i + '">오류 사진 ' + it.errPhotos.length + '장</button>' : '') : '');
      return '<div class="item"><div class="item__side"><div class="item__no">상품번호 <b>' + E(MY.itemNo(o, i)) + '</b></div>' +
        '<div class="item__img">' + (it.img ? '<img src="' + E(it.img) + '" alt="">' : '<i class="ph ph-image" aria-hidden="true"></i>') + '</div><div class="item__btns">' + btns + '</div></div>' +
        kv([
          ['트래킹번호', trk, true],
          ['재고번호', it.stockOrderId ? '<a class="blue" href="stock.html#list">' + E(stockNoOf(it)) + '</a>' : '', true],
          ['오더번호', E(it.shopOrderNo), true],
          ['쇼핑몰 URL', E(it.url || it.shop), true],
          ['상품명', '<span class="blue">' + E(itemName(it)) + (it.nameEn && it.name && it.name !== it.nameEn ? ' (' + E(it.nameEn) + ')' : '') + '</span>', true],
          ['통관품목', ctmsItem(it)],
          ['단가 * 수량', '¥' + MY.fix2(it.price) + ' * ' + E(it.qty) + ' = <span class="red">¥' + MY.fix2(sum) + '</span>'],
          ['색상/사이즈', E([it.color, it.size].filter(Boolean).join(' / '))],
          ['입고상태', st]
        ].concat(o.type === 'buy' && it.buyStep && PW.buyStepLabel ? [['구매진행', E(PW.buyStepLabel(it.buyStep))]] : []).concat([   // 자동구매 진행(관리자 작업 상태를 손님 말로 — store.buyauto.js)
          ['상품메모', E(it.memo) + (it.barcode ? (it.memo ? ' · ' : '') + '바코드 ' + E(it.barcode) : ''), true]
        ])) + '</div>';
    }).join('');
    return sec('상품정보', body, (errs.length ? '<button type="button" class="btn btn--xs" data-act="errIgnoreSel">선택 상품 오류무시</button> ' : '') + (r.items && o.type !== 'return' ? '<button type="button" class="btn btn--xs btn--line" data-act="addItem"><i class="ph ph-plus-square" aria-hidden="true"></i> 상품 추가</button>' : ''), ' id="items"');
  }
  function secMoney(o) {
    var y = MY.sumYuan(o), u = MY.usd(y), lim = (S.customs || {}).listLimitUsd || 150;
    var list = u <= lim && o.items.every(function (it) { return it.listOk !== false; });
    return sec('금액정보', kv([['트래킹수', MY.trkCount(o) + '개'], ['총 수량', String(MY.sumQty(o))], ['총금액', '¥' + MY.fix2(y) + ' ( USD ' + MY.fix2(u) + ' )'], ['통관구분', list ? '목록통관' : '일반통관']]));
  }
  /* 7차: 포장정보 — 센터가 박스별로 담은 상품·치수·파렛트, 엑셀(중·한 병기) 내려받기 */
  function secPack(o) {
    if (!MY.hasPack || !MY.hasPack(o)) return '';
    return '<section class="panel" id="pack"><h2 class="panel__title"><span>포장정보</span><button type="button" class="btn btn--xs" data-act="packDown"><i class="ph ph-download-simple" aria-hidden="true"></i> 포장정보 다운</button></h2>' + MY.packHtml(o) + '</section>';
  }
  function secPay(o) {
    var list = (o.charges || []).filter(function (c) { return c.state === 'WAIT' || c.state === 'PAID'; }), due = PW.due(o), wm = MY.waitMap(PW.me());
    if (!list.length && o.type !== 'buy') return '';
    var body = !list.length ? '<p style="color:var(--mute)">견적을 준비 중입니다. 견적이 나오면 구매비용이 여기에 표시됩니다.</p>' : '<div class="paytxt">' + list.map(function (c) {
      var cv = PW.chargeView ? PW.chargeView(o, c) : null;   // 결제수단 글은 관리자·결제내역과 같은 값(혼합이면 「예치금 + 무통장입금」)
      var st = c.state === 'PAID' ? '결제완료 · ' + ((cv && cv.methodText) || PAY_NAME[c.method] || c.method) + ' · ' + c.paidAt : wm[o.id] ? '입금대기중' : '미입금';
      return '<b class="h">' + E(MY.chargeName(c)) + ' - 총 결제 금액 : <span class="' + (c.state === 'PAID' ? '' : 'red') + '">' + UI.won(c.amount) + '</span> (' + E(st) + ')' + (c.type === 'BUY' ? ' <small style="font-weight:500;color:var(--mute)">결제대행 수수료 0% (오픈 특가)</small>' : '') + '</b>' +
        MY.chargeRows(o, c).map(function (r) { return '<span>- ' + r[0] + ' : ' + r[1] + '</span>'; }).join('') +
        (c.couponId && c.state === 'WAIT' && !c.paidPart && !wm[o.id] && PW.unuseCoupon ? '<span>- 등록 쿠폰 : 할인 ' + UI.won(c.discount || 0) + ' <button type="button" class="btn btn--xs btn--danger" data-unuse="' + E(c.id) + '">등록 쿠폰 취소</button></span>' : '');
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
    return sec('부가서비스', addonForm(o, false), rights(o).addons ? tbtn('addons', 'ph-pencil-simple', '부가서비스 수정') : '');
  }
  function secLog(o) {
    var l = (PW.publicLog ? PW.publicLog(o) : o.log || []).slice().reverse();   // 고객에게 보여도 되는 기록만
    if (!l.length) return '';
    return '<section class="panel"><h2 class="panel__title"><span>진행 기록</span></h2><ol class="logs">' + l.map(function (x) { return '<li><time>' + E(x.at) + '</time><span>' + E(x.text) + '</span></li>'; }).join('') + '</ol></section>';
  }
  function secChat(o) {
    var list = PW.chats(o.id);
    return '<section class="panel" id="chat"><h2 class="panel__title"><span>주문 문의</span></h2>' +
      (list.length ? '<div class="chat">' + list.map(function (c, k) {
        var mine = c.from === 'member', day = String(c.at || '').slice(0, 10), prev = k ? String(list[k - 1].at || '').slice(0, 10) : '';
        return (day && day !== prev ? '<div class="chat__day" style="justify-self:center;font-size:12.5px;color:var(--mute)">' + E(day) + '</div>' : '') +
          '<div class="chat__msg' + (mine ? ' is-me' : '') + '">' + (!mine && c.html && PW.safeHtml ? PW.safeHtml(c.html) : E(c.text).replace(/\n/g, '<br>')) + '<small>' + (mine ? '나' : '관리') + ' · ' + E(c.at) + '</small></div>';
      }).join('') + '</div>' : '') +
      '<div class="form-grid"><div class="f f--12"><textarea id="chatText" data-keep="chat" aria-label="주문 문의 내용" placeholder="예: 포장할 때 완충재를 넉넉히 넣어 주세요"></textarea></div></div>' +
      '<div class="actions" style="margin-top:10px;justify-content:center"><button type="button" class="btn btn--sm" id="chatSend">주문문의 등록</button></div></section>';
  }
  function stockShipCancelable(o) {
    return !!PW.cancelStockShip && !!o.stockOrderId && o.type !== 'stock' && ['TEMP', 'REQ', 'IN_PROG', 'IN_DONE', 'NOT_ARRIVED'].indexOf(o.status) >= 0 && !(o.charges || []).some(function (c) { return c.state === 'PAID' || c.paidPart > 0; });
  }
  function buyDeletable(o) {
    if (o.type !== 'buy' || (o.status !== 'BUY_QUOTE' && o.status !== 'BUY_PAY_WAIT')) return false;
    if ((o.charges || []).some(function (c) { return c.state === 'PAID' || +c.paidDeposit > 0; }) || MY.waitMap(PW.me())[o.id]) return false;   // 낸 돈·입금 확인 중인 건이 있으면 문의로
    return PW.canMove(o, 'CANCEL');
  }
  function footButtons(o) {
    var r = rights(o), b = ['<a class="btn btn--ink" href="mypage.html">목록으로</a>'];
    if (o.status === 'TEMP') b.push('<a class="btn btn--line" href="' + (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + encodeURIComponent(o.id) + '">이어 쓰기</a>', '<button type="button" class="btn" data-act="submit">접수신청</button>');
    if (o.status === 'CANCEL' && o.type !== 'buy' && PW.canMove(o, 'REQ') && !o.returnOrderId) b.push('<button type="button" class="btn" data-act="again">다시 신청</button>');
    if (o.type !== 'return' && o.type !== 'stock') b.push('<button type="button" class="btn btn--line" data-act="copyOrder">주문복사</button>');
    if (MY.canBundle(o) || o.mergeReq) b.push('<button type="button" class="btn btn--line" data-act="bundle">' + (o.mergeReq ? '묶음 신청 중' : '묶음') + '</button>');
    if (PW.canReturn && PW.canReturn(o) && o.status !== 'ERR_IN' && PW.arrived(o) > 0) b.push('<button type="button" class="btn btn--line" data-act="return">반품신청</button>');
    if (o.status === 'TEMP' || o.status === 'CANCEL') { if (!(o.charges || []).some(function (c) { return c.state === 'PAID'; })) b.push('<button type="button" class="btn btn--danger" data-act="delete">주문삭제</button>'); }
    else if (stockShipCancelable(o)) b.push('<button type="button" class="btn btn--danger" data-act="stockCancel">신청취소</button>');   // 재고에서 만든 배송 신청: 취소하면 재고 수량이 돌아옴
    else if (buyDeletable(o)) b.push('<button type="button" class="btn btn--danger" data-act="buyDelete">주문삭제</button>');   // 아름: 구매견적·구매 결제대기는 고객 [주문삭제] 가 열려 있음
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
      secInfo(o) + secDest(o) + secReceiver(o) + secItems(o) + secMoney(o) + secPack(o) + secPay(o) + secAddons(o) + secChat(o) + secLog(o) + footButtons(o);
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
    var cs = (PW.centerList ? PW.centerList() : S.centers).filter(function (c) { return c.use !== false && c.use !== 'N' && c.kind !== 'arrive'; });   // 9차(s6): 한국 도착 센터는 고를 수 없음
    var m = UI.modal('센터 수정', '<div class="form-grid">' +
      fld('pcCenter', '센터', '', { req: 1, html: '<select id="pcCenter">' + cs.map(function (c) { return '<option value="' + E(c.id) + '"' + (c.id === o.centerId ? ' selected' : '') + '>' + E(c.name) + '</option>'; }).join('') + '</select>' }) +
      fld('pcMethod', '운송방식', '', { req: 1, html: '<select id="pcMethod"></select>' }) + '</div>' + foot('pcSave', '저장'));
    function methods() {
      var c = $('#pcCenter', m).value, cen = PW.center(c) || {}, list = cen.methods || Object.keys(PW.METHODS).filter(function (k) { return PW.rate(c, k); });   // 그 센터가 하는 운송방식만
      $('#pcMethod', m).innerHTML = list.map(function (k) { return '<option value="' + k + '"' + (k === o.methodId ? ' selected' : '') + '>' + E(PW.METHODS[k].name) + '</option>'; }).join('');
    }
    methods(); $('#pcCenter', m).addEventListener('change', methods);
    $('#pcSave', m).addEventListener('click', function () {
      var c = $('#pcCenter', m).value, me = $('#pcMethod', m).value; if (!c || !me) { UI.toast('센터와 운송방식을 골라 주십시오'); return; }
      var r = PW.setCenter ? PW.setCenter(o.id, c, me, '회원') : (PW.updateOrder(o.id, { centerId: c, methodId: me }, '회원') ? { ok: true } : { ok: false, why: PW.updateOrder.why });
      if (!r || !r.ok) { UI.toast('센터를 수정하지 못했습니다. ' + ((r && r.why) || '')); return; }
      m.close(); UI.toast('센터를 수정했습니다');
    });
  }
  function popReceiver(o) {
    var r = o.receiver || {}, me = PW.me();
    var sp0 = (function (a) { a = String(a || ''); var k = a.lastIndexOf(', '); return k > 0 ? [a.slice(0, k), a.slice(k + 2)] : [a, '']; })(r.addr);
    var m = UI.modal('수취인 수정', '<div class="form-grid">' +
      '<div class="f f--12"><button type="button" class="btn btn--sm btn--ink" id="prBookBtn">주소록</button> <small>주소록에서 고르면 이름·통관번호·연락처·주소가 한 번에 채워집니다</small></div>' +
      fld('prKind', '통관 구분', '', { req: 1, html: '<select id="prKind"><option value="person"' + (r.kind === 'biz' ? '' : ' selected') + '>개인</option><option value="biz"' + (r.kind === 'biz' ? ' selected' : '') + '>사업자</option></select>' }) +
      fld('prNo', '개인통관고유부호 / 사업자등록번호', r.kind === 'biz' ? r.bizNo : r.pccc, { req: 1 }) +
      fld('prKo', '이름(한글)', r.nameKo, { req: 1 }) + fld('prEn', '이름(영문)', r.nameEn, { req: 1 }) +
      fld('prPhone', '연락처', r.phone, { req: 1, type: 'tel' }) +
      fld('prZip', '우편번호', r.zip, { req: 1, html: '<div style="display:flex;gap:6px"><input type="text" id="prZip" value="' + E(r.zip || '') + '" maxlength="5" inputmode="numeric" readonly style="min-width:0"><button type="button" class="btn btn--sm btn--ink" id="prZipBtn" style="flex:none">우편번호 검색</button></div>' }) +
      fld('prAddr', '주소', sp0[0], { req: 1, w: 'f--12', attr: 'readonly' }) + fld('prDet', '상세주소', sp0[1], { req: 1, w: 'f--12', attr: 'maxlength="100"' }) +
      fld('prMemo', '배송 요청사항', r.memo, { w: 'f--12' }) + '</div>' + foot('prSave', '저장'));
    $('#prZipBtn', m).addEventListener('click', function () { AddrKit.openZip(function (z) { $('#prZip', m).value = z.zip; $('#prAddr', m).value = z.addr; UI.fieldError($('#prZip', m), ''); UI.fieldError($('#prAddr', m), ''); $('#prDet', m).focus(); }); });
    $('#prKo', m).addEventListener('blur', function () { if ($('#prKo', m).value.trim() && !$('#prEn', m).value.trim()) $('#prEn', m).value = AddrKit.roman($('#prKo', m).value); });
    $('#prBookBtn', m).addEventListener('click', function () {
      AddrKit.openBook({ onPick: function (a) {
        var sp = a.det ? [a.addr, a.det] : (function (x) { x = String(x || ''); var k = x.lastIndexOf(', '); return k > 0 ? [x.slice(0, k), x.slice(k + 2)] : [x, '']; })(a.addr);
        $('#prKo', m).value = a.name || ''; $('#prEn', m).value = a.nameEn || AddrKit.roman(a.name); $('#prPhone', m).value = a.phone || ''; $('#prZip', m).value = a.zip || ''; $('#prAddr', m).value = sp[0]; $('#prDet', m).value = sp[1];
        if (a.ctmsNo) { $('#prKind', m).value = a.ctmsKind === 'biz' ? 'biz' : 'person'; $('#prNo', m).value = a.ctmsNo; }
        if (a.memo) $('#prMemo', m).value = a.memo;
        UI.toast((a.label || a.name) + ' 정보로 채웠습니다');
      } });
    });
    $('#prSave', m).addEventListener('click', function () {
      var biz = $('#prKind', m).value === 'biz', ok = true;
      [need(m, '#prKo', '이름을 적어 주십시오'), need(m, '#prEn', '영문 이름을 영문자로 적어 주십시오', function (v) { return /^[A-Za-z][A-Za-z0-9 .,'&-]*$/.test(v); }),
        need(m, '#prNo', biz ? '사업자등록번호 10자리를 적어 주십시오' : '개인통관고유부호는 P와 숫자 12자리입니다', function (v) { return biz ? v.replace(/\D/g, '').length === 10 : /^P\d{12}$/i.test(v); }),
        need(m, '#prPhone', '연락처를 숫자 9~11자리로 적어 주십시오', function (v) { var d = v.replace(/\D/g, ''); return d.length >= 9 && d.length <= 11; }),
        need(m, '#prZip', '우편번호 검색을 통해 우편번호를 입력해주십시오.', function (v) { return /^\d{5}$/.test(v); }), need(m, '#prAddr', '우편번호 검색을 통해 우편번호를 입력해주십시오.'), need(m, '#prDet', '상세주소(한글)를 입력해주십시오.')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var n = clone(r); n.kind = biz ? 'biz' : 'person'; n.nameKo = $('#prKo', m).value.trim(); n.nameEn = $('#prEn', m).value.trim().toUpperCase(); n.phone = $('#prPhone', m).value.trim();
      n.zip = $('#prZip', m).value.trim(); n.addr1 = $('#prAddr', m).value.trim(); n.addrDet = $('#prDet', m).value.trim(); n.addr = [n.addr1, n.addrDet].filter(Boolean).join(', '); n.addrEn = [AddrKit.enAddr(n.addrDet), AddrKit.enAddr(n.addr1)].filter(Boolean).join(', '); n.memo = $('#prMemo', m).value.trim();
      if (biz) n.bizNo = $('#prNo', m).value.trim(); else n.pccc = $('#prNo', m).value.trim().toUpperCase();
      function saveRcv() {
        var ce = PW.canEdit ? PW.canEdit(PW.order(o.id), 'receiver', 'member') : { ok: true };
        if (!ce.ok || !PW.updateOrder(o.id, { receiver: n }, '회원')) { UI.toast('수취인을 수정하지 못했습니다. ' + (ce.why || PW.updateOrder.why || '')); return; }
        var auto = biz ? S.addons.filter(function (a) { return a.auto === 'biz' && a.use !== false; })[0] : null, cur = PW.order(o.id).addons || [];   // 사업자면 사업자통관을 함께 신청(아름)
        if (auto && PW.setAddons && !cur.some(function (a) { return a.code === auto.code; })) PW.setAddons(o.id, cur.concat([{ code: auto.code }]), '회원');
        m.close(); UI.toast('수취인을 수정했습니다' + (biz ? '. 사업자는 사업자통관이 함께 신청됩니다' : ''));
      }
      if (biz || !(window.PWCustoms && PWCustoms.checkPccc)) { n.pcccChecked = false; return saveRcv(); }
      PWCustoms.checkPccc(n.nameKo, n.pccc, n.phone.replace(/\D/g, '')).then(function (c) {
        if (!c.ok) { UI.fieldError($('#prNo', m), c.why || '개인통관고유부호를 확인해 주십시오'); return; }
        n.pcccChecked = true; saveRcv();
      }, function () { UI.toast('통관부호를 확인하지 못했습니다. 잠시 뒤 다시 눌러 주십시오'); });
    });
  }

  /* 상품 추가(여러 줄): 아름 OrderProMultiPop — 한 번에 여러 줄, 한 주문서 상품은 30개까지(추가할 수 있는 줄 = 30 − 현재 상품수).
     첫 줄의 칸 id 는 예전 한 줄 팝업과 같다(#piName …), 둘째 줄부터 뒤에 _1, _2 … 가 붙는다 */
  var MAX_ITEMS = 30;
  function popItemsAdd(o) {
    var room = MAX_ITEMS - o.items.length;
    if (room <= 0) { UI.toast('한 주문서에 상품은 ' + MAX_ITEMS + '개까지 등록할 수 있습니다.'); return; }
    var ci = (S.customsItems || []).filter(function (c) { return c.use !== false; }), seq = 0, buy = o.type === 'buy';
    function rowHtml(d) {
      d = d || {}; var k = seq++, x = k ? '_' + k : '';
      var hit = d.customsId ? ci.filter(function (c) { return c.id === d.customsId; })[0] : null;
      var cats = '<select id="piCat' + x + '"><option value="">= 통관품목 선택</option>' + ci.map(function (c) { return '<option value="' + E(c.id) + '"' + (c === hit ? ' selected' : '') + '>[' + (c.listOk === false ? '일반통관' : '목록통관') + '] ' + E(c.cat) + '> ' + E(c.name) + '</option>'; }).join('') + '</select>';
      return '<div class="pim-row" data-x="' + x + '"><div class="pim-row__h"><b>상품 <span data-n></span></b><button type="button" class="btn btn--xs btn--danger" data-pimdel aria-label="이 줄 삭제"><i class="ph ph-trash" aria-hidden="true"></i></button></div><div class="form-grid">' +
        (buy ? '' : fld('piTrk' + x, '트래킹번호', d.tracking, { help: k ? '' : '아직 없으면 비워 두고 나중에 주문 신청 현황에서 넣을 수 있습니다' })) +
        fld('piOrd' + x, '오더번호', d.shopOrderNo) + fld('piUrl' + x, '쇼핑몰 URL', d.url || d.shop, { w: 'f--12' }) +
        fld('piName' + x, '상품명(영문)', d.nameEn, { req: 1 }) + fld('piCat' + x, '통관품목', '', { req: 1, html: cats }) +
        fld('piPrice' + x, '단가(위안)', d.price || '', { req: 1, type: 'number', attr: 'min="0" step="0.01"' }) + fld('piQty' + x, '수량', d.qty || 1, { req: 1, type: 'number', attr: 'min="1" step="1"' }) +
        fld('piColor' + x, '색상', d.color, { req: 1 }) + fld('piSize' + x, '사이즈', d.size, { req: 1 }) +
        fld('piBrand' + x, '브랜드', d.brand) + fld('piImg' + x, '이미지 주소', d.img) + fld('piMemo' + x, '상품메모', d.memo, { w: 'f--12' }) + '</div></div>';
    }
    var m = UI.modal('상품등록', '<p class="pop-h" id="pimCount"></p>' +
      '<div class="pim-tools"><button type="button" class="btn btn--xs btn--ink" id="pimReg"><i class="ph ph-bookmarks-simple" aria-hidden="true"></i> 등록상품 불러오기</button><button type="button" class="btn btn--xs btn--ink" id="pimBasket"><i class="ph ph-clipboard-text" aria-hidden="true"></i> 오더내역복사</button><button type="button" class="btn btn--xs btn--line" id="pimAdd"><i class="ph ph-plus-square" aria-hidden="true"></i> 상품 줄 추가</button></div>' +
      '<div id="pimRows">' + rowHtml() + '</div>' + foot('piSave', '등록'));
    if (!document.getElementById('pimCss')) document.head.insertAdjacentHTML('beforeend', '<style id="pimCss">.pim-tools{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px}.pim-row{border:1px solid color-mix(in srgb,var(--ink) 16%,#fff);padding:10px 12px 12px;margin-bottom:10px}.pim-row__h{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.pim-row:only-child [data-pimdel]{display:none}</style>');
    var box = $('#pimRows', m);
    function rowsEl() { return $$('.pim-row', box); }
    function count() {
      var n = rowsEl().length;
      rowsEl().forEach(function (el, i) { $('[data-n]', el).textContent = i + 1; });
      $('#pimCount', m).innerHTML = '현재 주문서 상품수 : <b>' + o.items.length + '</b> · 추가할 수 있는 상품 : <b>' + room + '</b>개 (한 주문서 최대 ' + MAX_ITEMS + '개) · 지금 추가하는 줄 : <b>' + n + '</b>';
    }
    function blankRow(el) { var x = el.dataset.x; return !['piTrk', 'piOrd', 'piUrl', 'piName', 'piPrice', 'piColor', 'piSize', 'piImg'].some(function (k) { var i = $('#' + k + x, el); return i && i.value.trim(); }) && !$('#piCat' + x, el).value; }
    function addRows(list) {
      var n = 0, over = 0;
      list.forEach(function (d) {
        var first = rowsEl()[0];
        if (rowsEl().length === 1 && blankRow(first)) { first.remove(); }
        if (rowsEl().length >= room) { over++; return; }
        box.insertAdjacentHTML('beforeend', rowHtml(d)); n++;
      });
      if (!rowsEl().length) box.insertAdjacentHTML('beforeend', rowHtml());
      count();
      if (over) UI.toast('한 주문서에 상품은 ' + MAX_ITEMS + '개까지입니다. ' + over + '줄은 넣지 않았습니다.'); else if (n && list.length && (list[0].nameEn || list[0].name || list[0].url)) UI.toast('상품 ' + n + '줄을 넣었습니다');
      return n;
    }
    count();
    m.addEventListener('click', function (e) {
      var d;
      if (e.target.closest('#pimAdd')) { if (rowsEl().length >= room) { UI.toast('한 주문서에 상품은 ' + MAX_ITEMS + '개까지 등록할 수 있습니다. (현재 주문서 상품수 : ' + o.items.length + ')'); return; } box.insertAdjacentHTML('beforeend', rowHtml()); count(); return; }
      if ((d = e.target.closest('[data-pimdel]'))) { if (rowsEl().length > 1) { d.closest('.pim-row').remove(); count(); } return; }
      if (e.target.closest('#pimReg')) { if (!window.PWRegPro) return; PWRegPro.pick(function (list) { addRows(list.map(function (p) { return { shop: p.shop, url: p.url, nameEn: p.nameEn || p.name, customsId: p.customsId, price: p.price, qty: p.qty || 1, color: p.color, size: p.size, img: p.img, brand: p.brand }; })); }); return; }
      if (e.target.closest('#pimBasket')) { if (!window.PWBasket) return; PWBasket.open(function (list) { addRows(list); }); return; }
    });
    $('#piSave', m).addEventListener('click', function () {
      var els = rowsEl(), list = [], bad = null, badMsg = '';
      function chk(el, sel, msg, test) { var r = need(el, sel, msg, test); if (!r && !badMsg) badMsg = msg; return r; }
      els.forEach(function (el) {
        var x = el.dataset.x, ok = true;
        /* 아름 검증 차례: 통관품목 → 상품명 → 단가 → 수량 → 색상 → 사이즈 */
        [chk(el, '#piCat' + x, '통관품목을 선택하십시오.'), chk(el, '#piName' + x, '상품명을 영문으로 적어 주십시오'), chk(el, '#piPrice' + x, '단가를 입력하십시오(최소 단가는 0.1입니다).', function (v) { return +v >= 0.1; }),
          chk(el, '#piQty' + x, '수량을 입력하십시오(최소 수량은 1입니다).', function (v) { return +v >= 1 && Math.floor(+v) === +v; }), chk(el, '#piColor' + x, '색상을 입력하십시오.'), chk(el, '#piSize' + x, '사이즈를 입력하십시오.')].forEach(function (r) { if (!r) ok = false; });
        if (!ok) { if (!bad) bad = el; return; }
        var def = ci.filter(function (c) { return c.id === $('#piCat' + x, el).value; })[0], en = $('#piName' + x, el).value.trim(), url = $('#piUrl' + x, el).value.trim();
        var it = { shopOrderNo: $('#piOrd' + x, el).value.trim(), nameEn: en, name: en, price: +$('#piPrice' + x, el).value, qty: +$('#piQty' + x, el).value, color: $('#piColor' + x, el).value.trim(), size: $('#piSize' + x, el).value.trim(),
          brand: $('#piBrand' + x, el).value.trim(), img: $('#piImg' + x, el).value.trim(), memo: $('#piMemo' + x, el).value.trim(), url: url };
        if (def) { it.customsId = def.id; it.category = def.cat; it.customsName = def.name; it.hs = def.hs || ''; it.listOk = def.listOk !== false; }
        var trkEl = $('#piTrk' + x, el); if (trkEl) it.tracking = trkEl.value.trim();
        if (/^https?:/i.test(url)) it.shop = url.replace(/^https?:\/\//i, '').split('/')[0]; else { it.shop = url; it.url = ''; }
        list.push({ el: el, it: it, trkEl: trkEl });
      });
      if (bad) { var f = $('[aria-invalid="true"]', bad); UI.toast(badMsg); if (f) f.focus(); return; }
      var cur = PW.order(o.id) || o;
      if (cur.items.length + list.length > MAX_ITEMS) { UI.toast('한 주문서에 상품은 ' + MAX_ITEMS + '개까지 등록할 수 있습니다. (현재 주문서 상품수 : ' + cur.items.length + ')'); return; }
      var seen = {}, dupEl = null;
      list.forEach(function (r) { var k = r.it.tracking ? PW.norm(r.it.tracking) : ''; if (!k) return; if (seen['t' + k] && !dupEl) { dupEl = r; } seen['t' + k] = 1; });
      if (dupEl) { UI.fieldError(dupEl.trkEl, '위 상품과 트래킹번호가 같습니다. 같은 트래킹번호에 여러 상품이면 한 줄에만 입력하십시오.'); dupEl.trkEl.focus(); return; }
      for (var i = 0; i < list.length; i++) { var t = list[i].it.tracking, hit = t && PW.findByTracking ? PW.findByTracking(t) : null; if (hit) { UI.fieldError(list[i].trkEl, PW.dupTrackingWhy ? PW.dupTrackingWhy(cur, hit) : '이미 등록된 트래킹번호입니다'); list[i].trkEl.focus(); return; } }
      if (!window.confirm('저장하시겠습니까?')) return;
      var done = 0, why = '';
      for (var j = 0; j < list.length; j++) { var r = PW.addItem(o.id, list[j].it, '회원'); if (!r.ok) { why = r.why || ''; break; } done++; list[j].el.remove(); }
      if (why) { count(); UI.toast((done ? done + '줄은 추가했고, ' : '') + '등록하지 못했습니다. ' + why); return; }
      m.close(); UI.toast('상품 추가가 완료되었습니다');
    });
  }
  /* 상품 추가(상품등록)·상품 수정. 아름 실측: 추가는 트래킹번호·쇼핑몰이 없어도 되고, 수정은 상품 URL 이 없어도 된다. 바뀐 칸만 PW.updateItem 으로 저장 */
  function popItem(o, idx) {
    var isNew = idx == null, it = isNew ? {} : o.items[idx];
    var ci = (S.customsItems || []).filter(function (c) { return c.use !== false || c.id === it.customsId; });
    var oldName = it.customsName || it.customsItem || '';
    var cur = ci.filter(function (c) { return it.customsId && c.id === it.customsId; })[0] || ci.filter(function (c) { return oldName && c.cat === it.category && c.name === oldName; })[0] || null;
    var keep = !isNew && !cur && (it.category || oldName);   // 목록에 없는 예전 품목: 다시 고르지 않아도 그대로 둘 수 있게
    var cats = '<select id="piCat"><option value="">= 통관품목 선택</option>' + (keep ? '<option value="__keep" selected>' + E([it.category, oldName].filter(Boolean).join('> ')) + ' (지금 값)</option>' : '') +
      ci.map(function (c) { return '<option value="' + E(c.id) + '"' + (c === cur ? ' selected' : '') + '>[' + (c.listOk === false ? '일반통관' : '목록통관') + '] ' + E(c.cat) + '> ' + E(c.name) + '</option>'; }).join('') + '</select>';
    var m = UI.modal(isNew ? '상품등록' : '상품 수정', (isNew ? '' : '<p class="pop-h">상품No. ' + E(MY.itemNo(o, idx)) + '</p>') + '<div class="form-grid">' +
      (o.type === 'buy' ? '' : fld('piTrk', '트래킹번호', it.tracking, { help: '아직 없으면 비워 두고 나중에 주문 신청 현황에서 넣을 수 있습니다', attr: it.state && it.state !== 'WAIT' ? 'disabled' : '' })) +
      fld('piOrd', '오더번호', it.shopOrderNo) + fld('piUrl', '쇼핑몰 URL', it.url || it.shop, { w: 'f--12' }) +
      fld('piName', '상품명(영문)', it.nameEn || it.name, { req: 1 }) + fld('piCat', '통관품목', '', { req: 1, html: cats }) +
      fld('piPrice', '단가(위안)', it.price, { req: 1, type: 'number', attr: 'min="0" step="0.01"' }) + fld('piQty', '수량', it.qty || 1, { req: 1, type: 'number', attr: 'min="1" step="1"' }) +
      fld('piColor', '색상', it.color, { req: 1 }) + fld('piSize', '사이즈', it.size, { req: 1 }) +
      fld('piImg', '이미지 주소', it.img, { w: 'f--12' }) + fld('piMemo', '상품메모', it.memo, { w: 'f--12' }) + '</div>' + foot('piSave', isNew ? '등록' : '저장'));
    $('#piSave', m).addEventListener('click', function () {
      var ok = true;
      [need(m, '#piCat', '통관품목을 선택하십시오.'), need(m, '#piName', '상품명을 영문으로 적어 주십시오'), need(m, '#piPrice', '단가를 입력하십시오(최소 단가는 0.1입니다).', function (v) { return +v >= 0.1; }),
        need(m, '#piQty', '수량을 입력하십시오(최소 수량은 1입니다).', function (v) { return +v >= 1 && Math.floor(+v) === +v; }), need(m, '#piColor', '색상을 입력하십시오.'), need(m, '#piSize', '사이즈를 입력하십시오.')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var cv = $('#piCat', m).value, def = ci.filter(function (c) { return c.id === cv; })[0];
      var en = $('#piName', m).value.trim(), url = $('#piUrl', m).value.trim();
      var patch = { shopOrderNo: $('#piOrd', m).value.trim(), nameEn: en, price: +$('#piPrice', m).value, qty: +$('#piQty', m).value,
        color: $('#piColor', m).value.trim(), size: $('#piSize', m).value.trim(), img: $('#piImg', m).value.trim(), memo: $('#piMemo', m).value.trim() };
      if (isNew || url !== (it.url || it.shop || '')) patch.url = url;
      if (!it.name || it.name === (it.nameEn || '')) patch.name = en;   // 한글 상품명이 따로 있으면 그대로 두고 영문명만 바꿈
      if (def) { patch.customsId = def.id; patch.category = def.cat; patch.customsName = def.name; patch.hs = def.hs || ''; patch.listOk = def.listOk !== false; }
      var trkEl = $('#piTrk', m); if (trkEl && !trkEl.disabled) patch.tracking = trkEl.value.trim();
      var r;
      if (isNew) {
        if (/^https?:/i.test(url)) patch.shop = url.replace(/^https?:\/\//i, '').split('/')[0]; else { patch.shop = url; patch.url = ''; }
        r = PW.addItem(o.id, patch, '회원');
        if (!r.ok) { UI.toast('등록하지 못했습니다. ' + (r.why || '')); return; }
        m.close(); UI.toast('상품 추가가 완료되었습니다'); return;
      }
      r = PW.updateItem ? PW.updateItem(o.id, idx, patch, '회원') : { ok: false, why: '' };
      if (!r.ok) { if (trkEl && /송장번호|트래킹/.test(r.why || '')) UI.fieldError(trkEl, r.why); UI.toast('수정하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('상품 수정이 완료되었습니다');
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
      var vals = $$('#psRows input', m).map(function (i) { return i.value.trim(); }).filter(Boolean);
      if (!vals.length) { var f0 = $('#psRows input', m); UI.toast('서브트래킹번호를 입력하십시오.'); if (f0) { UI.fieldError(f0, '서브트래킹번호를 입력하십시오.'); f0.focus(); } return; }
      var r = PW.setSubTrackings(o.id, idx, vals, '회원');
      if (!r.ok) { UI.toast('저장하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('Sub Tracking 을 저장했습니다');
    });
  }
  function popAddons(o) {
    var m = UI.modal('부가서비스 수정', addonForm(o, true) + foot('paSave', '저장'));
    $('#paSave', m).addEventListener('click', function () {
      var addons = $$('[data-addon]:checked', m).map(function (c) { var q = $('[data-addon-qty="' + c.dataset.addon + '"]', m); return { code: c.dataset.addon, qty: q ? Math.max(1, Math.floor(+q.value || 1)) : 1 }; });
      var auto = $('input[name=apE]:checked', m).value === '1';
      var memo = $('#adMemo', m).value.trim();
      if (PW.setAddons) {
        var r = PW.setAddons(o.id, addons.map(function (a) { var d = PW.addon(a.code) || {}; return d.perQty ? a : { code: a.code }; }), '회원');
        if (!r.ok) { UI.toast('부가서비스를 수정하지 못했습니다. ' + (r.why || '')); return; }
        if (memo !== (o.centerMemo || '')) PW.updateOrder(o.id, { centerMemo: memo }, '회원');
      } else PW.updateOrder(o.id, { addons: addons, centerMemo: memo }, '회원');
      if (auto !== !!o.autoPay) { if (PW.setAutoPay) PW.setAutoPay(o.id, auto, '회원'); else PW.updateOrder(o.id, { autoPay: auto }, '회원'); }
      m.close(); UI.toast('부가서비스를 수정했습니다');
    });
  }
  /* 반품신청: errOnly 면 오류입고 상품만(오류입고 주문) */
  function popReturn(o, errOnly, only) {   // only: 그 상품 줄 하나만 미리 고름(상품 줄의 [반품신청])
    var ways = PW.RETURN_WAYS || ['센터택배이용'], first = only != null ? o.items[only] : null;
    var m = UI.modal('반품신청', '<p class="pop-h">반품할 상품</p><div class="pick-items">' + o.items.map(function (it, i) {
      var err = it.state === 'ERR', can = errOnly ? err : true;
      return '<label><input type="checkbox" data-ri="' + i + '"' + (errOnly && err && (only == null || only === i) ? ' checked' : '') + (can ? '' : ' disabled') + '> ' + E(itemName(it)) + ' · ' + E(it.qty) + '개 (' + E(PW.ITEM_STATE[it.state] || it.state) + ')</label>';
    }).join('') + '</div>' + (errOnly ? '<p style="font-size:12.5px;color:var(--mute);margin-top:6px">정상 상품을 반품하려면 주문 문의로 알려 주십시오.</p>' : '') +
      '<div class="form-grid" style="margin-top:14px">' + fld('rtReason', '반품 사유', first && first.errReason ? '오류입고: ' + first.errReason : '', { req: 1, w: 'f--12' }) +
      fld('rtWay', '반품 방법', '', { html: '<select id="rtWay">' + ways.map(function (w, i) { return '<option' + (i === ways.length - 1 ? ' selected' : '') + '>' + E(w) + '</option>'; }).join('') + '</select>' }) + fld('rtTrk', '반품접수번호 / 판매자 안내 번호', '') +
      fld('rtName', '수취인명 (판매자)', '', { req: 1 }) + fld('rtPhone', '연락처', '', { req: 1, type: 'tel' }) + fld('rtZip', '우편번호', '', { req: 1, attr: 'maxlength="10" inputmode="numeric"' }) + fld('rtAddr', '주소 (중국 반품지)', '', { req: 1 }) +
      fld('rtMemo', '요청사항', '', { w: 'f--12' }) + '</div>' + foot('rtGo', '반품신청'));
    $('#rtGo', m).addEventListener('click', function () {
      var idxs = $$('[data-ri]:checked', m).map(function (c) { return +c.dataset.ri; }), ok = true;
      if (!idxs.length) { UI.toast(errOnly ? '반품하실 상품을 선택하십시오. 오류입고 상태의 상품만 선택할 수 있습니다' : '반품하실 상품을 선택하십시오'); return; }
      [need(m, '#rtReason', '반품 사유를 적어 주십시오'), need(m, '#rtName', '수취인명을 입력하십시오.'), need(m, '#rtPhone', '연락처를 입력하십시오.'), need(m, '#rtZip', '우편번호를 입력하십시오.'), need(m, '#rtAddr', '주소상세를 입력하십시오.')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var info = { reason: $('#rtReason', m).value.trim(), way: $('#rtWay', m).value, tracking: $('#rtTrk', m).value.trim(), memo: $('#rtMemo', m).value.trim(),
        receiver: { name: $('#rtName', m).value.trim(), phone: $('#rtPhone', m).value.trim(), zip: $('#rtZip', m).value.trim(), addr: $('#rtAddr', m).value.trim() } };
      if (errOnly) info.idxs = idxs;
      if (!window.confirm('선택 상품을 반품 신청하시겠습니까?')) return;
      var r = errOnly && PW.customerResolveError ? PW.customerResolveError(o.id, 'return', info) : PW.requestReturn(o.id, idxs, info, '회원');
      if (!r.ok) { UI.toast('반품을 신청하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('반품을 신청했습니다 (' + r.id + ')');
      var go = function (rid) { location.href = 'order.html?id=' + encodeURIComponent(rid(r.id)); }; if (PW.afterSync) PW.afterSync(go); else setTimeout(function () { go(function (x) { return x; }); }, 700);   // 서버 모드: 새 반품 주문의 서버 번호를 받은 뒤
    });
  }
  /* 반품 주문의 반송지(판매자 주소) 수정 — 반품신청 단계에서만(공용 PW.canEdit 'returnInfo') */
  function popRetAddr(o) {
    var rr = ((o.returnInfo || {}).receiver) || {};
    var m = UI.modal('반품 주소 정보 수정', '<div class="form-grid">' + fld('raName', '수취인명 (판매자)', rr.name, { req: 1 }) + fld('raPhone', '연락처', rr.phone, { req: 1, type: 'tel' }) +
      fld('raZip', '우편번호', rr.zip, { req: 1, attr: 'maxlength="10" inputmode="numeric"' }) + fld('raAddr', '주소 (중국 반품지)', rr.addr, { req: 1 }) + '</div>' + foot('raSave', '저장'));
    $('#raSave', m).addEventListener('click', function () {
      var ok = true; [need(m, '#raName', '수취인명을 입력하십시오.'), need(m, '#raPhone', '연락처를 입력하십시오.'), need(m, '#raZip', '우편번호를 입력하십시오.'), need(m, '#raAddr', '주소상세를 입력하십시오.')].forEach(function (x) { if (!x) ok = false; });
      if (!ok) return;
      var r = PW.setReturnInfo(o.id, { receiver: { name: $('#raName', m).value.trim(), phone: $('#raPhone', m).value.trim(), zip: $('#raZip', m).value.trim(), addr: $('#raAddr', m).value.trim() } }, '회원');
      if (!r.ok) { UI.toast('수정하지 못했습니다. ' + (r.why || '')); return; }
      m.close(); UI.toast('반품 주소를 수정했습니다');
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
    var rocket = isRocket(o), L = rocket ? destLock(o) : { info: canEditBuyDest(o), bar: false };
    if (!L.info && !L.bar) { UI.toast('지금은 바꿀 수 없습니다. 주문 문의로 요청해 주십시오'); return; }
    var dest = clone(o.dest || {}), patch = {}, info = {}, bars = [];
    if (L.info) {
      if ($('#rkNo')) info.bookingNo = dest.bookingNo = $('#rkNo').value.trim();
      if ($('#rkCenter')) { if (rocket && !$('#rkCenter').value) { UI.fieldError($('#rkCenter'), '쿠팡입고센터를 선택하십시오.'); return; } info.centerName = dest.centerName = $('#rkCenter').value.trim(); }
      if ($('#rkDate')) info.bookingDate = dest.bookingDate = $('#rkDate').value;
      if ($('#rkDom')) info.domestic = dest.domestic = $('#rkDom').value;
      patch.dest = dest;
    }
    if (L.bar) { var items = clone(o.items), ch = false; $$('[data-bar]', view).forEach(function (i) { var it = items[+i.dataset.bar], v = i.value.trim(); if (it && (it.barcode || '') !== v) { it.barcode = v; ch = true; bars.push([+i.dataset.bar, v]); } }); if (ch) patch.items = items; }
    if (PW.setDestInfo && PW.setItemBarcode) {   // 바뀐 칸마다 「이전값 → 새값」 기록이 남는 전용 함수
      var r1 = L.info ? PW.setDestInfo(o.id, info, '회원') : { ok: true };
      if (!r1.ok) { UI.toast('저장하지 못했습니다. ' + (r1.why || '')); return; }
      for (var bi = 0; bi < bars.length; bi++) { var r2 = PW.setItemBarcode(o.id, bars[bi][0], { barcode: bars[bi][1] }, '회원'); if (!r2.ok) { UI.toast('바코드를 저장하지 못했습니다. ' + (r2.why || '')); return; } }
    } else if (!PW.updateOrder(o.id, patch, '회원')) { UI.toast('저장하지 못했습니다. ' + (PW.updateOrder.why || '')); return; }
    UI.toast(rocket ? '쿠팡 입고 정보를 저장했습니다' : '받을 곳을 저장했습니다');
  }
  /* 쿠팡 문서(동봉·부착·바코드 라벨 파일): 파일을 고르면 바로 저장, 이름만 보관. 바코드 라벨 파일은 입고완료부터 잠김 */
  var DOC_NAME = { docsInside: '동봉 문서', docsAttach: '부착 문서', barcodeFile: '상품 바코드 라벨 파일' };
  function docOpen(o, k) { if (!isRocket(o) || !DOC_NAME[k]) return false; var L = destLock(o); return k === 'barcodeFile' ? L.bar : L.docs; }
  function setDoc(o, k, name, data) {   // data: 파일 내용(dataURL) — 동봉·부착 문서는 내용까지 저장해 관리자 「쿠팡 문서」 [보기]로 열린다
    if (!docOpen(o, k)) { UI.toast(k === 'barcodeFile' ? '입고완료 뒤에는 바코드 파일을 바꿀 수 없습니다. 주문 문의로 요청해 주십시오' : '지금은 문서를 바꿀 수 없습니다'); return; }
    if (k !== 'barcodeFile' && PW.setDestDoc) {
      var rd = PW.setDestDoc(o.id, k, name ? { name: name, data: data || '' } : null, '회원');
      if (!rd.ok) { UI.toast('저장하지 못했습니다. ' + (rd.why || '')); return; }
      UI.toast(DOC_NAME[k] + (name ? '를 올렸습니다 (' + name + ')' : '를 지웠습니다')); return;
    }
    var dest = clone(o.dest || {}); dest[k] = name;
    if (!PW.updateOrder(o.id, { dest: dest }, '회원')) { UI.toast('저장하지 못했습니다. ' + (PW.updateOrder.why || '')); return; }
    UI.toast(DOC_NAME[k] + (name ? '를 올렸습니다 (' + name + ')' : '를 지웠습니다'));
  }
  function saveTax(o, req) {
    var em = $('#taxEmail'), email = em ? em.value.trim() : ((o.taxInvoice || {}).email || PW.me().taxEmail || PW.me().email || '');
    if (req && em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { UI.toast('세금계산서 받을 이메일을 확인해 주십시오'); em.focus(); return; }
    PW.updateOrder(o.id, { taxInvoice: { req: req, email: email, done: false, doneAt: '' } }, '회원');
    UI.toast(req ? '세금계산서 발행을 요청했습니다' : '세금계산서 요청을 취소했습니다');
  }
  /* 접수 전에 꼭 있어야 하는 값(신청서 화면의 검사와 같은 기준). 빠진 것이 있으면 그 이름을 돌려준다 */
  function missing(o) {
    if (o.type === 'stock' || o.type === 'return') return '';
    var r = o.receiver || {}, biz = r.kind === 'biz', buy = o.type === 'buy';
    if (!r.nameKo) return '받는 사람 이름이 비었습니다.';
    if (!(biz ? r.bizNo : r.pccc)) return (biz ? '사업자번호' : '개인통관고유부호') + '가 비었습니다.';
    if (String(r.phone || '').replace(/\D/g, '').length < 9) return '받는 사람 연락처가 비었습니다.';
    if (!r.zip || !r.addr1) return '받는 주소가 비었습니다.';
    for (var i = 0; i < o.items.length; i++) {
      var it = o.items[i], n = '상품 ' + (i + 1) + ': ';
      if (it.stockOrderId) continue;
      if (!it.customsId) return n + '통관품목이 비었습니다.';
      if (!(it.nameEn || it.name)) return n + '상품명이 비었습니다.';
      if (!(+it.qty >= 1)) return n + '수량이 비었습니다.';
      if (!(+it.price >= 0.1)) return n + '단가가 비었습니다.';
      if (buy && !it.url) return n + '상품 주소가 비었습니다.';
    }
    return '';
  }
  var ACT = {
    packDown: function (o) { MY.packDown(o); },
    center: popCenter, receiver: popReceiver, retAddr: popRetAddr, addons: popAddons, addItem: function (o) { popItemsAdd(o); },
    errIgnoreSel: function (o) {
      var idxs = errItems(o).map(function (it) { return o.items.indexOf(it); }).filter(function (i) { return errSel[o.id + ':' + i]; });
      if (!idxs.length) { UI.toast('오류무시할 상품을 선택하십시오.'); return; }
      ask('오류무시', '선택한 상품 ' + idxs.length + '개를 오류무시 처리하시겠습니까? 오류가 있던 상품도 그대로 입고 처리됩니다.', '오류무시', false, function () {
        var g = PW.customerResolveError(o.id, 'ignore', { idxs: idxs }); if (g.ok) errSel = {}; UI.toast(g.ok ? '처리완료되었습니다' : '처리하지 못했습니다. ' + (g.why || ''));
      });
    },
    bundle: function (o) { MY.bundle(o); },
    'return': function (o) { popReturn(o, false); },
    submit: function (o) {
      var miss = missing(o);
      if (miss) { UI.toast(miss + ' 이어 쓰기에서 채운 뒤 접수해 주십시오.'); setTimeout(function () { location.href = (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?id=' + encodeURIComponent(o.id); }, 1400); return; }
      ask('접수신청', '접수신청 하시겠습니까?', '접수신청', false, function () { var r = PW.setStatus(o.id, 'REQ', '회원'); UI.toast(r.ok ? '접수신청했습니다' : '접수하지 못했습니다. ' + (r.why || '')); }); },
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
        UI.toast('주문을 삭제했습니다'); (PW.afterSync || function (f) { setTimeout(f, 600); })(function () { location.href = 'mypage.html'; });
      });
    },
    stockCancel: function (o) {
      ask('신청취소', E(o.id) + ' 건을 신청취소 하시겠습니까? 재고에서 뺀 수량은 재고로 돌아갑니다.', '신청취소', true, function () {
        var r = PW.cancelStockShip(o.id, '회원'); UI.toast(r.ok ? '신청을 취소했습니다. 재고 수량을 되돌렸습니다' : '취소하지 못했습니다. ' + (r.why || ''));
      });
    },
    buyDelete: function (o) {
      ask('주문삭제', E(o.id) + ' 건을 삭제하시겠습니까? 삭제한 주문은 목록에서 사라집니다.', '주문삭제', true, function () {
        var c = PW.setStatus(o.id, 'CANCEL', '회원');
        if (!c.ok) { UI.toast('삭제하지 못했습니다. ' + (c.why || '')); return; }
        var r = PW.deleteOrder ? PW.deleteOrder(o.id, '회원') : { ok: false, why: '' };
        if (!r.ok) { UI.toast('신청취소로 옮겼습니다. ' + (r.why || '')); return; }
        UI.toast('주문을 삭제했습니다'); (PW.afterSync || function (f) { setTimeout(f, 600); })(function () { location.href = 'mypage.html'; });
      });
    },
    copyOrder: function (o) {
      try { sessionStorage.setItem('pw_apply_copy', o.id); } catch (e) { /* 저장소를 못 쓰면 주소의 copy 값만으로 넘어감 */ }
      location.href = (o.type === 'buy' ? 'buy.html' : 'apply.html') + '?copy=' + encodeURIComponent(o.id);
    }
  };
  view.addEventListener('change', function (e) { var c = e.target; if (c.dataset && c.dataset.errck != null) errSel[id + ':' + c.dataset.errck] = c.checked; });
  view.addEventListener('click', function (e) {
    var o = PW.order(id); if (!o || o.memberId !== PW.me().id) return;
    var t = e.target, x;
    if ((x = t.closest('[data-act]'))) { if (ACT[x.dataset.act]) ACT[x.dataset.act](o); }
    else if ((x = t.closest('[data-item]'))) {
      var p = x.dataset.item.split('|'), i = +p[1], it = o.items[i], r;
      if (p[0] === 'edit') popItem(o, i);
      else if (p[0] === 'sub') popSub(o, i);
      else if (p[0] === 'errReturn') popReturn(o, true, i);
      else if (p[0] === 'errIgnore') ask('오류무시', E(itemName(it)) + ' 상품을 오류무시 처리하시겠습니까? 오류가 있던 상품도 그대로 입고 처리됩니다.', '오류무시', false, function () {
        var g = PW.customerResolveError(o.id, 'ignore', { idxs: [i] }); UI.toast(g.ok ? '처리완료되었습니다' : '처리하지 못했습니다. ' + (g.why || ''));
      });
      else if (p[0] === 'photo') UI.modal(itemName(it) + ' 실사보기', '<div class="pop-photos">' + MY.photosOf(o, it).map(function (s) { return '<img src="' + E(s) + '" alt="실사 사진">'; }).join('') + '</div>');
      else if (p[0] === 'copy') { if (o.items.length >= MAX_ITEMS) { UI.toast('한 주문서에 상품은 ' + MAX_ITEMS + '개까지 등록할 수 있습니다.'); return; } if (!window.confirm('선택 상품을 복사하시겠습니까?')) return; r = PW.copyItem(o.id, i, '회원'); UI.toast(r.ok ? '상품을 복사했습니다. 트래킹번호는 비워 두었습니다' : '복사하지 못했습니다. ' + (r.why || '')); }
      else if (p[0] === 'del') ask('상품 삭제', E(itemName(it)) + ' 상품을 삭제하시겠습니까?', '삭제', true, function () { var d = PW.removeItem(o.id, i, '회원'); UI.toast(d.ok ? '상품을 삭제했습니다' : '삭제하지 못했습니다. ' + (d.why || '')); });
    }
    else if ((x = t.closest('[data-errphoto]'))) UI.modal('오류 사진', '<div class="pop-photos">' + (o.items[+x.dataset.errphoto].errPhotos || []).map(function (s) { return '<img src="' + E(s) + '" alt="오류 사진">'; }).join('') + '</div>');
    else if ((x = t.closest('[data-unuse]'))) { var uc = x.dataset.unuse; ask('등록 쿠폰 취소', '이 비용에 적용한 쿠폰을 취소하시겠습니까? 쿠폰은 쿠폰함으로 돌아갑니다.', '쿠폰 취소', true, function () { var ur = PW.unuseCoupon(o.id, uc); UI.toast(ur.ok ? '쿠폰 적용을 취소했습니다' : '취소하지 못했습니다. ' + (ur.why || '')); }); }
    else if ((x = t.closest('[data-trk-save]'))) saveTrk(o, +x.dataset.trkSave);
    else if (t.closest('#rkSave')) saveRocket(o);
    else if ((x = t.closest('[data-docdel]'))) { var dk = x.dataset.docdel; ask(DOC_NAME[dk] + ' 삭제', '올린 ' + DOC_NAME[dk] + '를 삭제하시겠습니까?', '삭제', true, function () { setDoc(PW.order(id), dk, ''); }); }
    else if (t.closest('#taxSave')) saveTax(o, true);
    else if (t.closest('#chatSend')) {
      var box = $('#chatText'), text = box.value.trim();
      if (!text) { UI.fieldError(box, '내용을 입력해주십시오.'); UI.toast('내용을 입력해주십시오.'); box.focus(); return; }
      if (!window.confirm('해당 내용을 등록 하시겠습니까?')) return;
      box.value = ''; PW.addChat(o.id, 'member', text); UI.toast('주문 문의를 등록했습니다');
    }
  });
  view.addEventListener('change', function (e) {
    var o = PW.order(id), t = e.target; if (!o || o.memberId !== PW.me().id) return;
    if (t.dataset.doc) {
      var file = t.files && t.files[0], k = t.dataset.doc; if (!file) return;
      if (!window.confirm('파일을 저장하시겠습니까?')) { t.value = ''; return; }
      if (file.size > 1500000) { UI.toast('파일이 너무 큽니다. 1.5MB 이하 파일로 올려 주십시오'); t.value = ''; return; }
      var fr = new FileReader();
      fr.onload = function () { setDoc(PW.order(id), k, file.name, String(fr.result || '')); };
      fr.onerror = function () { setDoc(PW.order(id), k, file.name, ''); };
      fr.readAsDataURL(file);
      return;
    }
    if (t.id === 'taxReq') saveTax(o, t.checked);
  });
  view.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('[data-trk]')) { var o = PW.order(id); if (o) saveTrk(o, +e.target.dataset.trk); }
  });
  PW.on(render);
  render();
  if (location.hash) { var h = document.getElementById(location.hash.slice(1)); if (h) h.scrollIntoView(); }
  /* 목록의 [트래킹추가] 는 order.html?id=…&sub=줄 로 온다: 그 상품의 Sub Tracking 팝업을 바로 연다 */
  var sub0 = UI.qs('sub'), o0 = PW.order(id);
  if (sub0 != null && sub0 !== '' && o0 && o0.memberId === PW.me().id && o0.items[+sub0] && canItem(o0, o0.items[+sub0]) && o0.type !== 'buy') popSub(o0, +sub0);
})();
