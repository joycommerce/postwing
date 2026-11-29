/* 로그인 (시안: 비밀번호는 검사하지 않고 아이디로 회원을 찾음) */
(function () {
  'use strict';
  var $ = UI.$, f = $('#f'), msg = $('#msg');

  /* 같은 사이트 안의 상대 주소만 허용 */
  function safeNext(v) {
    if (!v || /^[a-z]+:/i.test(v) || v.indexOf('//') >= 0 || v.indexOf('\\') >= 0 || v.indexOf('..') >= 0 || v.charAt(0) === '/') return '';
    return /^[\w\-]+\.html([?#][^\s]*)?$/i.test(v) ? v : '';
  }
  function go() { location.href = safeNext(UI.qs('next')) || 'mypage.html'; }
  function enter(id) {
    var m = PW.login(id);
    if (!m) { msg.textContent = '아이디를 찾을 수 없습니다. 아이디를 다시 확인하거나 회원가입을 해 주십시오.'; msg.hidden = false; $('#id').setAttribute('aria-invalid', 'true'); $('#id').focus(); return; }
    go();
  }

  f.addEventListener('submit', function (e) {
    e.preventDefault(); msg.hidden = true; $('#id').setAttribute('aria-invalid', 'false');
    var id = $('#id').value.trim();
    if (!id) { msg.textContent = '아이디를 입력해 주십시오.'; msg.hidden = false; $('#id').focus(); return; }
    enter(id);
  });

  var TRIAL = [['test1', '개인 회원'], ['test2', '결제대기 있는 회원'], ['mono', '사업자 회원']];
  $('#trial').innerHTML = TRIAL.map(function (t) {
    var m = PW.db.members.filter(function (x) { return x.loginId === t[0]; })[0];
    return '<button type="button" class="btn btn--line" data-id="' + UI.esc(t[0]) + '"><span>' + t[1] + (m ? ' · ' + UI.esc(m.name) : '') + '</span><i class="ph ph-arrow-right" aria-hidden="true"></i></button>';
  }).join('');
  UI.$$('#trial button').forEach(function (b) { b.addEventListener('click', function () { enter(b.dataset.id); }); });

  if (PW.me()) {
    var n = document.createElement('div'); n.className = 'note'; n.style.marginBottom = '16px';
    n.innerHTML = '<span>이미 ' + UI.esc(PW.me().name) + '님으로 로그인되어 있습니다. <a href="mypage.html" style="font-weight:700">마이페이지로 가기</a></span>';
    f.parentNode.insertBefore(n, f);
  }
})();
