/* 포스트윙 — 주소 도구 (신청서·주문 상세·주소록·엑셀 대량 등록이 함께 씀)
   AddrKit.roman('홍길동') → 'HONGGILDONG' / AddrKit.enAddr('서울 강남구 테헤란로 152') → '152, Teheran-ro, Gangnam-gu, Seoul'
   AddrKit.search(검색어) → [{zip, addr, addrEn}] (예시 도로명 목록 — 실제 검색 스크립트를 못 받을 때만 씀)
   AddrKit.openZip(function ({zip, addr, addrEn}) {…}) 우편번호 검색 팝업(카카오 우편번호 서비스, 못 받으면 예시 목록)
   AddrKit.openBook({onPick: function (a) {…}, self: true}) 배송지목록 팝업([선택][수정][삭제] + [배송지 신규 등록])
   AddrKit.edit(주소록 줄 | null, function (저장된 줄) {…}) 배송지 등록·수정 팝업
   주소록 한 줄(me.addrBook): {id, type, label, name, nameEn, ctmsKind, ctmsNo, phone, zip, addr, det, addrEn, detEn, memo, base} */
(function () {
  'use strict';
  if (window.AddrKit || typeof PW === 'undefined' || typeof UI === 'undefined') return;
  var $ = UI.$, $$ = UI.$$, esc = UI.esc;

  /* ---------- 한글 → 로마자 ---------- */
  var CHO = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
  var JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  var JONG = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];
  function rom(s) {
    return String(s || '').replace(/[가-힣]/g, function (ch) {
      var c = ch.charCodeAt(0) - 0xAC00;
      return CHO[Math.floor(c / 588)] + JUNG[Math.floor(c % 588 / 28)] + JONG[c % 28];
    });
  }
  function roman(name) { return rom(String(name || '').replace(/\s+/g, '')).toUpperCase(); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  var UNIT = { '시': 'si', '도': 'do', '구': 'gu', '군': 'gun', '읍': 'eup', '면': 'myeon', '동': 'dong', '로': 'ro', '길': 'gil' };
  var SIDO = { '서울': 'Seoul', '부산': 'Busan', '대구': 'Daegu', '인천': 'Incheon', '광주': 'Gwangju', '대전': 'Daejeon', '울산': 'Ulsan', '경기': 'Gyeonggi-do', '강원': 'Gangwon-do', '충북': 'Chungcheongbuk-do', '충남': 'Chungcheongnam-do', '전북': 'Jeollabuk-do', '전남': 'Jeollanam-do', '경북': 'Gyeongsangbuk-do', '경남': 'Gyeongsangnam-do', '제주': 'Jeju-do', '세종특별자치시': 'Sejong-si' };
  function enWord(w) {
    if (SIDO[w]) return SIDO[w];
    if (!/[가-힣]/.test(w)) return w;
    var fm = /^(B?\d+)층$/.exec(w); if (fm) return fm[1] + 'F';
    var hm = /^(\d+)호$/.exec(w); if (hm) return '#' + hm[1];
    var last = w.charAt(w.length - 1);
    if (w.length > 1 && UNIT[last]) return cap(rom(w.slice(0, -1))) + '-' + UNIT[last];
    return cap(rom(w));
  }
  /* 한글 주소(도로명 또는 상세주소) → 영문. 작은 단위부터 쉼표로 잇는다 */
  function enAddr(ko) {
    var t = String(ko || '').trim().split(/\s+/).filter(Boolean); if (!t.length) return '';
    return t.map(enWord).reverse().join(', ');
  }

  /* ---------- 모의 도로명 주소 ---------- */
  var SEED = [['서울 강남구', '06', ['테헤란로', '강남대로', '논현로', '봉은사로', '도산대로', '선릉로']], ['서울 마포구', '04', ['월드컵북로', '마포대로', '양화로', '독막로']], ['서울 송파구', '05', ['올림픽로', '송파대로', '백제고분로']],
    ['서울 종로구', '03', ['종로', '세종대로', '율곡로']], ['서울 영등포구', '07', ['여의대로', '국제금융로', '경인로']], ['경기 성남시 분당구', '13', ['판교역로', '정자일로', '황새울로', '불정로']],
    ['경기 수원시 영통구', '16', ['광교중앙로', '영통로', '삼성로']], ['경기 파주시', '10', ['회동길', '문발로', '금릉역로']], ['경기 고양시 일산동구', '10', ['중앙로', '호수로', '장백로']], ['경기 화성시', '18', ['동탄대로', '봉담읍 와우로']],
    ['인천 서구', '22', ['가좌로', '청라대로', '서곶로']], ['인천 연수구', '21', ['센트럴로', '컨벤시아대로', '송도과학로']], ['부산 해운대구', '48', ['센텀중앙로', '해운대로', '마린시티로']], ['부산 부산진구', '47', ['중앙대로', '가야대로']],
    ['대구 수성구', '42', ['달구벌대로', '동대구로']], ['대전 유성구', '34', ['대학로', '테크노중앙로', '엑스포로']], ['광주 서구', '61', ['상무대로', '무진대로']], ['울산 남구', '44', ['삼산로', '번영로']],
    ['세종특별자치시', '30', ['한누리대로', '갈매로', '도움로']], ['강원 춘천시', '24', ['중앙로', '공지로']], ['충북 청주시 흥덕구', '28', ['가로수로', '직지대로']], ['충남 천안시 서북구', '31', ['불당로', '쌍용대로']],
    ['전북 전주시 완산구', '54', ['팔달로', '백제대로']], ['전남 순천시', '57', ['중앙로', '연향로']], ['경북 포항시 남구', '37', ['포스코대로', '희망대로']], ['경남 창원시 성산구', '51', ['중앙대로', '원이대로']], ['제주 제주시', '63', ['첨단로', '연북로', '노형로']]];
  var NOS = [5, 12, 24, 36, 48, 55, 77, 84, 95, 99, 110, 123, 152, 201, 235, 242, 310];
  /* 처음부터 쓰던 예시 주소 10곳은 우편번호를 그대로 둔다 */
  var FIX = { '서울 마포구 월드컵북로 12': '04001', '서울 강남구 테헤란로 152': '06236', '경기 성남시 분당구 판교역로 235': '13494', '경기 성남시 분당구 정자일로 95': '13561', '인천 서구 가좌로 84': '22800', '인천 연수구 센트럴로 123': '21999', '부산 해운대구 센텀중앙로 55': '48058', '대전 유성구 대학로 99': '34134', '제주 제주시 첨단로 242': '63309', '경기 파주시 회동길 77': '10881' };
  var DB = null;
  function db() {
    if (DB) return DB; DB = [];
    SEED.forEach(function (s, si) {
      s[2].forEach(function (road, ri) {
        NOS.forEach(function (n) {
          var addr = s[0] + ' ' + road + ' ' + n, z = FIX[addr] || (s[1] + ('00' + ((si * 131 + ri * 37 + n * 7) % 1000)).slice(-3));
          DB.push({ zip: z, addr: addr, key: (z + addr).replace(/\s/g, '') });
        });
      });
    });
    return DB;
  }
  function search(q) {
    q = String(q || '').replace(/\s/g, ''); if (!q) return [];
    return db().filter(function (z) { return z.key.indexOf(q) >= 0; }).map(function (z) { return { zip: z.zip, addr: z.addr, addrEn: enAddr(z.addr) }; });
  }

  var st = document.createElement('style');
  st.textContent = '.ak-top{display:flex;gap:6px;align-items:flex-start;margin-bottom:10px}.ak-top .f{flex:1;min-width:0}' +
    '.ak-list{display:grid;gap:0;border-top:1px solid var(--line,#E2E5EA);max-height:46vh;overflow:auto}.ak-list>div{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:9px 4px;border-bottom:1px solid var(--line,#E2E5EA);font-size:14px}' +
    '.ak-list p{margin:0;min-width:0;overflow-wrap:anywhere;line-height:1.5}.ak-list small{display:block;color:var(--mute);font-size:12.5px}.ak-acts{display:flex;gap:4px;flex:none;flex-wrap:wrap;justify-content:flex-end}' +
    '.ak-msg{text-align:center;font-size:13.5px;padding:12px 0;margin:0}.ak-pg{display:flex;gap:4px;justify-content:center;margin-top:10px;flex-wrap:wrap}.ak-pg button{min-width:32px;padding:4px 8px;border:1px solid var(--line,#D5D9E0);background:#fff;font:inherit;font-size:13px;cursor:pointer}.ak-pg button[aria-current]{background:var(--ink);color:#fff;border-color:var(--ink)}' +
    '.ak-note{font-size:12.5px;color:var(--mute);margin:10px 0 0}.ak-btns{display:flex;gap:6px;justify-content:center;margin-top:14px;flex-wrap:wrap}' +
    '@media (max-width:560px){.ak-list>div{flex-direction:column;align-items:stretch}.ak-acts{justify-content:flex-start}}';
  document.head.appendChild(st);

  var PER = 100;
  /* 실제 주소 검색(12/9 운영 점검): 카카오(다음) 우편번호 서비스 공식 스크립트 — 무료·키 없음(https://postcode.map.daum.net/guide).
     스크립트를 못 받으면(인터넷 막힘 등) 아래 예시 목록 검색으로 대신함 */
  var DAUM_SRC = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js', daumWait = null;
  function loadDaum() {
    if (window.daum && window.daum.Postcode) return Promise.resolve(true);
    if (daumWait) return daumWait;
    daumWait = new Promise(function (ok) {
      var s = document.createElement('script'), t = setTimeout(function () { ok(false); }, 8000);
      s.src = DAUM_SRC; s.async = true;
      s.onload = function () { clearTimeout(t); ok(!!(window.daum && window.daum.Postcode)); };
      s.onerror = function () { clearTimeout(t); daumWait = null; ok(false); };
      document.head.appendChild(s);
    });
    return daumWait;
  }
  function openZip(cb) {
    loadDaum().then(function (on) { if (on) openDaum(cb); else openZipMock(cb); });
  }
  function openDaum(cb) {
    var m = UI.modal('우편번호 검색', '<div id="zipDaum" style="height:min(470px,70vh);border:1px solid var(--line,#E2E5EA)"></div><p class="ak-note">도로명·건물명·지번으로 찾은 뒤 주소를 누르면 채워집니다.</p>');
    new window.daum.Postcode({
      width: '100%', height: '100%',
      oncomplete: function (d) {
        var ko = d.roadAddress || d.jibunAddress || d.address || '';
        if (d.roadAddress && d.buildingName && d.apartment === 'Y') ko += ' (' + d.buildingName + ')';   // 아파트는 건물 이름을 붙여 배송 기사가 찾기 쉽게
        var en = d.roadAddressEnglish || d.addressEnglish || enAddr(d.roadAddress || ko);
        m.close(); cb({ zip: String(d.zonecode || ''), addr: ko, addrEn: en });
      }
    }).embed($('#zipDaum', m));
    return m;
  }
  function openZipMock(cb) {
    var m = UI.modal('도로명 주소 검색', '<div class="ak-top"><div class="f"><input type="text" id="zipQ" placeholder="예) 판교역로 235, 제주 첨단로" aria-label="도로명 검색어"></div><button type="button" class="btn btn--sm btn--ink" id="zipGo">우편번호 검색</button></div>' +
      '<div id="zipList"><p class="ak-msg">도로명을 입력하여 검색해주십시오.</p></div><p class="ak-note">주소 검색 서비스에 연결하지 못해 예시 도로명 주소 ' + db().length.toLocaleString('ko-KR') + '곳에서 찾습니다. 주소가 없으면 잠시 뒤 다시 열어 주십시오.</p>');
    var hit = [], pg = 1;
    function draw() {
      var pages = Math.max(1, Math.ceil(hit.length / PER)), part = hit.slice((pg - 1) * PER, pg * PER), i, h = '';
      if (!hit.length) { $('#zipList', m).innerHTML = '<p class="ak-msg">검색 결과가 없습니다. 도로명과 건물번호를 다시 확인해 주십시오.</p>'; return; }
      if (pages > 1) { for (i = 1; i <= pages; i++) h += '<button type="button" data-zpg="' + i + '"' + (i === pg ? ' aria-current="page"' : '') + '>' + i + '</button>'; }
      $('#zipList', m).innerHTML = '<p class="ak-note" style="margin:0 0 6px">검색 결과 ' + hit.length.toLocaleString('ko-KR') + '건' + (pages > 1 ? ' (' + pg + ' / ' + pages + '쪽)' : '') + '</p><div class="ak-list">' + part.map(function (z, k) {
        return '<div><p><b>' + z.zip + '</b> ' + esc(z.addr) + '<small>' + esc(z.addrEn) + '</small></p><div class="ak-acts"><button type="button" class="btn btn--xs" data-zip="' + ((pg - 1) * PER + k) + '">선택</button></div></div>';
      }).join('') + '</div>' + (h ? '<div class="ak-pg">' + h + '</div>' : '');
    }
    function go() {
      var q = $('#zipQ', m).value.trim();
      if (!q) { $('#zipList', m).innerHTML = '<p class="ak-msg">도로명을 입력하여 검색해주십시오.</p>'; $('#zipQ', m).focus(); return; }
      hit = search(q); pg = 1; draw();
    }
    m.addEventListener('click', function (e) {
      if (e.target.closest('#zipGo')) return go();
      var p = e.target.closest('[data-zpg]'); if (p) { pg = +p.dataset.zpg; draw(); return; }
      var b = e.target.closest('[data-zip]'); if (!b) return;
      var z = hit[+b.dataset.zip]; m.close(); cb(z);
    });
    m.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.id === 'zipQ') { e.preventDefault(); go(); } });
    return m;
  }

  /* ---------- 주소록 ---------- */
  var TYPES = { HOME: '직접 입력', ROCKET: '쿠팡 로켓그로스', NAVER: '네이버 N배송(3PL)', '3PL': '3PL·자사 창고' };
  function book() { var me = PW.me(); me.addrBook = me.addrBook || []; return me.addrBook; }
  function full(a) { return [a.addr, a.det].filter(Boolean).join(', '); }
  function edit(a0, done) {
    var me = PW.me(), a = a0 || { type: 'HOME', label: '', name: '', nameEn: '', ctmsKind: 'person', ctmsNo: '', phone: '', zip: '', addr: '', det: '', addrEn: '', detEn: '', memo: '', base: !book().length };
    var v = function (k) { return esc(a[k] == null ? '' : a[k]); };
    var m = UI.modal(a0 ? '배송지 수정' : '배송지 신규 등록', '<form id="akf" novalidate autocomplete="off"><div class="form-grid">' +
      '<div class="f"><label for="ak_name">이름 <span class="req">*</span></label><input type="text" id="ak_name" maxlength="40" value="' + v('name') + '"></div>' +
      '<div class="f"><label for="ak_nameEn">영문이름</label><input type="text" id="ak_nameEn" maxlength="40" value="' + v('nameEn') + '"></div>' +
      '<div class="f"><label for="ak_kind">통관구분</label><select id="ak_kind"><option value="person"' + (a.ctmsKind === 'biz' ? '' : ' selected') + '>개인</option><option value="biz"' + (a.ctmsKind === 'biz' ? ' selected' : '') + '>사업자</option></select></div>' +
      '<div class="f"><label for="ak_no">통관번호</label><input type="text" id="ak_no" maxlength="20" value="' + v('ctmsNo') + '" placeholder="개인통관고유부호 또는 사업자등록번호"></div>' +
      '<div class="f f--12"><label for="ak_phone">휴대폰 <span class="req">*</span></label><input type="tel" id="ak_phone" maxlength="20" inputmode="numeric" value="' + v('phone') + '" placeholder="- 빼고 입력"></div>' +
      '<div class="f f--12"><label for="ak_zip">우편번호 <span class="req">*</span></label><div style="display:flex;gap:6px"><input type="text" id="ak_zip" readonly value="' + v('zip') + '" style="max-width:140px"><button type="button" class="btn btn--sm btn--ink" id="ak_zipBtn">우편번호 검색</button></div></div>' +
      '<div class="f f--12"><label for="ak_addr">주소 <span class="req">*</span></label><input type="text" id="ak_addr" readonly value="' + v('addr') + '"></div>' +
      '<div class="f f--12"><label for="ak_det">상세주소 <span class="req">*</span></label><input type="text" id="ak_det" maxlength="100" value="' + v('det') + '"></div>' +
      '<div class="f f--12"><label for="ak_addrEn">영문주소</label><input type="text" id="ak_addrEn" maxlength="200" value="' + v('addrEn') + '"></div>' +
      '<div class="f f--12"><label for="ak_detEn">영문상세주소</label><input type="text" id="ak_detEn" maxlength="100" value="' + v('detEn') + '"></div>' +
      '<div class="f f--12"><label class="check"><input type="checkbox" id="ak_base"' + (a.base ? ' checked' : '') + '><span>기본배송지로 설정</span></label></div>' +
      '<div class="f f--12"><span class="label">받는 곳 종류</span><div class="seg">' + ['HOME', 'ROCKET', 'NAVER'].map(function (k) { return '<label><input type="radio" name="ak_type" value="' + k + '"' + ((a.type || 'HOME') === k ? ' checked' : '') + '><span>' + esc(TYPES[k]) + '</span></label>'; }).join('') + '</div></div>' +
      '<div class="f"><label for="ak_label">주소 이름</label><input type="text" id="ak_label" maxlength="40" value="' + v('label') + '" placeholder="예: 쿠팡 안성1센터"></div>' +
      '<div class="f"><label for="ak_memo">메모</label><input type="text" id="ak_memo" maxlength="100" value="' + v('memo') + '" placeholder="입고 시간, 하차 위치 등"></div>' +
      '</div><div class="actions" style="justify-content:center"><button type="submit" class="btn btn--sm">저장</button><button type="button" class="btn btn--sm btn--ink" data-close>닫기</button></div></form>');
    var q = function (id) { return $('#' + id, m); };
    q('ak_name').addEventListener('blur', function () { if (q('ak_name').value.trim() && !q('ak_nameEn').value.trim()) q('ak_nameEn').value = roman(q('ak_name').value); });
    q('ak_det').addEventListener('blur', function () { if (q('ak_det').value.trim() && !q('ak_detEn').value.trim()) q('ak_detEn').value = enAddr(q('ak_det').value); });
    q('ak_phone').addEventListener('input', function () { var d = q('ak_phone').value.replace(/[^\d]/g, ''); if (d !== q('ak_phone').value) q('ak_phone').value = d; });
    q('ak_zipBtn').addEventListener('click', function () { openZip(function (z) { q('ak_zip').value = z.zip; q('ak_addr').value = z.addr; q('ak_addrEn').value = z.addrEn; UI.fieldError(q('ak_zip'), ''); q('ak_det').focus(); }); });
    $('#akf', m).addEventListener('submit', function (e) {
      e.preventDefault();
      var type = ($('input[name=ak_type]:checked', m) || {}).value || 'HOME';
      function bad(id, msg) { UI.toast(msg); UI.fieldError(q(id), msg); q(id).focus(); }
      $$('[aria-invalid="true"]', m).forEach(function (x) { UI.fieldError(x, ''); });
      if (!q('ak_name').value.trim()) return bad('ak_name', '이름을 입력해주십시오.');
      var ph = q('ak_phone').value.replace(/\D/g, '');
      if (ph.length < 8 || ph.length > 11) return bad('ak_phone', '휴대폰번호를 입력해주십시오.');
      if (!/^\d{5}$/.test(q('ak_zip').value.trim()) || !q('ak_addr').value.trim()) return bad('ak_zip', '우편번호 검색을 통해 우편번호를 입력해주십시오.');
      if (type === 'HOME' && !q('ak_det').value.trim()) return bad('ak_det', '상세주소(한글)를 입력해주십시오.');
      if (type !== 'HOME' && !q('ak_label').value.trim()) return bad('ak_label', '물류센터·창고 이름을 주소 이름 칸에 입력해주십시오.');
      if (!window.confirm('배송지 주소를 저장하시겠습니까?')) return;
      /* 팝업을 연 뒤 다른 탭이 저장하면 a0 는 옛 객체다 — 지금 저장소의 같은 id 줄을 다시 찾아 고친다 */
      var b = book(), rec = null, isNew = false;
      if (a0 && a0.id) rec = b.filter(function (x) { return x.id === a0.id; })[0] || null;
      if (!rec) { rec = { id: (a0 && a0.id) || 'ab' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }; isNew = true; }
      rec.type = type; rec.label = q('ak_label').value.trim(); rec.name = q('ak_name').value.trim(); rec.nameEn = q('ak_nameEn').value.trim().toUpperCase();
      rec.ctmsKind = q('ak_kind').value; rec.ctmsNo = q('ak_no').value.trim().toUpperCase(); rec.phone = ph; rec.zip = q('ak_zip').value.trim();
      rec.addr = q('ak_addr').value.trim(); rec.det = q('ak_det').value.trim(); rec.addrEn = q('ak_addrEn').value.trim(); rec.detEn = q('ak_detEn').value.trim(); rec.memo = q('ak_memo').value.trim(); rec.base = q('ak_base').checked;
      if (rec.base) b.forEach(function (x) { if (x !== rec) x.base = false; });
      if (isNew) b.push(rec);
      PW.save(); m.close(); UI.toast(a0 ? '배송지를 수정했습니다.' : '배송지를 등록했습니다.'); if (done) done(rec);
    });
    return m;
  }
  function remove(id, done) {
    if (!window.confirm('해당 주소를 삭제하시겠습니까?')) return false;
    var me = PW.me(); me.addrBook = book().filter(function (x) { return x.id !== id; }); PW.save(); UI.toast('주소를 삭제했습니다.'); if (done) done(); return true;
  }
  /* 배송지목록 팝업. opt.self: 맨 위에 회원 정보 줄, opt.onPick(a): [선택] */
  function openBook(opt) {
    opt = opt || {};
    var m = UI.modal('배송지목록', '<div id="akBook"></div><div class="ak-btns"><button type="button" class="btn btn--sm" id="akNew">배송지 신규 등록</button><button type="button" class="btn btn--ink btn--sm" data-close>닫기</button></div>');
    var list = [];
    function draw() {
      var me = PW.me(), b = book().slice().sort(function (x, y) { return (y.base ? 1 : 0) - (x.base ? 1 : 0); });
      list = (opt.self === false ? [] : [{ self: true, type: 'HOME', name: me.name, nameEn: me.nameEn, ctmsKind: me.kind === 'biz' ? 'biz' : 'person', ctmsNo: me.kind === 'biz' ? me.bizNo : me.pccc, phone: me.phone, zip: me.zip, addr: me.addr, det: '' }]).concat(b);
      $('#akBook', m).innerHTML = list.length ? '<div class="ak-list">' + list.map(function (a, i) {
        return '<div><p><b>' + esc(a.name) + (a.nameEn ? ' (' + esc(a.nameEn) + ')' : '') + '</b>' + (a.self ? ' <span class="chip chip--mute">회원 정보</span>' : '') + (a.base ? ' <span class="chip chip--done">기본배송지</span>' : '') +
          (!a.self && a.type && a.type !== 'HOME' ? ' <span class="chip chip--go">' + esc(TYPES[a.type] || a.type) + (a.label ? ' ' + esc(a.label) : '') + '</span>' : (a.label ? ' <span class="chip chip--go">' + esc(a.label) + '</span>' : '')) +
          '<small><i class="ph ph-phone" aria-hidden="true"></i> ' + esc(a.phone) + (a.ctmsNo ? ' · ' + (a.ctmsKind === 'biz' ? '사업자 ' : '개인 ') + esc(a.ctmsNo) : '') + '</small>' +
          '<small><i class="ph ph-house" aria-hidden="true"></i> (' + esc(a.zip) + ') ' + esc(full(a)) + '</small></p>' +
          '<div class="ak-acts"><button type="button" class="btn btn--xs" data-pick="' + i + '">선택</button>' + (a.self ? '' : '<button type="button" class="btn btn--line btn--xs" data-bedit="' + i + '">수정</button><button type="button" class="btn btn--danger btn--xs" data-bdel="' + i + '">삭제</button>') + '</div></div>';
      }).join('') + '</div>' : '<p class="ak-msg">등록된 배송지가 없습니다.</p>';
    }
    draw();
    m.addEventListener('click', function (e) {
      var b;
      if (e.target.closest('#akNew')) { edit(null, draw); return; }
      if ((b = e.target.closest('[data-bedit]'))) { edit(list[+b.dataset.bedit], draw); return; }
      if ((b = e.target.closest('[data-bdel]'))) { remove(list[+b.dataset.bdel].id, draw); return; }
      if ((b = e.target.closest('[data-pick]'))) { var a = list[+b.dataset.pick]; m.close(); if (opt.onPick) opt.onPick(a); }
    });
    return m;
  }

  window.AddrKit = { roman: roman, enAddr: enAddr, search: search, count: function () { return db().length; }, openZip: openZip, openBook: openBook, edit: edit, remove: remove, full: full, TYPES: TYPES };
})();
