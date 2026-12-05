/* 회원가입 → 사서함 번호 발급 → 자동 로그인 */
(function () {
  'use strict';
  /* 약관 전문: 관리자 페이지관리의 이용약관·개인정보 글이 있으면 그것을 보임 */
  (function () { if (!PW.pageHtml) return; var bx = document.querySelectorAll('.terms'); [['terms', 0], ['privacy', 1]].forEach(function (x) { var h = String(PW.pageHtml(x[0]) || '').trim(); if (h && bx[x[1]]) { bx[x[1]].innerHTML = h; bx[x[1]].setAttribute('tabindex', '0'); bx[x[1]].style.maxHeight = '180px'; bx[x[1]].style.overflow = 'auto'; } }); })();
  var $ = UI.$, $$ = UI.$$, f = $('#f');

  function kind() { return $('input[name=kind]:checked').value; }
  function applyKind() {
    var k = kind();
    $$('[data-for]').forEach(function (el) { el.hidden = el.dataset.for !== k; });
    $('#nameL').innerHTML = (k === 'biz' ? '상호' : '이름') + ' <span class="req">*</span>';
  }
  $$('input[name=kind]').forEach(function (r) { r.addEventListener('change', applyKind); });
  applyKind();

  /* 사업자번호는 입력하는 대로 000-00-00000 모양으로 */
  $('#bizNo').addEventListener('input', function () {
    var d = this.value.replace(/\D/g, '').slice(0, 10), s = d;
    if (d.length > 5) s = d.slice(0, 3) + '-' + d.slice(3, 5) + '-' + d.slice(5);
    else if (d.length > 3) s = d.slice(0, 3) + '-' + d.slice(3);
    this.value = s;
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
    hint.style.color = '#1B6B3A';
    return s.ok;
  }
  $('#dup').addEventListener('click', function () { if (!$('#loginId').value.trim()) { UI.fieldError($('#loginId'), '아이디를 먼저 적어 주십시오.'); return; } checkId(true); });
  $('#loginId').addEventListener('input', function () { hint.textContent = ''; });
  $('#loginId').addEventListener('blur', function () { if ($('#loginId').value.trim()) checkId(true); });   // 아름: 칸을 벗어나면 자동 중복확인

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
    if (k === 'biz') {
      chk(req('bizNo', function (v) { return /^\d{3}-\d{2}-\d{5}$/.test(v); }, '사업자등록번호는 000-00-00000 모양으로 적어 주십시오.'));
      chk(req('manager'));
    } else {
      chk(req('pccc', function (v) { return window.PWCustoms ? PWCustoms.format(v) : /^P\d{12}$/i.test(v); }, '개인통관고유부호는 P와 숫자 12자리입니다. 예: P123456789012'));
    }
    chk(req('phone', function (v) { var d = v.replace(/\D/g, ''); return /^[\d\-+ ]+$/.test(v) && d.length >= 9 && d.length <= 11; }, '휴대폰 번호를 숫자 9자리에서 11자리로 적어 주십시오.'));
    chk(req('email', function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v); }, '이메일 주소 모양이 맞지 않습니다. 예: name@example.com'));
    chk(req('zip', function (v) { return /^\d{5}$/.test(v); }, '우편번호는 숫자 5자리입니다.'));
    chk(req('addr'));
    if (!$('#t1').checked || !$('#t2').checked) { top.textContent = '필수 약관 두 가지에 모두 동의해 주십시오.'; top.hidden = false; ok = false; }
    if (!ok) { var first = $('[aria-invalid="true"]', f); if (first) first.focus(); else top.scrollIntoView({ block: 'center' }); return; }

    var dupWhy = PW.registerWhy ? PW.registerWhy({ loginId: idv, phone: $('#phone').value.trim(), email: $('#email').value.trim() }) : '';
    if (dupWhy) { var dupEl = /휴대폰/.test(dupWhy) ? $('#phone') : /이메일/.test(dupWhy) ? $('#email') : $('#loginId'); UI.fieldError(dupEl, dupWhy + '. 가입 여부를 확인바랍니다.'); dupEl.focus(); return; }
    var bz = function (id) { var e = $('#' + id); return k === 'biz' && e ? e.value.trim() : ''; };
    var m = PW.register({
      ceo: bz('ceo'), bizName: kind() === 'biz' ? $('#name').value.trim() : null,   /* 9차(s6): 상호는 위 「상호 *」 한 칸 */ bizType: bz('bizType'), bizItem: bz('bizItem'), managerPhone: bz('managerPhone'),
      loginId: idv, name: $('#name').value.trim(), nameEn: $('#nameEn').value.trim().toUpperCase(), phone: $('#phone').value.trim(), email: $('#email').value.trim(),
      kind: k, bizNo: k === 'biz' ? $('#bizNo').value.trim() : '', pccc: k === 'person' ? $('#pccc').value.trim().toUpperCase() : '', zip: $('#zip').value.trim(), addr: $('#addr').value.trim(),
      pw: $('#pw').value, smsOk: $('#t3').checked, kakaoOk: $('#t3').checked, manager: k === 'biz' ? $('#manager').value.trim() : '',
      shops: $$('input[name=shop]:checked').map(function (c) { return c.value; })
    });
    if (m && m.approved === false) {   // 가입 승인제: 자동 로그인 없이 승인 대기 안내
      $('#formView').hidden = true; var w = $('#doneView'); w.hidden = false;
      w.innerHTML = '<div class="panel okbox"><h1 class="page__title">가입 신청을 받았습니다</h1><p class="page__desc" style="margin:8px auto 0">관리자 승인 뒤 로그인할 수 있습니다. 승인되면 문자로 알려 드립니다.</p><div class="actions" style="justify-content:center;margin-top:16px"><a class="btn" href="index.html">홈으로</a></div></div>';
      return;
    }
    PW.login(idv); UI.refreshHeader();

    $('#formView').hidden = true;
    var v = $('#doneView'); v.hidden = false;
    v.innerHTML = '<div class="panel okbox"><i class="ph ph-check-circle" style="font-size:48px;color:#1B6B3A" aria-hidden="true"></i>' +
      '<h1 class="page__title" style="margin-top:8px">가입이 끝났습니다</h1>' +
      '<p class="page__desc" style="margin:8px auto 0">' + UI.esc(m.name) + '님의 사서함 번호입니다. 타오바오·1688 에서 주소를 적을 때 받는 사람 칸에 꼭 넣어 주세요.</p>' +
      '<b class="okbox__box">' + UI.esc(m.box) + '</b>' +
      '<div class="actions" style="justify-content:center"><a class="btn" href="address.html">내 중국 창고 주소 보기</a><a class="btn btn--line" href="apply.html">배송대행 신청</a></div></div>';
    window.scrollTo(0, 0);
  });
})();
