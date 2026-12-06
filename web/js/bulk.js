/* 포스트윙 — 엑셀 대량 등록 (bulk.html)
   샘플(xlsx) 내려받기 → 센터·운송방식·받을 곳 고르기 → 파일(xlsx·csv) 올리기/붙여넣기 → 미리보기(칸마다 바로 고침, 줄마다 오류)
   → [통관부호 유효성 체크] → [저장완료](임시저장 주문 생성, 아름 실측) → 주문 상세에서 확인하고 접수신청.
   묶음 규칙(아름): 묶음번호가 같은 줄끼리 신청서 하나. 한 파일에서 주문이 여러 건 생긴다. 묶음번호가 빈 줄은 한 묶음.
   양식 26열은 아름 차례 그대로, 포스트윙에만 있는 「받을곳」은 맨 끝 열. 예전 11열 양식(첫 칸 「받을곳」)도 그대로 읽는다. */
(function () {
  'use strict';
  var me = PW.me(); if (!me) return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc, S = PW.db.settings;

  var MAX_ITEMS = 30;
  /* [칸 이름, 양식 머리글, 필수, 미리보기 칸 너비(글자 수)] */
  var COLS = [['group', '묶음번호', 0, 6], ['autoPay', '예치금 자동결제 여부(1.사용 2.미사용)', 0, 5], ['nameKo', '수취인(한글)', 1, 9], ['nameEn', '수취인(영문)', 0, 12], ['phone', '휴대폰', 1, 12], ['zip', '우편번호', 1, 6],
    ['addr', '주소(한글)', 1, 24], ['det', '상세주소(한글)', 0, 14], ['addrEn', '주소(영문)', 0, 22], ['detEn', '상세주소(영문)', 0, 12], ['ctmsKind', '통관구분(1.개인 2.사업자)', 1, 5], ['ctmsNo', '통관번호', 1, 14],
    ['centerMemo', '센터 요청사항', 0, 14], ['memo', '국내택배 요청사항', 0, 14], ['ctmsItem', '통관품목 번호', 1, 7], ['shop', '쇼핑몰 URL', 0, 12], ['shopOrderNo', '오더번호', 0, 14], ['name', '상품명', 1, 20],
    ['brand', '브랜드', 0, 9], ['color', '색상', 1, 7], ['size', '사이즈', 1, 6], ['qty', '수량', 1, 5], ['price', '단가', 1, 6], ['img', '이미지 URL', 1, 14], ['url', '상품URL', 0, 18], ['tracking', '트래킹번호', 0, 15], ['dest', '받을곳', 0, 8]];
  var IX = {}; COLS.forEach(function (c, i) { IX[c[0]] = i; });
  var RCV = ['nameKo', 'nameEn', 'phone', 'zip', 'addr', 'det', 'addrEn', 'detEn', 'ctmsKind', 'ctmsNo'];
  var OLD = ['dest', 'shop', 'shopOrderNo', 'tracking', 'name', 'ctmsItem', 'qty', 'price', 'color', 'size', 'url'];   // 예전 11열 양식
  var DEST = { HOME: '직접 입력', ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고' };
  /* 양식의 받을곳 칸에 적는 짧은 이름 */
  var DEST_WORD = { ROCKET: '로켓그로스', NAVER: 'N배송', '3PL': '3PL', HOME: '직접수령' };
  function cpCenters() { return (S.coupangCenters || []).filter(function (c) { return c && (typeof c === 'string' || c.use !== false); }).map(function (c) { return typeof c === 'string' ? c : c.name; }); }
  var HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/;

  var reqType = '', centerId = '', methodId = '';
  var dest = { type: me.kind === 'biz' ? 'ROCKET' : 'HOME' };
  var rows = [], parsed = [], busy = false, timer;
  function splitAddr(a) { a = String(a || ''); var k = a.lastIndexOf(', '); return k > 0 ? [a.slice(0, k), a.slice(k + 2)] : [a, '']; }

  /* ---------- 고르기 ---------- */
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
    $('#recvNote').innerHTML = '<span>' + (t === 'HOME'
      ? '수취인·주소·통관번호 칸을 비운 줄은 회원 정보(' + esc(me.name) + ')로 채웁니다. 미리보기에서 줄마다 고칠 수 있습니다.'
      : '직출고는 통관 명의만 씁니다. 수취인·통관번호 칸을 비운 줄은 회원 정보(' + esc(me.name) + ')로 채웁니다.') + '</span>';
  }

  /* ---------- 양식 ---------- */
  function ctmsList() { return (S.customsItems || []).filter(function (c) { return c.use !== false; }); }
  function fallbackCtms() { return ctmsList().filter(function (c) { return c.name === '통관품목선택필요' || /선택\s*필요/.test(c.name); })[0] || null; }
  /* 신청서 접수신청이 이미지URL 을 꼭 받으므로(orderform.js) 샘플에도 예시 주소를 채워 둔다 */
  var SAMPLE_IMG = /^https?:$/.test(location.protocol) ? new URL('img/buy-card.jpg', location.href).href : 'https://postwing.co.kr/img/buy-card.jpg';
  function sample() {
    var c = ctmsList(), a = c[0] || {}, b = c[Math.min(7, c.length - 1)] || {}, sp = splitAddr(me.addr), k = me.kind === 'biz' ? 2 : 1, no = me.kind === 'biz' ? me.bizNo : me.pccc;
    var rcv = [me.name, me.nameEn || AddrKit.roman(me.name), String(me.phone || '').replace(/\D/g, ''), me.zip, sp[0], sp[1], AddrKit.enAddr(sp[0]), AddrKit.enAddr(sp[1]), k, no];
    return [COLS.map(function (x) { return x[1]; }),
      ['1', 2].concat(rcv, ['', '부재 시 경비실에 맡겨주세요', a.no || '', 'taobao.com', '3301122334455667788', 'Cotton T-shirt', '', 'white', 'M', 10, 35.5, SAMPLE_IMG, 'https://item.taobao.com/item.htm?id=000', 'SF1234567890', DEST_WORD[dest.type]]),
      ['1', 2].concat(rcv, ['', '부재 시 경비실에 맡겨주세요', b.no || '', '1688.com', '', 'Storage basket', '', 'beige', 'FREE', 24, 12, SAMPLE_IMG, '', '', DEST_WORD[dest.type]])];
  }
  function download() {
    XL.download('포스트윙_대량등록_엑셀업로드_샘플.xlsx', sample(), '대량등록');
    UI.toast('샘플을 내려받았습니다. 예시 두 줄은 지우고 적어 주십시오');
  }
  function downloadCtms() {
    XL.download('포스트윙_통관품목_목록.xlsx', [['통관품목 번호', '분류', '통관품목', '영문명', 'HS', '통관']].concat(ctmsList().map(function (c) { return [c.no, c.cat, c.name, c.nameEn, c.hs, c.listOk ? '목록통관' : '일반통관']; })), '통관품목');
    UI.toast('통관품목 목록을 내려받았습니다. 통관품목 번호 칸에는 목록의 번호를 적어 주십시오');
  }
  /* 통관품목 번호(또는 예전 양식의 이름·분류) → {category, hs, customsId, customsName, nameEn, miss} */
  function ctmsOf(word) {
    var w = String(word == null ? '' : word).trim(), lw = w.toLowerCase();
    var c = w ? ctmsList().filter(function (x) { return String(x.no) === w || x.name === w || String(x.nameEn || '').toLowerCase() === lw; })[0] : null;
    if (c) return { category: c.cat, hs: c.hs, customsId: c.id, customsName: c.name, nameEn: c.nameEn, listOk: !!c.listOk };
    if (w && S.categories.indexOf(w) >= 0) return { category: w, hs: '', customsId: '', customsName: '', nameEn: '', listOk: true };
    var f = fallbackCtms();
    return { category: f ? f.cat : '기타', hs: f ? f.hs : '', customsId: f ? f.id : '', customsName: f ? f.name : '품목선택필요', nameEn: '', listOk: false, miss: true };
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
  /* 읽은 표 → 27칸 줄. 머리글 줄을 떼고, 예전 11열 양식은 새 칸 자리로 옮기고, 비운 수취인 칸은 같은 묶음의 앞줄 → 회원 정보로 채움 */
  function load(table) {
    var t = table.map(function (r) { return r.map(function (c) { return String(c == null ? '' : c).trim(); }); }).filter(function (r) { return r.some(Boolean); });
    var head = t.length ? PW.norm(t[0][0]) : '', old = false;
    if (head === '받을곳') { old = true; t.shift(); }
    else if (head.indexOf('묶음번호') === 0) t.shift();
    else if (t.length && t[0].length <= OLD.length && t[0].length >= 8) old = true;   // 머리글 없이 붙여넣은 예전 양식
    var sp = splitAddr(me.addr), mine = { nameKo: me.name, nameEn: me.nameEn || '', phone: String(me.phone || '').replace(/\D/g, ''), zip: me.zip || '', addr: sp[0], det: sp[1], addrEn: '', detEn: '', ctmsKind: me.kind === 'biz' ? '2' : '1', ctmsNo: (me.kind === 'biz' ? me.bizNo : me.pccc) || '' };
    var firstOf = Object.create(null);   // 묶음번호가 __proto__·constructor 여도 상속 속성과 안 부딪히게
    rows = t.map(function (r) {
      var row = COLS.map(function () { return ''; }), extra = false;
      if (old) OLD.forEach(function (k, i) { row[IX[k]] = r[i] == null ? '' : r[i]; });
      else COLS.forEach(function (c, i) { row[i] = r[i] == null ? '' : r[i]; });
      var over = r.slice(old ? OLD.length : COLS.length); if (over.some(Boolean)) extra = true;
      var g = row[IX.group], blank = RCV.every(function (k) { return !row[IX[k]]; });
      if (blank) { var src = firstOf[g]; RCV.forEach(function (k) { row[IX[k]] = src ? src[IX[k]] : mine[k]; }); }
      else if (!firstOf[g]) firstOf[g] = row;
      row._extra = extra; row._over = extra ? over : []; row._old = old; return row;
    });
    validate();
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
  function kindOf(v) { v = PW.norm(v); return v === '1' || v === '개인' ? 'person' : v === '2' || v === '사업자' ? 'biz' : ''; }
  function validate() {
    var seen = Object.create(null), cnt = Object.create(null), home = dest.type === 'HOME';
    parsed = rows.map(function (r, i) {
      var it = {}, errs = [], warns = [], bad = {};
      function E(k, msg) { errs.push(msg); bad[k] = 1; }
      COLS.forEach(function (c, k) { it[c[0]] = r[k] == null ? '' : String(r[k]).trim(); });
      it.over = r._extra ? (r._over || []).filter(Boolean) : null;
      if (r._extra) errs.push('칸이 양식보다 많습니다. 양식의 열 차례를 확인해 주십시오' + (it.over.length ? ' (넘친 값: ' + it.over.join(' / ').slice(0, 80) + ')' : ''));
      var d = destOf(it.dest);
      if (d === '?') E('dest', '받을곳 "' + it.dest + '"은 모르는 값입니다. ' + Object.keys(DEST_WORD).map(function (k) { return DEST_WORD[k]; }).join(', ') + ' 중에서 적어 주십시오');
      else if (d && d !== dest.type) E('dest', '받을곳이 위에서 고른 ' + DEST[dest.type] + '와 다릅니다. 파일 하나에는 받을 곳 하나만 담습니다');
      if (it.autoPay && it.autoPay !== '1' && it.autoPay !== '2') E('autoPay', '예치금 자동결제 여부는 1(사용) 또는 2(미사용)로 적어 주십시오');
      it.kind = kindOf(it.ctmsKind);
      if (!it.kind) E('ctmsKind', '통관구분은 1(개인) 또는 2(사업자)로 적어 주십시오');
      if (!it.ctmsNo) E('ctmsNo', '통관번호가 비었습니다');
      else if (it.kind === 'person' && !/^P\d{12}$/i.test(it.ctmsNo)) E('ctmsNo', '개인통관고유부호는 P와 숫자 12자리입니다');
      if (!it.nameKo) E('nameKo', '수취인(한글)이 비었습니다');
      if (home) {
        if (String(it.phone).replace(/\D/g, '').length < 9) E('phone', '휴대폰번호를 확인해 주십시오');
        if (!/^\d{5}$/.test(it.zip)) E('zip', '우편번호는 5자리 입니다.');
        if (!it.addr) E('addr', '주소(한글)가 비었습니다. 주소는 꼭 도로명을 입력해주십시오.');
      }
      if (!it.name) E('name', '상품명이 비었습니다');
      else if (HANGUL.test(it.name)) E('name', '상품명은 영문으로 적어 주십시오');
      it.ctms = ctmsOf(it.ctmsItem);
      if (it.ctms.miss) warns.push(it.ctmsItem ? '통관품목 번호 "' + it.ctmsItem + '"이 목록에 없어 「기타(품목 선택 필요)」로 저장합니다' : '통관품목 번호가 비어 「기타(품목 선택 필요)」로 저장합니다');
      if (reqType === 'buy' && !/^https?:\/\//i.test(it.url)) E('url', '구매대행은 상품URL을 https:// 로 시작하게 적어 주십시오');
      var q = num(it.qty), p = num(it.price);
      if (!(q >= 1) || q % 1 !== 0) E('qty', '수량은 1 이상의 숫자로 적어 주십시오');
      if (!(p >= 0.1)) E('price', '단가는 0.1위안 이상의 숫자로 적어 주십시오');
      /* 색상·사이즈·이미지 URL: 신청서 접수신청(orderform.js)과 같은 기준(필수). 예전 11열 양식(이미지 칸 없음)은 알림만 하고 임시저장 */
      var lack = [];
      if (!it.color) { if (r._old) lack.push('색상'); else E('color', '색상이 비었습니다'); }
      if (!it.size) { if (r._old) lack.push('사이즈'); else E('size', '사이즈가 비었습니다'); }
      if (it.img && !/^https?:\/\//i.test(it.img)) E('img', '이미지 URL은 http:// 또는 https:// 로 시작하게 적어 주십시오');
      else if (!it.img) { if (r._old) lack.push('이미지 URL'); else E('img', '이미지 URL이 비었습니다'); }
      if (lack.length) warns.push(lack.join('·') + ' 칸이 비었습니다. 저장한 뒤 신청서에서 채워야 접수신청 됩니다');
      var key = PW.norm(it.tracking);
      if (key) { if (seen[key]) E('tracking', seen[key] + '째 줄과 트래킹번호가 같습니다'); else seen[key] = i + 1; }
      if (key && PW.findByTracking) { var dup = PW.findByTracking(it.tracking); if (dup) E('tracking', dup.order.type === 'stock' ? '재고 트래킹번호입니다. 재고불러오기로 신청해 주십시오' : '이미 등록된 트래킹번호입니다 (' + dup.order.id + ')'); }
      cnt[it.group] = (cnt[it.group] || 0) + 1;
      if (cnt[it.group] > MAX_ITEMS) E('group', '한 신청서(묶음번호 하나)는 ' + MAX_ITEMS + '줄까지입니다. 묶음번호를 나눠 주십시오');
      it.qtyN = q; it.priceN = p; it.errs = errs; it.warns = warns; it.bad = bad;
      return it;
    });
  }
  function groups() {
    var g = [], at = Object.create(null);
    parsed.forEach(function (x) { if (at[x.group] == null) { at[x.group] = g.length; g.push({ no: x.group, list: [] }); } g[at[x.group]].list.push(x); });
    return g;
  }

  /* ---------- 미리보기 (칸마다 입력 상자) ---------- */
  function headErrors() {
    var e = [], t = dest.type;
    if (t !== 'HOME' && !(dest.centerName || '').trim()) e.push([$('#d_centerName'), t === '3PL' ? '창고 이름을 적어 주십시오.' : '입고할 물류센터 이름을 적어 주십시오.']);
    if (t === '3PL' && !(dest.contact || '').trim()) e.push([$('#d_contact'), '창고 담당자 이름과 전화번호를 적어 주십시오.']);
    if (t === '3PL' && !(dest.addr || '').trim()) e.push([$('#d_addr'), '창고 주소를 적어 주십시오.']);
    return e;
  }
  function statusHtml(x, i) {
    return (x.errs.length ? '<span class="chip chip--err">고칠 곳 ' + x.errs.length + '</span>' + x.errs.map(function (e) { return '<span class="rowerr">' + esc(e) + '</span>'; }).join('') + (x.over ? '<button type="button" class="btn btn--line btn--xs" data-dropx="' + i + '">넘친 칸 버리기</button>' : '') : '<span class="chip chip--done">정상</span>') +
      x.warns.map(function (e) { return '<span class="rowwarn">' + esc(e) + '</span>'; }).join('');
  }
  function drawSum() {
    var bad = parsed.filter(function (x) { return x.errs.length; }).length, qty = 0, cny = 0, gs = groups().length;
    parsed.forEach(function (x) { if (!x.errs.length) { qty += x.qtyN; cny += x.qtyN * x.priceN; } });
    $('#pvSum').innerHTML = '<b>' + parsed.length + '줄</b>을 읽었습니다. 신청서 <b>' + gs + '건</b>으로 저장됩니다.' + (parsed.length > bad ? ' 수량 ' + qty.toLocaleString('ko-KR') + '개 · 상품 금액 ' + UI.yuan(cny) + ' <span style="color:var(--mute)" title="1위안 = ' + esc(S.fx.CNY) + '원">(약 ' + PW.won(cny * S.fx.CNY) + ')</span>' : '');
    $('#pvErr').innerHTML = bad ? '<p class="note note--err" style="margin-bottom:14px"><i class="ph ph-warning-circle" aria-hidden="true"></i><span><b>' + bad + '줄</b>에 고칠 곳이 있습니다. 아래 표의 붉은 칸을 그 자리에서 고쳐 주십시오.</span></p>' : '';
  }
  function drawStatus() {
    parsed.forEach(function (x, i) {
      var tr = $('#pv tr[data-r="' + i + '"]'); if (!tr) return;
      tr.className = x.errs.length ? 'is-bad' : '';
      $('[data-st]', tr).innerHTML = statusHtml(x, i);
      $$('input[data-c]', tr).forEach(function (inp) { var bad = !!x.bad[COLS[+inp.dataset.c][0]]; if (bad) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); });
    });
    drawSum();
  }
  function render() {
    $('#pvPanel').hidden = !rows.length; if (!rows.length) return;
    $('#pv').innerHTML = '<thead><tr><th>줄</th><th class="pv-st">확인</th>' + COLS.map(function (c) { return '<th' + (c[2] ? ' class="must"' : '') + '>' + esc(c[1].replace(/\(.*$/, '')) + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      rows.map(function (r, i) {
        return '<tr data-r="' + i + '"><td>' + (i + 1) + '</td><td class="pv-st" data-st></td>' + COLS.map(function (c, k) {
          return '<td><input type="text" data-c="' + k + '" value="' + esc(r[k]) + '" aria-label="' + (i + 1) + '째 줄 ' + esc(c[1]) + '" style="width:' + c[3] + 'em"></td>';
        }).join('') + '<td><button type="button" class="btn btn--line btn--xs" data-rm="' + i + '" aria-label="' + (i + 1) + '째 줄 삭제">삭제</button></td></tr>';
      }).join('') + '</tbody>';
    drawStatus();
  }
  function fromText() { load(parseTable($('#paste').value)); render(); }

  /* ---------- 통관부호 유효성 체크 ---------- */
  function checkCtms() {
    validate(); drawStatus();
    var list = [], seen = {};
    parsed.forEach(function (x, i) { if (x.kind !== 'person') return; var k = x.nameKo + '|' + x.ctmsNo.toUpperCase(); if (!seen[k]) { seen[k] = 1; list.push([i, x]); } });
    if (!parsed.length) { UI.toast('엑셀파일을 선택하십시오.'); return; }
    if (!list.length) { UI.toast('개인 통관부호가 없습니다. 사업자 통관은 사업자등록번호로 진행됩니다.'); return; }
    var btn = $('#btnCtmsChk'); btn.disabled = true;
    Promise.all(list.map(function (p) {
      var x = p[1];
      return (window.PWCustoms && PWCustoms.checkPccc ? PWCustoms.checkPccc(x.nameKo, x.ctmsNo.toUpperCase(), String(x.phone).replace(/\D/g, '')) : Promise.resolve({ ok: /^P\d{12}$/i.test(x.ctmsNo), why: '' }))
        .then(function (r) { return [p[0], r]; }, function () { return [p[0], { ok: false, why: '통관부호를 확인하지 못했습니다' }]; });
    })).then(function (res) {
      btn.disabled = false;
      var bad = res.filter(function (r) { return !r[1].ok; });
      $('#ctmsChkRes').innerHTML = bad.length
        ? '<span style="color:#B3261E;font-weight:700">' + bad.map(function (r) { return (r[0] + 1) + '째 줄 : ' + esc(r[1].why || '적합하지 않은 통관부호입니다'); }).join(' / ') + '</span>'
        : '<span style="color:#1B6B3A;font-weight:700">모두 적합한 통관부호입니다.</span>';
      UI.toast(bad.length ? '적합하지 않은 통관부호가 ' + bad.length + '건 있습니다.' : '모두 적합한 통관부호입니다.');
      rows.forEach(function (r) { r._chk = !bad.length; });
    });
  }

  /* ---------- 접수 ---------- */
  function submit() {
    if (busy) return;
    clearTimeout(timer); validate(); drawStatus();
    if (!reqType) { UI.toast('대행신청 구분을 선택하십시오.'); $('#reqType').focus(); return; }
    if (!centerId) { UI.toast('센터를 선택하십시오.'); $('#center').focus(); return; }
    if (!methodId) { UI.toast('운송방식을 선택하십시오.'); $('#method').focus(); return; }
    if (!parsed.length) { UI.toast('엑셀파일을 선택하십시오.'); $('#btnFile').focus(); return; }
    $$('#destFields [aria-invalid="true"]').forEach(function (x) { UI.fieldError(x, ''); });
    var he = headErrors();
    if (he.length) { he.forEach(function (x) { UI.fieldError(x[0], x[1]); }); he[0][0].focus(); UI.toast('받을 곳 칸을 채워 주십시오'); return; }
    if (parsed.some(function (x) { return x.errs.length; })) { UI.toast('고칠 줄이 있습니다. 미리보기의 붉은 줄을 먼저 고쳐 주십시오.'); $('#pvPanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    var miss = parsed.filter(function (x) { return x.ctms.miss; }).length, gs = groups();
    if (!window.confirm((miss ? '통관품목 번호가 맞지 않는 ' + miss + '줄은 「기타(품목 선택 필요)> [일반통관] 품목선택필요」로 저장됩니다. ' : '') +
      '저장 후 임시저장으로 이동되오니 상품정보 확인 후 접수신청 하시기 바랍니다. 신청서 ' + gs.length + '건으로 저장하시겠습니까?')) return;
    busy = true;
    var d = { type: dest.type };
    if (dest.type !== 'HOME') { d.centerName = dest.centerName.trim(); d.domestic = dest.domestic || ''; }
    if (dest.type === 'ROCKET') d.bookingNo = (dest.bookingNo || '').trim();
    if (dest.type === 'ROCKET' || dest.type === 'NAVER') d.bookingDate = dest.bookingDate || '';
    if (dest.type === '3PL') { d.addr = dest.addr.trim(); d.contact = dest.contact.trim(); }
    var ids = [], n = 0;
    gs.forEach(function (g) {
      var f = g.list[0], biz = f.kind === 'biz';
      var items = g.list.map(function (x) {
        var c = x.ctms, nm = c.nameEn && !c.miss && x.name.toLowerCase().indexOf('(' + c.nameEn.toLowerCase() + ')') < 0 ? x.name + ' (' + c.nameEn + ')' : x.name;   // 아름: 「입력한 상품명 (통관품목 영문명)」
        return { shop: x.shop, shopOrderNo: x.shopOrderNo, tracking: x.tracking, trackingLater: !x.tracking, name: nm, nameEn: nm, brand: x.brand, category: c.category, hs: c.hs, customsId: c.customsId, customsName: c.customsName, listOk: c.listOk,
          qty: x.qtyN, price: x.priceN, color: x.color, size: x.size, url: x.url, img: /^https?:\/\//i.test(x.img) ? x.img : '' };
      });
      var id = PW.createOrder({ type: reqType, memberId: me.id, centerId: centerId, methodId: methodId,
        receiver: { kind: biz ? 'biz' : 'person', nameKo: f.nameKo, nameEn: (f.nameEn || AddrKit.roman(f.nameKo)).toUpperCase(), phone: String(f.phone).replace(/\D/g, ''), pccc: biz ? '' : f.ctmsNo.toUpperCase(), bizNo: biz ? f.ctmsNo : '',
          zip: f.zip, addr: [f.addr, f.det].filter(Boolean).join(', '), addrEn: [f.detEn || AddrKit.enAddr(f.det), f.addrEn || AddrKit.enAddr(f.addr)].filter(Boolean).join(', '), memo: f.memo },
        items: items, addons: [], centerMemo: f.centerMemo, autoPay: f.autoPay === '1', dest: d }, false);   // 아름 실측: 대량 등록은 임시저장으로 만들고, 확인한 뒤 접수신청
      ids.push(id); n += items.length;
    });
    /* 서버 모드: 화면에서 먼저 매긴 임시 번호가 서버 번호와 다를 수 있어, 서버 답을 받은 뒤 서버 번호로 링크를 그림 */
    $('#body').innerHTML = '<div class="panel"><div class="done"><b>신청서 ' + ids.length + '건을 저장하고 있습니다…</b></div></div>';
    (PW.afterSync || function (f) { f(function (x) { return x; }); })(function (rid) { ids = ids.map(rid).filter(function (id) { return PW.order(id); }); drawDone(); });
    function drawDone() {
    $('#body').innerHTML = '<div class="panel"><div class="done"><i class="ph ph-check-circle" aria-hidden="true"></i><b>신청서 ' + ids.length + '건을 ' + (reqType === 'buy' ? '구매견적으로 신청했습니다' : '임시저장으로 저장했습니다') + '</b>' +
      '<p style="color:var(--mute)">상품 ' + n + '줄 · ' + esc(DEST[d.type]) + (d.centerName ? ' ' + esc(d.centerName) : '') + '</p>' +
      '<p id="doneIds">' + ids.map(function (id) { return '<a href="order.html?id=' + encodeURIComponent(id) + '" style="font-weight:700;margin:0 6px">' + esc(id) + '</a>'; }).join('') + '</p>' +
      '<div class="actions" style="justify-content:center"><a class="btn btn--sm" href="' + (ids.length === 1 ? 'order.html?id=' + encodeURIComponent(ids[0]) : 'mypage.html?state=TEMP') + '">' + (reqType === 'buy' ? '신청서 보기' : '확인하고 접수신청') + '</a><a class="btn btn--line btn--sm" href="bulk.html">한 건 더 올리기</a><a class="btn btn--line btn--sm" href="mypage.html">신청 현황</a></div></div></div>';
    window.scrollTo(0, 0);
    }
  }

  /* ---------- 그리기·이벤트 ---------- */
  $('#cols').innerHTML = COLS.map(function (c) { return '<span' + (c[2] ? ' class="must"' : '') + '>' + esc(c[1]) + '</span>'; }).join('');
  drawPick(); drawDest();

  $('#btnTpl').addEventListener('click', download);
  $('#center').addEventListener('change', function (e) { centerId = e.target.value; drawPick(); });
  $('#method').addEventListener('change', function (e) { methodId = e.target.value; });
  $('#reqType').addEventListener('change', function (e) { reqType = e.target.value; if (rows.length) { validate(); drawStatus(); } });
  $('#btnCtms').addEventListener('click', downloadCtms);
  $('#btnFile').addEventListener('click', function () { $('#file').click(); });
  $('#destSeg').addEventListener('change', function (e) { dest.type = e.target.value; drawDest(); if (rows.length) { validate(); drawStatus(); } });
  $('#destFields').addEventListener('change', function (e) { var t = e.target; if (t.dataset.d === 'domestic') dest.domestic = t.value; });
  $('#destFields').addEventListener('input', function (e) { var t = e.target; if (t.dataset.d) { dest[t.dataset.d] = t.value; if (t.getAttribute('aria-invalid') === 'true') UI.fieldError(t, ''); } });
  $('#file').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    if (f.size > 10 * 1024 * 1024) { e.target.value = ''; UI.toast('파일 최대 크기는 10 MB입니다.'); return; }
    $('#fileName').textContent = f.name + ' · ';
    if (/\.xls$/i.test(f.name)) { e.target.value = ''; UI.toast('예전 엑셀(.xls) 파일은 .xlsx 로 다시 저장해 올려 주십시오.'); return; }
    var rd = new FileReader();
    function shown() { if (rows.length) $('#pvPanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); else UI.toast('파일에서 상품 줄을 찾지 못했습니다'); }
    rd.onload = function () {
      if (/\.xlsx$/i.test(f.name)) {
        XL.read(rd.result).then(function (t) { $('#paste').value = ''; load(t); render(); shown(); }, function (err) { e.target.value = ''; UI.toast('엑셀 파일을 읽지 못했습니다. ' + (err && err.message || '')); });
        return;
      }
      var text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(rd.result); } catch (x) { text = new TextDecoder('euc-kr').decode(rd.result); }   // 엑셀이 저장한 한글 CSV
      $('#paste').value = text.replace(/^﻿/, ''); fromText(); shown();
    };
    rd.readAsArrayBuffer(f);
  });
  $('#paste').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(fromText, 250); });
  $('#pv').addEventListener('input', function (e) {
    var inp = e.target; if (inp.dataset.c == null) return;
    var tr = inp.closest('tr'); rows[+tr.dataset.r][+inp.dataset.c] = inp.value;   // 넘친 칸 오류는 [넘친 칸 버리기]를 눌러야 풀림(칸 하나 고쳤다고 사라지지 않음)
    clearTimeout(timer); timer = setTimeout(function () { validate(); drawStatus(); }, 200);
  });
  $('#pv').addEventListener('click', function (e) {
    var dx = e.target.closest('[data-dropx]');
    if (dx) { var rx = rows[+dx.dataset.dropx]; if (rx && window.confirm('양식보다 넘친 칸의 값을 버리시겠습니까?')) { rx._extra = false; rx._over = []; validate(); drawStatus(); } return; }
    var b = e.target.closest('[data-rm]'); if (!b) return;
    rows.splice(+b.dataset.rm, 1); validate(); render();
  });
  $('#btnClear').addEventListener('click', function () { $('#paste').value = ''; $('#file').value = ''; $('#fileName').textContent = ''; $('#ctmsChkRes').textContent = ''; rows = []; parsed = []; render(); $('#paste').focus(); });
  $('#btnCtmsChk').addEventListener('click', checkCtms);
  $('#btnSubmit').addEventListener('click', submit);
})();
