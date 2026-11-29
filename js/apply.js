/* 포스트윙 — 배송대행 신청서 (apply.html)
   새로 쓰기: PW.createOrder → PW.updateOrder(dest) / 임시저장 고치기: apply.html?id=주문번호 → PW.updateOrder, 접수는 PW.setStatus(id,'REQ','회원') */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, S = PW.db.settings;

  var MAX_ITEMS = 30;
  /* 목록통관 한도 규칙에 쓰는 숫자는 여기 한 곳. (설정에 칸이 생기면 그쪽에서 읽도록 바꿈) */
  var CUSTOMS = { limitUsd: 150, cnyPerUsd: 6.85 };
  var DEST = {
    ROCKET: { name: '쿠팡 로켓그로스', desc: '쿠팡 물류센터로 바로 입고', icon: 'ph-rocket-launch' },
    NAVER: { name: '네이버 N배송', desc: '네이버 물류센터로 입고', icon: 'ph-storefront' },
    '3PL': { name: '3PL·자사 창고', desc: '계약한 창고나 우리 창고로', icon: 'ph-warehouse' },
    HOME: { name: '직접 수령', desc: '택배로 받는 사람 주소까지', icon: 'ph-house-line' }
  };
  var SHOPS = ['Taobao', '1688', 'Tmall', 'JD', 'Pinduoduo'];
  /* 쿠팡 입고 물류센터 고르기 목록(목록에 없으면 직접 적을 수 있음). 설정에 칸이 생기면 그쪽에서 읽도록 바꿈 */
  var COUPANG_CENTERS = ('고양1 광주2 광주4 광주5 김해2 대구6 대구8 동탄1 마장1 목천1 부천1 시흥2 안산2 안성4 안성5 안성8 양산1 용인1 이천1 이천2 이천3 이천4 ' +
    '인천4 인천5 인천14 인천16 인천28 인천30 인천36 창원1 창원3 창원4 천안1 천안2 평택1 호법1 경기광주1 경기광주3 경기광주5').split(' ');

  /* ---------- 고치기로 열었는지 ---------- */
  var editId = UI.qs('id') || '', src = editId ? PW.order(editId) : null;
  if (editId && (!src || src.memberId !== me.id)) {
    $('#form').style.display = 'none'; $('#applyBar').style.display = 'none';
    $('#locked').innerHTML = '<div class="panel"><div class="empty"><b>신청서를 찾지 못했습니다</b>주문번호를 다시 확인하거나 새 신청서를 써 주십시오.<br><a class="btn btn--sm" href="apply.html">새 신청서 쓰기</a></div></div>';
    $('#locked').hidden = false; return;
  }
  if (src && src.status !== 'TEMP') {
    $('#form').style.display = 'none'; $('#applyBar').style.display = 'none';
    var canBack = src.status === 'REQ';
    $('#locked').innerHTML = '<div class="panel"><div class="empty"><b>' + esc(src.id) + ' 신청서는 ' + esc(PW.STATUS(src.status)) + ' 상태입니다</b>' +
      (canBack ? '센터가 받기 전이라 임시 저장으로 되돌리면 고칠 수 있습니다.' : '이 단계에서는 신청서를 고칠 수 없습니다. 주문 문의로 알려 주십시오.') + '<br>' +
      (canBack ? '<button type="button" class="btn btn--sm" id="btnBack">임시 저장으로 되돌려 고치기</button> ' : '') +
      '<a class="btn btn--line btn--sm" href="order.html?id=' + encodeURIComponent(src.id) + '">신청서 보기</a></div></div>';
    $('#locked').hidden = false;
    if (canBack) $('#btnBack').addEventListener('click', function () {
      var r = PW.setStatus(src.id, 'TEMP', '회원'); if (r.ok) location.reload(); else UI.toast(r.why);
    });
    return;
  }

  /* ---------- 처음 값 ---------- */
  var r0 = src ? src.receiver || {} : { kind: me.kind, nameKo: me.name, nameEn: me.nameEn, phone: me.phone, pccc: me.pccc, bizNo: me.bizNo, zip: me.zip, addr: me.addr, memo: '' };
  var centerId = src ? src.centerId : S.centers[0].id;
  var methodId = src ? src.methodId : (PW.center(centerId).methods[0] || 'SEA');
  var dest = src && src.dest ? JSON.parse(JSON.stringify(src.dest)) : { type: me.kind === 'biz' ? 'ROCKET' : 'HOME' };
  var kind = r0.kind === 'biz' ? 'biz' : 'person';
  var noByKind = { person: r0.pccc || '', biz: r0.bizNo || '' };
  var busy = false, uidSeq = 0;

  if (src) { $('#pageTitle').textContent = '배송대행 신청 고치기'; document.title = '신청서 고치기 ' + src.id + ' | 포스트윙'; }

  /* ---------- ① 센터·운송방식 ---------- */
  function rateLine(c, m) {
    var r = PW.rate(c, m), u = (PW.METHODS[m] || {}).unit || 'kg';
    if (!r) return '요금을 준비하고 있습니다';
    var basis = m === 'LCL' ? '부피 기준' : m === 'AIR' ? '실무게와 부피무게 중 큰 쪽' : '실무게 기준';
    return '기본 ' + PW.won(r.base) + ' + 1' + u + '당 ' + PW.won(r.per) + ' · ' + basis + ' · 최소 ' + r.min + u;
  }
  function drawCenter() {
    var cs = S.centers, c = PW.center(centerId);
    $('#centerBox').innerHTML = cs.length > 1
      ? '<div class="seg" role="radiogroup" aria-label="센터" style="margin-bottom:14px">' + cs.map(function (x) {
        return '<label><input type="radio" name="center" value="' + esc(x.id) + '"' + (x.id === centerId ? ' checked' : '') + '><span>' + esc(x.name) + '</span></label>';
      }).join('') + '</div>'
      : '<p class="hint" style="margin-top:-6px"><i class="ph ph-map-pin" aria-hidden="true"></i> ' + esc(c.name) + '에서 받아 한국으로 보냅니다.</p>';
    if (c.methods.indexOf(methodId) < 0) methodId = c.methods[0];
    $('#methods').innerHTML = c.methods.map(function (m) {
      return '<label><input type="radio" name="method" value="' + esc(m) + '"' + (m === methodId ? ' checked' : '') + '><span class="pick__box"><b>' + esc((PW.METHODS[m] || {}).name || m) + '</b><span>' + esc(rateLine(centerId, m)) + '</span></span></label>';
    }).join('');
  }

  /* ---------- ② 받을 곳 ---------- */
  function drawDestPick() {
    $('#destPick').innerHTML = Object.keys(DEST).map(function (k) {
      var d = DEST[k];
      return '<label><input type="radio" name="dest" value="' + k + '"' + (k === dest.type ? ' checked' : '') + '><span class="pick__box"><i class="ph ' + d.icon + '" aria-hidden="true"></i><b>' + d.name + '</b><span>' + d.desc + '</span></span></label>';
    }).join('');
  }
  function drawDestFields() {
    var t = dest.type, h = '', v = function (k) { return esc(dest[k] || ''); };
    function name(label, ph) { return '<div class="f"><label for="d_centerName">' + label + ' <span class="req">*</span></label><input type="text" id="d_centerName" data-d="centerName" maxlength="60" placeholder="' + ph + '" value="' + v('centerName') + '"></div>'; }
    var date = '<div class="f"><label for="d_bookingDate">입고 예약일</label><input type="date" id="d_bookingDate" data-d="bookingDate" min="' + PW.today() + '" value="' + v('bookingDate') + '"><small>아직 못 잡았으면 비워 두고 나중에 알려 주십시오.</small></div>';
    var memo = '<div class="f f--12"><label for="d_memo">받을 곳 메모</label><input type="text" id="d_memo" data-d="memo" maxlength="100" placeholder="예: 팔레트 적재, 입고 시간 오전" value="' + v('memo') + '"></div>';
    function file(k, label, help) {
      return '<div class="f"><label for="d_' + k + '">' + label + '</label><input type="file" id="d_' + k + '" data-file="' + k + '" accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.zip"><small data-file-name="' + k + '">' + (dest[k] ? '올린 파일: ' + v(k) : help) + '</small></div>';
    }
    function chk(k, text) { return '<label class="check" style="padding-top:6px"><input type="checkbox" id="d_' + k + '" data-d="' + k + '"' + (dest[k] ? ' checked' : '') + '><span>' + text + '</span></label>'; }
    if (t === 'ROCKET') {
      h = '<div class="f f--4"><label for="d_centerName">쿠팡 물류센터 <span class="req">*</span></label><input type="text" id="d_centerName" data-d="centerName" maxlength="60" list="cpCenters" placeholder="골라 넣거나 직접 입력" value="' + v('centerName') + '">' +
        '<datalist id="cpCenters">' + COUPANG_CENTERS.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist></div>' +
        '<div class="f f--4"><label for="d_bookingNo">입고 예약번호</label><input type="text" id="d_bookingNo" data-d="bookingNo" maxlength="30" placeholder="쿠팡 윙의 입고 요청 번호" value="' + v('bookingNo') + '"></div>' +
        '<div class="f f--4"><label for="d_bookingDate">입고 예약일</label><input type="date" id="d_bookingDate" data-d="bookingDate" min="' + PW.today() + '" value="' + v('bookingDate') + '"></div>' +
        '<div class="f f--12" style="margin-top:-8px"><small>예약번호와 예약일은 아직 못 잡았으면 비워 두고, 잡히는 대로 신청서를 고쳐 알려 주십시오.</small></div>' +
        file('docsInside', '동봉 문서', '상자 안에 넣을 쿠팡 입고 문서') +
        file('docsAttach', '부착 문서', '상자 겉에 붙일 쿠팡 입고 문서') +
        file('barcodeFile', '상품 바코드 라벨 파일', '쿠팡 윙에서 내려받은 바코드 라벨. 입고완료 전까지 바꿀 수 있습니다.') +
        '<div class="f"><span class="label">센터 작업 요청</span>' + chk('labelReq', '박스마다 쿠팡 입고 라벨을 붙여 주십시오') + chk('pallet', '파렛트에 실어 입고해 주십시오') + '</div>' + memo;
    } else if (t === 'NAVER') {
      h = name('네이버 물류센터 이름', '예: 곤지암 센터') + date + memo;
    } else if (t === '3PL') {
      h = name('창고 이름', '예: ○○물류 김포 창고') +
        '<div class="f"><label for="d_contact">담당자 연락처 <span class="req">*</span></label><input type="tel" id="d_contact" data-d="contact" maxlength="30" placeholder="이름과 전화번호" value="' + v('contact') + '"></div>' +
        '<div class="f f--12"><label for="d_addr">창고 주소 <span class="req">*</span></label><input type="text" id="d_addr" data-d="addr" maxlength="200" value="' + v('addr') + '"></div>' + memo;
    }
    $('#destFields').innerHTML = h ? '<div class="form-grid">' + h + '</div>'
      : '<p class="note"><i class="ph ph-package" aria-hidden="true"></i><span>통관이 끝나면 아래 받는 사람 주소로 택배를 보냅니다.</span></p>';
    $('#recvHint').textContent = t === 'HOME' ? '' : '물건은 위에서 고른 곳으로 들어가고, 아래 정보는 통관 신고에 씁니다.';
    $('#recvHint').hidden = t === 'HOME';
    $('#items').dataset.dest = t;
  }

  /* ---------- ③ 받는 사람·통관 ---------- */
  function drawKind() {
    var lcl = methodId === 'LCL';
    if (lcl && kind !== 'biz') { noByKind[kind] = $('#r_no').value; kind = 'biz'; $('#r_no').value = noByKind.biz; }
    $$('input[name=kind]').forEach(function (x) { x.checked = x.value === kind; x.disabled = lcl && x.value === 'person'; });
    $('#kindHelp').hidden = !lcl;
    var biz = kind === 'biz';
    $('#l_nameKo').firstChild.nodeValue = biz ? '상호(한글) ' : '이름(한글) ';
    $('#l_nameEn').firstChild.nodeValue = biz ? '상호(영문) ' : '이름(영문) ';
    $('#l_no').firstChild.nodeValue = biz ? '사업자등록번호 ' : '개인통관고유부호 ';
    $('#r_no').placeholder = biz ? '000-00-00000' : 'P로 시작하는 13자리';
    $('#noHelp').textContent = biz ? '사업자등록증에 적힌 10자리 숫자' : '관세청에서 발급받은 번호. 받는 사람 이름과 같아야 통관됩니다.';
  }
  function fillReceiver(r) {
    $('#r_nameKo').value = r.nameKo || ''; $('#r_nameEn').value = r.nameEn || ''; $('#r_phone').value = r.phone || '';
    $('#r_zip').value = r.zip || ''; $('#r_addr').value = r.addr || ''; if (r.memo != null) $('#r_memo').value = r.memo;
  }
  /* 주소록(me.addrBook: {id,label,type,name,phone,zip,addr,memo})에서 고르면 받을 곳 종류까지 함께 바뀜.
     직접 수령이면 받는 사람 칸을, 그 밖에는 받을 곳 칸(이름·주소·담당자)을 채움 */
  function openBook() {
    var list = [{ label: '회원 정보', type: 'HOME', self: true, name: me.name, phone: me.phone, zip: me.zip, addr: me.addr }].concat(me.addrBook || []);
    var m = UI.modal('주소록에서 고르기', '<div class="addr-list">' + list.map(function (a, i) {
      return '<div class="addr-item"><p><b>' + esc(a.label || a.name) + '</b> <span class="chip' + (a.self ? '' : ' chip--go') + '">' + esc(a.self ? '통관 명의' : (DEST[a.type] || DEST.HOME).name) + '</span>' +
        '<br>' + esc(a.name) + ' ' + esc(a.phone) + '<br>' + esc(a.zip) + ' ' + esc(a.addr) + '</p><button type="button" class="btn btn--xs" data-pick="' + i + '">고르기</button></div>';
    }).join('') + '</div>' +
      (list.length < 2 ? '<p class="hint" style="margin:16px 0 0">자주 보내는 물류센터나 창고를 주소록에 넣어 두면 여기서 바로 고를 수 있습니다.</p>' : '') +
      '<div class="actions"><a class="btn btn--line btn--sm" href="addrbook.html">주소록 관리</a></div>');
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pick]'); if (!b) return;
      var a = list[+b.dataset.pick];
      if (a.self) {
        noByKind.person = me.pccc || noByKind.person; noByKind.biz = me.bizNo || noByKind.biz;
        kind = methodId === 'LCL' ? 'biz' : me.kind === 'biz' ? 'biz' : 'person';
        fillReceiver({ nameKo: me.name, nameEn: me.nameEn, phone: me.phone, zip: me.zip, addr: me.addr }); $('#r_no').value = noByKind[kind]; drawKind();
      } else if (!DEST[a.type] || a.type === 'HOME') {
        dest.type = 'HOME';
        $('#r_nameKo').value = a.name || ''; $('#r_phone').value = a.phone || ''; $('#r_zip').value = a.zip || ''; $('#r_addr').value = a.addr || ''; if (a.memo) $('#r_memo').value = a.memo;
      } else {
        dest.type = a.type; dest.centerName = a.label || ''; dest.addr = [a.zip, a.addr].filter(Boolean).join(' '); dest.contact = [a.name, a.phone].filter(Boolean).join(' '); if (a.memo) dest.memo = a.memo;
      }
      drawDestPick(); drawDestFields(); recalc();
      m.close(); UI.toast((a.label || a.name) + ' 정보로 채웠습니다');
    });
  }

  /* ---------- ④ 상품 줄 ---------- */
  function itemEl(it) {
    it = it || {}; var n = ++uidSeq, el = document.createElement('div'); el.className = 'it'; el._base = it;
    function f(k, label, cls, req, extra) {
      var id = 'it' + n + '_' + k;
      return '<div class="f ' + cls + '"><label for="' + id + '">' + label + (req ? ' <span class="req">*</span>' : '') + '</label>' + extra(id) + '</div>';
    }
    function text(k, attrs) { return function (id) { return '<input type="text" id="' + id + '" data-k="' + k + '" value="' + esc(it[k] == null ? '' : it[k]) + '" ' + (attrs || '') + '>'; }; }
    var later = !!it.trackingLater || (!!src && !it.tracking && it.trackingLater !== false && !!it.nameEn);
    el.innerHTML = '<div class="it__head"><b data-no></b><span class="it__sub" data-sub></span>' +
      '<button type="button" class="btn btn--line btn--xs" data-act="copy"><i class="ph ph-copy" aria-hidden="true"></i><span>&nbsp;복사</span></button>' +
      '<button type="button" class="btn btn--danger btn--xs" data-act="del"><i class="ph ph-trash" aria-hidden="true"></i><span>&nbsp;삭제</span></button></div>' +
      '<div class="it__grid">' +
      f('shop', '쇼핑몰', 'c2 half', 0, text('shop', 'list="shopList" maxlength="40"')) +
      f('shopOrderNo', '쇼핑몰 주문번호', 'half', 0, text('shopOrderNo', 'maxlength="40"')) +
      f('tracking', '중국 송장번호', 'c4', 1, function (id) {
        return '<input type="text" id="' + id + '" data-k="tracking" maxlength="40" value="' + esc(it.tracking || '') + '"' + (later ? ' disabled' : '') + '>' +
          '<label class="later"><input type="checkbox" data-k="trackingLater"' + (later ? ' checked' : '') + '>송장번호는 나중에 입력</label>';
      }) +
      f('category', '품목', '', 1, function (id) {
        return '<select id="' + id + '" data-k="category"><option value="">품목 고르기</option>' + S.categories.map(function (c) { return '<option' + (c === it.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>';
      }) +
      f('nameEn', '상품명(영문)', 'c4', 1, text('nameEn', 'maxlength="100" placeholder="예: Cotton T-shirt"')) +
      f('qty', '수량', 'c2 half', 1, function (id) { return '<input type="number" id="' + id + '" data-k="qty" min="1" step="1" inputmode="numeric" value="' + esc(it.qty == null ? 1 : it.qty) + '">'; }) +
      f('price', '단가(위안)', 'c2 half', 1, function (id) { return '<input type="number" id="' + id + '" data-k="price" min="0" step="0.01" inputmode="decimal" value="' + esc(it.price == null ? '' : it.price) + '">'; }) +
      f('color', '색상', 'c2 half', 0, text('color', 'maxlength="40"')) +
      f('size', '사이즈', 'c2 half', 0, text('size', 'maxlength="40"')) +
      f('barcode', '쿠팡 상품 바코드', 'c4 only-rocket', 0, text('barcode', 'maxlength="40" placeholder="예: S0012345678"')) +
      f('url', '상품 주소', 'c6', 0, text('url', 'maxlength="500" placeholder="https://"')) +
      f('img', '그림 주소', 'c6', 0, text('img', 'maxlength="500" placeholder="https://"')) +
      '</div>';
    return el;
  }
  function readItem(el) {
    var g = function (k) { var x = $('[data-k="' + k + '"]', el); return x ? x.value.trim() : ''; };
    var later = $('[data-k="trackingLater"]', el).checked;
    var o = {}; Object.keys(el._base).forEach(function (k) { o[k] = el._base[k]; });
    o.shop = g('shop'); o.shopOrderNo = g('shopOrderNo'); o.tracking = later ? '' : g('tracking'); o.trackingLater = later;
    var oldEn = o.nameEn || ''; o.nameEn = g('nameEn'); if (!o.name || o.nameEn !== oldEn) o.name = o.nameEn || o.name; o.category = g('category'); o.hs = o.hs || '';
    o.qty = g('qty') === '' ? 0 : Number(g('qty')); o.price = g('price') === '' ? 0 : Number(g('price'));
    o.color = g('color'); o.size = g('size'); o.url = g('url'); o.img = g('img');
    if (dest.type === 'ROCKET') o.barcode = g('barcode'); o.state = o.state || 'WAIT';
    return o;
  }
  function rows() { return $$('#items .it'); }
  function addItem(it, focus) {
    if (rows().length >= MAX_ITEMS) { UI.toast('상품은 한 신청서에 ' + MAX_ITEMS + '줄까지 넣을 수 있습니다'); return null; }
    var el = itemEl(it); $('#items').appendChild(el); recalc();
    if (focus) { $('[data-k="shop"]', el).focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    return el;
  }

  /* ---------- ⑤ 부가서비스 ---------- */
  function drawAddons() {
    var on = {}; ((src && src.addons) || []).forEach(function (a) { on[a.code] = a.qty || 1; });
    $('#addons').innerHTML = S.addons.filter(function (a) { return a.pick; }).map(function (a) {
      var c = on[a.code] != null;
      return '<div class="addon' + (c ? ' is-on' : '') + '"><label><input type="checkbox" data-addon="' + esc(a.code) + '"' + (c ? ' checked' : '') + '><span>' + esc(a.name) +
        '<small>' + PW.won(a.price) + (a.perQty ? ' / 개' : '') + '</small></span></label>' +
        (a.perQty ? '<input type="number" class="addon__qty" data-addon-qty="' + esc(a.code) + '" min="1" step="1" value="' + esc(on[a.code] || 1) + '" aria-label="' + esc(a.name) + ' 수량"' + (c ? '' : ' hidden') + '>' : '') + '</div>';
    }).join('');
  }
  function readAddons() {
    return $$('[data-addon]:checked').map(function (c) {
      var q = $('[data-addon-qty="' + c.dataset.addon + '"]'), o = { code: c.dataset.addon };
      if (q) o.qty = Math.max(1, parseInt(q.value, 10) || 1);
      return o;
    });
  }

  /* ---------- 요약 ---------- */
  function recalc() {
    var list = rows(), qty = 0, cny = 0;
    list.forEach(function (el, i) {
      var it = readItem(el), sub = (it.qty || 0) * (it.price || 0);
      qty += it.qty || 0; cny += sub;
      $('[data-no]', el).textContent = '상품 ' + (i + 1);
      $('[data-sub]', el).textContent = sub > 0 ? '소계 ' + UI.yuan(sub) : '';
    });
    $('#itemCount').textContent = list.length + ' / ' + MAX_ITEMS + '줄';
    $('#btnAdd').disabled = list.length >= MAX_ITEMS;
    var fee = PW.calcFee({ centerId: centerId, methodId: methodId, boxes: [], addons: readAddons() });
    $('#sum').innerHTML = '<div><dt>상품 수</dt><dd>' + list.length + '줄</dd></div>' +
      '<div><dt>총 수량</dt><dd>' + qty.toLocaleString('ko-KR') + '개</dd></div>' +
      '<div><dt>상품 금액</dt><dd title="1위안 = ' + esc(S.fx.CNY) + '원">' + UI.yuan(cny) + (cny > 0 ? '<small>약 ' + PW.won(cny * S.fx.CNY) + '</small>' : '') + '</dd></div>' +
      (fee.addonSum ? '<div><dt>부가서비스 예상</dt><dd>' + PW.won(fee.addonSum) + '</dd></div>' : '');
    var usd = cny / CUSTOMS.cnyPerUsd, c = $('#customs');
    if (kind === 'biz') c.innerHTML = '<p class="note aside-note"><i class="ph ph-buildings" aria-hidden="true"></i><span>사업자 통관으로 신고합니다. 관세와 부가세는 신고 금액에 따라 따로 청구됩니다.</span></p>';
    else if (usd > CUSTOMS.limitUsd) c.innerHTML = '<p class="note note--warn aside-note"><i class="ph ph-warning" aria-hidden="true"></i><span>상품 금액이 약 $' + usd.toFixed(2) + '로 목록통관 한도 $' + CUSTOMS.limitUsd + '를 넘습니다. 일반통관으로 진행되어 관세와 부가세가 붙을 수 있습니다.</span></p>';
    else c.innerHTML = '<p class="note aside-note"><i class="ph ph-seal-check" aria-hidden="true"></i><span>개인 통관은 상품 금액 $' + CUSTOMS.limitUsd + '까지 목록통관입니다.' + (cny > 0 ? ' 지금 약 $' + usd.toFixed(2) + '.' : '') + '</span></p>';
  }

  /* ---------- 모으기·검사 ---------- */
  function collect() {
    var no = $('#r_no').value.trim(); noByKind[kind] = no;
    var d = { type: dest.type };
    if (dest.type !== 'HOME') { d.centerName = (dest.centerName || '').trim(); d.memo = (dest.memo || '').trim(); }
    if (dest.type === 'ROCKET' || dest.type === 'NAVER') d.bookingDate = dest.bookingDate || '';
    if (dest.type === 'ROCKET') {
      d.bookingNo = (dest.bookingNo || '').trim(); d.docsInside = dest.docsInside || ''; d.docsAttach = dest.docsAttach || '';
      d.barcodeFile = dest.barcodeFile || ''; d.labelReq = !!dest.labelReq; d.pallet = !!dest.pallet;
    }
    if (dest.type === '3PL') { d.addr = (dest.addr || '').trim(); d.contact = (dest.contact || '').trim(); }
    return {
      type: 'delivery', memberId: me.id, centerId: centerId, methodId: methodId,
      receiver: { kind: kind, nameKo: $('#r_nameKo').value.trim(), nameEn: $('#r_nameEn').value.trim(), phone: $('#r_phone').value.trim(),
        pccc: kind === 'person' ? no.toUpperCase() : '', bizNo: kind === 'biz' ? no : '', zip: $('#r_zip').value.trim(), addr: $('#r_addr').value.trim(), memo: $('#r_memo').value.trim() },
      items: rows().map(readItem), addons: readAddons(), centerMemo: $('#centerMemo').value.trim(), autoPay: $('#autoPay').checked, dest: d
    };
  }
  function clearErrors() { $$('#form [aria-invalid="true"]').forEach(function (x) { UI.fieldError(x, ''); }); }
  var HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;
  /* 화면 차례대로(받을 곳 → 받는 사람 → 상품 줄) 모두 검사하고, 틀린 칸 목록을 돌려줌 */
  function validate(d) {
    var errs = [];
    function bad(el, msg) { if (el) { UI.fieldError(el, msg); errs.push(el); } }
    clearErrors();
    var t = d.dest.type;
    if (t !== 'HOME' && !d.dest.centerName) bad($('#d_centerName'), t === '3PL' ? '물건이 들어갈 창고 이름을 적어 주십시오.' : '입고할 물류센터 이름을 적어 주십시오.');
    if ((t === 'ROCKET' || t === 'NAVER') && d.dest.bookingDate && d.dest.bookingDate < PW.today()) bad($('#d_bookingDate'), '입고 예약일이 지났습니다. 오늘 이후 날짜로 고쳐 주십시오.');
    if (t === '3PL') {
      if (!d.dest.contact) bad($('#d_contact'), '창고 담당자 이름과 전화번호를 적어 주십시오.');
      if (!d.dest.addr) bad($('#d_addr'), '창고 주소를 적어 주십시오.');
    }
    var r = d.receiver, biz = r.kind === 'biz';
    if (!r.nameKo) bad($('#r_nameKo'), (biz ? '상호' : '받는 사람 이름') + '를 한글로 적어 주십시오.');
    if (!r.nameEn) bad($('#r_nameEn'), (biz ? '상호' : '이름') + '를 영문으로 적어 주십시오.');
    else if (HANGUL.test(r.nameEn)) bad($('#r_nameEn'), '영문 칸에 한글이 들어 있습니다. 영문으로 고쳐 주십시오.');
    var ph = r.phone.replace(/\D/g, '');
    if (ph.length < 9 || ph.length > 11) bad($('#r_phone'), '연락받을 전화번호를 숫자 9~11자리로 적어 주십시오.');
    if (biz) { if (r.bizNo.replace(/\D/g, '').length !== 10) bad($('#r_no'), '사업자등록번호 10자리를 적어 주십시오.'); }
    else if (!/^P\d{12}$/.test(PW.norm(r.pccc))) bad($('#r_no'), '개인통관고유부호는 P와 숫자 12자리입니다. 다시 확인해 주십시오.');
    if (!/^\d{5}$/.test(r.zip)) bad($('#r_zip'), '우편번호 5자리를 적어 주십시오.');
    if (!r.addr) bad($('#r_addr'), '도로명 주소를 적어 주십시오.');
    var seen = {};
    rows().forEach(function (el, i) {
      var it = d.items[i], q = function (k) { return $('[data-k="' + k + '"]', el); };
      if (!it.trackingLater) {
        var key = PW.norm(it.tracking);
        if (!key) bad(q('tracking'), '송장번호를 적거나 "나중에 입력"을 눌러 주십시오.');
        else if (seen[key]) bad(q('tracking'), '상품 ' + seen[key] + '과 송장번호가 같습니다. 한 상자에 같이 오면 한 줄만 적고 나머지는 "나중에 입력"으로 두십시오.');
        else seen[key] = i + 1;
      }
      if (!it.category) bad(q('category'), '통관에 쓸 품목을 골라 주십시오.');
      if (!it.nameEn) bad(q('nameEn'), '상품명을 영문으로 적어 주십시오.');
      else if (HANGUL.test(it.nameEn)) bad(q('nameEn'), '상품명에 한글이 들어 있습니다. 영문으로 고쳐 주십시오.');
      if (!(it.qty >= 1) || it.qty % 1 !== 0) bad(q('qty'), '수량은 1 이상으로 적어 주십시오.');
      if (!(it.price >= 0.1)) bad(q('price'), '단가는 0.1위안 이상으로 적어 주십시오.');
    });
    return errs;
  }

  /* ---------- 저장 ---------- */
  function save(submit) {
    if (busy) return;
    var d = collect();
    if (submit) {
      var errs = validate(d);
      if (errs.length) {
        UI.toast('고칠 칸이 ' + errs.length + '곳 있습니다. 빨간 칸을 확인해 주십시오');
        errs[0].focus({ preventScroll: true }); errs[0].scrollIntoView({ block: 'center', behavior: 'smooth' }); return;
      }
    } else clearErrors();
    busy = true;
    var destObj = d.dest, id; delete d.dest;
    if (editId) {
      PW.updateOrder(editId, { centerId: d.centerId, methodId: d.methodId, receiver: d.receiver, items: d.items, addons: d.addons, centerMemo: d.centerMemo, autoPay: d.autoPay, dest: destObj });
      if (submit) { var r = PW.setStatus(editId, 'REQ', '회원'); if (!r.ok) { busy = false; UI.toast(r.why); return; } }
      id = editId;
    } else {
      id = PW.createOrder(d, submit);
      PW.updateOrder(id, { dest: destObj });
    }
    if (submit) { location.href = 'order.html?id=' + encodeURIComponent(id); return; }
    editId = id; src = PW.order(id); rows().forEach(function (el, i) { el._base = src.items[i] || {}; });
    history.replaceState(null, '', 'apply.html?id=' + encodeURIComponent(id));
    UI.toast(id + ' 임시 저장했습니다. 신청 현황에서 이어서 쓸 수 있습니다');
    busy = false;
  }

  /* ---------- 그리기·이벤트 ---------- */
  document.body.insertAdjacentHTML('beforeend', '<datalist id="shopList">' + SHOPS.map(function (s) { return '<option value="' + s + '">'; }).join('') + '</datalist>');
  drawCenter(); drawDestPick(); drawDestFields();
  fillReceiver(r0); $('#r_memo').value = r0.memo || ''; $('#r_no').value = noByKind[kind]; drawKind();
  (src && src.items.length ? src.items : [null]).forEach(function (it) { addItem(it); });
  drawAddons();
  $('#centerMemo').value = src ? src.centerMemo || '' : '';
  $('#autoPay').checked = src ? !!src.autoPay : false;
  $('#autoPayHelp').textContent = '배송비가 정해지면 예치금에서 바로 결제해 출고를 앞당깁니다. 지금 예치금 ' + PW.won(me.balance);
  recalc();

  var form = $('#form');
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'center') { centerId = t.value; drawCenter(); drawKind(); }
    else if (t.name === 'method') { methodId = t.value; drawKind(); }
    else if (t.name === 'dest') { dest.type = t.value; drawDestFields(); }
    else if (t.name === 'kind') { noByKind[kind] = $('#r_no').value.trim(); kind = t.value; $('#r_no').value = noByKind[kind]; UI.fieldError($('#r_no'), ''); drawKind(); }
    else if (t.dataset.file) { var fk = t.dataset.file; if (t.files[0]) { dest[fk] = t.files[0].name; $('[data-file-name="' + fk + '"]').textContent = '올린 파일: ' + dest[fk]; } }
    else if (t.dataset.d) dest[t.dataset.d] = t.type === 'checkbox' ? t.checked : t.value;
    else if (t.dataset.k === 'trackingLater') { var trk = $('[data-k="tracking"]', t.closest('.it')); trk.disabled = t.checked; if (t.checked) { trk.value = ''; UI.fieldError(trk, ''); } else trk.focus(); }
    else if (t.dataset.addon) { t.closest('.addon').classList.toggle('is-on', t.checked); var q = $('[data-addon-qty="' + t.dataset.addon + '"]'); if (q) q.hidden = !t.checked; }
    recalc();
  });
  form.addEventListener('input', function (e) {
    var t = e.target;
    if (t.dataset.d && t.type !== 'checkbox') dest[t.dataset.d] = t.value;
    if (t.getAttribute('aria-invalid') === 'true') UI.fieldError(t, '');
    if (t.dataset.k === 'qty' || t.dataset.k === 'price' || t.dataset.addonQty) recalc();
  });
  $('#items').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var el = b.closest('.it');
    if (b.dataset.act === 'copy') {
      var c = readItem(el); c.tracking = ''; c.trackingLater = false; delete c.state; delete c.arrivedAt; delete c.inWeight; delete c.cod; delete c.rack;
      var n = addItem(c, false); if (n) { el.after(n); recalc(); $('[data-k="tracking"]', n).focus(); UI.toast('복사했습니다. 송장번호만 새로 적어 주십시오'); }
    } else if (b.dataset.act === 'del') {
      if (rows().length < 2) { UI.toast('상품은 한 줄 이상 있어야 합니다'); return; }
      el.remove(); recalc();
    }
  });
  $('#btnAdd').addEventListener('click', function () { addItem(null, true); });
  $('#btnBook').addEventListener('click', openBook);
  $$('[data-save]').forEach(function (b) { b.addEventListener('click', function () { save(b.dataset.save === '1'); }); });
})();
