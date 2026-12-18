/* 간편 회원가입 → 사서함 번호 발급 → 자동 로그인
   사업자: 아이디·비밀번호·대표자 이름·상호·휴대폰·이메일 + 사업자등록증 파일 1개(직원이 관리자 회원 정보에서 보고 등록·미등록 처리)
   개인: 이름·영문이름·휴대폰·이메일만. 영문이름은 한글 이름을 치면 자동으로 채움(고쳐 쓸 수 있음). 사업자등록증은 「우선 가입 후 다음에」로 미룰 수 있음(회원정보 수정에서 올림). 개인통관고유부호·배송지·담당자는 첫 신청 때 받는다 */
(function () {
  'use strict';
  var $ = UI.$, $$ = UI.$$, f = $('#f');
  /* 약관 전문: 관리자 페이지관리의 이용약관·개인정보 글이 있으면 그것을 보임. 「보기」로 펼침 */
  var bx = $$('.qj .terms');
  if (PW.pageHtml) [['terms', 0], ['privacy', 1]].forEach(function (x) { var h = String(PW.pageHtml(x[0]) || '').trim(); if (h && bx[x[1]]) { bx[x[1]].innerHTML = h; bx[x[1]].setAttribute('tabindex', '0'); } });
  $$('[data-more]').forEach(function (b) { b.addEventListener('click', function () { var t = bx[+b.dataset.more]; t.hidden = !t.hidden; b.setAttribute('aria-expanded', String(!t.hidden)); b.textContent = t.hidden ? '보기' : '접기'; }); });

  /* 약관 전체 동의 ↔ 세 칸 */
  var ts = ['#t1', '#t2', '#t3'].map(function (q) { return $(q); });
  $('#tAll').addEventListener('change', function () { var on = this.checked; ts.forEach(function (c) { c.checked = on; }); });
  ts.forEach(function (c) { c.addEventListener('change', function () { $('#tAll').checked = ts.every(function (x) { return x.checked; }); }); });

  function kind() { return $('input[name=kind]:checked').value; }
  function applyKind() {
    var k = kind(), nm = $('#name');
    $$('[data-for]').forEach(function (el) { el.hidden = el.dataset.for !== k; });
    nm.placeholder = k === 'biz' ? '상호' : '이름'; nm.setAttribute('aria-label', nm.placeholder);
    nm.autocomplete = k === 'biz' ? 'organization' : 'name';
    $('#nameI').className = 'ph ' + (k === 'biz' ? 'ph-buildings' : 'ph-user');
    $('#note').textContent = k === 'biz' ? '사업자등록번호·주소는 첨부하신 등록증으로 확인합니다. 담당자·배송지는 첫 신청 때 받습니다.' : '개인통관고유부호·배송지는 첫 신청 때 받습니다.';
  }
  /* 영문이름: 이름 칸(사업자는 대표자 이름) 옆. 한글을 치면 성은 여권식(KIM·LEE·PARK…), 이름은 로마자 표기로 자동 채움.
     손님이 영문이름을 직접 고치면 그 뒤로는 덮어쓰지 않음(칸을 비우면 다시 자동). 소문자·겹친 칸은 대문자·한 칸으로 고침 */
  var CHO = ['G', 'KK', 'N', 'D', 'TT', 'R', 'M', 'B', 'PP', 'S', 'SS', '', 'J', 'JJ', 'CH', 'K', 'T', 'P', 'H'];
  var JUNG = ['A', 'AE', 'YA', 'YAE', 'EO', 'E', 'YEO', 'YE', 'O', 'WA', 'WAE', 'OE', 'YO', 'U', 'WO', 'WE', 'WI', 'YU', 'EU', 'UI', 'I'];
  var JONG = ['', 'K', 'K', 'K', 'N', 'N', 'N', 'T', 'L', 'K', 'M', 'L', 'L', 'L', 'P', 'L', 'M', 'P', 'P', 'T', 'T', 'NG', 'T', 'T', 'K', 'T', 'P', 'T'];
  function rom(s) { return String(s || '').replace(/[가-힣]/g, function (ch) { var c = ch.charCodeAt(0) - 0xAC00; return CHO[Math.floor(c / 588)] + JUNG[Math.floor(c % 588 / 28)] + JONG[c % 28]; }).replace(/[^A-Za-z ]/g, '').toUpperCase(); }
  var SUR = { '남궁': 'NAMGOONG', '황보': 'HWANGBO', '제갈': 'JEGAL', '선우': 'SUNWOO', '독고': 'DOKGO', '사공': 'SAGONG', '서문': 'SEOMUN',
    '김': 'KIM', '이': 'LEE', '박': 'PARK', '최': 'CHOI', '정': 'JUNG', '강': 'KANG', '조': 'CHO', '윤': 'YOON', '장': 'JANG', '임': 'LIM', '한': 'HAN', '오': 'OH', '서': 'SEO', '신': 'SHIN',
    '권': 'KWON', '황': 'HWANG', '안': 'AHN', '송': 'SONG', '류': 'RYU', '유': 'YOO', '홍': 'HONG', '전': 'JEON', '고': 'KO', '문': 'MOON', '양': 'YANG', '손': 'SON', '배': 'BAE', '백': 'BAEK',
    '허': 'HEO', '남': 'NAM', '심': 'SHIM', '노': 'NOH', '하': 'HA', '곽': 'KWAK', '성': 'SUNG', '차': 'CHA', '주': 'JOO', '우': 'WOO', '구': 'KOO', '나': 'NA', '민': 'MIN', '진': 'JIN',
    '지': 'JI', '엄': 'UM', '채': 'CHAE', '원': 'WON', '천': 'CHUN', '방': 'BANG', '공': 'KONG', '현': 'HYUN', '함': 'HAM', '변': 'BYUN', '염': 'YEOM', '여': 'YEO', '추': 'CHOO', '도': 'DO',
    '소': 'SO', '석': 'SEOK', '선': 'SUN', '설': 'SEOL', '마': 'MA', '길': 'GIL', '연': 'YEON', '위': 'WI', '표': 'PYO', '명': 'MYUNG', '기': 'KI', '반': 'BAN', '왕': 'WANG', '금': 'KEUM',
    '옥': 'OK', '육': 'YOOK', '인': 'IN', '맹': 'MAENG', '제': 'JE', '모': 'MO', '탁': 'TAK', '국': 'KOOK', '은': 'EUN', '편': 'PYUN', '용': 'YONG', '봉': 'BONG', '경': 'KYUNG', '예': 'YE' };
  function enName(ko) {
    var s = String(ko || '').replace(/\s+/g, ''); if (!/^[가-힣]+$/.test(s)) return rom(ko).replace(/\s+/g, ' ').trim();
    var sn = s.length >= 4 && SUR[s.slice(0, 2)] ? s.slice(0, 2) : s.slice(0, 1), giv = s.slice(sn.length);
    return ((SUR[sn] || rom(sn)) + (giv ? ' ' + giv.split('').map(function (c) { return c === '우' ? 'WOO' : rom(c); }).join('') : '')).trim();
  }
  function enFix(v) { return String(v || '').replace(/[^A-Za-z .'-]/g, '').replace(/\s+/g, ' ').replace(/^\s+/, '').toUpperCase(); }
  var enHand = false;
  function enSrc() { return kind() === 'biz' ? $('#ceo') : $('#name'); }
  function enAuto() { if (!enHand) { $('#nameEn').value = enName(enSrc().value); if ($('#nameEn').value) UI.fieldError($('#nameEn'), ''); } }
  ['ceo', 'name'].forEach(function (id) { $('#' + id).addEventListener('input', function () { if (enSrc().id === id) enAuto(); }); });
  $('#nameEn').addEventListener('input', function () { var v = enFix(this.value); if (v !== this.value) this.value = v; enHand = !!v.trim(); });   // 지우면 다음에 이름을 칠 때 다시 자동
  $('#nameEn').addEventListener('blur', function () { this.value = this.value.trim(); });
  /* 대표자 이름(사업자)·이름(개인) 칸을 영문이름 왼쪽으로 옮김 */
  function enPlace() { var row = $('#enRow'), cell = $('#enCell'), ceoF = $('#ceo').closest('.f'), nameF = $('#name').closest('.f');
    if (kind() === 'biz') { row.insertBefore(ceoF, cell); row.parentNode.insertBefore(nameF, row.nextSibling); }
    else { row.insertBefore(nameF, cell); row.parentNode.insertBefore(ceoF, row); }
    enAuto(); }
  /* 사업자등록증: 「우선 가입 후 다음에」를 고르면 파일 없이 가입(회원정보 수정에서 올림) */
  $('#docLater').addEventListener('change', function () { UI.fieldError($('#doc'), ''); if (!doc) $('#docName').textContent = this.checked ? '회원정보 수정에서 올리기' : '사진 또는 PDF 파일 1개'; });
  $$('input[name=kind]').forEach(function (r) { r.addEventListener('change', function () { applyKind(); enPlace(); }); });
  applyKind(); enPlace();

  /* 사업자등록증: 사진·PDF 한 개, 6MB 까지 */
  var doc = null, MAX = 6 * 1024 * 1024;
  $('#doc').addEventListener('change', function () {
    var file = this.files && this.files[0], nameEl = $('#docName'), box = $('#docBox');
    UI.fieldError(this, ''); doc = null; box.classList.remove('is-on'); nameEl.textContent = '사진 또는 PDF 파일 1개';
    if (!file) return;
    if (!/^image\/|^application\/pdf$/.test(file.type)) { this.value = ''; UI.fieldError(this, '사진 또는 PDF 파일만 올릴 수 있습니다.'); return; }
    if (file.size > MAX) { this.value = ''; UI.fieldError(this, '파일은 6MB 까지 올릴 수 있습니다.'); return; }
    var rd = new FileReader();
    rd.onload = function () { doc = { name: file.name, type: file.type, data: String(rd.result) }; nameEl.textContent = file.name; $('#docLater').checked = false; box.classList.add('is-on'); };
    rd.readAsDataURL(file);
  });

  var ID_RE = /^[a-z0-9]{4,20}$/;
  function idState(v) {
    if (!ID_RE.test(v)) return { ok: false, text: '영문 소문자와 숫자만, 4자 이상 20자 이하로 적어 주십시오.' };
    var taken = PW.db.members.some(function (m) { return String(m.loginId).toLowerCase() === v; });
    return taken ? { ok: false, text: '이미 쓰고 있는 아이디입니다. 다른 아이디를 적어 주십시오.' } : { ok: true, text: '' };
  }
  var hint = $('#idhint');
  function checkId(showOk) {
    var inp = $('#loginId'), v = inp.value.trim().toLowerCase(), s = idState(v);
    UI.fieldError(inp, v && !s.ok ? s.text : '');
    /* 서버 모드: 방문자 브라우저에는 회원 목록이 없으므로 서버에 물어본다(12/16 밤샘 시험 T004 — 쓴 아이디가 '사용할 수 있는'으로 나옴) */
    if (s.ok && PW.api && PW.api.enabled && PW.api.enabled()) {
      hint.textContent = '';
      if (showOk) PW.api.checkId(v).then(function (j) {
        if (inp.value.trim().toLowerCase() !== v) return;
        if (j && j.available === false) { UI.fieldError(inp, /이미/.test(j.why || '') ? '이미 쓰고 있는 아이디입니다. 다른 아이디를 적어 주십시오.' : (j.why || '')); hint.textContent = ''; }
        else if (j && j.available === true) hint.textContent = '사용할 수 있는 아이디입니다.';
      });
      return true;
    }
    hint.textContent = s.ok && showOk ? '사용할 수 있는 아이디입니다.' : '';
    return s.ok;
  }
  $('#dup').addEventListener('click', function () { if (!$('#loginId').value.trim()) { UI.fieldError($('#loginId'), '아이디를 먼저 적어 주십시오.'); return; } checkId(true); });
  $('#loginId').addEventListener('input', function () { hint.textContent = ''; });
  $('#loginId').addEventListener('blur', function () { if ($('#loginId').value.trim()) checkId(true); });

  function req(id, test, msg) {
    var inp = $('#' + id), v = inp.value.trim(), bad = !v ? '필수 항목입니다.' : (test && !test(v) ? msg : '');
    UI.fieldError(inp, bad); return !bad;
  }

  /* 가입 완료 환영 화면: 사서함 번호·처음 순서·꼭 알아둘 것 */
  var E = UI.esc, A = ' <i class="ph ph-arrow-right" aria-hidden="true"></i>';
  function lk(h, t, ext) { return '<a href="' + h + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + t + A + '</a>'; }
  var STEPS = {
    person: [
      ['ph-identification-card', '개인통관고유부호를 준비해요', '관세청 유니패스에서 바로 발급돼요. 받는 분 본인의 부호만 쓸 수 있어요.', [lk('https://unipass.customs.go.kr/csp/persIndex.do', '유니패스에서 발급받기', 1)]],
      ['ph-map-pin-area', '배송지는 센터 주소 + 내 사서함 번호예요', '중국 쇼핑몰에서 결제할 때 배송지에 포스트윙 센터 주소를 넣고, 받는 사람 칸에 내 사서함 번호를 꼭 붙여 주세요. 이 번호로 도착한 상품을 찾아요.', [lk('address.html', '내 센터 주소 보기'), lk('guide.html', '배송지 설정 방법 보기')]],
      ['ph-note-pencil', '신청서를 쓰고 트래킹 번호를 넣어요', '주문하자마자 배송대행 신청서를 쓰고, 판매자가 발송하면 트래킹 번호를 넣어 주세요. 상품명·단가·수량은 세관에 그대로 신고되니 정확히 적어 주세요.', [lk('apply.html', '신청서 작성하기'), lk('mypage.html', '트래킹 번호 입력하기')]],
      ['ph-truck', '입고 → 검수 → 결제 → 출고', '센터에 도착하면 검수와 포장을 거쳐 배송비가 확정돼요. 결제하면 출고돼요.', [lk('mypage.html', '진행 상황 보기'), lk('rates.html', '배송비 알아보기')]]
    ],
    biz: [
      ['ph-buildings', '사업자 등록을 확인해요', '가입할 때 올린 사업자등록증을 담당자가 확인한 뒤 등록해 드려요. 등록되면 사업자통관과 LCL 을 쓸 수 있어요.', [lk('member.html', '회원 정보 보기')]],
      ['ph-map-pin-area', '배송지는 센터 주소 + 내 사서함 번호예요', '1688·타오바오에서 결제할 때 배송지에 포스트윙 센터 주소를 넣고, 받는 사람 칸에 내 사서함 번호를 꼭 붙여 주세요. 이 번호로 도착한 상품을 찾아요.', [lk('address.html', '내 센터 주소 보기'), lk('guide.html', '배송지 설정 방법 보기')]],
      ['ph-note-pencil', '신청서를 쓰고 트래킹 번호를 넣어요', '건이 많으면 엑셀로 한 번에 올릴 수 있어요. 품목·단가·수량은 세관에 그대로 신고되니 정확히 적어 주세요.', [lk('apply.html', '신청서 작성하기'), lk('bulk.html', '엑셀 대량 신청')]],
      ['ph-truck', '입고 → 검수 → 결제 → 출고', '센터에 도착하면 검수와 포장을 거쳐 배송비가 확정돼요. 결제하면 출고돼요.', [lk('mypage.html', '진행 상황 보기'), lk('rates.html', '배송비 알아보기')]]
    ]
  };
  var TIPS = [
    ['사서함 번호가 빠지면 주인 없는 화물이 돼요', '주인을 찾지 못한 화물은 입고 처리가 늦어지거나 돌려보내지 못할 수 있어요.'],
    ['개인통관고유부호는 받는 분 본인 것이어야 해요', '이름이 다르면 통관이 늦어지고, 다른 사람 부호를 쓰면 과태료를 물 수 있어요.'],
    ['품목·수량·단가는 사실대로 적어요', '신청서 내용이 세관에 그대로 신고돼요. 다르게 적으면 과태료나 통관 불가로 이어져요.'],
    ['전자기기는 같은 모델 1개까지예요', '전파법 인증 때문에 같은 모델을 여러 개 들여올 수 없어요.'],
    ['배터리·액체·스프레이·분말은 항공으로 못 보내요', '항공 불가 품목은 해운으로 신청해 주세요.'],
    ['면세 한도를 넘으면 관부가세가 붙어요', '목록통관 면세는 미국 $200, 그 외 $150 까지예요. 같은 날 들어오는 여러 건은 합쳐서 과세될 수 있어요.'],
    ['사업자통관과 LCL 은 사업자 회원만 쓸 수 있어요', '개인 회원은 개인통관고유부호로 하는 개인통관만 가능해요.']
  ];
  function help() {
    var co = (PW.db && PW.db.settings && PW.db.settings.company) || {}, tel = co.csTel || co.tel || '', kk = /^https?:\/\//i.test(co.kakao || '') ? co.kakao : '';
    return '<section class="wc-help"><h2>궁금한 게 있으면 편하게 물어보세요</h2>' + (co.csHours ? '<p>' + E(co.csHours) + '</p>' : '') +
      '<div class="wc-hcards"><div class="wc-hc"><span class="wc-hi wc-hi--k"><i class="ph-fill ph-chat-circle-dots" aria-hidden="true"></i></span><h3>카카오톡으로 상담해요</h3><p>가장 빨라요. 사진도 바로 보낼 수 있어요.</p>' +
      '<a class="wc-hb wc-hb--k" href="' + (kk ? E(kk) + '" target="_blank" rel="noopener' : 'help.html#inquiry') + '">채팅 상담 시작' + A + '</a>' +
      (tel ? '<a class="wc-tel" href="tel:' + E(String(tel).replace(/[^0-9+]/g, '')) + '"><i class="ph ph-phone" aria-hidden="true"></i> 전화 문의 <b>' + E(tel) + '</b></a>' : '') + '</div>' +
      '<div class="wc-hc"><span class="wc-hi"><i class="ph-duotone ph-envelope-simple-open" aria-hidden="true"></i></span><h3>1:1 문의로 남겨요</h3><p>언제든 글로 남기면 담당자가 확인하고 답을 드려요.</p>' +
      '<a class="wc-hb" href="help.html#inquiry">1:1 문의하기' + A + '</a></div></div>' +
      '<a class="wc-home" href="index.html">메인으로 가기</a></section>';
  }
  function welcome(m, k) {
    var box = String(m.box || ''), who = m.name || box;
    $('#formView').hidden = true;
    var v = $('#doneView'); v.hidden = false;
    var wr = v.closest('.qj, .joinw'); if (wr) wr.style.maxWidth = 'none';
    v.innerHTML = '<section class="wc">' +
      '<div class="wc-hero"><div class="wc-art" aria-hidden="true"><i class="ph-duotone ph-airplane-tilt"></i><i class="ph-duotone ph-package"></i><span class="wc-ok"><i class="ph-bold ph-check"></i></span></div>' +
      '<div><span class="wc-badge">회원가입 완료</span><h1 class="wc-h"><b>' + E(who) + '</b>님, 반가워요.<br>포스트윙에서 중국 배송대행을 시작해 볼까요?</h1>' +
      '<p class="wc-d">중국 쇼핑몰에서 산 물건을 포스트윙 센터로 보내 주세요. 꼼꼼히 검수하고 다시 포장해서 한국까지 보내 드려요.</p>' +
      '<div class="wc-box"><div><small>내 사서함 번호</small><strong>' + E(box) + '</strong><span>중국 쇼핑몰 배송지의 받는 사람 칸에 꼭 붙여 주세요.</span></div><button type="button" class="wc-copy" id="wcCopy"><i class="ph ph-copy" aria-hidden="true"></i> 복사</button></div></div></div>' +
      '<p class="wc-q">어떤 용도로 이용하세요?</p><div class="wc-seg" role="group" aria-label="이용 용도">' +
      '<button type="button" data-k="person"><i class="ph ph-identification-badge" aria-hidden="true"></i><b>개인 직구</b><small>내가 쓸 물건을 사요</small></button>' +
      '<button type="button" data-k="biz"><i class="ph ph-storefront" aria-hidden="true"></i><b>사업자 · 셀러</b><small>팔려고 들여와요</small></button></div>' +
      '<h2 class="wc-t">첫 배송대행, 이 순서로 하면 돼요</h2><ol class="wc-steps" id="wcSteps"></ol>' +
      '<div class="wc-warn"><i class="ph-fill ph-warning" aria-hidden="true"></i><div><h2>꼭 알아두세요</h2><p>처음 이용하는 분들이 가장 많이 하는 실수예요</p></div></div>' +
      '<div class="wc-tips">' + TIPS.map(function (t) { return '<a class="wc-tip" href="help.html#faq"><i class="ph ph-warning" aria-hidden="true"></i><div><b>' + t[0] + '</b><span>' + t[1] + '</span></div><span class="wc-go" aria-hidden="true"><i class="ph ph-arrow-right"></i></span></a>'; }).join('') + '</div>' +
      '<div class="wc-cta"><a href="apply.html">배송대행 신청서 쓰기</a><a href="guide.html">이용안내 전체 보기</a></div>' + help() + '</section>';
    function draw(kk) {
      $$('.wc-seg button', v).forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.k === kk)); });
      $('#wcSteps').innerHTML = STEPS[kk].map(function (st, i) { return '<li class="wc-step"><span class="wc-ic"><em>' + (i + 1) + '</em><i class="ph-duotone ' + st[0] + '" aria-hidden="true"></i></span><div><h3>' + st[1] + '</h3><p>' + st[2] + '</p><div class="wc-links">' + st[3].join('') + '</div></div></li>'; }).join('');
    }
    $$('.wc-seg button', v).forEach(function (b) { b.addEventListener('click', function () { draw(b.dataset.k); }); });
    draw(k === 'biz' ? 'biz' : 'person');
    $('#wcCopy').addEventListener('click', function () {
      var done = function () { UI.toast ? UI.toast('사서함 번호를 복사했습니다.') : 0; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(box).then(done, done); else done();
    });
    window.scrollTo(0, 0);
  }
  /* 로그인한 회원이 join.html?welcome 으로 열면 환영 화면 다시 보기 */
  if (/[?&]welcome/.test(location.search) && PW.me && PW.me()) welcome(PW.me(), PW.me().kind);

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var k = kind(), ok = true, top = $('#top'); top.hidden = true;
    function chk(r) { if (!r) ok = false; }
    var idv = $('#loginId').value.trim().toLowerCase();
    if (!idv) { UI.fieldError($('#loginId'), '필수 항목입니다.'); ok = false; } else chk(checkId(false));
    chk(req('pw', function (v) { return !(PW.pwWhy && PW.pwWhy(v)); }, (PW.pwWhy && PW.pwWhy('x')) || '비밀번호는 6~20자로 적어 주십시오.'));
    chk(req('pw2', function (v) { return v === $('#pw').value; }, '비밀번호가 서로 다릅니다. 같은 비밀번호를 한 번 더 적어 주십시오.'));
    chk(req('name'));
    chk(req('nameEn', function (v) { return /^[A-Za-z][A-Za-z .'-]*$/.test(v); }, '영문이름은 영문자로 적어 주십시오. 예: HONG GILDONG'));
    chk(req('phone', function (v) { var d = v.replace(/\D/g, ''); return /^[\d\-+ ]+$/.test(v) && d.length >= 9 && d.length <= 11; }, '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오.'));
    chk(req('email', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }, '이메일 주소 모양이 맞지 않습니다. 예: name@example.com'));
    if (k === 'biz') chk(req('ceo'));
    if (k === 'biz' && !doc && !$('#docLater').checked) { UI.fieldError($('#doc'), '사업자등록증 파일을 올려 주십시오.'); ok = false; }
    if (!ts.every(function (c) { return c.checked; })) { top.textContent = '필수 약관 세 가지에 모두 동의해 주십시오.'; top.hidden = false; ok = false; }
    if (!ok) { var first = $('[aria-invalid="true"]', f); if (first) first.focus(); else top.scrollIntoView({ block: 'center' }); return; }

    var dupWhy = PW.registerWhy ? PW.registerWhy({ loginId: idv, phone: $('#phone').value.trim(), email: $('#email').value.trim() }) : '';
    if (dupWhy) { var dupEl = /휴대폰/.test(dupWhy) ? $('#phone') : /이메일/.test(dupWhy) ? $('#email') : $('#loginId'); UI.fieldError(dupEl, dupWhy + '. 가입 여부를 확인바랍니다.'); dupEl.focus(); return; }
    var nm = $('#name').value.trim();
    var m = PW.register({
      loginId: idv, name: nm, bizName: k === 'biz' ? nm : null, ceo: k === 'biz' ? $('#ceo').value.trim() : '', nameEn: enFix($('#nameEn').value).trim(), phone: $('#phone').value.trim(), email: $('#email').value.trim(),
      kind: k, bizNo: '', pccc: '', zip: '', addr: '', manager: '', shops: [],
      pw: $('#pw').value, smsOk: true, kakaoOk: true, recommender: $('#rec').value.trim()
    });
    if (!m) { top.textContent = (PW.register && PW.register.why) || '가입하지 못했습니다. 잠시 뒤 다시 해 주십시오.'; top.hidden = false; return; }
    if ($('#rec').value.trim() && !m.recommender) m.recommender = /^joy$/i.test($('#rec').value.trim()) ? 'JOY' : $('#rec').value.trim();
    /* 사업자등록증 저장 → 관리자 회원 정보에서 「확인 대기」 */
    if (k === 'biz' && doc) {
      if (PW.setBizDoc) PW.setBizDoc(m.id, doc, '회원');
      else { var mm = PW.member ? PW.member(m.id) || m : m; mm.bizDoc = { name: doc.name, type: doc.type, data: doc.data, at: PW.now() }; mm.bizState = 'WAIT'; PW.save(); }
    }
    if (m.approved === false) {   // 가입 승인제: 자동 로그인 없이 승인 대기 안내
      $('#formView').hidden = true; var w = $('#doneView'); w.hidden = false;
      w.innerHTML = '<div class="panel okbox"><h1 class="page__title">가입 신청을 받았습니다</h1><p class="page__desc" style="margin:8px auto 0">관리자 승인 뒤 로그인할 수 있습니다. 승인되면 문자로 알려 드립니다.</p><div class="actions" style="justify-content:center;margin-top:16px"><a class="btn" href="index.html">홈으로</a></div></div>';
      return;
    }
    PW.login(idv, $('#pw').value); UI.refreshHeader();

    welcome(m, k);
    window.scrollTo(0, 0);
  });
})();
