/* 간편 회원가입 → 사서함 번호 발급 → 자동 로그인
   사업자: 아이디·비밀번호·대표자 이름·상호·영문 이름·휴대폰·이메일 + 사업자등록증 파일 1개(직원이 관리자 회원 정보에서 보고 등록·미등록 처리)
   개인: 이름·영문 이름·휴대폰·이메일만. 개인통관고유부호·배송지·담당자는 첫 신청 때 받는다 */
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
  $$('input[name=kind]').forEach(function (r) { r.addEventListener('change', applyKind); });
  applyKind();

  /* 사업자등록증: 사진·PDF 한 개, 6MB 까지 */
  var doc = null, MAX = 6 * 1024 * 1024;
  $('#doc').addEventListener('change', function () {
    var file = this.files && this.files[0], nameEl = $('#docName'), box = $('#docBox');
    UI.fieldError(this, ''); doc = null; box.classList.remove('is-on'); nameEl.textContent = '사진 또는 PDF 파일 1개';
    if (!file) return;
    if (!/^image\/|^application\/pdf$/.test(file.type)) { this.value = ''; UI.fieldError(this, '사진 또는 PDF 파일만 올릴 수 있습니다.'); return; }
    if (file.size > MAX) { this.value = ''; UI.fieldError(this, '파일은 6MB 까지 올릴 수 있습니다.'); return; }
    var rd = new FileReader();
    rd.onload = function () { doc = { name: file.name, type: file.type, data: String(rd.result) }; nameEl.textContent = file.name; box.classList.add('is-on'); };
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

  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var k = kind(), ok = true, top = $('#top'); top.hidden = true;
    function chk(r) { if (!r) ok = false; }
    var idv = $('#loginId').value.trim().toLowerCase();
    if (!idv) { UI.fieldError($('#loginId'), '필수 항목입니다.'); ok = false; } else chk(checkId(false));
    chk(req('pw', function (v) { return !(PW.pwWhy && PW.pwWhy(v)); }, (PW.pwWhy && PW.pwWhy('x')) || '비밀번호는 6~20자로 적어 주십시오.'));
    chk(req('pw2', function (v) { return v === $('#pw').value; }, '비밀번호가 서로 다릅니다. 같은 비밀번호를 한 번 더 적어 주십시오.'));
    chk(req('name'));
    chk(req('nameEn', function (v) { return /^[A-Za-z][A-Za-z .'-]*$/.test(v); }, '영문 이름은 영문자로 적어 주십시오. 예: HONG GILDONG'));
    chk(req('phone', function (v) { var d = v.replace(/\D/g, ''); return /^[\d\-+ ]+$/.test(v) && d.length >= 9 && d.length <= 11; }, '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오.'));
    chk(req('email', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }, '이메일 주소 모양이 맞지 않습니다. 예: name@example.com'));
    if (k === 'biz') chk(req('ceo'));
    if (k === 'biz' && !doc) { UI.fieldError($('#doc'), '사업자등록증 파일을 올려 주십시오.'); ok = false; }
    if (!ts.every(function (c) { return c.checked; })) { top.textContent = '필수 약관 세 가지에 모두 동의해 주십시오.'; top.hidden = false; ok = false; }
    if (!ok) { var first = $('[aria-invalid="true"]', f); if (first) first.focus(); else top.scrollIntoView({ block: 'center' }); return; }

    var dupWhy = PW.registerWhy ? PW.registerWhy({ loginId: idv, phone: $('#phone').value.trim(), email: $('#email').value.trim() }) : '';
    if (dupWhy) { var dupEl = /휴대폰/.test(dupWhy) ? $('#phone') : /이메일/.test(dupWhy) ? $('#email') : $('#loginId'); UI.fieldError(dupEl, dupWhy + '. 가입 여부를 확인바랍니다.'); dupEl.focus(); return; }
    var nm = $('#name').value.trim();
    var m = PW.register({
      loginId: idv, name: nm, bizName: k === 'biz' ? nm : null, ceo: k === 'biz' ? $('#ceo').value.trim() : '', nameEn: $('#nameEn').value.trim().toUpperCase(), phone: $('#phone').value.trim(), email: $('#email').value.trim(),
      kind: k, bizNo: '', pccc: '', zip: '', addr: '', manager: '', shops: [],
      pw: $('#pw').value, smsOk: true, kakaoOk: true, recommender: $('#rec').value.trim()
    });
    if (!m) { top.textContent = (PW.register && PW.register.why) || '가입하지 못했습니다. 잠시 뒤 다시 해 주십시오.'; top.hidden = false; return; }
    if ($('#rec').value.trim() && !m.recommender) m.recommender = $('#rec').value.trim();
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

    $('#formView').hidden = true;
    var v = $('#doneView'); v.hidden = false;
    v.innerHTML = '<div class="panel okbox"><i class="ph ph-check-circle" style="font-size:48px;color:#1B6B3A" aria-hidden="true"></i>' +
      '<h1 class="page__title" style="margin-top:8px">가입이 끝났습니다</h1>' +
      '<p class="page__desc" style="margin:8px auto 0">' + UI.esc(m.name) + '님의 사서함 번호입니다. 타오바오·1688 에서 주소를 적을 때 받는 사람 칸에 꼭 넣어 주세요.</p>' +
      '<b class="okbox__box">' + UI.esc(m.box) + '</b>' +
      (k === 'biz' ? '<p class="page__desc" style="margin:0 auto 14px">사업자등록증은 담당자가 확인한 뒤 등록해 드립니다.</p>' : '') +
      '<div class="actions" style="justify-content:center"><a class="btn" href="address.html">내 중국 창고 주소 보기</a><a class="btn btn--line" href="apply.html">배송대행 신청</a></div></div>';
    window.scrollTo(0, 0);
  });
})();
