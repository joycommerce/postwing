/* 포스트윙 — 엑셀 대량 등록 (bulk.html)
   양식(CSV) 내려받기 → 센터·운송방식·받을 곳 고르기 → 파일 올리기/붙여넣기 → 미리보기(줄마다 오류) → 등록(임시저장 주문 생성, 아름 실측) → 주문 상세에서 확인하고 접수신청.
   묶음 규칙: 파일 하나 = 주문 하나(상품 여러 줄). */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, S = PW.db.settings;

  var MAX_ITEMS = 30;
  /* [칸 이름, 양식 머리글, 필수] */
  var COLS = [['dest', '받을곳', 0], ['shop', '쇼핑몰', 0], ['shopOrderNo', '주문번호', 0], ['tracking', '송장번호', 0], ['nameEn', '상품명', 1], ['category', '품목', 1],
    ['qty', '수량', 1], ['price', '단가', 1], ['color', '색상', 0], ['size', '사이즈', 0], ['url', '상품주소', 0]];
  var DEST = { HOME: '직접 입력 (B2C)', ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고' };
  /* 양식의 받을곳 칸에 적는 짧은 이름 */
  var DEST_WORD = { ROCKET: '로켓그로스', NAVER: 'N배송', '3PL': '3PL', HOME: '직접수령' };
  function cpCenters() { return (S.coupangCenters || []).filter(function (c) { return c && (typeof c === 'string' || c.use !== false); }).map(function (c) { return typeof c === 'string' ? c : c.name; }); }
  var HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;

  var reqType = '', centerId = '', methodId = '';
  var dest = { type: me.kind === 'biz' ? 'ROCKET' : 'HOME' };
  var parsed = [], busy = false, timer;
  function customsNo() { return me.kind === 'biz' ? me.bizNo : me.pccc; }

  /* ---------- 고르기 ---------- */
  function rateLine(c, m) {
    var r = PW.rate(c, m), u = (PW.METHODS[m] || {}).unit || 'kg';
    if (!r) return '';
    return '기본 ' + PW.won(r.base) + ' + 1' + u + '당 ' + PW.won(r.per) + ' · 최소 ' + r.min + u + ' · 배송비는 입고 후 실제 무게로 계산';
  }
  function drawPick() {
    var cs = S.centers.filter(function (c) { return c.use !== false; });
    $('#center').innerHTML = '<option value="">= 센터 선택</option>' + cs.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === centerId ? ' selected' : '') + '>' + esc(c.name.replace(/\s*센터$/, '')) + '</option>'; }).join('');
    var ms = centerId ? PW.center(centerId).methods : []; if (ms.indexOf(methodId) < 0) methodId = '';
    $('#method').innerHTML = '<option value="">= 운송방식 선택</option>' + ms.map(function (m) { return '<option value="' + esc(m) + '"' + (m === methodId ? ' selected' : '') + '>' + esc((PW.METHODS[m] || {}).name || m) + '</option>'; }).join('');
    $('#destSeg').innerHTML = ['HOME', 'ROCKET', 'NAVER'].map(function (k) { return '<label><input type="radio" name="dest" value="' + k + '"' + (k === dest.type ? ' checked' : '') + '><span>' + DEST[k] + '</span></label>'; }).join('');
  }
  function drawDest() {
    var t = dest.type, v = function (k) { return esc(dest[k] || ''); }, h = '';
    function name(label, list) {
      return '<div class="f f--4"><label for="d_centerName">' + label + ' <span class="req">*</span></label><input type="text" id="d_centerName" data-d="centerName" maxlength="60" value="' + v('centerName') + '"' + (list ? ' list="cpCenters" placeholder="골라 넣거나 직접 입력"' : '') + '>' +
        (list ? '<datalist id="cpCenters">' + cpCenters().map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>' : '') + '</div>';
    }
    var date = '<div class="f f--4"><label for="d_bookingDate">입고 예약일</label><input type="date" id="d_bookingDate" data-d="bookingDate" min="' + PW.today() + '" value="' + v('bookingDate') + '"></div>';
    if (t === 'ROCKET') h = name('쿠팡 물류센터', true) + '<div class="f f--4"><label for="d_bookingNo">입고 예약번호</label><input type="text" id="d_bookingNo" data-d="bookingNo" maxlength="30" value="' + v('bookingNo') + '"></div>' + date;
    else if (t === 'NAVER') h = name('네이버 물류센터 이름') + date;
    else if (t === '3PL') h = name('창고 이름') + '<div class="f f--4"><label for="d_contact">담당자 연락처 <span class="req">*</span></label><input type="tel" id="d_contact" data-d="contact" maxlength="30" placeholder="이름과 전화번호" value="' + v('contact') + '"></div>' +
      '<div class="f f--4"><label for="d_addr">창고 주소 <span class="req">*</span></label><input type="text" id="d_addr" data-d="addr" maxlength="200" value="' + v('addr') + '"></div>';
    /* 국내 배송 방식과 박스 기준(쿠팡·네이버·3PL 직출고) */
    var DM = PW.DOMESTIC || {}, BL = PW.BOX_LIMIT || {};
    if (t !== 'HOME' && !DM[dest.domestic]) dest.domestic = t === '3PL' ? 'PARCEL' : 'MILKRUN';
    if (h) h += '<div class="f f--12"><label for="d_domestic">국내 배송 방식 <span class="req">*</span></label><select id="d_domestic" data-d="domestic">' + Object.keys(DM).map(function (k) { return '<option value="' + k + '"' + (dest.domestic === k ? ' selected' : '') + '>' + esc(DM[k]) + '</option>'; }).join('') + '</select>' +
      '<small>박스 기준 · 밀크런·N배송 수거 : 세 변 합 ' + ((BL.MILKRUN || {}).sum || 1600).toLocaleString('ko-KR') + 'mm · ' + ((BL.MILKRUN || {}).weight || 20) + 'kg 미만 / 택배(직접 보내기) : ' + ((BL.PARCEL || {}).sum || 2500).toLocaleString('ko-KR') + 'mm · ' + ((BL.PARCEL || {}).weight || 30) + 'kg 미만</small></div>';
    $('#destFields').innerHTML = h; $('#destFields').hidden = !h;
    var ok = !!customsNo();
    
    $('#recvNote').innerHTML = '<span>' + (ok
      ? '통관 명의' + (t === 'HOME' ? '와 받는 주소' : '') + '는 회원 정보(' + esc(me.name) + (t === 'HOME' ? ', ' + esc(me.addr) : '') + ')를 씁니다. 다른 명의로 보내려면 <a href="apply.html">신청서</a>로 써 주십시오.'
      : '회원 정보에 ' + (me.kind === 'biz' ? '사업자등록번호' : '개인통관고유부호') + '가 없어 접수할 수 없습니다. <a href="member.html">회원정보</a>에서 먼저 넣어 주십시오.') + '</span>';
  }

  /* ---------- 양식 ---------- */
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function templateCsv() {
    var w = DEST_WORD[dest.type], c = S.categories;
    var out = [COLS.map(function (x) { return x[1]; }),
      [w, 'Taobao', '3301122334455667788', 'SF1234567890', 'Cotton T-shirt', c[0], 10, 35.5, 'white', 'M', 'https://item.taobao.com/item.htm?id=000'],
      [w, '1688', '', '', 'Storage basket', c[Math.min(3, c.length - 1)], 24, 12, '', '', '']];
    return '﻿' + out.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  function download() {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([templateCsv()], { type: 'text/csv;charset=utf-8' }));
    a.href = url; a.download = '포스트윙_대량등록_엑셀업로드_샘플.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    UI.toast('샘플을 내려받았습니다. 예시 두 줄은 지우고 적어 주십시오');
  }
  function downloadCtms() {
    var rows = [['분류', '통관품목', '영문명', 'HS', '통관']].concat((S.customsItems || []).filter(function (c) { return c.use !== false; }).map(function (c) { return [c.cat, c.name, c.nameEn, c.hs, c.listOk ? '목록통관' : '일반통관']; }));
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }));
    a.href = url; a.download = '포스트윙_통관품목_목록.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    UI.toast('통관품목 목록을 내려받았습니다. 품목 칸에는 분류나 통관품목 이름을 적어 주십시오');
  }
  /* 품목 칸: 분류 이름 또는 통관품목 이름 → {category, hs, customsId} */
  function ctmsOf(word) {
    var c = (S.customsItems || []).filter(function (x) { return x.use !== false && (x.name === word || x.nameEn.toLowerCase() === String(word).toLowerCase()); })[0];
    if (c) return { category: c.cat, hs: c.hs, customsId: c.id };
    return S.categories.indexOf(word) >= 0 ? { category: word, hs: '', customsId: '' } : null;
  }

  /* ---------- 읽기 ---------- */
  /* 쉼표(CSV) 또는 탭(엑셀에서 복사) 표를 줄·칸으로 나눔. 따옴표 안의 쉼표·줄바꿈을 지킴 */
  function parseTable(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/)[0] || '', sep = first.indexOf('\t') >= 0 ? '\t' : ',';
    var out = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
      else if (ch === '"' && cell === '') q = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); out.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); out.push(row); }
    return out.map(function (r) { return r.map(function (c) { return c.trim(); }); }).filter(function (r) { return r.some(function (c) { return c !== ''; }); });
  }
  function destOf(word) {
    var n = PW.norm(word); if (!n) return '';
    if (n.indexOf('로켓') >= 0 || n.indexOf('쿠팡') >= 0 || n === 'ROCKET') return 'ROCKET';
    if (n.indexOf('N배송') >= 0 || n.indexOf('네이버') >= 0 || n === 'NAVER') return 'NAVER';
    if (n.indexOf('3PL') >= 0 || n.indexOf('창고') >= 0) return '3PL';
    if (n.indexOf('직접') >= 0 || n.indexOf('택배') >= 0 || n === 'HOME') return 'HOME';
    return '?';
  }
  function num(v) { return v === '' ? NaN : Number(String(v).replace(/[,¥\s]/g, '')); }
  function build(text) {
    var t = parseTable(text);
    if (t.length && PW.norm(t[0][0]) === '받을곳') t.shift();           // 머리글 줄
    var seen = {};
    return t.map(function (r, i) {
      var it = {}, errs = [];
      COLS.forEach(function (c, k) { it[c[0]] = r[k] == null ? '' : r[k]; });
      if (r.slice(COLS.length).some(Boolean)) errs.push('칸이 양식보다 많습니다. 양식의 열 차례를 확인해 주십시오');
      var d = destOf(it.dest);
      if (d === '?') errs.push('받을곳 "' + it.dest + '"은 모르는 값입니다. ' + Object.keys(DEST_WORD).map(function (k) { return DEST_WORD[k]; }).join(', ') + ' 중에서 적어 주십시오');
      else if (d && d !== dest.type) errs.push('받을곳이 위에서 고른 ' + DEST[dest.type] + '와 다릅니다. 파일 하나에는 받을 곳 하나만 담습니다');
      if (!it.nameEn) errs.push('상품명이 비었습니다');
      else if (HANGUL.test(it.nameEn)) errs.push('상품명은 영문으로 적어 주십시오');
      if (!it.category) errs.push('품목이 비었습니다');
      else if (!ctmsOf(it.category)) errs.push('품목 "' + it.category + '"은 목록에 없습니다. 통관품목 목록다운으로 받은 목록의 분류나 통관품목 이름을 적어 주십시오');
      if (reqType === 'buy' && !/^https?:\/\//i.test(it.url)) errs.push('구매대행은 상품주소를 https:// 로 시작하게 적어 주십시오');
      var q = num(it.qty), p = num(it.price);
      if (!(q >= 1) || q % 1 !== 0) errs.push('수량은 1 이상의 숫자로 적어 주십시오');
      if (!(p >= 0.1)) errs.push('단가는 0.1위안 이상의 숫자로 적어 주십시오');
      var key = PW.norm(it.tracking);
      if (key) { if (seen[key]) errs.push(seen[key] + '째 줄과 송장번호가 같습니다'); else seen[key] = i + 1; }
      if (key && PW.findByTracking) { var dup = PW.findByTracking(it.tracking); if (dup) errs.push(dup.order.type === 'stock' ? '재고 트래킹번호입니다. 재고불러오기로 신청해 주십시오' : '이미 등록된 송장번호입니다 (' + dup.order.id + ')'); }
      if (i >= MAX_ITEMS) errs.push('한 신청서는 ' + MAX_ITEMS + '줄까지입니다. 파일을 나눠 올려 주십시오');
      it.rawQty = it.qty; it.rawPrice = it.price; it.qty = q; it.price = p; it.errs = errs;
      return it;
    });
  }

  /* ---------- 미리보기 ---------- */
  function headErrors() {
    var e = [], t = dest.type;
    if (t !== 'HOME' && !(dest.centerName || '').trim()) e.push([$('#d_centerName'), t === '3PL' ? '창고 이름을 적어 주십시오.' : '입고할 물류센터 이름을 적어 주십시오.']);
    if (t === '3PL' && !(dest.contact || '').trim()) e.push([$('#d_contact'), '창고 담당자 이름과 전화번호를 적어 주십시오.']);
    if (t === '3PL' && !(dest.addr || '').trim()) e.push([$('#d_addr'), '창고 주소를 적어 주십시오.']);
    return e;
  }
  function render() {
    $('#pvPanel').hidden = !parsed.length; if (!parsed.length) return;
    var bad = parsed.filter(function (x) { return x.errs.length; }).length, ok = parsed.length - bad, qty = 0, cny = 0;
    parsed.forEach(function (x) { if (!x.errs.length) { qty += x.qty; cny += x.qty * x.price; } });
    $('#pvSum').innerHTML = '<b>' + parsed.length + '줄</b>을 읽었습니다.' + (ok ? ' 수량 ' + qty.toLocaleString('ko-KR') + '개 · 상품 금액 ' + UI.yuan(cny) + ' <span style="color:var(--mute)" title="1위안 = ' + esc(S.fx.CNY) + '원">(약 ' + PW.won(cny * S.fx.CNY) + ')</span>' : '');
    $('#pvErr').innerHTML = bad ? '<p class="note note--err" style="margin-bottom:14px"><i class="ph ph-warning-circle" aria-hidden="true"></i><span><b>' + bad + '줄</b>에 고칠 곳이 있습니다. 붙여넣은 칸에서 바로 고치거나 파일을 고쳐 다시 올려 주십시오.</span></p>' : '';
    $('#pv').innerHTML = '<thead><tr><th>줄</th><th>쇼핑몰</th><th>주문번호</th><th>송장번호</th><th>상품명</th><th>품목</th><th class="num">수량</th><th class="num">단가</th><th>색상·사이즈</th><th>확인</th></tr></thead><tbody>' +
      parsed.map(function (x, i) {
        var opt = [x.color, x.size].filter(Boolean).join(' / ');
        return '<tr' + (x.errs.length ? ' class="is-bad"' : '') + '><td data-th="줄">' + (i + 1) + '</td><td data-th="쇼핑몰">' + esc(x.shop) + '</td><td data-th="주문번호">' + esc(x.shopOrderNo) + '</td>' +
          '<td data-th="송장번호">' + (x.tracking ? esc(x.tracking) : '<span style="color:var(--mute)">나중에 입력</span>') + '</td>' +
          '<td data-th="상품명">' + (/^https?:\/\//i.test(x.url) ? '<a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.nameEn) + '</a>' : esc(x.nameEn)) + '</td>' +
          '<td data-th="품목">' + esc(x.category) + '</td><td class="num" data-th="수량">' + esc(isNaN(x.qty) ? x.rawQty : x.qty.toLocaleString('ko-KR')) + '</td><td class="num" data-th="단가">' + (isNaN(x.price) ? esc(x.rawPrice) : UI.yuan(x.price)) + '</td><td data-th="색상·사이즈">' + esc(opt) + '</td>' +
          '<td data-th="확인">' + (x.errs.length ? '<span><span class="chip chip--err">고칠 곳 ' + x.errs.length + '</span>' + x.errs.map(function (e) { return '<span class="rowerr">' + esc(e) + '</span>'; }).join('') + '</span>' : '<span class="chip chip--done">정상</span>') + '</td></tr>';
      }).join('') + '</tbody>';
  }
  function reparse() { parsed = build($('#paste').value); render(); }

  /* ---------- 접수 ---------- */
  function submit() {
    if (busy) return;
    clearTimeout(timer); reparse();   // 붙여넣은 값을 지금 다시 읽어 검증
    if (!reqType) { UI.toast('대행신청 구분을 선택하십시오.'); $('#reqType').focus(); return; }
    if (!centerId) { UI.toast('센터를 선택하십시오.'); $('#center').focus(); return; }
    if (!methodId) { UI.toast('운송방식을 선택하십시오.'); $('#method').focus(); return; }
    if (!parsed.length) { UI.toast('엑셀파일을 선택하십시오.'); $('#btnFile').focus(); return; }
    if (!customsNo()) { UI.toast('회원 정보에 통관번호가 없어 등록할 수 없습니다.'); return; }
    $$('#destFields [aria-invalid="true"]').forEach(function (x) { UI.fieldError(x, ''); });
    var he = headErrors();
    if (he.length) { he.forEach(function (x) { UI.fieldError(x[0], x[1]); }); he[0][0].focus(); UI.toast('받을 곳 칸을 채워 주십시오'); return; }
    if (parsed.some(function (x) { return x.errs.length; })) { UI.toast('고칠 줄이 있습니다. 미리보기의 붉은 줄을 먼저 고쳐 주십시오.'); $('#pvPanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (!window.confirm('저장 후 임시저장으로 이동되오니 상품정보 확인 후 접수신청 하시기 바랍니다. 신청서로 저장하시겠습니까?')) return;
    busy = true;
    var d = { type: dest.type };
    if (dest.type !== 'HOME') { d.centerName = dest.centerName.trim(); d.domestic = dest.domestic || ''; }
    if (dest.type === 'ROCKET') d.bookingNo = (dest.bookingNo || '').trim();
    if (dest.type === 'ROCKET' || dest.type === 'NAVER') d.bookingDate = dest.bookingDate || '';
    if (dest.type === '3PL') { d.addr = dest.addr.trim(); d.contact = dest.contact.trim(); }
    var items = parsed.map(function (x) {
      var c = ctmsOf(x.category);
      return { shop: x.shop, shopOrderNo: x.shopOrderNo, tracking: x.tracking, trackingLater: !x.tracking, name: x.nameEn, nameEn: x.nameEn, category: c.category, hs: c.hs, customsId: c.customsId, qty: x.qty, price: x.price, color: x.color, size: x.size, url: x.url, img: '' };
    });
    var id = PW.createOrder({ type: reqType, memberId: me.id, centerId: centerId, methodId: methodId,
      receiver: { kind: me.kind === 'biz' ? 'biz' : 'person', nameKo: me.name, nameEn: me.nameEn, phone: me.phone, pccc: me.pccc, bizNo: me.bizNo, zip: me.zip, addr: me.addr, memo: '' },
      items: items, addons: [], centerMemo: '', autoPay: false }, false);   // 아름 실측: 대량 등록은 임시저장으로 만들고, 확인한 뒤 접수신청
    PW.updateOrder(id, { dest: d });
    $('#body').innerHTML = '<div class="panel"><div class="done"><i class="ph ph-check-circle" aria-hidden="true"></i><b>' + esc(id) + (reqType === 'buy' ? ' 구매견적을 신청했습니다' : ' 임시저장으로 저장했습니다') + '</b>' +
      '<p style="color:var(--mute)">상품 ' + items.length + '줄 · ' + esc(DEST[d.type]) + (d.centerName ? ' ' + esc(d.centerName) : '') + '</p>' +
      '<div class="actions" style="justify-content:center"><a class="btn btn--sm" href="order.html?id=' + encodeURIComponent(id) + '">' + (reqType === 'buy' ? '신청서 보기' : '확인하고 접수신청') + '</a><a class="btn btn--line btn--sm" href="bulk.html">한 건 더 올리기</a><a class="btn btn--line btn--sm" href="mypage.html">신청 현황</a></div></div></div>';
    window.scrollTo(0, 0);
  }

  /* ---------- 그리기·이벤트 ---------- */
  $('#cols').innerHTML = COLS.map(function (c) { return '<span' + (c[2] ? ' class="must"' : '') + '>' + c[1] + '</span>'; }).join('');
  drawPick(); drawDest();

  $('#btnTpl').addEventListener('click', download);
  $('#center').addEventListener('change', function (e) { centerId = e.target.value; drawPick(); });
  $('#method').addEventListener('change', function (e) { methodId = e.target.value; });
  $('#reqType').addEventListener('change', function (e) { reqType = e.target.value; if (parsed.length) reparse(); });
  $('#btnCtms').addEventListener('click', downloadCtms);
  $('#btnFile').addEventListener('click', function () { $('#file').click(); });
  $('#destSeg').addEventListener('change', function (e) { dest.type = e.target.value; drawDest(); if (parsed.length) reparse(); });
  $('#destFields').addEventListener('change', function (e) { var t = e.target; if (t.dataset.d === 'domestic') dest.domestic = t.value; });
  $('#destFields').addEventListener('input', function (e) { var t = e.target; if (t.dataset.d) { dest[t.dataset.d] = t.value; if (t.getAttribute('aria-invalid') === 'true') UI.fieldError(t, ''); } });
  $('#file').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    if (f.size > 10 * 1024 * 1024) { e.target.value = ''; UI.toast('파일 최대 크기는 10 MB입니다.'); return; }
    $('#fileName').textContent = f.name + ' · ';
    if (/\.xlsx?$/i.test(f.name)) { e.target.value = ''; UI.toast('엑셀 파일은 표를 복사해 아래 칸에 붙여넣거나 CSV로 저장해 올려 주십시오'); return; }
    var rd = new FileReader();
    rd.onload = function () {
      var text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(rd.result); } catch (x) { text = new TextDecoder('euc-kr').decode(rd.result); }   // 엑셀이 저장한 한글 CSV
      $('#paste').value = text.replace(/^﻿/, ''); reparse();
      if (parsed.length) $('#pvPanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); else UI.toast('파일에서 상품 줄을 찾지 못했습니다');
    };
    rd.readAsArrayBuffer(f);
  });
  $('#paste').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(reparse, 250); });
  $('#btnClear').addEventListener('click', function () { $('#paste').value = ''; $('#file').value = ''; $('#fileName').textContent = ''; parsed = []; render(); $('#paste').focus(); });
  $('#btnSubmit').addEventListener('click', submit);
})();
